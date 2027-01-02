import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../utils/apiError.js";
import { School } from "../schools/school.model.js";
import { Session } from "../sessions/session.model.js";
import { Term } from "../terms/term.model.js";
import { Student } from "../students/student.model.js";
import { getEnrolmentPrice } from "./enrolment-pricing.js";
import { ReportBillingPeriod } from "./report-billing-period.model.js";
import { ReportCardEntitlement } from "./report-card-entitlement.model.js";
import { ReportPayment } from "./report-payment.model.js";
import { ReportPaymentAudit } from "./report-payment-audit.model.js";
import { initializePaystackPayment } from "./paystack.service.js";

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
  // A dashboard status refresh must not silently change a school's existing
  // Pay at End of Term choice while its invoice is still a draft.
  const paymentTiming = String(payload.paymentTiming || period?.paymentTiming || "pay_now").toLowerCase();
  if (!["pay_now", "end_of_term"].includes(paymentTiming)) {
    throw new ApiError(400, "Choose Pay Now or Pay at End of Term");
  }
  if (paymentTiming === "end_of_term" && !term.endDate) {
    throw new ApiError(409, "Set this term's closing date before choosing Pay at End of Term");
  }
  const currentStudentCount = await getBillableStudentCount(schoolId, school);
  const currentQuote = getEnrolmentPrice(currentStudentCount, "termly");
  if (!currentQuote.supported) {
    throw new ApiError(400, currentQuote.customPricingRequired
      ? "Schools with more than 2,000 students require custom report-card pricing. Please contact EduTrack."
      : currentQuote.reason || "A valid student count is required.");
  }

  // Paid periods are re-evaluated against the current active roster. Only the
  // difference between the new tier and verified money already received is due.
  if (period && ["paid", "waived"].includes(period.status)) {
    if (period.status === "waived") return period;
    const paidSoFar = Number(period.totalPaidAmount || 0) ||
      (Number(period.pricingSnapshot?.amount || period.amount || 0));
    if (currentQuote.amount <= paidSoFar) {
      period.coveredStudentCount = Math.max(Number(period.coveredStudentCount || 0), Number(currentQuote.maxStudents || currentStudentCount));
      await period.save();
      return period;
    }
    const topUpAmount = currentQuote.amount - paidSoFar;
    period.totalPaidAmount = paidSoFar;
    period.coveredStudentCount = Number(period.coveredStudentCount || period.maxStudents || 0);
    period.studentCount = currentStudentCount;
    period.minStudents = currentQuote.minStudents;
    period.maxStudents = currentQuote.maxStudents;
    period.amount = topUpAmount;
    period.status = "draft";
    period.metadata = {
      ...(period.metadata || {}),
      isEnrolmentTopUp: true,
      previousPaidAmount: paidSoFar,
      targetTotalAmount: currentQuote.amount,
      targetStudentCount: currentStudentCount,
      targetCoveredStudentCount: currentQuote.maxStudents,
    };
    period.invoiceNumber = invoiceNumber();
    period.pricingSnapshot = {
      studentCount: currentStudentCount,
      minStudents: currentQuote.minStudents,
      maxStudents: currentQuote.maxStudents,
      amount: topUpAmount,
      targetTotalAmount: currentQuote.amount,
      previousPaidAmount: paidSoFar,
      currency: "NGN",
      billingCycle: "termly",
      paymentTiming: period.paymentTiming,
      quotedAt: new Date(),
    };
    await period.save();
    return period;
  }

  if (!period || (period.status === "draft" && !period.metadata?.isEnrolmentTopUp)) {
    const studentCount = currentStudentCount;
    const quote = currentQuote;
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
      paymentTiming,
      dueDate: paymentTiming === "end_of_term" ? new Date(term.endDate) : null,
      invoiceNumber: period?.invoiceNumber || invoiceNumber(),
      pricingSnapshot: {
        studentCount,
        minStudents: quote.minStudents,
        maxStudents: quote.maxStudents,
        amount: quote.amount,
        currency: "NGN",
        billingCycle: "termly",
        paymentTiming,
        dueDate: paymentTiming === "end_of_term" ? new Date(term.endDate) : null,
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
    { $setOnInsert: { schoolId, sessionId, termId, billingPeriodId: period._id, sampleLimit: 1 } },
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


/**
 * Initialize a Paystack checkout against the saved term quote only.
 * The invoice amount is never accepted from the client.
 */
export async function initializeReportBillingPayment(user, payload = {}) {
  const schoolId = user?.schoolId?._id || user?.schoolId;
  const periodId = String(payload.billingPeriodId || "").trim();
  if (!schoolId || !periodId) throw new ApiError(400, "School and report-card invoice are required");

  const period = await ReportBillingPeriod.findOne({ _id: periodId, schoolId });
  if (!period) throw new ApiError(404, "Report-card invoice not found for this school");
  if (["paid", "waived"].includes(period.status)) {
    throw new ApiError(409, "This term's report-card access is already settled");
  }
  if (period.status === "cancelled") throw new ApiError(409, "This invoice was cancelled");

  const pending = await ReportPayment.findOne({
    schoolId,
    billingPeriodId: period._id,
    status: { $in: ["pending", "processing"] },
  }).sort({ createdAt: -1 });

  if (pending?.gatewayResponse?.authorizationUrl && pending.status === "pending") {
    return {
      authorizationUrl: pending.gatewayResponse.authorizationUrl,
      reference: pending.reference,
      paymentId: pending._id,
      billingPeriodId: period._id,
      amount: pending.amount,
      currency: "NGN",
      reused: true,
    };
  }
  if (pending) {
    throw new ApiError(409, "A previous report-card payment is still being confirmed. Verify it before starting another checkout.");
  }

  const school = await School.findById(schoolId).select("email name").lean();
  if (!school?.email) throw new ApiError(400, "The school's registered email is required for payment");

  const reference = `EDURC-${randomUUID()}`;
  let paymentRecord;
  try {
    paymentRecord = await ReportPayment.create({
      schoolId,
      billingPeriodId: period._id,
      amount: period.amount,
      currency: "NGN",
      method: "paystack",
      reference,
      status: "processing",
      metadata: {
        purpose: "edutrack_report_card_term",
        schoolId: String(schoolId),
        billingPeriodId: String(period._id),
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, "Another report-card checkout is already being created for this term. Verify its payment status before retrying.");
    }
    throw error;
  }

  try {
    // Persist the reference before contacting Paystack. If the network times
    // out after Paystack accepts the request, its webhook can still reconcile
    // against this exact invoice/reference pair.
    await markReportBillingCheckoutStarted(period._id, schoolId, reference);
    const checkout = await initializePaystackPayment({
      email: school.email,
      amount: period.amount,
      reference,
      callbackUrl: payload.callbackUrl,
      metadata: {
        purpose: "edutrack_report_card_term",
        schoolId: String(schoolId),
        billingPeriodId: String(period._id),
        paymentId: String(paymentRecord._id),
        sessionId: String(period.sessionId),
        termId: String(period.termId),
      },
    });

    if (!checkout?.authorizationUrl || checkout.reference !== reference) {
      throw new ApiError(502, "Paystack checkout response could not be confirmed");
    }

    paymentRecord.status = "pending";
    paymentRecord.gatewayResponse = {
      stage: "initialization",
      status: "initialized",
      reference,
      accessCode: checkout.accessCode || null,
      authorizationUrl: checkout.authorizationUrl,
    };
    await paymentRecord.save();

    return {
      authorizationUrl: checkout.authorizationUrl,
      reference,
      paymentId: paymentRecord._id,
      billingPeriodId: period._id,
      amount: period.amount,
      currency: "NGN",
    };
  } catch (error) {
    // Keep uncertain network outcomes open for reconciliation; never create
    // a second reference merely because the client did not receive a URL.
    paymentRecord.status = error instanceof ApiError && error.statusCode >= 400 && error.statusCode < 500 && error.statusCode !== 408 && error.statusCode !== 429
      ? "failed"
      : "processing";
    paymentRecord.failedAt = paymentRecord.status === "failed" ? new Date() : null;
    paymentRecord.gatewayResponse = {
      stage: "initialization",
      status: paymentRecord.status === "failed" ? "failed" : "requires_reconciliation",
      reference,
      message: String(error?.message || "Paystack initialization failed").slice(0, 1000),
    };
    await paymentRecord.save();
    throw error;
  }
}


/**
 * Super Admin records a verified offline/manual receipt against the saved
 * invoice amount. Invoice settlement, entitlement unlock and audit record
 * are committed together; this never changes subscription or school-fee data.
 */
export async function confirmManualReportCardPayment(user, payload = {}) {
  if (user?.role !== "super_admin") {
    throw new ApiError(403, "Super Admin access is required");
  }

  const billingPeriodId = String(payload.billingPeriodId || "").trim();
  const externalReference = String(payload.externalReference || "").trim();
  const reason = String(payload.reason || "").trim();
  const amount = Number(payload.amount);

  if (!mongoose.isValidObjectId(billingPeriodId)) {
    throw new ApiError(400, "A valid report-card invoice ID is required");
  }
  if (!externalReference || externalReference.length > 160) {
    throw new ApiError(400, "A valid bank, transfer or receipt reference is required");
  }
  if (!reason || reason.length < 5 || reason.length > 1000) {
    throw new ApiError(400, "Enter a clear confirmation reason (5–1,000 characters)");
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ApiError(400, "A valid received amount is required");
  }

  const session = await mongoose.startSession();
  let response;
  try {
    await session.withTransaction(async () => {
      const period = await ReportBillingPeriod.findById(billingPeriodId).session(session);
      if (!period) throw new ApiError(404, "Report-card invoice not found");
      if (["paid", "waived"].includes(period.status)) {
        throw new ApiError(409, "This term's report-card invoice is already settled");
      }
      if (period.status === "cancelled") {
        throw new ApiError(409, "A cancelled invoice cannot be manually settled");
      }
      const activeGatewayPayment = await ReportPayment.findOne({
        billingPeriodId: period._id,
        method: "paystack",
        status: { $in: ["pending", "processing"] },
      }).session(session);
      if (activeGatewayPayment) {
        throw new ApiError(
          409,
          "A Paystack checkout is still pending or being reconciled. Verify that transaction before recording an offline payment."
        );
      }
      if (String(period.currency || "NGN") !== "NGN" || amount !== Number(period.amount)) {
        throw new ApiError(409, "The received amount must exactly match the saved NGN invoice amount");
      }

      const paymentReference = `MANUAL-${String(period._id)}-${randomUUID()}`;
      const [payment] = await ReportPayment.create([{
        schoolId: period.schoolId,
        billingPeriodId: period._id,
        amount: period.amount,
        currency: "NGN",
        method: "manual",
        reference: paymentReference,
        status: "success",
        initiatedAt: new Date(),
        paidAt: new Date(),
        reconciled: true,
        gatewayResponse: {
          stage: "manual_confirmation",
          status: "confirmed_by_super_admin",
          externalReference,
        },
        metadata: {
          purpose: "edutrack_report_card_term",
          confirmationReason: reason,
          confirmedBy: String(user._id),
        },
      }], { session });

      period.totalPaidAmount = Number(period.totalPaidAmount || 0) + Number(period.amount);
      period.coveredStudentCount = Number(
        period.metadata?.targetCoveredStudentCount ||
        period.maxStudents ||
        period.studentCount ||
        0
      );
      period.metadata = { ...(period.metadata || {}), isEnrolmentTopUp: false };
      period.status = "paid";
      period.paidAt = new Date();
      period.paidBy = user._id;
      period.paymentMethod = "manual";
      period.paymentReference = paymentReference;
      await period.save({ session });

      const entitlement = await ReportCardEntitlement.findOneAndUpdate(
        {
          schoolId: period.schoolId,
          sessionId: period.sessionId,
          termId: period.termId,
        },
        {
          $set: {
            billingPeriodId: period._id,
            bulkGenerationUnlocked: true,
            unlockedAt: new Date(),
            unlockedBy: user._id,
          },
          $setOnInsert: { sampleLimit: 3, sampleStudentIds: [] },
        },
        { new: true, upsert: true, session }
      );

      await ReportPaymentAudit.create([{
        schoolId: period.schoolId,
        billingPeriodId: period._id,
        paymentId: payment._id,
        action: "manual_payment_confirmed",
        actorId: user._id,
        amount: period.amount,
        currency: "NGN",
        externalReference,
        reason,
        occurredAt: new Date(),
      }], { session });

      response = {
        paymentId: payment._id,
        billingPeriodId: period._id,
        schoolId: period.schoolId,
        sessionId: period.sessionId,
        termId: period.termId,
        amount: period.amount,
        currency: "NGN",
        status: period.status,
        unlocked: Boolean(entitlement?.bulkGenerationUnlocked),
        paymentReference,
      };
    });
  } finally {
    await session.endSession();
  }

  return response;
}
