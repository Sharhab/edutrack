
import { initializePaystackSchema } from "./paystack.validation.js";

import {
  initializePaystackPayment,
  verifyPaystackPayment,
  handlePaystackWebhook,
} from "./paystack.service.js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";
import { ApiError } from "../../utils/apiError.js";
import { SubPayment } from "./sub-payment.model.js";
import { getOrCreateReportBillingQuote, initializeReportBillingPayment, confirmManualReportCardPayment } from "./report-billing.service.js";
import { getOrCreateReportSessionBillingQuote, initializeReportSessionBillingPayment, confirmManualReportSessionPayment } from "./report-session-billing.service.js";
import { ReportSessionPayment } from "./report-session-payment.model.js";
import { ReportSessionBilling } from "./report-session-billing.model.js";
import { ReportPayment } from "./report-payment.model.js";
import { ReportBillingPeriod } from "./report-billing-period.model.js";

import {
  createInvoiceSchema,
  createManualPaymentSchema,
  createSubscriptionSchema,
  updateSubscriptionSchema,
} from "./billing.validation.js";

import {
  createInvoice,
  createManualPayment,
  createSubscription,
  deleteSubscription,
  getInvoiceById,
  getPaymentById,
  getSubscriptionById,
  listInvoices,
  listPayments,
  listSubscriptions,
  updateSubscription,
  getCurrentBilling,
  getBillingHistory,
  upgradeSubscription,
  initializeRenewalPayment,
} from "./billing.service.js";

/**
 * PAYSTACK
 */

export async function initializeBillingPaymentHandler(req, res) {
  const data = await initializeRenewalPayment(req.user, req.body);

  return res.status(200).json({
    success: true,
    message: "Payment initialized successfully",
    data,
  });
}

export async function initializePaystackHandler(req, res) {
  const parsed = initializePaystackSchema.parse(req.body);
  const data = await initializePaystackPayment(parsed);

  return res.status(200).json({
    success: true,
    message: "Payment initialized successfully",
    data,
  });
}

export async function verifyPaystackHandler(req, res) {
  const reference = String(req.params.reference || "").trim();

  if (!reference) {
    throw new ApiError(400, "Payment reference is required");
  }

  const schoolId = req.user?.schoolId?._id || req.user?.schoolId;
  if (!schoolId) {
    throw new ApiError(403, "School context is required to verify this subscription payment");
  }

  // A payment reference alone must not let another school verify or
  // inspect a subscription transaction. The Paystack webhook remains public.
  const paymentRecord = await SubPayment.findOne({
    reference,
    schoolId,
    "metadata.purpose": "edutrack_subscription",
  });

  if (!paymentRecord) {
    throw new ApiError(404, "Subscription payment was not found for this school");
  }

  const verification = await verifyPaystackPayment(reference);
  const transaction = verification?.data;

  if (
    verification?.status !== true ||
    String(transaction?.reference) !== reference
  ) {
    throw new ApiError(
      400,
      "Paystack could not confirm this payment reference"
    );
  }

  // Record only definitive unsuccessful Paystack outcomes. A pending or
  // ongoing transaction stays open so a late successful payment can still
  // be reconciled safely on a later verification attempt.
  if (["failed", "abandoned"].includes(String(transaction?.status || "").toLowerCase())) {
    const finalStatus = String(transaction.status).toLowerCase();

    if (paymentRecord.status === "success") {
      throw new ApiError(
        409,
        "EduTrack has already recorded this payment as successful. Refresh billing or contact support for reconciliation."
      );
    }

    paymentRecord.status = finalStatus;
    paymentRecord.failedAt = new Date();
    paymentRecord.gatewayResponse = {
      ...(paymentRecord.gatewayResponse || {}),
      stage: "verification",
      status: finalStatus,
      reference,
      amount: transaction.amount,
      currency: transaction.currency,
      gatewayStatus: transaction.status,
    };
    await paymentRecord.save();

    throw new ApiError(
      409,
      finalStatus === "abandoned"
        ? "This checkout was abandoned and was not paid. You can safely start a new checkout."
        : "Paystack confirmed that this payment failed. You can safely start a new checkout."
    );
  }

  if (transaction?.status !== "success") {
    throw new ApiError(
      409,
      "Payment is not complete yet. Wait for Paystack confirmation and verify again."
    );
  }

  const result = await handlePaystackWebhook({
    event: "charge.success",
    data: transaction,
  });

  return res.status(200).json({
    success: true,
    message: result.alreadyProcessed
      ? "Payment was already verified and processed"
      : "Payment verified and subscription reconciled successfully",
    data: result,
  });
}

