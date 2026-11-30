import mongoose from "mongoose";
import { Business } from "./business.model.js";
import { ApiError } from "../../utils/apiError.js";

export async function requireBusiness(req, res, next) {
  try {
    const { businessId } = req.params;
    if (!mongoose.isValidObjectId(businessId)) {
      throw new ApiError(400, "Invalid business ID");
    }
    const business = await Business.findOne({
      _id: businessId,
      schoolId: req.tenant.schoolId,
      status: "active",
    }).lean();
    if (!business) throw new ApiError(404, "Business not found");
    req.business = business;
    next();
  } catch (error) {
    next(error);
  }
}

import { BusinessUser } from "./business-user.model.js";

export function requireBusinessPermission(permission) {
  return async (req, res, next) => {
    try {
      // School administrators retain full access for business setup and oversight.
      if (req.user?.role === "school_admin") {
        req.businessPermissions = ["*"];
        return next();
      }
      const membership = await BusinessUser.findOne({
        schoolId: req.tenant.schoolId,
        businessId: req.business._id,
        userId: req.user._id,
        isActive: true,
      }).lean();
      if (!membership) throw new ApiError(403, "You are not assigned to this business");
      if (!membership.permissions.includes(permission)) {
        throw new ApiError(403, "You do not have permission to perform this action");
      }
      req.businessMembership = membership;
      req.businessPermissions = membership.permissions;
      next();
    } catch (error) {
      next(error);
    }
  };
}
