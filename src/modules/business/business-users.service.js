import mongoose from "mongoose";
import { ApiError } from "../../utils/apiError.js";
import { User } from "../users/user.model.js";
import { BusinessUser } from "./business-user.model.js";

const ROLE_PERMISSIONS = {
  owner: ["business.view","business.update","business.manage_users","products.view","products.create","products.update","inventory.view","inventory.receive","inventory.adjust","sales.view","sales.create","sales.discount","sales.void","sales.refund","purchases.view","purchases.create","purchases.receive","expenses.view","expenses.create","expenses.approve","reports.view"],
  manager: ["business.view","products.view","products.create","products.update","inventory.view","inventory.receive","inventory.adjust","sales.view","sales.create","sales.discount","sales.void","purchases.view","purchases.create","purchases.receive","expenses.view","expenses.create","reports.view"],
  cashier: ["business.view","products.view","inventory.view","sales.view","sales.create"],
  inventory_officer: ["business.view","products.view","products.create","products.update","inventory.view","inventory.receive","inventory.adjust","purchases.view","purchases.create","purchases.receive"],
  accountant: ["business.view","sales.view","purchases.view","expenses.view","expenses.create","reports.view"],
  viewer: ["business.view","products.view","inventory.view","sales.view","purchases.view","expenses.view","reports.view"],
};

export async function addBusinessUser(payload, business, addedBy) {
  if (!mongoose.isValidObjectId(payload.userId)) throw new ApiError(400, "Invalid user ID");
  const user = await User.findOne({
    _id: payload.userId,
    schoolId: business.schoolId,
    isActive: true,
  }).select("_id firstName lastName email role").lean();
  if (!user) throw new ApiError(404, "Active user not found in this school");
  if (user.role === "super_admin") throw new ApiError(400, "Super administrators cannot be assigned as business staff");

  const membership = await BusinessUser.findOneAndUpdate(
    { schoolId: business.schoolId, businessId: business._id, userId: user._id },
    {
      $set: { role: payload.role, permissions: ROLE_PERMISSIONS[payload.role], isActive: true },
      $setOnInsert: { schoolId: business.schoolId, businessId: business._id, userId: user._id, addedBy },
    },
    { new: true, upsert: true, runValidators: true }
  );
  return { ...membership.toObject(), user };
}

export async function listBusinessUsers(business) {
  return BusinessUser.find({
    schoolId: business.schoolId,
    businessId: business._id,
    isActive: true,
  }).populate("userId", "firstName lastName email role isActive").sort({ createdAt: -1 }).lean();
}

export async function updateBusinessUser(membershipId, payload, business) {
  if (!mongoose.isValidObjectId(membershipId)) throw new ApiError(400, "Invalid membership ID");
  const update = { ...payload };
  if (payload.role) update.permissions = ROLE_PERMISSIONS[payload.role];
  const membership = await BusinessUser.findOneAndUpdate(
    { _id: membershipId, schoolId: business.schoolId, businessId: business._id },
    { $set: update },
    { new: true, runValidators: true }
  ).populate("userId", "firstName lastName email role isActive");
  if (!membership) throw new ApiError(404, "Business staff member not found");
  return membership;
}