/**
 * Verify and reconcile an existing EduTrack subscription payment from
 * the Super Admin billing area. This route intentionally does not require
 * a school tenant context; the saved payment reference resolves the school.
 */
export async function verifySuperAdminSubscriptionPaymentHandler(req, res) {
  const reference = String(req.params.reference || "").trim();

  if (!reference) {
    throw new ApiError(400, "Payment reference is required");
  }

  const paymentRecord = await SubPayment.findOne({
    reference,
    "metadata.purpose": "edutrack_subscription",
  });

  if (!paymentRecord) {
    throw new ApiError(404, "EduTrack subscription payment was not found");
  }

  if (paymentRecord.status === "success" && paymentRecord.reconciled === true) {
    return res.status(200).json({
      success: true,
      message: "Payment was already verified and reconciled",
      data: {
        reference,
        status: paymentRecord.status,
        reconciled: true,
        schoolId: String(paymentRecord.schoolId),
      },
    });
  }

  const verification = await verifyPaystackPayment(reference);
  const transaction = verification?.data;

  if (
    verification?.status !== true ||
    String(transaction?.reference || "") !== reference
  ) {
    throw new ApiError(400, "Paystack could not confirm this payment reference");
  }

  if (String(transaction?.status || "").toLowerCase() !== "success") {
    throw new ApiError(
      409,
      "Paystack has not confirmed a successful payment. No subscription changes were made."
    );
  }

  // handlePaystackWebhook performs the authoritative metadata, amount,
  // currency, school and subscription checks, then reconciles idempotently.
  const result = await handlePaystackWebhook({
    event: "charge.success",
    data: transaction,
  });

  return res.status(200).json({
    success: true,
    message: result.activationPending
      ? "Payment verified. The school must finish academic term setup before activation."
      : result.alreadyProcessed
        ? "Payment was already verified and processed"
        : "Payment verified and subscription reconciled successfully",
    data: result,
  });
}

/**
 * SUBSCRIPTIONS
 */

export async function listSubscriptionsHandler(req, res) {
  const [subscriptions, payments] = await Promise.all([
    listSubscriptions(),
    listPayments(),
  ]);

  const activeSubscriptions = subscriptions.filter(
    (subscription) => subscription.status === "active"
  ).length;

  const expiredSubscriptions = subscriptions.filter(
    (subscription) => subscription.status === "expired"
  ).length;

  const pendingPayments = payments.filter(
    (payment) => payment.status === "pending"
  ).length;

  const totalRevenue = payments
    .filter((payment) => payment.status === "success")
    .reduce(
      (total, payment) => total + Number(payment.amount || 0),
      0
    );

  const summary = {
    totalRevenue,
    activeSubscriptions,
    expiredSubscriptions,
    pendingPayments,
  };

  return res.json({
    success: true,
    message: "Subscriptions fetched successfully",
    subscriptions,
    summary,
    data: subscriptions,
  });
}

export async function getSubscriptionHandler(req, res) {
  const subscription = await getSubscriptionById(req.params.id);

  return res.json({
    success: true,
    message: "Subscription fetched successfully",
    subscription,
    data: subscription,
  });
}

export async function createSubscriptionHandler(req, res) {
  const parsed = createSubscriptionSchema.parse(req.body);
  const subscription = await createSubscription(parsed);

  return res.status(201).json({
    success: true,
    message: "Subscription created successfully",
    subscription,
    data: subscription,
  });
}

export async function updateSubscriptionHandler(req, res) {
  const parsed = updateSubscriptionSchema.parse(req.body);
  const subscription = await updateSubscription(req.params.id, parsed);

  return res.json({
    success: true,
    message: "Subscription updated successfully",
    subscription,
    data: subscription,
  });
}

export async function deleteSubscriptionHandler(req, res) {
  const data = await deleteSubscription(req.params.id);

  return res.json({
    success: true,
    message: "Subscription deleted successfully",
    data,
  });
}

/**
 * SUBSCRIPTION PAYMENTS
 */

export async function listPaymentsHandler(req, res) {
  const payments = await listPayments();

  return res.json({
    success: true,
    message: "Payments fetched successfully",
    payments,
    data: payments,
  });
}

export async function createManualPaymentHandler(req, res) {
  const parsed = createManualPaymentSchema.parse(req.body);
  const payment = await createManualPayment(parsed);

  return res.status(201).json({
    success: true,
    message: "Payment created successfully",
    payment,
    data: payment,
  });
}

export async function getPaymentHandler(req, res) {
  const payment = await getPaymentById(req.params.id);

  return res.json({
    success: true,
    message: "Payment fetched successfully",
    payment,
    data: payment,
  });
}

