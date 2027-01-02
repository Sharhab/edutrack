
import { env } from "../../config/env.js";
import { ApiError } from "../../utils/apiError.js";
import { School } from "../schools/school.model.js";
import { Subscription } from "./subscription.model.js";
import { SubPayment } from "./sub-payment.model.js";
import { Term } from "../terms/term.model.js";
import { Session } from "../sessions/session.model.js";
import { GroupPayment } from "../school-groups/group-payment.model.js";
import { GroupSubscription } from "../school-groups/group-subscription.model.js";
import { GroupBillingSnapshot } from "../school-groups/group-billing-snapshot.model.js";
import { ReportPayment } from "./report-payment.model.js";
import { ReportSessionBilling } from "./report-session-billing.model.js";
import { ReportSessionPayment } from "./report-session-payment.model.js";
import { ReportBillingPeriod } from "./report-billing-period.model.js";
import { ReportCardEntitlement } from "./report-card-entitlement.model.js";
import { sendSubscriptionPaymentReceiptEmail } from "../../services/email.service.js";
import mongoose from "mongoose";

/**
 * =========================================
 * SAFE PAYSTACK REQUEST
 * =========================================
 */
async function paystackRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  let data;

  try {
    data = await response.json();
  } catch {
    throw new ApiError(
      502,
      "Invalid response received from Paystack"
    );
  }

  if (!response.ok || data.status === false) {
    throw new ApiError(
      response.status || 400,
      data.message || "Paystack request failed"
    );
  }

  return data;
}

/**
 * =========================================
 * INITIALIZE PAYSTACK PAYMENT
 * Amount is accepted in Naira and converted
 * to kobo exactly once.
 * =========================================
 */
export async function initializePaystackPayment(payload) {
  const email = String(payload.email || "").trim().toLowerCase();

  if (!email) {
    throw new ApiError(400, "Payment email is required");
  }

  const amountInNaira = Number(payload.amount);

  if (
    !Number.isFinite(amountInNaira) ||
    amountInNaira <= 0
  ) {
    throw new ApiError(
      400,
      "Amount must be a valid positive number"
    );
  }

  if (
    payload.reference !== undefined &&
    (
      typeof payload.reference !== "string" ||
      !payload.reference.trim()
    )
  ) {
    throw new ApiError(400, "Invalid payment reference");
  }

  const amountInKobo = Math.round(amountInNaira * 100);

  if (!Number.isSafeInteger(amountInKobo) || amountInKobo <= 0) {
    throw new ApiError(400, "Invalid payment amount");
  }

  const metadata = {
    ...(payload.metadata || {}),
  };

  const requestBody = {
    email,
    amount: amountInKobo,
    callback_url: payload.callbackUrl,
    metadata,
  };

  // Preserve compatibility with existing payment callers.
  if (payload.reference) {
    requestBody.reference = payload.reference.trim();
  }

  const response = await paystackRequest(
    "https://api.paystack.co/transaction/initialize",
    {
      method: "POST",
      body: JSON.stringify(requestBody),
    }
  );

  if (
    !response?.data?.authorization_url ||
    !response?.data?.reference
  ) {
    throw new ApiError(
      502,
      "Paystack did not return a valid checkout response"
    );
  }

  if (
    payload.reference &&
    response.data.reference !== payload.reference.trim()
  ) {
    throw new ApiError(
      502,
      "Paystack returned a different payment reference"
    );
  }

  return {
    authorizationUrl: response.data.authorization_url,
    reference: response.data.reference,
    accessCode: response.data.access_code,
  };
}

/**
 * =========================================
 * VERIFY PAYSTACK PAYMENT
 * =========================================
 */
