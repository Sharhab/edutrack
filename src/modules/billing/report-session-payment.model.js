import mongoose from "mongoose";

/** Immutable transaction ledger for an upfront report-card session invoice. */
const reportSessionPaymentSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
  sessionBillingId: { type: mongoose.Schema.Types.ObjectId, ref: "ReportSessionBilling", required: true, index: true },
  amount: { type: Number, required: true, min: 1 },
  currency: { type: String, enum: ["NGN"], default: "NGN", required: true },
  method: { type: String, enum: ["paystack", "manual"], required: true },
  reference: { type: String, required: true, unique: true, trim: true },
  status: { type: String, enum: ["pending", "processing", "success", "failed", "abandoned"], default: "processing", index: true },
  initiatedAt: { type: Date, default: Date.now },
  paidAt: { type: Date, default: null },
  failedAt: { type: Date, default: null },
  reconciled: { type: Boolean, default: false },
  gatewayResponse: { type: mongoose.Schema.Types.Mixed, default: {} },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

reportSessionPaymentSchema.index(
  { sessionBillingId: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ["pending", "processing"] } } }
);

export const ReportSessionPayment =
  mongoose.models.ReportSessionPayment ||
  mongoose.model("ReportSessionPayment", reportSessionPaymentSchema);

export default ReportSessionPayment;
