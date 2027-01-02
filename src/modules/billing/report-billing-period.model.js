import mongoose from "mongoose";

/**
 * A single report-card billing period for one school, academic session and
 * term. This is deliberately separate from Subscription: report-card fees
 * must never change a school's existing platform subscription state.
 */
const reportBillingPeriodSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Session",
      required: true,
    },
    termId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Term",
      required: true,
    },
    studentCount: {
      type: Number,
      min: 0,
      required: true,
    },
    minStudents: { type: Number, min: 1, default: null },
    maxStudents: { type: Number, min: 1, default: null },
    // Total verified money received for this term across the original invoice and top-ups.
    totalPaidAmount: { type: Number, min: 0, default: 0 },
    // Highest pricing-tier student capacity already covered by verified payments.
    coveredStudentCount: { type: Number, min: 0, default: 0 },
    amount: {
      type: Number,
      min: 0,
      required: true,
    },
    currency: {
      type: String,
      enum: ["NGN"],
      default: "NGN",
      required: true,
    },
    billingCycle: {
      type: String,
      enum: ["termly"],
      default: "termly",
      required: true,
    },
    paymentTiming: {
      type: String,
      enum: ["pay_now", "end_of_term"],
      default: "pay_now",
      required: true,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ["draft", "awaiting_payment", "paid", "waived", "cancelled"],
      default: "draft",
      index: true,
    },
    invoiceNumber: {
      type: String,
      trim: true,
      default: "",
    },
    paymentReference: {
      type: String,
      trim: true,
      default: "",
    },
    paidAt: { type: Date, default: null },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    paymentMethod: {
      type: String,
      enum: ["paystack", "manual", null],
      default: null,
    },
    pricingSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

// A school can have only one authoritative report-card charge per term.
reportBillingPeriodSchema.index(
  { schoolId: 1, sessionId: 1, termId: 1 },
  { unique: true }
);
reportBillingPeriodSchema.index({ schoolId: 1, status: 1, createdAt: -1 });

export const ReportBillingPeriod =
  mongoose.models.ReportBillingPeriod ||
  mongoose.model("ReportBillingPeriod", reportBillingPeriodSchema);

export default ReportBillingPeriod;