/**
 * SUPER ADMIN INVOICES
 */

export async function listInvoicesHandler(req, res) {
  const invoices = await listInvoices();

  return res.json({
    success: true,
    message: "Invoices fetched successfully",
    invoices,
    data: invoices,
  });
}

export async function createInvoiceHandler(req, res) {
  const parsed = createInvoiceSchema.parse(req.body);
  const invoice = await createInvoice(parsed);

  return res.status(201).json({
    success: true,
    message: "Invoice created successfully",
    invoice,
    data: invoice,
  });
}

export async function getInvoiceHandler(req, res) {
  const invoice = await getInvoiceById(req.params.id);

  return res.json({
    success: true,
    message: "Invoice fetched successfully",
    invoice,
    data: invoice,
  });
}

/**
 * CURRENT SCHOOL BILLING
 */

export async function getCurrentBillingHandler(req, res) {
  try {
    const schoolId = req.user?.schoolId;

    if (!schoolId) {
      return res.status(403).json({
        success: false,
        message: "School context missing",
      });
    }

    const data = await getCurrentBilling(schoolId);

    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("getCurrentBillingHandler error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch billing",
    });
  }
}

/**
 * SUBSCRIPTION UPGRADE
 */

export async function upgradeSubscriptionHandler(req, res) {
  const data = await upgradeSubscription(req.user, req.body);

  return res.status(200).json({
    success: true,
    message: "Subscription upgrade initialized successfully",
    data,
  });
}

/**
 * SCHOOL BILLING HISTORY
 */

export async function getBillingHistoryHandler(req, res) {
  try {
    if (!req.user?.schoolId) {
      return res.status(403).json({
        success: false,
        message: "School context missing",
      });
    }

    const data = await getBillingHistory(req.user);

    return res.json({
      success: true,
      message: "Billing history fetched successfully",
      data,
    });
  } catch (error) {
    console.error("getBillingHistoryHandler error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch billing history",
    });
  }
}


function safeSignatureMatch(expected, received) {
  if (
    typeof received !== "string" ||
    !/^[a-f0-9]{128}$/i.test(received)
  ) {
    return false;
  }

  const expectedBuffer = Buffer.from(expected, "hex");
  const receivedBuffer = Buffer.from(received, "hex");

  return (
    expectedBuffer.length === receivedBuffer.length &&
    timingSafeEqual(expectedBuffer, receivedBuffer)
  );
}

function verifyPaystackWebhookSignature(req) {
  if (!Buffer.isBuffer(req.rawBody)) {
    console.error("Paystack webhook raw body is missing");
    return false;
  }

  // New Paystack webhook signing format.
  const modernSignature = req.headers["paystack-signature"];

  if (typeof modernSignature === "string") {
    const webhookSecret = env.PAYSTACK_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error(
        "PAYSTACK_WEBHOOK_SECRET is not configured"
      );
      return false;
    }

    const parts = modernSignature.split(",");

    const timestampPart = parts.find(
      (part) => part.trim().startsWith("t=")
    );

    const timestamp = Number(
      timestampPart?.trim().slice(2)
    );

    if (
      !Number.isFinite(timestamp) ||
      Math.abs(Date.now() / 1000 - timestamp) > 300
    ) {
      return false;
    }

    const signatures = parts
      .filter((part) => part.trim().startsWith("v1="))
      .map((part) => {
        const value = part.trim().slice(3);
        const separator = value.indexOf(":");

        return separator >= 0
          ? value.slice(separator + 1)
          : value;
      });

    if (!signatures.length) {
      return false;
    }

    const expected = createHmac("sha512", webhookSecret)
      .update(`${timestamp}.`)
      .update(req.rawBody)
      .digest("hex");

    return signatures.some((signature) =>
      safeSignatureMatch(expected, signature)
    );
  }

  // Legacy Paystack webhook signature.
  const legacySignature =
    req.headers["x-paystack-signature"];

  if (
    typeof legacySignature !== "string" ||
    !env.PAYSTACK_SECRET_KEY
  ) {
    return false;
  }

  const expected = createHmac(
    "sha512",
    env.PAYSTACK_SECRET_KEY
  )
    .update(req.rawBody)
    .digest("hex");

  return safeSignatureMatch(expected, legacySignature);
}

