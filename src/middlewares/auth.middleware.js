import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../modules/users/user.model.js";
import { MobileDeviceSession } from "../modules/auth/mobile-device-session.model.js";
import { GroupMembership } from "../modules/school-groups/group-membership.model.js";
import { SchoolGroup } from "../modules/school-groups/school-group.model.js";
import { School } from "../modules/schools/school.model.js";

export async function protect(req, res, next) {
  try {
    const bearer = req.headers.authorization;
    // API clients attach the active session token as a Bearer token. Prefer it
    // over cookies because browsers can send an older same-name cookie (for
    // example, after switching from the home school into a group branch).
    // Cookie authentication remains available for browser form/session flows.
    const bearerToken = typeof bearer === "string" && /^Bearer\s+/i.test(bearer)
      ? bearer.replace(/^Bearer\s+/i, "").trim()
      : null;
    const token = bearerToken || req.cookies?.token;

    if (!token) {
      return res.status(401).json({ success: false, message: "Unauthorized - no token" });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET);
    } catch (jwtError) {
      return res.status(401).json({ success: false, message: jwtError.message });
    }

    const user = await User.findById(decoded.id).select("-passwordHash");
    if (!user) {
      return res.status(401).json({ success: false, message: "User not found" });
    }
    if (!user.isActive) {
      return res.status(403).json({ success: false, message: "Account disabled" });
    }

    if (
      user.passwordChangedAt &&
      decoded.iat &&
      decoded.iat * 1000 < user.passwordChangedAt.getTime()
    ) {
      return res.status(401).json({
        success: false,
        message: "Password changed. Please log in again.",
      });
    }

    if (user.mustChangePassword && user.role !== "teacher") {
      const requestPath = String(req.originalUrl || req.path || "").split("?")[0];
      const allowedPasswordSetupSuffixes = [
        "/auth/me",
        "/auth/me/",
        "/auth/logout",
        "/auth/logout/",
        "/auth/change-password",
        "/auth/change-password/",
      ];
      const isAllowedPasswordSetupRoute = allowedPasswordSetupSuffixes.some((suffix) =>
        requestPath.endsWith(suffix)
      );

      if (!isAllowedPasswordSetupRoute) {
        return res.status(403).json({
          success: false,
          code: "PASSWORD_CHANGE_REQUIRED",
          message: "Change your temporary password before continuing.",
        });
      }
    }

    if (decoded.sid) {
      const deviceSession = await MobileDeviceSession.findOne({
        _id: decoded.sid,
        userId: user._id,
        role: user.role,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      }).select("_id");

      if (!deviceSession) {
        return res.status(401).json({
          success: false,
          message: "This device session has expired or been revoked. Please sign in again.",
        });
      }
      req.authSessionId = String(deviceSession._id);
    }

    // Preserve the authenticated user's original school before applying
    // any branch override. The switch-context endpoint uses this to issue a
    // signed homeSchoolId claim for a reliable return to the main account.
    req.authHomeSchoolId = user.schoolId ? String(user.schoolId) : null;

    // Never accept a client-selected schoolId. A group branch context is
    // accepted only from a signed token and revalidated against live records.
    if (decoded.groupContext) {
      const { groupId, branchId } = decoded.groupContext;
      if (decoded.sid || user.role !== "school_admin" || !groupId || !branchId) {
        return res.status(403).json({
          success: false,
          code: "INVALID_GROUP_CONTEXT",
          message: "This branch context is not valid for this account.",
        });
      }

      const isReturnHomeRequest = String(req.originalUrl || "").split("?")[0].endsWith(`/school-groups/${groupId}/return-home`);
      const [group, membership, branch] = await Promise.all([
        SchoolGroup.findById(groupId).select("_id status"),
        GroupMembership.findOne({
          groupId,
          userId: user._id,
          isActive: true,
        }).select("role branchIds"),
        School.findOne({
          _id: branchId,
          groupId,
          isActive: true,
        }).select("_id"),
      ]);

      const canAccessBranch =
        membership &&
        (membership.role === "owner" ||
          membership.role === "group_admin" ||
          (membership.branchIds || []).some((id) => String(id) === String(branchId)));

      if (!group || (group.status === "suspended" && !isReturnHomeRequest) || !membership || !branch || !canAccessBranch) {
        return res.status(403).json({
          success: false,
          code: "GROUP_BRANCH_ACCESS_REVOKED",
          message: "Your access to this group branch is no longer available.",
        });
      }

      req.authHomeSchoolId = decoded.groupContext.homeSchoolId
        ? String(decoded.groupContext.homeSchoolId)
        : user.schoolId ? String(user.schoolId) : null;
      // The home-school claim is signed into the branch token by the server.
      // In-memory only: do not save this tenant override to the user's record.
      user.schoolId = branch._id;
      req.groupContext = { groupId: String(groupId), branchId: String(branchId) };
      user.groupContext = req.groupContext;
    }

    req.user = user;
    return next();
  } catch (error) {
    console.error("AUTH MIDDLEWARE ERROR:", error);
    return res.status(401).json({ success: false, message: "Invalid token" });
  }
}
