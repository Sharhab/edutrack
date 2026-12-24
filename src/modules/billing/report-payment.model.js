import mongoose from "mongoose";

/**
 * Dedicated ledger for term report-card billing. This must never be mixed
 * with platform subscriptions or parent/student school-fee payments.
 */
const reportPaymentSchema = new mongoose.Schema(
  {
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
    billingPeriodId: { type: mongoose.Schema.Types.ObjectId, ref: "ReportBillingPeriod", required: true, index: true },
    amount: { type: Number, min: 1, required: true },
    currency: { type: String, enum: ["NGN"], default: "NGN", required: true },
    method: { type: String, enum: ["paystack", "manual"], default: "paystack", required: true },
    reference: { type: String, trim: true, required: true, unique: true },
    status: { type: String, enum: ["pending", "processing", "success", "failed", "abandoned"], default: "pending", index: true },
    initiatedAt: { type: Date, default: Date.now },
    paidAt: { type: Date, default: null },
    failedAt: { type: Date, default: null },
    reconciled: { type: Boolean, default: false, index: true },
    gatewayResponse: { type: mongoose.Schema.Types.Mixed, default: {} },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

reportPaymentSchema.index({ schoolId: 1, billingPeriodId: 1, createdAt: -1 });
// Prevent concurrent browser retries from creating two live checkouts for
// the same school/term. Completed/failed attempts remain in the audit ledger.
reportPaymentSchema.index(
  { billingPeriodId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ["pending", "processing"] } },
  }
);

export const ReportPayment =
  mongoose.models.ReportPayment ||
  mongoose.model("ReportPayment", reportPaymentSchema);

export default ReportPayment;