export async function subscriptionPaystackWebhookHandler(
  req,
  res
) {
  try {
    if (!verifyPaystackWebhookSignature(req)) {
      console.warn(
        "Rejected invalid Paystack webhook signature"
      );

      return res.sendStatus(401);
    }

    // Respond successfully to events we do not process.
    if (req.body?.event !== "charge.success") {
      return res.sendStatus(200);
    }

    // Verify with Paystack and reconcile using the
    // existing idempotent subscription service.
    await handlePaystackWebhook(req.body);

    return res.sendStatus(200);
  } catch (error) {
    console.error(
      "SUBSCRIPTION PAYSTACK WEBHOOK ERROR:",
      error
    );

    // Non-200 tells Paystack to retry delivery.
    return res.sendStatus(500);
  }
}


/**
 * REPORT-CARD TERM BILLING
 * This quote endpoint does not initialize a payment or alter subscriptions.
 */
export async function getReportBillingQuoteHandler(req, res) {
  const schoolId = req.user?.schoolId?._id || req.user?.schoolId;
  const sessionId = String(req.body?.sessionId || "").trim();
  const sessionInvoice = schoolId && sessionId
    ? await ReportSessionBilling.findOne({
        schoolId,
        sessionId,
        status: { $in: ["paid", "waived"] },
      }).lean()
    : null;
  if (sessionInvoice) {
    return res.status(200).json({
      success: true,
      message: "This academic session is covered by its full-session report-card payment",
      data: {
        fullSessionCovered: true,
        sessionBillingId: sessionInvoice._id,
        sessionId: sessionInvoice.sessionId,
        status: sessionInvoice.status,
        coveredStudentCount: sessionInvoice.coveredStudentCount,
        totalPaidAmount: sessionInvoice.totalPaidAmount,
        currency: sessionInvoice.currency,
      },
    });
  }
  const period = await getOrCreateReportBillingQuote(req.user, req.body || {});
  return res.status(200).json({
    success: true,
    message: "Report-card term invoice prepared successfully",
    data: {
      billingPeriodId: period._id,
      schoolId: period.schoolId,
      sessionId: period.sessionId,
      termId: period.termId,
      studentCount: period.studentCount,
      amount: period.amount,
      currency: period.currency,
      billingCycle: period.billingCycle,
      paymentTiming: period.paymentTiming || "pay_now",
      dueDate: period.dueDate || null,
      status: period.status,
      invoiceNumber: period.invoiceNumber,
      paidAt: period.paidAt,
      totalPaidAmount: Number(period.totalPaidAmount || 0),
      coveredStudentCount: Number(period.coveredStudentCount || 0),
      isEnrolmentTopUp: Boolean(period.metadata?.isEnrolmentTopUp),
      previousPaidAmount: Number(period.metadata?.previousPaidAmount || 0),
      targetTotalAmount: Number(period.metadata?.targetTotalAmount || period.amount || 0),
    },
  });
}


export async function initializeReportBillingPaymentHandler(req, res) {
  const data = await initializeReportBillingPayment(req.user, req.body || {});
  return res.status(200).json({
    success: true,
    message: "Report-card payment initialized successfully",
    data,
  });
}

export async function verifyReportBillingPaymentHandler(req, res) {
  const reference = String(req.params.reference || "").trim();
  const schoolId = req.user?.schoolId?._id || req.user?.schoolId;
  if (!reference) throw new ApiError(400, "Payment reference is required");
  if (!schoolId) throw new ApiError(403, "School context is required");

  const payment = await ReportPayment.findOne({
    reference,
    schoolId,
    "metadata.purpose": "edutrack_report_card_term",
  });
  if (!payment) throw new ApiError(404, "Report-card payment was not found for this school");

  const verification = await verifyPaystackPayment(reference);
  const transaction = verification?.data;
  if (verification?.status !== true || String(transaction?.reference || "") !== reference) {
    throw new ApiError(400, "Paystack could not confirm this payment reference");
  }

  const status = String(transaction?.status || "").toLowerCase();
  if (["failed", "abandoned"].includes(status)) {
    if (payment.status === "success") {
      throw new ApiError(409, "EduTrack already recorded this payment as successful. Contact support for reconciliation.");
    }
    payment.status = status;
    payment.failedAt = new Date();
    payment.gatewayResponse = {
      ...(payment.gatewayResponse || {}),
      stage: "verification",
      status,
      reference,
      gatewayStatus: transaction.status,
    };
    await payment.save();
    throw new ApiError(409, status === "abandoned"
      ? "This checkout was abandoned and was not paid. You can safely retry."
      : "Paystack confirmed that this payment failed. You can safely retry.");
  }
  if (status !== "success") {
    throw new ApiError(409, "Payment is not complete yet. Verify again after Paystack confirms it.");
  }

  const result = await handlePaystackWebhook({ event: "charge.success", data: transaction });
  return res.status(200).json({
    success: true,
    message: result.alreadyProcessed
      ? "Report-card payment was already verified"
      : "Report-card payment verified and term access unlocked",
    data: result,
  });
}


