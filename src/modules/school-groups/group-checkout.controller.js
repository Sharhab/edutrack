import { initializeGroupSubscriptionCheckout } from "./group-checkout.service.js";
import { GroupPayment } from "./group-payment.model.js";
import { verifyPaystackPayment, handlePaystackWebhook } from "../billing/paystack.service.js";
import { ApiError } from "../../utils/apiError.js";

export async function initializeGroupCheckoutHandler(req, res, next) {
  try {
    if (!["owner", "group_admin"].includes(req.groupMembership?.role)) {
      return res.status(403).json({ success: false, message: "Only the group owner or a group administrator can manage group billing." });
    }
    const data = await initializeGroupSubscriptionCheckout(req.schoolGroup, req.user, req.body || {});
    return res.status(200).json({ success: true, message: "Group subscription checkout initialized.", data });
  } catch (error) {
    return next(error);
  }
}

export async function verifyGroupCheckoutHandler(req, res, next) {
  try {
    if (!["owner", "group_admin"].includes(req.groupMembership?.role)) {
      return res.status(403).json({ success: false, message: "Only the group owner or a group administrator can verify group billing." });
    }

    const reference = String(req.params.reference || "").trim();
    if (!reference) throw new ApiError(400, "Payment reference is required.");

    const payment = await GroupPayment.findOne({
      groupId: req.schoolGroup._id,
      reference,
      "metadata.purpose": "edutrack_group_subscription",
    });
    if (!payment) throw new ApiError(404, "Group payment was not found.");

    if (payment.status === "success" && payment.reconciled) {
      return res.json({
        success: true,
        message: "Group payment was already verified and reconciled.",
        data: { reference, status: payment.status, reconciled: true },
      });
    }

    const verification = await verifyPaystackPayment(reference);
    const transaction = verification?.data;
    if (verification?.status !== true || String(transaction?.reference || "") !== reference) {
      throw new ApiError(409, "Paystack could not confirm this payment reference.");
    }

    const status = String(transaction?.status || "").toLowerCase();
    if (status !== "success") {
      if (["failed", "abandoned"].includes(status) && payment.status !== "success") {
        payment.status = status === "abandoned" ? "failed" : "failed";
        payment.gatewayResponse = { status, reference, amount: transaction.amount, currency: transaction.currency };
        await payment.save();
      }
      throw new ApiError(409, status === "failed" || status === "abandoned"
        ? "Paystack confirms this checkout was not paid. You can start a new checkout."
        : "Payment is not complete yet. Please wait and verify again.");
    }

    const result = await handlePaystackWebhook({ event: "charge.success", data: transaction });
    return res.json({
      success: true,
      message: result.alreadyProcessed ? "Group payment was already processed." : "Group payment verified and subscription activated.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}
