import mongoose from "mongoose";

const BUSINESS_ROLES = ["owner", "manager", "cashier", "inventory_officer", "accountant", "viewer"];

const businessUserSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  role: { type: String, enum: BUSINESS_ROLES, required: true, default: "viewer" },
  permissions: { type: [String], default: [] },
  isActive: { type: Boolean, default: true },
  addedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

businessUserSchema.index({ businessId: 1, userId: 1 }, { unique: true });
businessUserSchema.index({ schoolId: 1, businessId: 1, isActive: 1 });

export { BUSINESS_ROLES };
export const BusinessUser = mongoose.model("BusinessUser", businessUserSchema);
