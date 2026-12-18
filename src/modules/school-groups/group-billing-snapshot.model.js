import mongoose from "mongoose";

const branchSnapshotSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
    },
    branchName: { type: String, required: true },
    activeStudentCount: { type: Number, required: true, min: 0 },
    usedDeclaredCount: { type: Boolean, default: false },
  },
  { _id: false }
);

const groupBillingSnapshotSchema = new mongoose.Schema(
  {
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SchoolGroup",
      required: true,
      index: true,
    },
    billingCycle: {
      type: String,
      enum: ["monthly", "termly", "annually"],
      required: true,
    },
    studentCount: { type: Number, required: true, min: 0 },
    amount: { type: Number, min: 0, default: null },
    currency: { type: String, default: "NGN", uppercase: true },
    pricingSupported: { type: Boolean, required: true },
    customPricingRequired: { type: Boolean, default: false },
    branches: { type: [branchSnapshotSchema], default: [] },
    capturedAt: { type: Date, default: Date.now },
    capturedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

groupBillingSnapshotSchema.index({ groupId: 1, createdAt: -1 });

export const GroupBillingSnapshot =
  mongoose.models.GroupBillingSnapshot ||
  mongoose.model("GroupBillingSnapshot", groupBillingSnapshotSchema);

export default GroupBillingSnapshot;
