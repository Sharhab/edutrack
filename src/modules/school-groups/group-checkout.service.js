import crypto from "node:crypto";
import { School } from "../schools/school.model.js";
import { GroupPayment } from "./group-payment.model.js";
import { GroupBillingSnapshot } from "./group-billing-snapshot.model.js";
import { GroupSubscription } from "./group-subscription.model.js";
import { getGroupBillingQuote } from "./group-billing.service.js";
import { initializePaystackPayment } from "../billing/paystack.service.js";
import { ApiError } from "../../utils/apiError.js";

export async function initializeGroupSubscriptionCheckout(group, user, input = {}) {
  const quote = await getGroupBillingQuote(group._id, input.billingCycle || "termly");
  if (!quote.supported || !quote.amount) {
    throw new ApiError(409, quote.reason || "This group requires custom pricing.");
  }

  const ownerSchool = await School.findOne({ groupId: group._id })
    .select("_id email")
    .sort({ createdAt: 1 })
    .lean();
  const email = String(input.email || user.email || ownerSchool?.email || "").trim().toLowerCase();
  if (!email) throw new ApiError(400, "A valid billing email is required.");

  const snapshot = await GroupBillingSnapshot.create({
    groupId: group._id,
    billingCycle: quote.billingCycle,
    studentCount: quote.totalStudents,
    amount: quote.amount,
    currency: "NGN",
    pricingSupported: true,
    customPricingRequired: false,
    branches: quote.branchBreakdown.map((branch) => ({
      schoolId: branch.schoolId,
      branchName: branch.branchName,
      activeStudentCount: branch.activeStudentCount,
      usedDeclaredCount: branch.usedDeclaredCount,
    })),
    capturedBy: user._id,
  });

  const reference = `EDUGRP-${String(group._id).slice(-8)}-${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const payment = await GroupPayment.create({
    groupId: group._id,
    snapshotId: snapshot._id,
    amount: quote.amount,
    currency: "NGN",
    reference,
    billingCycle: quote.billingCycle,
    status: "pending",
    metadata: { purpose: "edutrack_group_subscription", snapshotId: String(snapshot._id), studentCount: quote.totalStudents },
  });

  try {
    const checkout = await initializePaystackPayment({
      email,
      amount: quote.amount,
      reference,
      callbackUrl: `${process.env.CLIENT_URL || "http://localhost:3000"}/school-admin/school-groups`,
      metadata: {
        purpose: "edutrack_group_subscription",
        groupId: String(group._id),
        groupPaymentId: String(payment._id),
        snapshotId: String(snapshot._id),
        billingCycle: quote.billingCycle,
      },
    });
    return {
      authorizationUrl: checkout.authorizationUrl,
      reference: checkout.reference,
      accessCode: checkout.accessCode,
      quote,
      snapshotId: String(snapshot._id),
    };
  } catch (error) {
    // A timeout or dropped connection does not prove Paystack rejected initialization.
    // Keep the reference pending so it can be reconciled before another checkout,
    // avoiding duplicate charges if Paystack accepted the request but its response was lost.
    payment.gatewayResponse = {
      initializationError: String(error.message || error).slice(0, 500),
      initializationOutcome: "unknown",
    };
    await payment.save();
    throw error;
  }
}
