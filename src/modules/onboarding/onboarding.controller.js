import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";
import {
  completeOnboarding,
  initializeOnboardingPayment,
  activateOnboardingTrial,
} from "./onboarding.service.js";
import { verifyPaystackPayment } from "../billing/paystack.service.js";


import { handlePaystackWebhook } from "../billing/paystack.service.js";


export async function onboardingWebhookHandler(req, res) {
  try {
    const signature = req.headers["x-paystack-signature"];
    const secretKey = env.PAYSTACK_SECRET_KEY;
    const rawBody = req.rawBody;

    if (!secretKey || !Buffer.isBuffer(rawBody)) {
      console.error(
        "Paystack webhook rejected: secret or raw body unavailable"
      );

      return res.status(400).json({
        success: false,
        message: "Webhook could not be validated",
      });
    }

    if (
      typeof signature !== "string" ||
      !/^[a-f0-9]{128}$/i.test(signature)
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid webhook signature",
      });
    }

    const expectedSignature = createHmac("sha512", secretKey)
      .update(rawBody)
      .digest();

    const receivedSignature = Buffer.from(signature, "hex");

    if (
      receivedSignature.length !== expectedSignature.length ||
      !timingSafeEqual(receivedSignature, expectedSignature)
    ) {
      console.warn("Paystack webhook rejected: signature mismatch");

      return res.status(401).json({
        success: false,
        message: "Invalid webhook signature",
      });
    }

    await handlePaystackWebhook(req.body);

    return res.status(200).json({
      success: true,
      message: "Webhook processed",
    });
  } catch (error) {
    console.error("ONBOARDING WEBHOOK ERROR:", {
      message: error.message,
    });

    return res.status(500).json({
      success: false,
      message: "Webhook processing failed",
    });
  }
}

export async function onboardingTrialHandler(req, res) {
  try {
const data = await activateOnboardingTrial({
  ...req.body,
  schoolLogoFile: req.file || null,
});

    return res.status(200).json({
      success: true,
      message: data.message,
      data,
    });
  } catch (error) {
    const statusCode = error.statusCode || 400;

    return res.status(statusCode).json({
      success: false,
      message: error.message || "Unable to activate the free trial.",
    });
  }
}

/**
 * CREATE SCHOOL + ADMIN
 */
export async function onboardingHandler(req, res) {
  try {
    const data = await completeOnboarding({
      ...req.body,
      schoolLogoFile: req.file || null,
      billingMode: "report_card_only",
      isTrial: false,
    });

    return res.status(201).json({
      success: true,
      message: "School onboarding completed successfully",
      data,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
}

/**
 * INITIALIZE PAYMENT
 */
export async function onboardingInitializeHandler(req, res) {
  try {
  const data = await initializeOnboardingPayment({
  ...req.body,
  schoolLogoFile: req.file || null,
});

    return res.status(200).json({
      success: true,
      message: "Payment initialized successfully",
      ...data,
    });
  } catch (err) {
  console.error("PAYSTACK INIT ERROR:", err.response?.data || err);

  return res.status(500).json({
    success: false,
    message: "Paystack initialization failed",
    error: err.message,
  });
}
}



export async function onboardingVerifyPaymentHandler(req, res) {
  const reference = String(req.params.reference || "").trim();

  if (!reference) {
    return res.status(400).json({
      success: false,
      message: "Payment reference is required",
    });
  }

  const verification = await verifyPaystackPayment(reference);
  const transaction = verification?.data;

  if (
    verification?.status !== true ||
    transaction?.status !== "success" ||
    String(transaction?.reference) !== reference
  ) {
    return res.status(400).json({
      success: false,
      message: "Payment has not been confirmed as successful",
    });
  }

  const result = await handlePaystackWebhook({
  event: "charge.success",
  data: transaction,
});

  return res.status(200).json({
    success: true,
    message: result.alreadyProcessed
      ? "Payment was already processed"
      : "Payment verified successfully",
    data: {
      ...transaction,
      reconciliation: result,
    },
  });
}
