import mongoose from "mongoose";

// Append-only record of privileged manual report-card billing actions.
const reportPaymentAuditSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
  billingPeriodId: { type: mongoose.Schema.Types.ObjectId, ref: "ReportBillingPeriod", required: true, index: true },
  paymentId: { type: mongoose.Schema.Types.ObjectId, ref: "ReportPayment", required: true, index: true },
  action: { type: String, enum: ["manual_payment_confirmed"], required: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  amount: { type: Number, min: 1, required: true },
  currency: { type: String, enum: ["NGN"], default: "NGN" },
  externalReference: { type: String, trim: true, required: true },
  reason: { type: String, trim: true, required: true, maxlength: 1000 },
  occurredAt: { type: Date, required: true, default: Date.now },
}, { timestamps: true, versionKey: false });

reportPaymentAuditSchema.index({ billingPeriodId: 1, occurredAt: -1 });
reportPaymentAuditSchema.index({ externalReference: 1 }, { unique: true });

export const ReportPaymentAudit =
  mongoose.models.ReportPaymentAudit ||
  mongoose.model("ReportPaymentAudit", reportPaymentAuditSchema);

export default ReportPaymentAudit;
