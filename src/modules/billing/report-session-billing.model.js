import mongoose from "mongoose";

/**
 * One upfront report-card billing record per school and academic session.
 * Payment transactions are stored separately in ReportSessionPayment.
 */
const reportSessionBillingSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
  sessionId: { type: mongoose.Schema.Types.ObjectId, ref: "Session", required: true, index: true },
  invoiceNumber: { type: String, required: true, unique: true, trim: true },
  studentCount: { type: Number, required: true, min: 1 },
  minStudents: { type: Number, required: true, min: 1 },
  maxStudents: { type: Number, required: true, min: 1 },
  amount: { type: Number, required: true, min: 1 },
  currency: { type: String, enum: ["NGN"], default: "NGN", required: true },
  billingCycle: { type: String, enum: ["annually"], default: "annually", required: true },
  discountPercent: { type: Number, default: 10, min: 0, max: 100 },
  status: { type: String, enum: ["draft", "awaiting_payment", "paid", "waived", "cancelled"], default: "draft", index: true },
  totalPaidAmount: { type: Number, default: 0, min: 0 },
  coveredStudentCount: { type: Number, default: 0, min: 0 },
  paymentReference: { type: String, default: null, index: true },
  paidAt: { type: Date, default: null },
  paidBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  paymentMethod: { type: String, enum: ["paystack", "manual", null], default: null },
  pricingSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
}, { timestamps: true });

reportSessionBillingSchema.index({ schoolId:  1, sessionId: 1 }, { unique: true });

export const ReportSessionBilling =
  mongoose.models.ReportSessionBilling ||
  mongoose.model("ReportSessionBilling", reportSessionBillingSchema);

export default ReportSessionBilling;
