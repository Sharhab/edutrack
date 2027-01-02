import { generateToken } from "../../utils/generateToken.js";
import { School } from "../schools/school.model.js";

/**
 * Issue a short-lived token scoped to one branch. The token is only useful
 * while the user's active group membership continues to authorize that branch.
 */
export async function switchGroupBranchContext(req, res, next) {
  try {
    if (!req.schoolGroup || req.schoolGroup.status === "suspended") {
      return res.status(403).json({
        success: false,
        message: "This school group is unavailable for branch switching.",
      });
    }

    const branch = await School.findOne({
      _id: req.groupBranchId,
      groupId: req.schoolGroup._id,
      isActive: true,
    }).select("_id name slug groupId");

    if (!branch) {
      return res.status(404).json({
        success: false,
        message: "Active branch not found in this school group.",
      });
    }

    // The token's top-level schoolId is consumed by the frontend session and
    // tenant routing. It must identify the selected branch, not the user's
    // home school; the signed groupContext still authorizes the branch.
    const token = generateToken({
      _id: req.user._id,
      role: req.user.role,
      schoolId: branch._id,
      studentId: req.user.studentId,
    }, null, {
      groupId: String(req.schoolGroup._id),
      branchId: String(branch._id),
      homeSchoolId: req.authHomeSchoolId || null,
    });

    return res.json({
      success: true,
      message: "Branch context activated.",
      token,
      context: {
        groupId: String(req.schoolGroup._id),
        branchId: String(branch._id),
        branchName: branch.name,
        branchSlug: branch.slug,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/** Return to the user's original school without changing their DB profile. */
export function returnToHomeSchoolContext(req, res) {
  const homeSchoolId = req.authHomeSchoolId;
  if (!homeSchoolId) {
    return res.status(403).json({
      success: false,
      message: "Your original school context is unavailable. Please sign in again.",
    });
  }

  const token = generateToken({
    _id: req.user._id,
    role: req.user.role,
    schoolId: homeSchoolId,
    studentId: req.user.studentId,
  });

  return res.json({
    success: true,
    message: "Returned to your original school.",
    token,
    context: { schoolId: String(homeSchoolId), groupId: null, branchId: null },
  });
}
