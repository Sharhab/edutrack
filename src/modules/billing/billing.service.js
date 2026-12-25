import { Subscription } from "./subscription.model.js";
import { SubPayment } from "./sub-payment.model.js";
import { SuperInvoice } from "./super-invoice.model.js";
import { School } from "../schools/school.model.js";
import { GroupSubscription } from "../school-groups/group-subscription.model.js";
import { Student } from "../students/student.model.js";
import { getEnrolmentPrice } from "./enrolment-pricing.js";
import { ApiError } from "../../utils/apiError.js";
import { randomUUID } from "node:crypto";
import {
  initializePaystackPayment,
  verifyPaystackPayment,
  handlePaystackWebhook,
} from "./paystack.service.js";

// Older imported student documents may predate the status field. Treat a
// missing/null status as active for billing; explicitly inactive, suspended
// and graduated records are never billable enrolments.
async function countBillableStudents(schoolFilter) {
  return Student.countDocuments({
    ...schoolFilter,
    $or: [
      { status: "active" },
      { status: { $exists: false } },
      { status: null },
    ],
  });
}

function generateInvoiceNumber() {
  return `INV-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

async function ensureSchool(schoolId) {
  const school = await School.findById(schoolId);

  if (!school) {
    throw new ApiError(404, "School not found");
  }

  return school;
}

async function ensureSubscriptionBelongsToSchool(subscriptionId, schoolId) {
  if (!subscriptionId) return null;

  const subscription = await Subscription.findOne({
    _id: subscriptionId,
    schoolId,
  });

  if (!subscription) {
    throw new ApiError(
      400,
      "The selected subscription does not belong to this school"
    );
  }

  return subscription;
}


export async function syncSchoolFromSubscription(schoolId) {
  const now = new Date();
  const school = await School.findById(schoolId);

  if (!school) return null;

  // A newly registered paid school stays in setup-only pending state until
  // Paystack confirms payment. Do not convert this state to expired merely
  // because no active subscription exists yet.
  if (
    school.subscriptionStatus === "pending" &&
    school.billingStatus === "pending_payment" &&
    school.onboardingStatus === "pending"
  ) {
    school.isActive = true;
    await school.save();
    return school;
  }

  // Preserve an intentional administrative block.
  if (school.billingStatus === "blocked") {
    school.isActive = false;
    await school.save();
    return school;
  }

  const subscription = await Subscription.findOne({
    schoolId: school._id,
    status: "active",
    $and: [
      {
        $or: [
          { startsAt: null },
          { startsAt: { $lte: now } },
        ],
      },
      {
        expiresAt: { $gt: now },
      },
    ],
  }).sort({ expiresAt: -1, createdAt: -1 });

  if (subscription) {
    school.plan = subscription.plan;
    school.billingCycle = subscription.billingCycle;
    school.subscriptionStatus = "active";
    school.billingStatus = "active";
    school.subscriptionStartedAt = subscription.startsAt;
    school.subscriptionExpiresAt = subscription.expiresAt;
    school.trialStartAt = null;
    school.trialEndsAt = null;
    school.isActive = true;
    school.onboardingStatus = "active";

    await school.save();
    return school;
  }

  // Look for a valid trial subscription in the subscription collection.
  const trial = await Subscription.findOne({
    schoolId: school._id,
    status: "trial",
    isTrial: true,
    trialEndsAt: { $gt: now },
  }).sort({ trialEndsAt: -1, createdAt: -1 });

  if (trial) {
    school.plan = trial.plan;
    school.billingCycle = trial.billingCycle;
    school.subscriptionStatus = "trial";
    school.billingStatus = "trial";
    school.trialStartAt = trial.startsAt || trial.createdAt;
    school.trialEndsAt = trial.trialEndsAt;
    school.subscriptionStartedAt = trial.startsAt || trial.createdAt;
    school.subscriptionExpiresAt = null;
    school.isActive = true;
    school.onboardingStatus = "active";

    await school.save();
    return school;
  }

  // Compatibility for schools whose trial exists only on the School record.
  if (
    school.subscriptionStatus === "trial" &&
    school.trialEndsAt &&
    new Date(school.trialEndsAt) > now
  ) {
    school.billingStatus = "trial";
    school.isActive = true;
    school.onboardingStatus = "active";

    await school.save();
    return school;
  }

  // No current paid subscription or valid trial remains.
  school.subscriptionStatus = "expired";
  school.billingStatus = "expired";
  school.isActive = false;
  school.onboardingStatus = "suspended";

  await school.save();
  return school;
}



export async function ensureNoActiveSubscription(
  schoolId
) {
  const active =
    await Subscription.findOne({
      schoolId,
      status: "active",
    });

  if (
    active &&
    active.expiresAt &&
    new Date(active.expiresAt) >
      new Date()
  ) {
    throw new ApiError(
      400,
      "School already has an active subscription"
    );
  }
}

/**
 * =========================================
 * INITIALIZE RENEWAL PAYMENT
 * =========================================
 */

async function initializeSubscriptionCheckout(user, payload, action) {
  const schoolId = user?.schoolId;

  if (!schoolId) {
    throw new ApiError(403, "School context missing");
  }

  if (!["upgrade", "renewal"].includes(action)) {
    throw new ApiError(400, "Invalid subscription payment action");
  }

  const school = await School.findById(schoolId);

  if (!school) {
    throw new ApiError(404, "School not found");
  }

  // Find the current active or trial subscription first.
  let currentSubscription;

if (action === "upgrade") {
  const now = new Date();

  currentSubscription = await Subscription.findOne({
    schoolId: school._id,
    status: "active",
    isTrial: { $ne: true },
    expiresAt: { $gt: now },
  }).sort({ expiresAt: -1, createdAt: -1 });

  if (!currentSubscription) {
    throw new ApiError(
      400,
      "Only an active, unexpired paid subscription can be upgraded."
    );
  }

  if (school.billingStatus === "blocked") {
    throw new ApiError(
      403,
      "This school's billing account is blocked. Contact support."
    );
  }

  const pendingUpgradePayment = await SubPayment.findOne({
    schoolId: school._id,
    status: { $in: ["pending", "processing"] },
    "metadata.purpose": "edutrack_subscription",
    "metadata.action": "upgrade",
  });

  if (pendingUpgradePayment) {
    throw new ApiError(
      409,
      "An upgrade payment is already awaiting confirmation. Resolve that payment before starting another upgrade."
    );
  }
} else {
  currentSubscription = await Subscription.findOne({
    schoolId: school._id,
    status: { $in: ["active", "trial"] },
  }).sort({ expiresAt: -1, createdAt: -1 });

  if (!currentSubscription) {
    currentSubscription = await Subscription.findOne({
      schoolId: school._id,
      status: "pending",
    }).sort({ createdAt: -1 });
  }
}


  const plan = String(
    payload.plan ||
      currentSubscription?.plan ||
      school.plan ||
      ""
  ).trim().toLowerCase();

  const billingCycle = String(
    payload.billingCycle ||
      currentSubscription?.billingCycle ||
      school.billingCycle ||
      "monthly"
  ).trim().toLowerCase();

  // Once any student records exist, the live roster is authoritative.
  // This preserves a genuine zero-active-student count instead of reviving
  // a stale onboarding estimate after students become inactive/graduated.
  const [studentRecordCount, activeStudentCount] = await Promise.all([
    Student.countDocuments({ schoolId: school._id }),
    countBillableStudents({ schoolId: school._id }),
  ]);
  const studentCount =
    studentRecordCount > 0
      ? activeStudentCount
      : Number(school.declaredStudentCount || 0);
  const quote = getEnrolmentPrice(studentCount, billingCycle);

  if (!quote.supported) {
    throw new ApiError(
      400,
      quote.customPricingRequired
        ? "Schools with more than 2,000 students require custom pricing. Please contact EduTrack."
        : quote.reason || "A valid student count is required."
    );
  }

  const amount = quote.amount;

  if (action === "upgrade" && !currentSubscription) {
    throw new ApiError(
      400,
      "No existing subscription found. Use the subscription checkout instead."
    );
  }

  // Reuse an existing Paystack checkout for the same plan and cycle.
  // This prevents repeated taps/retries from creating duplicate payment records.
  if (action === "renewal") {
    const existingCheckout = await SubPayment.findOne({
      schoolId: school._id,
      status: { $in: ["pending", "processing"] },
      "metadata.purpose": "edutrack_subscription",
      "metadata.action": "renewal",
    }).sort({ createdAt: -1 });

    if (existingCheckout) {
      // Enrolment can change while a checkout is pending. Reuse the
      // authorization URL only when the amount still matches the latest
      // server-side quote; otherwise keep the old reference locked until
      // Paystack confirms its final status.
      const sameSelection =
        String(existingCheckout.metadata?.plan) === plan &&
        String(existingCheckout.metadata?.billingCycle) === billingCycle &&
        Number(existingCheckout.amount) === amount;

      const existingUrl =
        existingCheckout.gatewayResponse?.authorizationUrl;

      if (sameSelection && existingCheckout.status === "pending" && existingUrl) {
        return {
          authorizationUrl: existingUrl,
          reference: existingCheckout.reference,
          paymentId: existingCheckout._id,
          subscriptionId: existingCheckout.subscriptionId,
          amount: existingCheckout.amount,
          currency: existingCheckout.currency || "NGN",
          plan,
          billingCycle,
          action,
          reused: true,
        };
      }

      // A timeout can leave a durable processing record even when the client
      // never received Paystack's authorization URL. Resolve that exact
      // reference before permitting another checkout.
      if (existingCheckout.reference) {
        let verification;
        try {
          verification = await verifyPaystackPayment(existingCheckout.reference);
        } catch (error) {
          console.error("SUBSCRIPTION CHECKOUT RECONCILIATION CHECK FAILED:", {
            schoolId: String(school._id),
            paymentId: String(existingCheckout._id),
            reference: existingCheckout.reference,
            message: error?.message,
          });
          throw new ApiError(
            409,
            "The previous checkout status could not be confirmed with Paystack. No new payment was created. Please retry verification shortly or contact support."
          );
        }

        const transaction = verification?.data;
        const verifiedReference = String(transaction?.reference || "");
        const gatewayStatus = String(transaction?.status || "").toLowerCase();

        if (
          verification?.status === true &&
          verifiedReference === String(existingCheckout.reference) &&
          gatewayStatus === "success"
        ) {
          // The webhook handler repeats Paystack verification and performs
          // the normal idempotent, transactional subscription reconciliation.
          await handlePaystackWebhook({
            event: "charge.success",
            data: transaction,
          });

          throw new ApiError(
            409,
            "The previous payment has been verified and applied. Refresh billing to see the updated subscription."
          );
        }

        if (
          verification?.status === true &&
          verifiedReference === String(existingCheckout.reference) &&
          ["failed", "abandoned"].includes(gatewayStatus)
        ) {
          if (existingCheckout.status === "success") {
            throw new ApiError(
              409,
              "EduTrack has already recorded this payment as successful. Contact support for reconciliation before starting another checkout."
            );
          }

          existingCheckout.status = gatewayStatus;
          existingCheckout.failedAt = new Date();
          existingCheckout.gatewayResponse = {
            ...(existingCheckout.gatewayResponse?.toObject?.() ||
              existingCheckout.gatewayResponse ||
              {}),
            verificationStatus: gatewayStatus,
            verifiedReference,
            verifiedAt: new Date(),
          };
          await existingCheckout.save();
          // A definitive failure is safe to retry with a new reference.
        } else {
          throw new ApiError(
            409,
            "The previous Paystack checkout is still pending or cannot yet be confirmed. No new payment was created. Retry verification shortly."
          );
        }
      } else {
        throw new ApiError(
          409,
          "A previous subscription checkout has no payment reference and needs support reconciliation."
        );
      }
    }
  }

  // Do not deactivate or modify an existing active subscription
  // before the new payment has been verified.
  let paymentSubscription;

  if (action === "upgrade" || !currentSubscription) {
    paymentSubscription = await Subscription.create({
      schoolId: school._id,
      plan,
      billingCycle,
      amount,
      status: "pending",
      isTrial: false,
      trialEndsAt: null,
      startsAt: null,
      expiresAt: null,
      enabledModules: [],
    });
  } else {
    paymentSubscription = currentSubscription;

    // Only update an already-pending subscription.
    if (paymentSubscription.status === "pending") {
      paymentSubscription.plan = plan;
      paymentSubscription.billingCycle = billingCycle;
      paymentSubscription.amount = amount;

      await paymentSubscription.save();
    }
  }

  // Generate the EduTrack reference before contacting Paystack.
  const reference = `EDUTRACK-${randomUUID()}`;

  // Create the payment record first.
  // This gives us a durable payment ID for reconciliation.
const paymentRecord = await SubPayment.create({
  schoolId: school._id,
  subscriptionId: paymentSubscription._id,
  amount,
  currency: "NGN",
  method: "paystack",
  reference,
  status: "pending",
  initiatedAt: new Date(),
  metadata: {
    purpose: "edutrack_subscription",
    action,
    schoolId: String(school._id),
    subscriptionId: String(paymentSubscription._id),
    upgradeFromSubscriptionId:
      action === "upgrade"
        ? String(currentSubscription._id)
        : null,
    plan,
    billingCycle,
  },
});
  // Store the payment's own ID in its metadata.
  paymentRecord.metadata = {
    ...(paymentRecord.metadata?.toObject?.() ||
      paymentRecord.metadata ||
      {}),
    paymentId: String(paymentRecord._id),
  };

  await paymentRecord.save();

  try {
    const payment = await initializePaystackPayment({
      email: school.email,
      amount,
      plan,
      billingCycle,
      reference,
      callbackUrl: payload.callbackUrl,

      metadata: {
  purpose: "edutrack_subscription",
  action,
  schoolId: String(school._id),
  subscriptionId: String(paymentSubscription._id),
  paymentId: String(paymentRecord._id),
  upgradeFromSubscriptionId:
    action === "upgrade"
      ? String(currentSubscription._id)
      : null,
  plan,
  billingCycle,
},
    });

    // Ensure Paystack returned the exact reference we created.
    if (
      !payment?.authorizationUrl ||
      !payment?.reference ||
      payment.reference !== reference
    ) {
      throw new ApiError(
        502,
        "Paystack checkout response could not be confirmed. Contact support before retrying."
      );
    }

    paymentRecord.status = "pending";

    paymentRecord.gatewayResponse = {
      stage: "initialization",
      status: "initialized",
      reference: payment.reference,
      accessCode: payment.accessCode || null,
      authorizationUrl: payment.authorizationUrl,
    };

    await paymentRecord.save();

    return {
      authorizationUrl: payment.authorizationUrl,
      reference: payment.reference,
      paymentId: paymentRecord._id,
      subscriptionId: paymentSubscription._id,
      amount,
      currency: "NGN",
      plan,
      billingCycle,
      action,
    };
  } catch (error) {
    // Never assume an initialization error means that
    // Paystack did not receive the request.
    const statusCode = Number(
      error?.statusCode || error?.status || 0
    );

    const isDefinitiveFailure =
      error instanceof ApiError &&
      statusCode >= 400 &&
      statusCode < 500 &&
      statusCode !== 408 &&
      statusCode !== 429;

    paymentRecord.status = isDefinitiveFailure
      ? "failed"
      : "processing";

    if (isDefinitiveFailure) {
      paymentRecord.failedAt = new Date();
    }

    paymentRecord.gatewayResponse = {
      stage: "initialization",
      status: isDefinitiveFailure
        ? "failed"
        : "requires_reconciliation",
      message: String(
        error?.message || "Paystack initialization failed"
      ).slice(0, 1000),
      statusCode: statusCode || null,
      reference,
    };

    await paymentRecord.save();

    console.error("SUBSCRIPTION PAYMENT INITIALIZATION ERROR:", {
      schoolId: String(school._id),
      paymentId: String(paymentRecord._id),
      reference,
      status: paymentRecord.status,
      message: error?.message,
    });

    if (isDefinitiveFailure) {
      throw error;
    }

    throw new ApiError(
      503,
      "Payment initialization could not be confirmed. Check payment status before retrying."
    );
  }
}


export async function initializeRenewalPayment(user, payload) {
  return initializeSubscriptionCheckout(user, payload, "renewal");
}

export async function upgradeSubscription(user, payload) {
  return initializeSubscriptionCheckout(user, payload, "upgrade");
}


export async function listInvoices() {
  return SuperInvoice.find()
    .populate(
      "schoolId",
      "name slug email"
    )
    .populate(
      "subscriptionId",
      "plan status billingCycle"
    )
    .sort({ createdAt: -1 });
}

export async function listPayments() {
  return SubPayment.find()
    .populate(
      "schoolId",
      "name slug email"
    )
    .populate(
      "subscriptionId",
      "plan status billingCycle"
    )
    .sort({
      createdAt: -1,
    });
}

export async function getSubscriptionById(id) {
  const doc = await Subscription.findById(id).populate(
    "schoolId",
    "name slug email isActive subscriptionPlan subscriptionStatus"
  );
  if (!doc) {
    throw new ApiError(404, "Subscription not found");
  }
  return doc;
}

export async function createSubscription(payload) {
  const school = await ensureSchool(payload.schoolId);
  const now = new Date();

  const startsAt = payload.startsAt
    ? new Date(payload.startsAt)
    : payload.status === "active"
      ? now
      : null;

  const expiresAt = payload.expiresAt
    ? new Date(payload.expiresAt)
    : null;

  if (payload.status === "active") {
    if (!expiresAt || expiresAt <= now) {
      throw new ApiError(
        400,
        "An active subscription must have an expiry date in the future."
      );
    }

    if (startsAt && startsAt > now) {
      throw new ApiError(
        400,
        "A subscription cannot be active before its start date."
      );
    }
  }

  if (
    payload.status === "trial" &&
    (!expiresAt || expiresAt <= now)
  ) {
    throw new ApiError(
      400,
      "A trial subscription must have an expiry date in the future."
    );
  }

  // Create the new subscription before changing existing records.
  const subscription = await Subscription.create({
    schoolId: school._id,
    plan: payload.plan,
    amount: payload.amount,
    billingCycle: payload.billingCycle,
    status: payload.status,
    isTrial: payload.status === "trial",
    trialEndsAt: payload.status === "trial" ? expiresAt : null,
    startsAt,
    expiresAt,
    notes: payload.notes || "",
  });

  // Only after creation succeeds, expire other active paid subscriptions.
  if (payload.status === "active") {
    await Subscription.updateMany(
      {
        schoolId: school._id,
        _id: { $ne: subscription._id },
        status: "active",
      },
      {
        $set: { status: "expired" },
      }
    );
  }

  await syncSchoolFromSubscription(school._id);

  return getSubscriptionById(subscription._id);
}


export async function updateSubscription(id, payload) {
  const subscription = await Subscription.findById(id);

  if (!subscription) {
    throw new ApiError(404, "Subscription not found");
  }

  const now = new Date();

  const nextStatus = payload.status ?? subscription.status;
  const nextStartsAt = Object.prototype.hasOwnProperty.call(
    payload,
    "startsAt"
  )
    ? payload.startsAt
      ? new Date(payload.startsAt)
      : null
    : subscription.startsAt;

  const nextExpiresAt = Object.prototype.hasOwnProperty.call(
    payload,
    "expiresAt"
  )
    ? payload.expiresAt
      ? new Date(payload.expiresAt)
      : null
    : subscription.expiresAt;

  if (nextStatus === "active") {
    if (!nextExpiresAt || nextExpiresAt <= now) {
      throw new ApiError(
        400,
        "An active subscription must have an expiry date in the future."
      );
    }

    if (nextStartsAt && nextStartsAt > now) {
      throw new ApiError(
        400,
        "A subscription cannot be active before its start date."
      );
    }
  }

  if (nextStatus === "trial" && (!nextExpiresAt || nextExpiresAt <= now)) {
    throw new ApiError(
      400,
      "A trial subscription must have an expiry date in the future."
    );
  }

  const fields = ["plan", "amount", "billingCycle", "status", "notes"];

  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(payload, field)) {
      subscription[field] = payload[field];
    }
  }

  subscription.startsAt = nextStartsAt;
  subscription.expiresAt = nextExpiresAt;
  subscription.isTrial = nextStatus === "trial";
  subscription.trialEndsAt =
    nextStatus === "trial" ? nextExpiresAt : null;

  if (nextStatus === "active") {
    // Do not leave two paid subscriptions active for the same school.
    await Subscription.updateMany(
      {
        schoolId: subscription.schoolId,
        _id: { $ne: subscription._id },
        status: "active",
        expiresAt: { $gt: now },
      },
      { $set: { status: "expired" } }
    );
  }

  await subscription.save();
  await syncSchoolFromSubscription(subscription.schoolId);

  return getSubscriptionById(subscription._id);
}



export async function deleteSubscription(id) {
  const doc = await Subscription.findByIdAndDelete(id);

  if (!doc) {
    throw new ApiError(404, "Subscription not found");
  }

  await syncSchoolFromSubscription(doc.schoolId);

  return { deleted: true };
}




export async function getPaymentById(id) {
  const doc = await SubPayment.findById(id)
    .populate("schoolId", "name slug email")
    .populate("subscriptionId", "plan status billingCycle");

  if (!doc) {
    throw new ApiError(404, "Payment not found");
  }

  return doc;
}

export async function createManualPayment(payload) {
  const school = await ensureSchool(payload.schoolId);
  await ensureSubscriptionBelongsToSchool(
    payload.subscriptionId,
    school._id
  );

  // A manual payment is an accounting record, not proof of an active
  // entitlement period. Subscription dates/status are managed separately.
  const doc = await SubPayment.create({
    schoolId: school._id,
    subscriptionId: payload.subscriptionId || null,
    amount: payload.amount,
    currency: payload.currency || "NGN",
    method: payload.method,
    reference: payload.reference || "",
    status: payload.status,
    paidAt: payload.status === "success" ? new Date() : null,
  });

  return getPaymentById(doc._id);
}

export async function createInvoice(payload) {
  const school = await ensureSchool(payload.schoolId);
  await ensureSubscriptionBelongsToSchool(
    payload.subscriptionId,
    school._id
  );

  const doc = await SuperInvoice.create({
    schoolId: payload.schoolId,
    subscriptionId: payload.subscriptionId || null,
    invoiceNumber: generateInvoiceNumber(),
    amount: payload.amount,
    dueDate: payload.dueDate || null,
    description: payload.description || "",
  });

  return getInvoiceById(doc._id);
}


/**
 * =========================================
 * SCHOOL BILLING HISTORY
 * =========================================
 */
export async function getBillingHistory(user) {
  const schoolId = user?.schoolId;

  if (!schoolId) {
    throw new ApiError(403, "School context missing");
  }

  const [payments, subscriptions, invoices] = await Promise.all([
    SubPayment.find({ schoolId }).sort({ createdAt: -1 }).lean(),
    Subscription.find({ schoolId }).sort({ createdAt: -1 }).lean(),
    SuperInvoice.find({ schoolId }).sort({ createdAt: -1 }).lean(),
  ]);

  /**
   * =========================
   * 🔥 TIMELINE MERGE (NEW UPGRADE)
   * =========================
   */
  const timeline = [
    ...payments.map((p) => ({
      type: "payment",
      data: p,
    })),
    ...subscriptions.map((s) => ({
      type: "subscription",
      data: s,
    })),
    ...invoices.map((i) => ({
      type: "invoice",
      data: i,
    })),
  ].sort(
    (a, b) =>
      new Date(b.data.createdAt) - new Date(a.data.createdAt)
  );

  return {
    timeline,
    summary: {
      totalPayments: payments.length,
      totalSubscriptions: subscriptions.length,
      totalInvoices: invoices.length,
    },
  };
}

/**
 * =========================================
 * CURRENT BILLING
 * =========================================
 */

export async function getCurrentBilling(schoolId) {
  const school = await School.findById(schoolId);

  if (!school) {
    throw new ApiError(404, "School not found");
  }

  // Report-card-only schools do not have a platform subscription. Keep
  // current billing screens healthy without creating or syncing one.
  if (!school.groupId && school.billingMode === "report_card_only") {
    const [studentRecordCount, activeStudentCount] = await Promise.all([
      Student.countDocuments({ schoolId: school._id }),
      countBillableStudents({ schoolId: school._id }),
    ]);
    const studentCount = studentRecordCount > 0
      ? activeStudentCount
      : Number(school.declaredStudentCount || 0);
    return {
      plan: school.plan,
      billingCycle: "termly",
      subscriptionStatus: "inactive",
      billingStatus: "active",
      onboardingStatus: school.onboardingStatus,
      isActive: school.isActive,
      isTrial: false,
      trialStartAt: null,
      trialEndsAt: null,
      daysLeft: null,
      subscriptionStartedAt: null,
      subscriptionExpiresAt: null,
      billingMode: "report_card_only",
      reportCardBilling: true,
      pricingQuotes: {
        termly: getEnrolmentPrice(studentCount, "termly"),
      },
      studentPlan: {
        studentCount,
        currentPlan: String(school.plan || "starter").toLowerCase(),
        planLimit: null,
        requiredPlan: null,
        needsPlanUpgrade: false,
      },
    };
  }

  // Group branches never have individual subscriptions. Do not run the
  // standalone synchronizer here: it would mark a newly created branch as
  // expired/inactive and invalidate its signed branch context. Group billing
  // is evaluated once against active enrolment across every active branch.
  if (school.groupId) {
    const now = new Date();
    const branches = await School.find({
      groupId: school.groupId,
      isActive: true,
    }).select("_id").lean();
    const branchIds = branches.map((branch) => branch._id);
    const [activeStudentCount, groupSubscription] = await Promise.all([
      branchIds.length
        ? countBillableStudents({ schoolId: { $in: branchIds } })
        : 0,
      GroupSubscription.findOne({
        groupId: school.groupId,
        status: "active",
        startsAt: { $lte: now },
        expiresAt: { $gt: now },
      }).sort({ expiresAt: -1, createdAt: -1 }).lean(),
    ]);

    const daysLeft = groupSubscription?.expiresAt
      ? Math.max(0, Math.ceil(
          (new Date(groupSubscription.expiresAt).getTime() - now.getTime()) /
            (1000 * 60 * 60 * 24)
        ))
      : null;

    const pricingQuotes = Object.fromEntries(
      ["monthly", "termly", "annually"].map((cycle) => [
        cycle,
        getEnrolmentPrice(activeStudentCount, cycle),
      ])
    );

    const groupBillingStatus = groupSubscription
      ? "active"
      : activeStudentCount === 0
        ? "group_empty"
        : "group_payment_required";

    return {
      plan: school.plan,
      billingCycle: groupSubscription?.billingCycle || school.billingCycle,
      subscriptionStatus: groupBillingStatus,
      billingStatus: groupBillingStatus,
      onboardingStatus: school.onboardingStatus,
      isActive: school.isActive,
      isTrial: false,
      trialStartAt: null,
      trialEndsAt: null,
      daysLeft,
      subscriptionStartedAt: groupSubscription?.startsAt || null,
      subscriptionExpiresAt: groupSubscription?.expiresAt || null,
      billingMode: "group",
      groupId: String(school.groupId),
      activeStudentCount,
      groupSubscriptionRequired: activeStudentCount > 0 && !groupSubscription,
      pricingQuotes,
      studentPlan: {
        studentCount: activeStudentCount,
        currentPlan: String(school.plan || "starter").toLowerCase(),
        planLimit: null,
        requiredPlan: null,
        needsPlanUpgrade: false,
      },
    };
  }

  const syncedSchool = await syncSchoolFromSubscription(schoolId);

  if (!syncedSchool) {
    throw new ApiError(404, "School not found");
  }

  const now = Date.now();
  const isTrial = syncedSchool.subscriptionStatus === "trial";

  const relevantEndDate = isTrial
    ? syncedSchool.trialEndsAt
    : syncedSchool.subscriptionExpiresAt;

  const daysLeft = relevantEndDate
    ? Math.max(
        0,
        Math.ceil(
          (new Date(relevantEndDate).getTime() - now) /
            (1000 * 60 * 60 * 24)
        )
      )
    : null;

  // Student plan guidance is advisory: existing schools remain active
  // and retain access while they review the recommended upgrade.
  const [studentRecordCount, activeStudentCount] = await Promise.all([
    Student.countDocuments({ schoolId: syncedSchool._id }),
    countBillableStudents({ schoolId: syncedSchool._id }),
  ]);
  // The declared count is only an onboarding fallback before the first
  // student record is created. Thereafter, the active roster is authoritative.
  const studentCount =
    studentRecordCount > 0
      ? activeStudentCount
      : Number(syncedSchool.declaredStudentCount || 0);

  const pricingQuotes = Object.fromEntries(
    ["monthly", "termly", "annually"].map((cycle) => [
      cycle,
      getEnrolmentPrice(studentCount, cycle),
    ])
  );

  const currentPlan = String(syncedSchool.plan || "starter").toLowerCase();
  // Growth is temporarily flexible: schools may keep using it above
  // 1,000 students while we review the long-term plan limits.
  // Premium remains available as an optional higher-tier plan.
  const planLimits = {
    starter: 200,
    growth: null,
    premium: null,
  };
  const planRank = { starter: 1, growth: 2, premium: 3 };
  const currentLimit = Object.prototype.hasOwnProperty.call(planLimits, currentPlan)
    ? planLimits[currentPlan]
    : planLimits.starter;

  // Only Starter schools receive an automatic plan recommendation.
  // Growth schools are not pushed to Premium based on student count.
  const requiredPlan = studentCount > 200 ? "growth" : null;

  const needsPlanUpgrade =
    Boolean(requiredPlan) &&
    (planRank[currentPlan] || 0) < planRank[requiredPlan];

  return {
    plan: syncedSchool.plan,
    billingCycle: syncedSchool.billingCycle,
    subscriptionStatus: syncedSchool.subscriptionStatus,
    billingStatus: syncedSchool.billingStatus,
    onboardingStatus: syncedSchool.onboardingStatus,
    isActive: syncedSchool.isActive,
    isTrial,
    trialStartAt: syncedSchool.trialStartAt,
    trialEndsAt: syncedSchool.trialEndsAt,
    daysLeft,
    subscriptionStartedAt: syncedSchool.subscriptionStartedAt,
    subscriptionExpiresAt: syncedSchool.subscriptionExpiresAt,
    pricingQuotes,
    studentPlan: {
      studentCount,
      currentPlan,
      planLimit: currentLimit,
      requiredPlan: needsPlanUpgrade ? requiredPlan : null,
      needsPlanUpgrade,
    },
  };
}

export async function getInvoiceById(id) {
  const doc = await SuperInvoice.findById(id)
    .populate("schoolId", "name slug email")
    .populate("subscriptionId", "plan status billingCycle");

  if (!doc) {
    throw new ApiError(404, "Invoice not found");
  }

  return doc;
}

export async function listSubscriptions() {
  return Subscription.find()
    .populate(
      "schoolId",
      "name slug email plan subscriptionStatus"
    )
    .sort({ createdAt: -1 });
}

