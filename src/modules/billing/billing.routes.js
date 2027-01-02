
import express from "express";

import { protect } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

import {
  createInvoiceHandler,
  createManualPaymentHandler,
  createSubscriptionHandler,
  deleteSubscriptionHandler,
  getInvoiceHandler,
  getPaymentHandler,
  getSubscriptionHandler,
  listInvoicesHandler,
  listPaymentsHandler,
  listSubscriptionsHandler,
  updateSubscriptionHandler,
  getCurrentBillingHandler,
  verifyPaystackHandler,
  getBillingHistoryHandler,
  upgradeSubscriptionHandler,
  initializeBillingPaymentHandler,
  subscriptionPaystackWebhookHandler,
  getReportBillingQuoteHandler,
  initializeReportBillingPaymentHandler,
  verifyReportBillingPaymentHandler,
  confirmManualReportCardPaymentHandler,
  listReportBillingPeriodsHandler,
  listReportSessionBillingInvoicesHandler,
  getReportSessionBillingQuoteHandler,
  initializeReportSessionBillingPaymentHandler,
  verifyReportSessionBillingPaymentHandler,
} from "./billing.controller.js";

const router = express.Router();

// Keep existing school billing/payment initialization behavior.
router.post(
  "/paystack/initialize",
  protect,
  authorize("school_admin"),
  asyncHandler(initializeBillingPaymentHandler)
);

router.get(
  "/paystack/verify/:reference",
  protect,
  authorize("school_admin"),
  asyncHandler(verifyPaystackHandler)
);

router.post(
  "/paystack/webhook",
  asyncHandler(subscriptionPaystackWebhookHandler)
);

// Existing billing routes require authentication.
router.use(protect);

// School-specific billing routes.
router.get(
  "/current",
  authorize("school_admin", "super_admin"),
  asyncHandler(getCurrentBillingHandler)
);

router.get(
  "/history",
  authorize("school_admin", "super_admin"),
  asyncHandler(getBillingHistoryHandler)
);

router.post(
  "/upgrade",
  authorize("school_admin", "super_admin"),
  asyncHandler(upgradeSubscriptionHandler)
);

// Term report-card invoice quote: school admin only; no payment is taken here.
router.post(
  "/report-cards/quote",
  authorize("school_admin"),
  asyncHandler(getReportBillingQuoteHandler)
);

router.post(
  "/report-cards/paystack/initialize",
  authorize("school_admin"),
  asyncHandler(initializeReportBillingPaymentHandler)
);

router.get(
  "/report-cards/paystack/verify/:reference",
  authorize("school_admin"),
  asyncHandler(verifyReportBillingPaymentHandler)
);

// Upfront full-session report-card billing; separate from termly invoices.
router.post(
  "/report-cards/session/quote",
  authorize("school_admin"),
  asyncHandler(getReportSessionBillingQuoteHandler)
);

router.post(
  "/report-cards/session/paystack/initialize",
  authorize("school_admin"),
  asyncHandler(initializeReportSessionBillingPaymentHandler)
);

router.get(
  "/report-cards/session/paystack/verify/:reference",
  authorize("school_admin"),
  asyncHandler(verifyReportSessionBillingPaymentHandler)
);

// Super Admin invoice queue for report-card term billing.
router.get(
  "/report-cards/invoices",
  authorize("super_admin"),
  asyncHandler(listReportBillingPeriodsHandler)
);

router.get(
  "/report-cards/session/invoices",
  authorize("super_admin"),
  asyncHandler(listReportSessionBillingInvoicesHandler)
);

// Manual report-card payment confirmation is privileged and audited.
router.post(
  "/report-cards/manual-confirm",
  authorize("super_admin"),
  asyncHandler(confirmManualReportCardPaymentHandler)
);

// All management routes below require Super Admin access.
// Authorization must come BEFORE these handlers.
router.use(authorize("super_admin"));

// Subscriptions
router.get(
  "/subscriptions",
  asyncHandler(listSubscriptionsHandler)
);

router.post(
  "/subscriptions",
  asyncHandler(createSubscriptionHandler)
);

router.get(
  "/subscriptions/:id",
  asyncHandler(getSubscriptionHandler)
);

router.put(
  "/subscriptions/:id",
  asyncHandler(updateSubscriptionHandler)
);

router.patch(
  "/subscriptions/:id",
  asyncHandler(updateSubscriptionHandler)
);

router.delete(
  "/subscriptions/:id",
  asyncHandler(deleteSubscriptionHandler)
);

// Payments
router.get(
  "/payments",
  asyncHandler(listPaymentsHandler)
);

router.post(
  "/payments",
  asyncHandler(createManualPaymentHandler)
);

router.get(
  "/payments/:id",
  asyncHandler(getPaymentHandler)
);

// Invoices
router.get(
  "/invoices",
  asyncHandler(listInvoicesHandler)
);

router.post(
  "/invoices",
  asyncHandler(createInvoiceHandler)
);

router.get(
  "/invoices/:id",
  asyncHandler(getInvoiceHandler)
);

export default router;
