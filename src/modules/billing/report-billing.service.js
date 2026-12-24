import { randomUUID } from "node:crypto";
import { ApiError } from "../../utils/apiError.js";
import { School } from "../schools/school.model.js";
import { Session } from "../sessions/session.model.js";
import { Term } from "../terms/term.model.js";
import { Student } from "../students/student.model.js";
import { getEnrolmentPrice } from "./enrolment-pricing.js";
import { ReportBillingPeriod } from "./report-billing-period.model.js";
import { ReportCardEntitlement } from "./report-card-entitlement.model.js";

function invoiceNumber() {
  return `RC-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

async function getBillableStudentCount(schoolId, school) {
  const [records, active] = await Promise.all([
    Student.countDocuments({ schoolId }),
    Student.countDocuments({
      schoolId,
      $or: [
        { status: "active" },
        { status: { $exists: false } },
        { status: null },
      ],
    }),
  ]);
  return records > 0 ? active : Number(school.declaredStudentCount || 0);
}

/**
 * Creates or returns the single quote/invoice for a school + session + term.
 * A draft quote may refresh while unpaid; once checkout starts, its amount and
 * student-count snapshot are frozen so a pending gateway reference is stable.
 */
export async function getOrCreateReportBillingQuote(user, payload = {}) {
  const schoolId = user?.schoolId?._id || user?.schoolId;
  if (!schoolId) throw new ApiError(403, "School context is required");

  if (payload.billingCycle && String(payload.billingCycle).toLowerCase() !== "termly") {
    throw new ApiError(400, "Report-card billing is termly only");
  }

  const sessionId = String(payload.sessionId || "").trim();
  const termId = String(payload.termId || "").trim();
  if (!sessionId || !termId) {
    throw new ApiError(400, "Academic session and term are required");
  }

  const [school, session, term] = await Promise.all([
    School.findById(schoolId).select("_id name email declaredStudentCount groupId").lean(),
    Session.findOne({ _id: sessionId, schoolId }).lean(),
    Term.findOne({ _id: termId, sessionId, schoolId }).lean(),
  ]);

  if (!school) throw new ApiError(404, "School not found");
  if (!session) throw new ApiError(404, "Academic session not found for this school");
  if (!term) throw new ApiError(404, "Term not found in the selected session");
  if (school.groupId) {
    throw new ApiError(409, "Group-managed schools must use their existing group billing arrangement");
  }

  let period = await ReportBillingPeriod.findOne({ schoolId, sessionId, termId });
  if (period && ["paid", "waived"].includes(period.status)) {
    return period;
  }

  if (!period || period.status === "draft") {
    const studentCount = await getBillableStudentCount(schoolId, school);
    const quote = getEnrolmentPrice(studentCount, "termly");
    if (!quote.supported) {
      throw new ApiError(400, quote.customPricingRequired
        ? "Schools with more than 2,000 students require custom report-card pricing. Please contact EduTrack."
        : quote.reason || "A valid student count is required.");
    }

    const values = {
      studentCount,
      minStudents: quote.minStudents,
      maxStudents: quote.maxStudents,
      amount: quote.amount,
      currency: "NGN",
      billingCycle: "termly",
      status: "draft",
      invoiceNumber: period?.invoiceNumber || invoiceNumber(),
      pricingSnapshot: {
        studentCount,
        minStudents: quote.minStudents,
        maxStudents: quote.maxStudents,
        amount: quote.amount,
        currency: "NGN",
        billingCycle: "termly",
        quotedAt: new Date(),
      },
    };

    try {
      if (period) {
        Object.assign(period, values);
        await period.save();
      } else {
        period = await ReportBillingPeriod.create({
          schoolId,
          sessionId,
          termId,
          ...values,
          createdBy: user?._id || null,
        });
      }
    } catch (error) {
      // A concurrent request may have created the unique term record.
      if (error?.code !== 11000) throw error;
      period = await ReportBillingPeriod.findOne({ schoolId, sessionId, termId });
      if (!period) throw error;
    }
  }

  await ReportCardEntitlement.updateOne(
    { schoolId, sessionId, termId },
    { $setOnInsert: { schoolId, sessionId, termId, billingPeriodId: period._id, sampleLimit: 3 } },
    { upsert: true }
  );

  return period;
}

/**
 * Transition the invoice into awaiting_payment before contacting Paystack.
 * This freezes the quoted price for retries and later reconciliation.
 */
export async function markReportBillingCheckoutStarted(periodId, schoolId, reference) {
  const period = await ReportBillingPeriod.findOne({ _id: periodId, schoolId });
  if (!period) throw new ApiError(404, "Report-card invoice not found");
  if (["paid", "waived"].includes(period.status)) {
    throw new ApiError(409, "This term's report-card access is already settled");
  }
  if (period.status === "cancelled") {
    throw new ApiError(409, "This report-card invoice was cancelled. Contact support.");
  }
  period.status = "awaiting_payment";
  period.paymentReference = String(reference || "");
  await period.save();
  return period;
}