export async function verifyPaystackPayment(reference) {
  const safeReference = String(reference || "").trim();

  if (!safeReference) {
    throw new ApiError(400, "Payment reference is required");
  }

  return paystackRequest(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(
      safeReference
    )}`
  );
}

/**
 * Resolve subscription expiry without assuming every school term has
 * the same duration. Termly billing requires a configured future term end.
 */
async function calculateSubscriptionExpiry(startDate, billingCycle, schoolId) {
  const expiry = new Date(startDate);

  if (billingCycle === "monthly") {
    expiry.setMonth(expiry.getMonth() + 1);
    return expiry;
  }

  if (billingCycle === "annually" || billingCycle === "yearly") {
    expiry.setFullYear(expiry.getFullYear() + 1);
    return expiry;
  }

  if (billingCycle === "termly") {
    // Resolve the school's selected academic session first. Without this
    // constraint, an archived session with a future-dated term could be
    // selected and give the subscription an incorrect expiry date.
    const school = await School.findById(schoolId)
      .select("currentSession")
      .lean();

    if (!school) {
      throw new ApiError(404, "School not found while resolving termly billing");
    }

    let currentSession = school.currentSession
      ? await Session.findOne({
          schoolId,
          name: school.currentSession,
        })
          .select("_id")
          .lean()
      : null;

    // Support schools whose currentSession mirror has not yet been populated.
    if (!currentSession) {
      currentSession = await Session.findOne({
        schoolId,
        isCurrent: true,
      })
        .select("_id")
        .lean();
    }

    if (!currentSession) {
      throw new ApiError(
        409,
        "Termly billing requires a selected academic session. Set the school's current session and term dates, then try again."
      );
    }

    // Select the nearest closing date in the selected session only.
    const term = await Term.findOne({
      schoolId,
      sessionId: currentSession._id,
      endDate: { $gt: expiry },
    })
      .sort({ endDate: 1, order: 1 })
      .select("endDate")
      .lean();

    if (!term?.endDate || new Date(term.endDate) <= expiry) {
      throw new ApiError(
        409,
        "Termly billing requires a configured future term closing date in the current academic session. Set the school's term dates and try again."
      );
    }

    return new Date(term.endDate);
  }

  if (billingCycle === "quarterly") {
    // Preserve the historical fixed-period behavior for existing records.
    expiry.setMonth(expiry.getMonth() + 4);
    return expiry;
  }

  throw new ApiError(400, "Invalid subscription billing cycle");
}

/**
 * =========================================
 * SEND RECEIPT AFTER VERIFIED PAYMENT
 * =========================================
 */
async function sendVerifiedSubscriptionReceipt(paymentRecord, school) {
  if (
    paymentRecord.status !== "success" ||
    paymentRecord.metadata?.purpose !== "edutrack_subscription"
  ) {
    return;
  }

  // Assign the receipt number once and persist it.
  if (!paymentRecord.receiptNumber) {
    paymentRecord.receiptNumber =
      `EDU-RCP-${String(paymentRecord._id).slice(-8).toUpperCase()}`;

    await paymentRecord.save();
  }

  // Do not resend a receipt already marked as sent.
  if (paymentRecord.receiptEmailStatus === "sent") {
    return;
  }

  if (!school?.email) {
    paymentRecord.receiptEmailStatus = "failed";
    paymentRecord.receiptEmailError =
      "The school's registered email address is missing.";

    await paymentRecord.save();
    return;
  }

  try {
    paymentRecord.receiptEmailStatus = "pending";
    paymentRecord.receiptEmailError = "";
    await paymentRecord.save();

    const result = await sendSubscriptionPaymentReceiptEmail({
      to: school.email,
      schoolName: school.name,
      receiptNumber: paymentRecord.receiptNumber,
      reference:
        paymentRecord.gatewayResponse?.reference ||
        paymentRecord.reference,
      amount: paymentRecord.amount,
      currency: paymentRecord.currency || "NGN",
      plan: paymentRecord.metadata?.plan || "EduTrack subscription",
      billingCycle: paymentRecord.metadata?.billingCycle || "",
      paidAt: paymentRecord.paidAt,
    });

    if (!result?.success) {
      throw new Error(
        result?.reason ||
        result?.error?.message ||
        "The email provider did not confirm delivery."
      );
    }

    paymentRecord.receiptEmailStatus = "sent";
    paymentRecord.receiptEmailSentAt = new Date();
    paymentRecord.receiptEmailError = "";
    await paymentRecord.save();
  } catch (error) {
    // Email failure must never reverse a verified payment.
    paymentRecord.receiptEmailStatus = "failed";
    paymentRecord.receiptEmailError = String(
      error?.message || "Receipt email failed"
    ).slice(0, 1000);

    await paymentRecord.save();

    console.error(
      "Subscription receipt email failed:",
      paymentRecord.reference,
      error
    );
  }
}

/**
 * Finalize a new termly subscription after its school has configured
 * a future term closing date. The payment is already verified with
 * Paystack and stored as successful; this function never charges again.
 */
export async function finalizePendingTermlyActivation(schoolId) {
  const payment = await SubPayment.findOne({
    schoolId,
    status: "success",
    reconciled: false,
    "metadata.purpose": "edutrack_subscription",
    "metadata.action": "new_subscription",
    "metadata.billingCycle": "termly",
  }).sort({ paidAt: -1, createdAt: -1 });

  if (!payment) {
    return { activated: false, reason: "no_pending_verified_payment" };
  }
  if (!payment.paidAt || !payment.subscriptionId) {
    throw new ApiError(409, "Verified payment is missing its paid date or subscription reference.");
  }

  const expiresAt = await calculateSubscriptionExpiry(payment.paidAt, "termly", schoolId);
  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const currentPayment = await SubPayment.findOne({ _id: payment._id, schoolId }).session(session);
      if (!currentPayment) throw new ApiError(404, "Verified payment record was not found.");
      if (currentPayment.reconciled === true) {
        result = { activated: true, alreadyActivated: true };
        return;
      }
      if (
        currentPayment.status !== "success" ||
        currentPayment.metadata?.action !== "new_subscription" ||
        currentPayment.metadata?.billingCycle !== "termly"
      ) {
        throw new ApiError(409, "Payment is not eligible for termly activation.");
      }

      const school = await School.findById(schoolId).session(session);
      const subscription = await Subscription.findOne({
        _id: currentPayment.subscriptionId,
        schoolId,
      }).session(session);
      if (!school || !subscription) throw new ApiError(404, "School or subscription record was not found.");

      if (
        school.subscriptionStatus === "active" &&
        subscription.status === "active" &&
        school.subscriptionExpiresAt &&
        subscription.expiresAt &&
        new Date(school.subscriptionExpiresAt).getTime() === new Date(subscription.expiresAt).getTime()
      ) {
        currentPayment.reconciled = true;
        currentPayment.reconciledAt = new Date();
        await currentPayment.save({ session });
        result = { activated: true, alreadyActivated: true };
        return;
      }

      const startsAt = new Date(currentPayment.paidAt);
      subscription.plan = currentPayment.metadata.plan;
      subscription.billingCycle = "termly";
      subscription.status = "active";
      subscription.isTrial = false;
      subscription.startsAt = startsAt;
      subscription.expiresAt = expiresAt;
      subscription.trialEndsAt = null;
      subscription.amount = Number(currentPayment.amount);
      subscription.failedPaymentAttempts = 0;
      await subscription.save({ session });

      school.plan = subscription.plan;
      school.billingCycle = "termly";
      school.subscriptionStatus = "active";
      school.billingStatus = "active";
      school.subscriptionStartedAt = startsAt;
      school.subscriptionExpiresAt = expiresAt;
      school.trialStartAt = null;
      school.trialEndsAt = null;
      school.onboardingStatus = "active";
      school.isActive = true;
      await school.save({ session });

      currentPayment.reconciled = true;
      currentPayment.reconciledAt = new Date();
      delete currentPayment.metadata.activationPendingReason;
      await currentPayment.save({ session });

      result = {
        activated: true,
        schoolId: String(school._id),
        plan: subscription.plan,
        billingCycle: subscription.billingCycle,
        expiresAt,
      };
    });
  } finally {
    await session.endSession();
  }
  return result;
}


async function calculateGroupSubscriptionExpiry(startDate, billingCycle, groupId) {
  const expiry = new Date(startDate);
  if (billingCycle === "monthly") {
    expiry.setMonth(expiry.getMonth() + 1);
    return expiry;
  }
  if (billingCycle === "annually") {
    expiry.setFullYear(expiry.getFullYear() + 1);
    return expiry;
  }
  if (billingCycle !== "termly") {
    throw new ApiError(400, "Invalid group billing cycle.");
  }

  const branches = await School.find({ groupId, isActive: true })
    .select("_id currentSession")
    .lean();
  if (!branches.length) throw new ApiError(409, "The group has no active branches.");

  const branchEndDates = await Promise.all(branches.map(async (branch) => {
    let session = branch.currentSession
      ? await Session.findOne({ schoolId: branch._id, name: branch.currentSession }).select("_id").lean()
      : null;
    if (!session) {
      session = await Session.findOne({ schoolId: branch._id, isCurrent: true }).select("_id").lean();
    }
    if (!session) {
      throw new ApiError(409, "Every branch must have a selected academic session before termly group activation.");
    }
    const term = await Term.findOne({
      schoolId: branch._id,
      sessionId: session._id,
      endDate: { $gt: expiry },
    }).sort({ endDate: 1, order: 1 }).select("endDate").lean();
    if (!term?.endDate || new Date(term.endDate) <= expiry) {
      throw new ApiError(409, "Every branch must have a future term closing date before termly group activation.");
    }
    return new Date(term.endDate);
  }));

  // The group entitlement ends when the earliest branch term closes,
  // ensuring no branch receives access beyond its configured academic term.
  return new Date(Math.min(...branchEndDates.map((date) => date.getTime())));
}

async function handleGroupSubscriptionWebhook(reference, eventMetadata) {
  const payment = await GroupPayment.findOne({ reference });
  if (!payment) throw new ApiError(404, "Group subscription payment was not found.");
  if (payment.metadata?.purpose !== "edutrack_group_subscription") {
    throw new ApiError(400, "Payment is not a group subscription payment.");
  }

  const metadataMatches =
    String(payment.groupId) === String(eventMetadata.groupId) &&
    String(payment._id) === String(eventMetadata.groupPaymentId) &&
    String(payment.snapshotId) === String(eventMetadata.snapshotId) &&
    String(payment.billingCycle) === String(eventMetadata.billingCycle) &&
    String(payment.metadata?.snapshotId) === String(eventMetadata.snapshotId);
  if (!metadataMatches) throw new ApiError(409, "Paystack group metadata does not match the saved payment.");

  const verification = await verifyPaystackPayment(reference);
  const transaction = verification?.data;
  if (
    verification?.status !== true ||
    transaction?.status !== "success" ||
    String(transaction?.reference) !== reference ||
    String(transaction?.currency).toUpperCase() !== "NGN"
  ) throw new ApiError(409, "Paystack group transaction verification failed.");

  const verifiedAmount = Number(transaction.amount) / 100;
  if (!Number.isFinite(verifiedAmount) || Math.abs(verifiedAmount - Number(payment.amount)) > 0.01) {
    throw new ApiError(409, "Verified group payment amount does not match the saved amount.");
  }

  if (payment.status === "success" && payment.reconciled) {
    return { alreadyProcessed: true, groupId: String(payment.groupId), reference };
  }

  const paidAt = transaction.paid_at ? new Date(transaction.paid_at) : new Date();
  if (Number.isNaN(paidAt.getTime())) throw new ApiError(409, "Invalid Paystack payment date.");
  const expiresAt = await calculateGroupSubscriptionExpiry(paidAt, payment.billingCycle, payment.groupId);
  const snapshot = await GroupBillingSnapshot.findById(payment.snapshotId);
  if (!snapshot || String(snapshot.groupId) !== String(payment.groupId) ||
      Number(snapshot.amount) !== Number(payment.amount) ||
      snapshot.billingCycle !== payment.billingCycle) {
    throw new ApiError(409, "Group billing snapshot does not match the payment.");
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const currentPayment = await GroupPayment.findOne({ _id: payment._id, reference }).session(session);
      if (!currentPayment) throw new ApiError(404, "Group payment disappeared during reconciliation.");
      if (currentPayment.reconciled) return;

      const currentSnapshot = await GroupBillingSnapshot.findById(currentPayment.snapshotId).session(session);
      if (!currentSnapshot || currentSnapshot.amount !== currentPayment.amount) {
        throw new ApiError(409, "Group billing snapshot changed during reconciliation.");
      }

      let groupSubscription = await GroupSubscription.findOne({ groupId: currentPayment.groupId })
        .sort({ createdAt: -1 }).session(session);
      if (!groupSubscription) {
        groupSubscription = new GroupSubscription({ groupId: currentPayment.groupId });
      }
      groupSubscription.billingCycle = currentPayment.billingCycle;
      groupSubscription.status = "active";
      groupSubscription.amount = currentPayment.amount;
      groupSubscription.currency = "NGN";
      groupSubscription.studentCount = currentSnapshot.studentCount;
      groupSubscription.startsAt = paidAt;
      groupSubscription.expiresAt = expiresAt;
      groupSubscription.currentSnapshotId = currentSnapshot._id;
      groupSubscription.createdBy = currentSnapshot.capturedBy || null;
      await groupSubscription.save({ session });

      currentPayment.status = "success";
      currentPayment.paidAt = paidAt;
      currentPayment.reconciled = true;
      currentPayment.reconciledAt = new Date();
      currentPayment.gatewayResponse = {
        reference,
        transactionId: transaction.id || null,
        channel: transaction.channel || "",
        paidAt: transaction.paid_at || null,
      };
      await currentPayment.save({ session });
    });
  } finally {
    await session.endSession();
  }

  return { activated: true, groupId: String(payment.groupId), reference, expiresAt };
}

/**
 * =========================================
 * HANDLE PAYSTACK SUBSCRIPTION WEBHOOK
 *
 * Supports:
 * - New subscriptions
 * - Upgrades
 * - Renewals
 *
 * Important:
 * - Always verifies the transaction with Paystack.
 * - Does not assume payment success means activation succeeded.
 * - Recovers interrupted payment reconciliation.
 * - Prevents a successfully reconciled payment from
 *   extending the subscription more than once.
 * - Sends receipts after successful reconciliation.
 *
 * The controller must verify the Paystack webhook
 * signature before calling this function.
 * =========================================
 */
export async function handlePaystackWebhook(event) {
  if (event?.event !== "charge.success") {
    return { ignored: true };
  }

  const reference = String(event?.data?.reference || "").trim();

  if (!reference) {
    throw new ApiError(400, "Missing Paystack payment reference");
  }

  const eventMetadata = event?.data?.metadata || {};
  if (eventMetadata.purpose === "edutrack_report_card_term") {
    const payment = await ReportPayment.findOne({ reference });
    if (!payment) throw new ApiError(404, "Report-card payment was not found");
    const metadataMatches =
      String(payment.schoolId) === String(eventMetadata.schoolId) &&
      String(payment.billingPeriodId) === String(eventMetadata.billingPeriodId) &&
      String(payment._id) === String(eventMetadata.paymentId) &&
      payment.metadata?.purpose === "edutrack_report_card_term";
    if (!metadataMatches) throw new ApiError(409, "Paystack report-card metadata does not match the saved payment");

    const verification = await verifyPaystackPayment(reference);
    const transaction = verification?.data;
    if (verification?.status !== true || transaction?.status !== "success" ||
        String(transaction?.reference) !== reference ||
        String(transaction?.currency || "").toUpperCase() !== "NGN") {
      throw new ApiError(409, "Paystack report-card transaction verification failed");
    }
    const verifiedAmount = Number(transaction.amount) / 100;
    if (!Number.isFinite(verifiedAmount) || Math.abs(verifiedAmount - Number(payment.amount)) > 0.01) {
      throw new ApiError(409, "Verified report-card payment amount does not match the invoice");
    }
    const paidAt = transaction.paid_at ? new Date(transaction.paid_at) : new Date();
    if (Number.isNaN(paidAt.getTime())) throw new ApiError(409, "Invalid Paystack payment date");

    const session = await mongoose.startSession();
    let alreadyProcessed = false;
    try {
      await session.withTransaction(async () => {
        const currentPayment = await ReportPayment.findOne({ _id: payment._id, reference }).session(session);
        if (!currentPayment) throw new ApiError(404, "Report-card payment record not found");
        if (currentPayment.status === "success" && currentPayment.reconciled) {
          alreadyProcessed = true;
          return;
        }
        const period = await ReportBillingPeriod.findOne({
          _id: currentPayment.billingPeriodId,
          schoolId: currentPayment.schoolId,
        }).session(session);
        if (!period || Number(period.amount) !== Number(currentPayment.amount) ||
            period.paymentReference !== reference ||
            period.status !== "awaiting_payment") {
          throw new ApiError(409, "Report-card invoice no longer matches this payment");
        }
        const entitlement = await ReportCardEntitlement.findOne({
          schoolId: period.schoolId,
          sessionId: period.sessionId,
          termId: period.termId,
        }).session(session);
        if (!entitlement) throw new ApiError(409, "Report-card entitlement record is missing");

        const priorPaidAmount = Number(period.totalPaidAmount || 0);
        period.totalPaidAmount = priorPaidAmount + Number(currentPayment.amount);
        period.coveredStudentCount = Number(
          period.metadata?.targetCoveredStudentCount ||
          period.maxStudents ||
          period.studentCount ||
          0
        );
        period.status = "paid";
        period.paidAt = paidAt;
        period.paymentMethod = "paystack";
        period.metadata = {
          ...(period.metadata || {}),
          isEnrolmentTopUp: false,
          lastTopUpPaidAt: period.metadata?.isEnrolmentTopUp ? paidAt : (period.metadata?.lastTopUpPaidAt || null),
        };
        await period.save({ session });

        entitlement.billingPeriodId = period._id;
        entitlement.bulkGenerationUnlocked = true;
        entitlement.unlockedAt = paidAt;
        entitlement.unlockedBy = null;
        await entitlement.save({ session });

        currentPayment.status = "success";
        currentPayment.paidAt = paidAt;
        currentPayment.reconciled = true;
        currentPayment.gatewayResponse = {
          reference,
          transactionId: transaction.id || null,
          channel: transaction.channel || "",
          paidAt: transaction.paid_at || null,
          currency: transaction.currency,
        };
        await currentPayment.save({ session });
      });
    } finally {
      await session.endSession();
    }
    return { alreadyProcessed, reconciled: true, reference, billingPeriodId: String(payment.billingPeriodId) };
  }
  if (eventMetadata.purpose === "edutrack_report_card_session") {
    const payment = await ReportSessionPayment.findOne({ reference });
    if (!payment) throw new ApiError(404, "Report-card session payment was not found");
    const metadataMatches =
      String(payment.schoolId) === String(eventMetadata.schoolId) &&
      String(payment.sessionBillingId) === String(eventMetadata.sessionBillingId) &&
      String(payment._id) === String(eventMetadata.paymentId) &&
      payment.metadata?.purpose === "edutrack_report_card_session";
    if (!metadataMatches) throw new ApiError(409, "Paystack session metadata does not match the saved payment");

    const verification = await verifyPaystackPayment(reference);
    const transaction = verification?.data;
    if (verification?.status !== true || transaction?.status !== "success" ||
        String(transaction?.reference) !== reference ||
        String(transaction?.currency || "").toUpperCase() !== "NGN") {
      throw new ApiError(409, "Paystack report-card session transaction verification failed");
    }
    const verifiedAmount = Number(transaction.amount) / 100;
    if (!Number.isFinite(verifiedAmount) || Math.abs(verifiedAmount - Number(payment.amount)) > 0.01) {
      throw new ApiError(409, "Verified session payment amount does not match the saved invoice");
    }
    const paidAt = transaction.paid_at ? new Date(transaction.paid_at) : new Date();
    if (Number.isNaN(paidAt.getTime())) throw new ApiError(409, "Invalid Paystack payment date");

    const dbSession = await mongoose.startSession();
    let alreadyProcessed = false;
    try {
      await dbSession.withTransaction(async () => {
        const currentPayment = await ReportSessionPayment.findOne({ _id: payment._id, reference }).session(dbSession);
        if (!currentPayment) throw new ApiError(404, "Session payment record not found");
        if (currentPayment.status === "success" && currentPayment.reconciled) {
          alreadyProcessed = true;
          return;
        }
        const invoice = await ReportSessionBilling.findOne({
          _id: currentPayment.sessionBillingId,
          schoolId: currentPayment.schoolId,
          paymentReference: reference,
          status: "awaiting_payment",
        }).session(dbSession);
        if (!invoice || Number(invoice.amount) !== Number(currentPayment.amount)) {
          throw new ApiError(409, "Session invoice no longer matches this payment");
        }
        const terms = await Term.find({ schoolId: invoice.schoolId, sessionId: invoice.sessionId })
          .sort({ order: 1 })
          .session(dbSession);
        if (terms.length !== 3) throw new ApiError(409, "The session must contain exactly three terms before access can be unlocked");

        invoice.totalPaidAmount = Number(invoice.totalPaidAmount || 0) + Number(currentPayment.amount);
        const targetCapacity = Number(invoice.metadata?.pendingTopUp?.targetCoveredStudentCount || invoice.maxStudents || invoice.studentCount || 0);
        invoice.coveredStudentCount = Math.max(Number(invoice.coveredStudentCount || 0), targetCapacity);
        invoice.status = "paid";
        invoice.paidAt = paidAt;
        invoice.paymentMethod = "paystack";
        invoice.metadata = {
          ...(invoice.metadata || {}),
          pendingTopUp: null,
          lastPaymentReference: reference,
          lastPaymentAmount: Number(currentPayment.amount),
        };
        await invoice.save({ session: dbSession });

        for (const term of terms) {
          await ReportCardEntitlement.findOneAndUpdate(
            { schoolId: invoice.schoolId, sessionId: invoice.sessionId, termId: term._id },
            {
              $set: {
                sessionBillingId: invoice._id,
                bulkGenerationUnlocked: true,
                unlockedAt: paidAt,
                unlockedBy: null,
              },
              $setOnInsert: { sampleLimit: 1, sampleStudentIds: [] },
            },
            { upsert: true, new: true, session: dbSession }
          );
        }

        currentPayment.status = "success";
        currentPayment.paidAt = paidAt;
        currentPayment.reconciled = true;
        currentPayment.gatewayResponse = {
          reference,
          transactionId: transaction.id || null,
          channel: transaction.channel || "",
          paidAt: transaction.paid_at || null,
          currency: transaction.currency,
        };
        await currentPayment.save({ session: dbSession });
      });
    } finally {
      await dbSession.endSession();
    }
    return { alreadyProcessed, reconciled: true, reference, sessionBillingId: String(payment.sessionBillingId), termsUnlocked: 3 };
  }
  if (eventMetadata.purpose === "edutrack_group_subscription") {
    return handleGroupSubscriptionWebhook(reference, eventMetadata);
  }
  const paymentId = String(eventMetadata.paymentId || "").trim();

  // Find the payment by its exact EduTrack reference first.
  let initialPayment = await SubPayment.findOne({ reference });

  // Retain the existing payment-ID recovery path, but all transaction
  // details and metadata are still verified before any database changes.
  if (
    !initialPayment &&
    paymentId &&
    mongoose.isValidObjectId(paymentId)
  ) {
    initialPayment = await SubPayment.findOne({
      _id: paymentId,
      "metadata.purpose": "edutrack_subscription",
    });
  }

  if (!initialPayment) {
    throw new ApiError(
      404,
      "No matching subscription payment was found for this Paystack transaction"
    );
  }

  if (initialPayment.metadata?.purpose !== "edutrack_subscription") {
    throw new ApiError(
      400,
      "Payment reference is not an EduTrack subscription payment"
    );
  }

  // Validate Paystack's signed event metadata against the saved payment.
  const metadataMatches =
    String(initialPayment.schoolId) === String(eventMetadata.schoolId) &&
    String(initialPayment.subscriptionId) ===
      String(eventMetadata.subscriptionId) &&
    String(initialPayment._id) === String(eventMetadata.paymentId) &&
    String(initialPayment.metadata?.plan) ===
      String(eventMetadata.plan) &&
    String(initialPayment.metadata?.billingCycle) ===
      String(eventMetadata.billingCycle) &&
    String(initialPayment.metadata?.upgradeFromSubscriptionId || "") ===
      String(eventMetadata.upgradeFromSubscriptionId || "");

  if (!metadataMatches) {
    throw new ApiError(
      409,
      "Paystack metadata does not match the saved EduTrack payment"
    );
  }

  // Verify directly with Paystack before changing any records.
  const verification = await verifyPaystackPayment(reference);
  const transaction = verification?.data;

  if (
    verification?.status !== true ||
    transaction?.status !== "success" ||
    String(transaction?.reference) !== reference ||
    String(transaction?.currency).toUpperCase() !== "NGN"
  ) {
    throw new ApiError(409, "Paystack transaction verification failed");
  }

  const verifiedAmount = Number(transaction.amount) / 100;
  const recordedAmount = Number(initialPayment.amount);

  if (
    !Number.isFinite(verifiedAmount) ||
    verifiedAmount <= 0 ||
    !Number.isFinite(recordedAmount) ||
    recordedAmount <= 0 ||
    Math.abs(verifiedAmount - recordedAmount) > 0.01
  ) {
    throw new ApiError(
      409,
      "Verified payment amount does not match the recorded payment"
    );
  }

  const intendedPlan = initialPayment.metadata?.plan;
  const intendedCycle = initialPayment.metadata?.billingCycle;
  const action = initialPayment.metadata?.action || "new_subscription";

  const allowedPlans = ["starter", "growth", "premium"];
  const allowedCycles = ["monthly", "termly", "annually", "quarterly", "yearly"];
  const allowedActions = ["new_subscription", "upgrade", "renewal"];
  const planRank = { starter: 1, growth: 2, premium: 3 };

  if (!allowedPlans.includes(intendedPlan)) {
    throw new ApiError(400, "Invalid plan stored in payment record");
  }

  if (!allowedCycles.includes(intendedCycle)) {
    throw new ApiError(
      400,
      "Invalid billing cycle stored in payment record"
    );
  }

  if (!allowedActions.includes(action)) {
    throw new ApiError(
      400,
      "Invalid subscription payment action"
    );
  }

  const paidAt = transaction.paid_at
    ? new Date(transaction.paid_at)
    : new Date();

  if (Number.isNaN(paidAt.getTime())) {
    throw new ApiError(409, "Invalid payment date returned by Paystack");
  }

  const session = await mongoose.startSession();

  let result;
  let receiptPaymentId = null;
  let receiptSchoolId = null;

  try {
    await session.withTransaction(async () => {
      // Reload the payment inside the transaction.
      let paymentRecord = await SubPayment.findOne({ reference }).session(
        session
      );

      // Recover by saved payment ID if the reference lookup did not find it.
      if (
        !paymentRecord &&
        paymentId &&
        mongoose.isValidObjectId(paymentId)
      ) {
        paymentRecord = await SubPayment.findOne({
          _id: paymentId,
          schoolId: initialPayment.schoolId,
          subscriptionId: initialPayment.subscriptionId,
          "metadata.purpose": "edutrack_subscription",
        }).session(session);
      }

      if (!paymentRecord) {
        throw new ApiError(
          404,
          "Payment record could not be recovered inside the transaction"
        );
      }

      if (
        paymentRecord.metadata?.purpose !== "edutrack_subscription" ||
        String(paymentRecord._id) !== String(initialPayment._id) ||
        String(paymentRecord.schoolId) !== String(initialPayment.schoolId) ||
        String(paymentRecord.subscriptionId) !==
          String(initialPayment.subscriptionId)
      ) {
        throw new ApiError(409, "Payment record changed during reconciliation");
      }

      // A completed and reconciled payment must never be applied twice.
      if (
        paymentRecord.status === "success" &&
        paymentRecord.reconciled === true
      ) {
        
// Repair a missing paidAt date for an already
// successful payment, using Paystack's verified date.
if (!paymentRecord.paidAt && transaction?.paid_at) {
  const verifiedPaidAt = new Date(transaction.paid_at);

  if (Number.isNaN(verifiedPaidAt.getTime())) {
    throw new ApiError(
      409,
      "Invalid payment date returned by Paystack"
    );
  }

  paymentRecord.paidAt = verifiedPaidAt;

  await paymentRecord.save({ session });

  console.log(
    "Payment date recovered:",
    paymentRecord.reference,
    verifiedPaidAt
  );
}

        result = {
          alreadyProcessed: true,
          reference,
          schoolId: String(paymentRecord.schoolId),
        };

        receiptPaymentId = paymentRecord._id;
        receiptSchoolId = paymentRecord.schoolId;
        return;
      }

      const school = await School.findById(paymentRecord.schoolId).session(
        session
      );

      if (!school) {
        throw new ApiError(
          404,
          "School linked to payment was not found"
        );
      }

      if (!paymentRecord.subscriptionId) {
        throw new ApiError(
          400,
          "Payment is missing its subscription reference"
        );
      }

      const subscription = await Subscription.findOne({
        _id: paymentRecord.subscriptionId,
        schoolId: school._id,
      }).session(session);

      if (!subscription) {
        throw new ApiError(
          404,
          "Subscription linked to payment was not found"
        );
      }

      // Recover a payment marked successful before reconciliation completed.
      // Do not calculate another billing period from an uncertain state.
      if (paymentRecord.status === "success") {
        if (
          !paymentRecord.reconciled &&
          action === "new_subscription" &&
          intendedCycle === "termly" &&
          paymentRecord.metadata?.activationPendingReason === "academic_term_dates_required" &&
          school.onboardingStatus === "payment_initiated"
        ) {
          result = {
            alreadyPaid: true,
            activationPending: true,
            setupRequired: true,
            reference,
            schoolId: String(school._id),
            message: "Payment is verified. Complete academic setup to unlock the dashboard.",
          };
          receiptPaymentId = paymentRecord._id;
          receiptSchoolId = school._id;
          return;
        }

        const schoolAlreadyMatches =
          subscription.status === "active" &&
          subscription.plan === intendedPlan &&
          subscription.billingCycle === intendedCycle &&
          school.plan === subscription.plan &&
          school.billingCycle === subscription.billingCycle &&
          school.subscriptionStatus === "active" &&
          school.billingStatus === "active" &&
          school.isActive === true &&
          school.subscriptionExpiresAt &&
          subscription.expiresAt &&
          new Date(school.subscriptionExpiresAt).getTime() ===
            new Date(subscription.expiresAt).getTime();

        if (!schoolAlreadyMatches) {
          throw new ApiError(
            409,
            "Payment was previously marked successful but activation is incomplete. Manual reconciliation is required to avoid applying a renewal twice."
          );
        }

        // For an upgrade, also ensure the exact original subscription
        // is no longer active before marking this payment reconciled.
        if (action === "upgrade") {
          const previousId =
            paymentRecord.metadata?.upgradeFromSubscriptionId;

          if (!previousId || !mongoose.isValidObjectId(previousId)) {
            throw new ApiError(
              409,
              "Upgrade payment is missing its original subscription reference."
            );
          }

          const previousStillActive = await Subscription.exists({
            _id: previousId,
            schoolId: school._id,
            status: "active",
          }).session(session);

          if (previousStillActive) {
            throw new ApiError(
              409,
              "The previous subscription is still active. Manual reconciliation is required."
            );
          }
        }

        paymentRecord.reconciled = true;
        paymentRecord.reconciledAt = new Date();
        await paymentRecord.save({ session });

        result = {
          processed: true,
          recovered: true,
          reference,
          schoolId: String(school._id),
          plan: subscription.plan,
          billingCycle: subscription.billingCycle,
          subscriptionStatus: subscription.status,
          expiresAt: subscription.expiresAt,
        };

        receiptPaymentId = paymentRecord._id;
        receiptSchoolId = school._id;
        return;
      }

      // Only pending or processing payments may be newly applied.
      if (!["pending", "processing"].includes(paymentRecord.status)) {
        throw new ApiError(
          409,
          `Payment cannot be processed from status: ${paymentRecord.status}`
        );
      }

      const now = new Date();
      let previousSubscription = null;

      // Resolve and validate the exact subscription captured at checkout.
      // Do this BEFORE activating the new subscription.
      if (action === "upgrade") {
        const previousId =
          paymentRecord.metadata?.upgradeFromSubscriptionId;

        if (!previousId || !mongoose.isValidObjectId(previousId)) {
          throw new ApiError(
            409,
            "Upgrade payment is missing its original subscription reference."
          );
        }

        previousSubscription = await Subscription.findOne({
          _id: previousId,
          schoolId: school._id,
          status: "active",
          isTrial: { $ne: true },
          expiresAt: { $gt: now },
        }).session(session);

        if (!previousSubscription) {
          throw new ApiError(
            409,
            "The original subscription is no longer active. Upgrade reconciliation was stopped."
          );
        }

        if (
          !planRank[previousSubscription.plan] ||
          planRank[intendedPlan] <= planRank[previousSubscription.plan]
        ) {
          throw new ApiError(
            409,
            "The selected plan is not a higher tier than the current plan."
          );
        }
      }

      // A paid active subscription can only renew on its existing plan.
// A trial subscription may convert to any selected plan.
const isActivePaidSubscription =
  subscription.status === "active" &&
  subscription.isTrial !== true;

if (
  action === "renewal" &&
  isActivePaidSubscription &&
  intendedPlan !== subscription.plan
) {
  throw new ApiError(
    409,
    "An active paid subscription can only renew on its current plan. Use the upgrade option to select a higher plan."
  );
}
      // Renewal extends an unexpired subscription; new subscriptions
      // and upgrades begin at the verified payment time.
      const currentExpiry = subscription.expiresAt
  ? new Date(subscription.expiresAt)
  : null;

const isExistingPaidRenewal =
  action === "renewal" &&
  subscription.status === "active" &&
  subscription.isTrial !== true;

const startsAt =
  isExistingPaidRenewal &&
  currentExpiry &&
  currentExpiry > now
    ? currentExpiry
    : paidAt;

      let expiresAt;
      try {
        expiresAt = await calculateSubscriptionExpiry(startsAt, intendedCycle, school._id);
      } catch (error) {
        // Paid new termly schools may finish academic setup after checkout.
        // Keep the verified payment and grant only setup access until then.
        if (intendedCycle !== "termly" || action !== "new_subscription" || error?.statusCode !== 409) {
          throw error;
        }

        paymentRecord.status = "success";
        paymentRecord.paidAt = paidAt;
        paymentRecord.reconciled = false;
        paymentRecord.reconciledAt = null;
        paymentRecord.gatewayResponse = {
          status: transaction.status,
          reference: transaction.reference,
          amount: transaction.amount,
          currency: transaction.currency,
          paid_at: transaction.paid_at,
        };
        paymentRecord.metadata = {
          ...(paymentRecord.metadata || {}),
          action: "new_subscription",
          activationPendingReason: "academic_term_dates_required",
        };
        await paymentRecord.save({ session });

        subscription.plan = intendedPlan;
        subscription.billingCycle = intendedCycle;
        subscription.status = "pending";
        subscription.isTrial = false;
        subscription.startsAt = paidAt;
        subscription.expiresAt = null;
        subscription.amount = verifiedAmount;
        await subscription.save({ session });

        school.plan = intendedPlan;
        school.billingCycle = intendedCycle;
        school.subscriptionStatus = "pending";
        school.billingStatus = "pending_payment";
        school.subscriptionStartedAt = paidAt;
        school.subscriptionExpiresAt = null;
        school.trialStartAt = null;
        school.trialEndsAt = null;
        school.onboardingStatus = "payment_initiated";
        school.isActive = true;
        await school.save({ session });

        result = {
          processed: true,
          activationPending: true,
          setupRequired: true,
          reference,
          schoolId: String(school._id),
          plan: intendedPlan,
          billingCycle: intendedCycle,
          message: "Payment verified. Configure your current academic session and term closing date to unlock the full dashboard.",
        };
        receiptPaymentId = paymentRecord._id;
        receiptSchoolId = school._id;
        return;
      }

      // Save verified payment data in the same transaction.
      paymentRecord.status = "success";
      paymentRecord.paidAt = paidAt;
      paymentRecord.reconciled = false;
      paymentRecord.reconciledAt = null;
      paymentRecord.gatewayResponse = {
        status: transaction.status,
        reference: transaction.reference,
        amount: transaction.amount,
        currency: transaction.currency,
        paid_at: transaction.paid_at,
      };

      await paymentRecord.save({ session });

      // Activate the new subscription.
      subscription.plan = intendedPlan;
      subscription.billingCycle = intendedCycle;
      subscription.status = "active";
      subscription.isTrial = false;
      subscription.startsAt = startsAt;
      subscription.expiresAt = expiresAt;
      subscription.trialEndsAt = null;
      subscription.amount = verifiedAmount;
      subscription.failedPaymentAttempts = 0;

      await subscription.save({ session });

      // Expire only the exact previous subscription captured at checkout.
      if (action === "upgrade") {
        previousSubscription.status = "expired";
        await previousSubscription.save({ session });
      }

      // Activate the school only after the subscription updates are ready.
      school.plan = intendedPlan;
      school.billingCycle = intendedCycle;
      school.subscriptionStatus = "active";
      school.billingStatus = "active";
      school.subscriptionStartedAt = startsAt;
      school.subscriptionExpiresAt = expiresAt;
      school.trialStartAt = null;
      school.trialEndsAt = null;
      school.onboardingStatus = "active";
      school.isActive = true;

      await school.save({ session });

      // Commit this marker atomically with payment and subscription updates.
      paymentRecord.reconciled = true;
      paymentRecord.reconciledAt = new Date();
      await paymentRecord.save({ session });

      result = {
        processed: true,
        action,
        reference,
        schoolId: String(school._id),
        plan: subscription.plan,
        billingCycle: subscription.billingCycle,
        subscriptionStatus: subscription.status,
        expiresAt,
      };

      receiptPaymentId = paymentRecord._id;
      receiptSchoolId = school._id;
    });
  } finally {
    await session.endSession();
  }

  // Send the receipt only after the database transaction commits.
  // Email failure must never reverse a verified payment.
  if (receiptPaymentId && receiptSchoolId) {
    const paymentForReceipt = await SubPayment.findById(receiptPaymentId);
    const schoolForReceipt = await School.findById(receiptSchoolId);

    if (paymentForReceipt && schoolForReceipt) {
      await sendVerifiedSubscriptionReceipt(
        paymentForReceipt,
        schoolForReceipt
      );
    }
  }

  return result;
}
