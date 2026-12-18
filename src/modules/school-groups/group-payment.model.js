import mongoose from "mongoose";

const groupPaymentSchema = new mongoose.Schema(
  {
    groupId: { type: mongoose.Schema.Types.ObjectId, ref: "SchoolGroup", required: true, index: true },
    snapshotId: { type: mongoose.Schema.Types.ObjectId, ref: "GroupBillingSnapshot", required: true },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, default: "NGN", uppercase: true },
    reference: { type: String, required: true, unique: true, index: true },
    status: { type: String, enum: ["pending", "success", "failed"], default: "pending", index: true },
    billingCycle: { type: String, enum: ["monthly", "termly", "annually"], required: true },
    paidAt: { type: Date, default: null },
    reconciled: { type: Boolean, default: false },
    reconciledAt: { type: Date, default: null },
    gatewayResponse: { type: Object, default: {} },
    metadata: { type: Object, default: {} },
  },
  { timestamps: true }
);

groupPaymentSchema.index({ groupId: 1, status: 1, createdAt: -1 });

export const GroupPayment =
  mongoose.models.GroupPayment ||
  mongoose.model("GroupPayment", groupPaymentSchema);

export default GroupPayment;
