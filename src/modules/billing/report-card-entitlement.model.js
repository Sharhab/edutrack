import mongoose from "mongoose";

/**
 * Report-card access is scoped to one academic term. Sample usage is tracked
 * by distinct student IDs on the server, not by browser/session state.
 */
const reportCardEntitlementSchema = new mongoose.Schema(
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
    billingPeriodId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ReportBillingPeriod",
      default: null,
      index: true,
    },
    sampleLimit: {
      type: Number,
      min: 0,
      default: 1,
    },
    sampleStudentIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
    }],
    bulkGenerationUnlocked: {
      type: Boolean,
      default: false,
      index: true,
    },
    unlockedAt: {
      type: Date,
      default: null,
    },
    unlockedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

// One entitlement ledger per school/session/term.
reportCardEntitlementSchema.index(
  { schoolId: 1, sessionId: 1, termId: 1 },
  { unique: true }
);

export const ReportCardEntitlement =
  mongoose.models.ReportCardEntitlement ||
  mongoose.model("ReportCardEntitlement", reportCardEntitlementSchema);

export default ReportCardEntitlement;
