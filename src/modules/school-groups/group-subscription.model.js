import mongoose from "mongoose";

const groupSubscriptionSchema = new mongoose.Schema(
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
    status: {
      type: String,
      enum: ["pending", "active", "past_due", "expired", "cancelled", "custom_pricing"],
      default: "pending",
      index: true,
    },
    amount: { type: Number, min: 0, default: null },
    currency: { type: String, default: "NGN", uppercase: true },
    studentCount: { type: Number, min: 0, default: 0 },
    startsAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    paystackCustomerCode: { type: String, default: "" },
    paystackSubscriptionCode: { type: String, default: "" },
    currentSnapshotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GroupBillingSnapshot",
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

// A group has one authoritative subscription record; renewals update this record.
groupSubscriptionSchema.index({ groupId: 1 }, { unique: true });
groupSubscriptionSchema.index({ groupId: 1, status: 1, expiresAt: -1 });

export const GroupSubscription =
  mongoose.models.GroupSubscription ||
  mongoose.model("GroupSubscription", groupSubscriptionSchema);

export default GroupSubscription;