/**
 * Full-session report-card billing: one upfront invoice covers all three terms.
 */
export async function getReportSessionBillingQuoteHandler(req, res) {
  const data = await getOrCreateReportSessionBillingQuote(req.user, req.body || {});
  return res.status(200).json({
    success: true,
    message: "Full-session report-card quote prepared successfully",
    data,
  });
}

export async function initializeReportSessionBillingPaymentHandler(req, res) {
  const data = await initializeReportSessionBillingPayment(req.user, req.body || {});
  return res.status(200).json({
    success: true,
    message: "Full-session report-card payment initialized successfully",
    data,
  });
}

export async function verifyReportSessionBillingPaymentHandler(req, res) {
  const reference = String(req.params.reference || "").trim();
  const schoolId = req.user?.schoolId?._id || req.user?.schoolId;
  if (!reference) throw new ApiError(400, "Payment reference is required");
  if (!schoolId) throw new ApiError(403, "School context is required");

  const payment = await ReportSessionPayment.findOne({
    reference,
    schoolId,
    "metadata.purpose": "edutrack_report_card_session",
  });
  if (!payment) throw new ApiError(404, "Full-session report-card payment was not found for this school");

  const verification = await verifyPaystackPayment(reference);
  const transaction = verification?.data;
  if (verification?.status !== true || String(transaction?.reference || "") !== reference) {
    throw new ApiError(400, "Paystack could not confirm this payment reference");
  }
  const status = String(transaction?.status || "").toLowerCase();
  if (["failed", "abandoned"].includes(status)) {
    if (payment.status === "success") throw new ApiError(409, "EduTrack already recorded this payment as successful. Contact support for reconciliation.");
    payment.status = status;
    payment.failedAt = new Date();
    payment.gatewayResponse = { ...(payment.gatewayResponse || {}), stage: "verification", status, reference };
    await payment.save();
    throw new ApiError(409, status === "abandoned"
      ? "This checkout was abandoned and was not paid. You can safely retry."
      : "Paystack confirmed that this payment failed. You can safely retry.");
  }
  if (status !== "success") throw new ApiError(409, "Payment is not complete yet. Verify again after Paystack confirms it.");

  const result = await handlePaystackWebhook({ event: "charge.success", data: transaction });
  return res.status(200).json({
    success: true,
    message: result.alreadyProcessed
      ? "Full-session payment was already verified"
      : "Full-session payment verified; all three terms are unlocked",
    data: result,
  });
}

/**
 * Super Admin-only confirmation of a manually received report-card payment.
 */
export async function confirmManualReportCardPaymentHandler(req, res) {
  const payload = req.body || {};
  const data = payload.sessionBillingId
    ? await confirmManualReportSessionPayment(req.user, payload)
    : await confirmManualReportCardPayment(req.user, payload);
  return res.status(200).json({
    success: true,
    message: data.termsUnlocked === 3 ? "Manual full-session payment recorded and all three terms unlocked" : "Manual report-card payment recorded and term access unlocked",
    data,
  });
}


/**
 * Super Admin list of report-card term invoices for manual reconciliation.
 */
export async function listReportBillingPeriodsHandler(req, res) {
  const filter = {};
  if (req.query.schoolId) {
    if (!/^[a-f0-9]{24}$/i.test(String(req.query.schoolId))) {
      throw new ApiError(400, "Invalid school ID");
    }
    filter.schoolId = req.query.schoolId;
  }
  if (req.query.status && ["draft", "awaiting_payment", "paid", "waived", "cancelled"].includes(String(req.query.status))) {
    filter.status = String(req.query.status);
  }
  const periods = await ReportBillingPeriod.find(filter)
    .populate("schoolId", "name email")
    .populate("sessionId", "name")
    .populate("termId", "name")
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  return res.status(200).json({ success: true, data: periods });
}


/** Super Admin queue for full-session report-card invoices. */
export async function listReportSessionBillingInvoicesHandler(req, res) {
  const filter = {};
  if (req.query.schoolId) {
    if (!/^[a-f0-9]{24}$/i.test(String(req.query.schoolId))) throw new ApiError(400, "Invalid school ID");
    filter.schoolId = req.query.schoolId;
  }
  if (req.query.status && ["draft", "awaiting_payment", "paid", "waived", "cancelled"].includes(String(req.query.status))) {
    filter.status = String(req.query.status);
  }
  const invoices = await ReportSessionBilling.find(filter)
    .populate("schoolId", "name email")
    .populate("sessionId", "name")
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  return res.status(200).json({ success: true, data: invoices });
}
