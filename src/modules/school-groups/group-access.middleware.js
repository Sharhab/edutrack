import { GroupMembership } from "./group-membership.model.js";
import { SchoolGroup } from "./school-group.model.js";

/**
 * Resolve group access from the authenticated user and a route groupId.
 * A client-supplied groupId is never trusted on its own.
 */
export function requireGroupMembership(options = {}) {
  const { allowSuspended = false } = options;

  return async (req, res, next) => {
    try {
      const groupId = req.params.groupId;
      if (!groupId) {
        return res.status(400).json({
          success: false,
          message: "Group ID is required.",
        });
      }

      const group = await SchoolGroup.findById(groupId).select("_id name slug sharedBranding status ownerUserId");
      if (!group || (group.status === "suspended" && !allowSuspended)) {
        return res.status(404).json({
          success: false,
          message: "School group not found.",
        });
      }

      const membership = await GroupMembership.findOne({
        groupId: group._id,
        userId: req.user?._id,
        isActive: true,
      });

      if (!membership) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to access this school group.",
        });
      }

      req.schoolGroup = group;
      req.groupMembership = membership;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

/**
 * Require access to a specific branch within an already-authorized group.
 * Owners and group admins can access all branches; branch admins need an
 * explicit branchIds grant on their membership record.
 */
export function requireGroupBranchAccess(options = {}) {
  const { branchParam = "branchId" } = options;

  return (req, res, next) => {
    const branchId = req.params[branchParam];
    const membership = req.groupMembership;

    if (!membership || !branchId) {
      return res.status(400).json({
        success: false,
        message: "Authorized group and branch context are required.",
      });
    }

    if (
      membership.role === "owner" ||
      membership.role === "group_admin" ||
      membership.branchIds.some((id) => String(id) === String(branchId))
    ) {
      req.groupBranchId = branchId;
      return next();
    }

    return res.status(403).json({
      success: false,
      message: "You are not authorized to access this branch.",
    });
  };
}
