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
