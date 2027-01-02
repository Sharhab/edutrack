import { randomUUID } from "node:crypto";
import { ApiError } from "../../utils/apiError.js";
import { School } from "../schools/school.model.js";
import { Session } from "../sessions/session.model.js";
import { Term } from "../terms/term.model.js";
import { Student } from "../students/student.model.js";
import { getEnrolmentPrice } from "./enrolment-pricing.js";
import { ReportSessionBilling } from "./report-session-billing.model.js";
import { ReportSessionPayment } from "./report-session-payment.model.js";
import { ReportPaymentAudit } from "./report-payment-audit.model.js";
import { initializePaystackPayment } from "./paystack.service.js";

function makeInvoiceNumber() {
  return `RCS-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

async function getStudentCount(schoolId, school) {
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

async function getSessionTerms(schoolId, sessionId) {
  let terms = await Term.find({ schoolId, sessionId }).sort({ order: 1, startDate: 1 }).lean();
  if (terms.length > 3) {
    throw new ApiError(409, "This academic session has more than three terms. Please review its term setup before billing.");
  }

  // Make the standard three-term structure available automatically. Dates remain
  // optional here: missing calendar dates must never block a school from paying.
  const standardTerms = [
    { name: "First Term", order: 1 },
    { name: "Second Term", order: 2 },
    { name: "Third Term", order: 3 },
  ];
  const existingOrders = new Set(terms.map((term) => Number(term.order)));
  for (const standardTerm of standardTerms) {
    if (existingOrders.has(standardTerm.order)) continue;
    const sameName = terms.find(
      (term) => String(term.name || "").trim().toLowerCase() === standardTerm.name.toLowerCase()
    );
    if (sameName) continue;
    await Term.findOneAndUpdate(
      { schoolId, sessionId, name: standardTerm.name },
      { $setOnInsert: { schoolId, sessionId, ...standardTerm, startDate: null, endDate: null, isCurrent: false } },
      { upsert: true, new: true }
    );
  }

  terms = await Term.find({ schoolId, sessionId }).sort({ order: 1, startDate: 1 }).lean();
  if (terms.length !== 3) {
    throw new ApiError(409, "EduTrack could not prepare the three standard terms for this session. Please contact support.");
  }
  return terms;
}

function serializeQuote(invoice, extra = {}) {
  return {
    sessionBillingId: invoice._id,
    invoiceNumber: invoice.invoiceNumber,
    schoolId: invoice.schoolId,
    sessionId: invoice.sessionId,
    studentCount: invoice.studentCount,
    minStudents: invoice.minStudents,
    maxStudents: invoice.maxStudents,
    amount: invoice.amount,
    currency: invoice.currency,
    billingCycle: "annually",
    discountPercent: 10,
    status: invoice.status,
    totalPaidAmount: invoice.totalPaidAmount,
    coveredStudentCount: invoice.coveredStudentCount,
    ...extra,
  };
}

/**
 * Quote a single upfront payment covering all three terms.
 * If already paid, only the increase in tier for terms that have not ended
 * is charged, with the annual 10% discount applied to that difference.
 */
export async function getOrCreateReportSessionBillingQuote(user, payload = {}) {
  const schoolId = user?.schoolId?._id || user?.schoolId;
  const sessionId = String(payload.sessionId || "").trim();
  if (!schoolId || !sessionId) throw new ApiError(400, "School and academic session are required.");

  const [school, academicSession] = await Promise.all([
    School.findById(schoolId).select("_id name email declaredStudentCount groupId").lean(),
    Session.findOne({ _id: sessionId, schoolId }).lean(),
  ]);
  if (!school) throw new ApiError(404, "School not found.");
  if (!academicSession) throw new ApiError(404, "Academic session not found for this school.");
  if (school.groupId) throw new ApiError(409, "Group-managed schools must use their existing group billing arrangement.");

  const terms = await getSessionTerms(schoolId, sessionId);
  const studentCount = await getStudentCount(schoolId, school);
  const annualQuote = getEnrolmentPrice(studentCount, "annually");
  if (!annualQuote.supported) {
    throw new ApiError(400, annualQuote.customPricingRequired
      ? "Schools with more than 2,000 students require custom report-card pricing. Please contact EduTrack."
      : annualQuote.reason || "A valid student count is required.");
  }

  let invoice = await ReportSessionBilling.findOne({ schoolId, sessionId });
  if (invoice?.status === "draft" && invoice.metadata?.pendingTopUp) {
    const pendingTopUp = invoice.metadata.pendingTopUp;
    if (Number(pendingTopUp.studentCount) === studentCount) {
      return serializeQuote(invoice, {
        topUpRequired: true,
        isEnrolmentTopUp: true,
        remainingTerms: Number(pendingTopUp.remainingTerms || 0),
        previousPaidAmount: Number(invoice.totalPaidAmount || 0),
        targetCoveredStudentCount: Number(pendingTopUp.targetCoveredStudentCount || invoice.maxStudents),
      });
    }
  }
  if (invoice && ["paid", "waived"].includes(invoice.status)) {
    if (invoice.status === "waived") return serializeQuote(invoice, { alreadyCovered: true });

    const paidCapacity = Number(invoice.coveredStudentCount || invoice.maxStudents || 0);
    if (studentCount <= paidCapacity) {
      return serializeQuote(invoice, { alreadyCovered: true, topUpRequired: false });
    }

    const now = new Date();
    const remainingTerms = terms.filter((term) => !term.endDate || Number.isNaN(new Date(term.endDate).getTime()) || new Date(term.endDate) >= now);
    if (!remainingTerms.length) {
      return serializeQuote(invoice, { alreadyCovered: true, topUpRequired: false, message: "All three terms have ended; no session top-up is due." });
    }

    const oldTermPrice = Number(invoice.pricingSnapshot?.termlyBaseAmount || 0);
    const newTermPrice = Number(annualQuote.termlyBaseAmount || 0);
    const termDifference = Math.max(0, newTermPrice - oldTermPrice);
    const topUpAmount = Math.round(termDifference * remainingTerms.length * 0.9);
    if (!topUpAmount) return serializeQuote(invoice, { alreadyCovered: true, topUpRequired: false });

    const existingTopUp = invoice.metadata?.pendingTopUp;
    if (invoice.status === "awaiting_payment" && existingTopUp?.studentCount === studentCount) {
      return serializeQuote(invoice, {
        amount: Number(existingTopUp.amount),
        topUpRequired: true,
        isEnrolmentTopUp: true,
        remainingTerms: remainingTerms.length,
        previousPaidAmount: Number(invoice.totalPaidAmount || 0),
        targetCoveredStudentCount: annualQuote.maxStudents,
      });
    }

    invoice.status = "draft";
    invoice.amount = topUpAmount;
    invoice.studentCount = studentCount;
    invoice.minStudents = annualQuote.minStudents;
    invoice.maxStudents = annualQuote.maxStudents;
    invoice.invoiceNumber = makeInvoiceNumber();
    invoice.metadata = {
      ...(invoice.metadata || {}),
      pendingTopUp: {
        amount: topUpAmount,
        studentCount,
        remainingTerms: remainingTerms.length,
        previousCoveredStudentCount: paidCapacity,
        targetCoveredStudentCount: annualQuote.maxStudents,
        oldTermPrice,
        newTermPrice,
      },
    };
    invoice.pricingSnapshot = {
      ...(invoice.pricingSnapshot || {}),
      studentCount,
      minStudents: annualQuote.minStudents,
      maxStudents: annualQuote.maxStudents,
      termlyBaseAmount: newTermPrice,
      amount: topUpAmount,
      billingCycle: "annually",
      discountPercent: 10,
      remainingTerms: remainingTerms.length,
      quotedAt: new Date(),
    };
    await invoice.save();
    return serializeQuote(invoice, {
      topUpRequired: true,
      isEnrolmentTopUp: true,
      remainingTerms: remainingTerms.length,
      previousPaidAmount: Number(invoice.totalPaidAmount || 0),
      targetCoveredStudentCount: annualQuote.maxStudents,
    });
  }

  if (invoice?.status === "awaiting_payment") {
    return serializeQuote(invoice);
  }

  const values = {
    studentCount,
    minStudents: annualQuote.minStudents,
    maxStudents: annualQuote.maxStudents,
    amount: annualQuote.amount,
    currency: "NGN",
    billingCycle: "annually",
    discountPercent: 10,
    status: "draft",
    pricingSnapshot: {
      studentCount,
      minStudents: annualQuote.minStudents,
      maxStudents: annualQuote.maxStudents,
      termlyBaseAmount: annualQuote.termlyBaseAmount,
      amount: annualQuote.amount,
      currency: "NGN",
      billingCycle: "annually",
      discountPercent: 10,
      quotedAt: new Date(),
    },
    metadata: { ...(invoice?.metadata || {}), pendingTopUp: null },
  };

  if (invoice) {
    Object.assign(invoice, values);
    await invoice.save();
  } else {
    invoice = await ReportSessionBilling.create({
      schoolId,
      sessionId,
      invoiceNumber: makeInvoiceNumber(),
      createdBy: user?._id || null,
      ...values,
    });
  }
  return serializeQuote(invoice, { termsCovered: 3, normalTermlyAmount: annualQuote.termlyBaseAmount });
}

export async function initializeReportSessionBillingPayment(user, payload = {}) {
  const schoolId = user?.schoolId?._id || user?.schoolId;
  const sessionBillingId = String(payload.sessionBillingId || "").trim();
  if (!schoolId || !sessionBillingId) throw new ApiError(400, "School and session invoice are required.");

  const invoice = await ReportSessionBilling.findOne({ _id: sessionBillingId, schoolId });
  if (!invoice) throw new ApiError(404, "Session invoice not found for this school.");
  if (["paid", "waived"].includes(invoice.status)) throw new ApiError(409, "This academic session is already settled.");
  if (invoice.status === "cancelled") throw new ApiError(409, "This session invoice was cancelled.");

  const pending = await ReportSessionPayment.findOne({
    sessionBillingId: invoice._id,
    status: { $in: ["pending", "processing"] },
  }).sort({ createdAt: -1 });
  if (pending?.gatewayResponse?.authorizationUrl && pending.status === "pending") {
    return {
      authorizationUrl: pending.gatewayResponse.authorizationUrl,
      reference: pending.reference,
      paymentId: pending._id,
      sessionBillingId: invoice._id,
      amount: pending.amount,
      currency: "NGN",
      reused: true,
    };
  }
  if (pending) throw new ApiError(409, "A previous session payment is still being confirmed. Verify it before starting another checkout.");

  const school = await School.findById(schoolId).select("email").lean();
  if (!school?.email) throw new ApiError(400, "The school's registered email is required for payment.");

  const reference = `EDURCS-${randomUUID()}`;
  const payment = await ReportSessionPayment.create({
    schoolId,
    sessionBillingId: invoice._id,
    amount: invoice.amount,
    currency: "NGN",
    method: "paystack",
    reference,
    status: "processing",
    metadata: { purpose: "edutrack_report_card_session", schoolId: String(schoolId), sessionBillingId: String(invoice._id) },
  });

  try {
    invoice.status = "awaiting_payment";
    invoice.paymentReference = reference;
    await invoice.save();
    const checkout = await initializePaystackPayment({
      email: school.email,
      amount: invoice.amount,
      reference,
      callbackUrl: payload.callbackUrl,
      metadata: {
        purpose: "edutrack_report_card_session",
        schoolId: String(schoolId),
        sessionBillingId: String(invoice._id),
        paymentId: String(payment._id),
        sessionId: String(invoice.sessionId),
      },
    });
    if (!checkout?.authorizationUrl || checkout.reference !== reference) {
      throw new ApiError(502, "Paystack checkout response could not be confirmed.");
    }
    payment.status = "pending";
    payment.gatewayResponse = {
      stage: "initialization",
      status: "initialized",
      reference,
      accessCode: checkout.accessCode || null,
      authorizationUrl: checkout.authorizationUrl,
    };
    await payment.save();
    return {
      authorizationUrl: checkout.authorizationUrl,
      reference,
      paymentId: payment._id,
      sessionBillingId: invoice._id,
      amount: invoice.amount,
      currency: "NGN",
    };
  } catch (error) {
    payment.status = error instanceof ApiError && error.statusCode >= 400 && error.statusCode < 500 && error.statusCode !== 408 && error.statusCode !== 429
      ? "failed"
      : "processing";
    payment.failedAt = payment.status === "failed" ? new Date() : null;
    payment.gatewayResponse = {
      stage: "initialization",
      status: payment.status === "failed" ? "failed" : "requires_reconciliation",
      reference,
      message: String(error?.message || "Paystack initialization failed").slice(0, 1000),
    };
    await payment.save();
    throw error;
  }
}


/** Super Admin-only offline settlement for a full-session invoice or enrolment top-up. */
export async function confirmManualReportSessionPayment(user, payload = {}) {
  if (user?.role !== "super_admin") throw new ApiError(403, "Super Admin access is required");
  const sessionBillingId = String(payload.sessionBillingId || "").trim();
  const externalReference = String(payload.externalReference || "").trim();
  const reason = String(payload.reason || "").trim();
  const amount = Number(payload.amount);
  if (!mongoose.isValidObjectId(sessionBillingId)) throw new ApiError(400, "A valid full-session invoice ID is required");
  if (!externalReference || externalReference.length > 160) throw new ApiError(400, "A valid bank, transfer or receipt reference is required");
  if (!reason || reason.length < 5 || reason.length > 1000) throw new ApiError(400, "Enter a clear confirmation reason (5–1,000 characters)");
  if (!Number.isFinite(amount) || amount <= 0) throw new ApiError(400, "A valid received amount is required");
  const dbSession = await mongoose.startSession();
  let response;
  try {
    await dbSession.withTransaction(async () => {
      const invoice = await ReportSessionBilling.findById(sessionBillingId).session(dbSession);
      if (!invoice) throw new ApiError(404, "Full-session report-card invoice not found");
      if (["paid", "waived"].includes(invoice.status)) throw new ApiError(409, "This full-session invoice is already settled");
      if (invoice.status === "cancelled") throw new ApiError(409, "A cancelled invoice cannot be manually settled");
      const activeGatewayPayment = await ReportSessionPayment.findOne({
        sessionBillingId: invoice._id, method: "paystack", status: { $in: ["pending", "processing"] },
      }).session(dbSession);
      if (activeGatewayPayment) throw new ApiError(409, "A Paystack checkout is still pending or being reconciled. Verify it before recording an offline payment.");
      if (invoice.currency !== "NGN" || amount !== Number(invoice.amount)) throw new ApiError(409, "The received amount must exactly match the saved NGN invoice amount");
      const paymentReference = `MANUAL-SESSION-${String(invoice._id)}-${randomUUID()}`;
      const [payment] = await ReportSessionPayment.create([{
        schoolId: invoice.schoolId, sessionBillingId: invoice._id, amount: invoice.amount,
        currency: "NGN", method: "manual", reference: paymentReference, status: "success",
        initiatedAt: new Date(), paidAt: new Date(), reconciled: true,
        gatewayResponse: { stage: "manual_confirmation", status: "confirmed_by_super_admin", externalReference },
        metadata: { purpose: "edutrack_report_card_session", confirmationReason: reason, confirmedBy: String(user._id) },
      }], { session: dbSession });
      invoice.totalPaidAmount = Number(invoice.totalPaidAmount || 0) + Number(invoice.amount);
      const targetCapacity = Number(invoice.metadata?.pendingTopUp?.targetCoveredStudentCount || invoice.maxStudents || invoice.studentCount || 0);
      invoice.coveredStudentCount = Math.max(Number(invoice.coveredStudentCount || 0), targetCapacity);
      invoice.metadata = { ...(invoice.metadata || {}), pendingTopUp: null, lastPaymentReference: paymentReference, lastPaymentAmount: Number(invoice.amount) };
      invoice.status = "paid"; invoice.paidAt = new Date(); invoice.paidBy = user._id; invoice.paymentMethod = "manual"; invoice.paymentReference = paymentReference;
      await invoice.save({ session: dbSession });
      const terms = await Term.find({ schoolId: invoice.schoolId, sessionId: invoice.sessionId }).sort({ order: 1 }).session(dbSession);
      if (terms.length !== 3) throw new ApiError(409, "The session must contain exactly three terms before access can be unlocked");
      for (const term of terms) {
        await ReportCardEntitlement.findOneAndUpdate(
          { schoolId: invoice.schoolId, sessionId: invoice.sessionId, termId: term._id },
          { $set: { sessionBillingId: invoice._id, bulkGenerationUnlocked: true, unlockedAt: new Date(), unlockedBy: user._id }, $setOnInsert: { sampleLimit: 1, sampleStudentIds: [] } },
          { upsert: true, new: true, session: dbSession }
        );
      }
      await ReportPaymentAudit.create([{
        schoolId: invoice.schoolId, sessionBillingId: invoice._id, sessionPaymentId: payment._id,
        action: "manual_session_payment_confirmed", actorId: user._id, amount: invoice.amount,
        currency: "NGN", externalReference, reason, occurredAt: new Date(),
      }], { session: dbSession });
      response = { paymentId: payment._id, sessionBillingId: invoice._id, schoolId: invoice.schoolId, sessionId: invoice.sessionId, amount: invoice.amount, currency: "NGN", status: invoice.status, termsUnlocked: 3, paymentReference };
    });
  } finally { await dbSession.endSession(); }
  return response;
}
