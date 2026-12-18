import { School } from "../schools/school.model.js";
import { GroupMembership } from "./group-membership.model.js";

export async function listMySchoolGroups(req, res, next) {
  try {
    const memberships = await GroupMembership.find({
      userId: req.user._id,
      isActive: true,
    })
      .populate({
        path: "groupId",
        select: "name slug sharedBranding status",
      })
      .select("groupId role branchIds");

    const groups = memberships
      .filter((membership) => membership.groupId)
      .map((membership) => ({
        group: membership.groupId,
        role: membership.role,
        branchIds: membership.branchIds,
      }));

    return res.json({ success: true, data: groups });
  } catch (error) {
    return next(error);
  }
}

export async function getSchoolGroup(req, res) {
  const { _id, name, slug, sharedBranding, status } = req.schoolGroup;
  return res.json({
    success: true,
    data: {
      id: _id,
      name,
      slug,
      sharedBranding,
      status,
      role: req.groupMembership.role,
    },
  });
}

export async function listGroupBranches(req, res, next) {
  try {
    const filter = { groupId: req.schoolGroup._id };
    if (req.groupMembership.role === "branch_admin") {
      filter._id = { $in: req.groupMembership.branchIds };
    }

    const branches = await School.find(filter)
      .select("_id name slug email phone address principalName currentSession currentTerm isActive")
      .sort({ name: 1 })
      .lean();

    return res.json({ success: true, data: branches });
  } catch (error) {
    return next(error);
  }
}

export async function getGroupBranch(req, res, next) {
  try {
    const branch = await School.findOne({
      _id: req.groupBranchId,
      groupId: req.schoolGroup._id,
    })
      .select("_id name slug email phone address principalName currentSession currentTerm isActive")
      .lean();

    if (!branch) {
      return res.status(404).json({
        success: false,
        message: "Branch not found in this school group.",
      });
    }

    return res.json({ success: true, data: branch });
  } catch (error) {
    return next(error);
  }
}
