import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../modules/users/user.model.js";
import { MobileDeviceSession } from "../modules/auth/mobile-device-session.model.js";

export async function protect(req, res, next) {
  try {
    const bearer = req.headers.authorization;
    const token = req.cookies?.token || (bearer && bearer.split(" ")[1]);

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

    // Accounts issued temporary credentials may only inspect their session,
    // log out, or change the password until the first-login requirement is cleared.
    // Teachers may enter their dashboard immediately and change their password whenever they choose.
    // Keep first-login enforcement for other account roles.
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

    // Only tokens carrying a mobile session id use this additional check;
    // existing browser JWTs continue to follow the existing authentication path.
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

    req.user = user;
    return next();
  } catch (error) {
    console.error("AUTH MIDDLEWARE ERROR:", error);
    return res.status(401).json({ success: false, message: "Invalid token" });
  }
}
