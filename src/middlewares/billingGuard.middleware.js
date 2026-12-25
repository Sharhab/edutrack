import { School } from "../modules/schools/school.model.js";
import { SubPayment } from "../modules/billing/sub-payment.model.js";
import { GroupSubscription } from "../modules/school-groups/group-subscription.model.js";
import { Student } from "../modules/students/student.model.js";

export async function billingGuard(req, res, next) {
  try {
    const schoolId = req.user?.schoolId || req.tenant?.schoolId;

    if (!schoolId) {
      return res.status(403).json({
        success: false,
        message: "School context missing",
      });
    }

    const school = await School.findById(schoolId);

    if (!school) {
      return res.status(404).json({
        success: false,
        message: "School not found",
      });
    }

    const now = new Date();

    // Group branches are billed only through their parent group. Never
    // fall back to an individual school subscription or trial for them.
    if (school.groupId) {
      const [groupSubscription, branchIds] = await Promise.all([
        GroupSubscription.findOne({
          groupId: school.groupId,
          status: "active",
          startsAt: { $lte: now },
          expiresAt: { $gt: now },
        }).sort({ expiresAt: -1, createdAt: -1 }),
        School.find({ groupId: school.groupId, isActive: true }).distinct("_id"),
      ]);

      // A group with no actual active student records can create, configure,
      // and switch between empty branches without a subscription.
      const activeStudentCount = branchIds.length
        ? await Student.countDocuments({ schoolId: { $in: branchIds }, $or: [{ status: "active" }, { status: { $exists: false } }, { status: null }] })
        : 0;

      if (activeStudentCount === 0) {
        req.school = school;
        req.billing = {
          status: "empty_group",
          billingMode: "group",
          groupId: String(school.groupId),
          isTrial: false,
          paymentRequired: false,
          activeStudentCount: 0,
        };
        return next();
      }

      if (!groupSubscription) {
        return res.status(403).json({
          success: false,
          code: "GROUP_SUBSCRIPTION_REQUIRED",
          message: "Your group now has active students. The group owner must review the combined enrolment and activate the group subscription to continue.",
          paymentRequired: true,
          activeStudentCount,
        });
      }

      req.school = school;
      req.billing = {
        status: "active",
        billingMode: "group",
        groupId: String(school.groupId),
        isTrial: false,
        paymentRequired: false,
        activeStudentCount,
        daysLeft: Math.max(0, Math.ceil((new Date(groupSubscription.expiresAt).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))),
      };
      return next();
    }

    // An explicit platform billing block is an administrative restriction,
    // not ordinary subscription expiry. Never restore access through renewal UX.
    if (school.billingStatus === "blocked") {
      return res.status(403).json({
        success: false,
        code: "SCHOOL_BILLING_BLOCKED",
        message: "This school workspace has been blocked by EduTrack. Please contact support.",
      });
    }

    // New report-card-only tenants receive normal platform access. Report-card
    // payment is enforced at report-card generation/export, not here.
    if (school.billingMode === "report_card_termly") {
      req.school = school;
      req.billing = {
        status: "active",
        billingMode: "report_card_termly",
        isTrial: false,
        paymentRequired: false,
        daysLeft: null,
      };
      return next();
    }

    // A verified termly payment without configured closing dates is a
    // paid setup state, not an expired subscription. Only the school admin
    // may enter the academic setup routes until activation is finalized.
    const pendingPaidTermlySetup =
      school.onboardingStatus === "payment_initiated" &&
      school.subscriptionStatus === "pending" &&
      school.billingStatus === "pending_payment" &&
      school.billingCycle === "termly" &&
      await SubPayment.exists({
        schoolId: school._id,
        status: "success",
        reconciled: false,
        "metadata.purpose": "edutrack_subscription",
        "metadata.action": "new_subscription",
        "metadata.billingCycle": "termly",
      });

    if (pendingPaidTermlySetup) {
      const isAcademicSetupRoute =
        /^\/(sessions|terms)(?:\/|$)/.test(req.path);

      if (req.user?.role === "school_admin" && isAcademicSetupRoute) {
        req.school = school;
        req.billing = {
          status: "payment_verified_setup_required",
          isTrial: false,
          setupOnly: true,
          daysLeft: null,
        };
        return next();
      }

      return res.status(403).json({
        success: false,
        code: "PAID_SETUP_REQUIRED",
        message:
          "Your payment is verified. Complete your academic session and term closing dates to unlock the full school dashboard.",
        setupRequired: true,
        allowedRoutes: ["/sessions", "/terms"],
      });
    }

    // Newly registered paid schools may sign in before payment so they can
    // complete a tightly limited setup checklist. Operational modules remain
    // blocked until Paystack confirms the subscription.
    const unpaidOnboarding =
      school.subscriptionStatus === "pending" &&
      school.billingStatus === "pending_payment" &&
      school.onboardingStatus === "pending";

    if (unpaidOnboarding) {
      const method = String(req.method || "").toUpperCase();
      let path = String(req.path || "") || "/";
      while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
      const setupRoute =
        (path === "/settings/school-profile" && ["GET", "PUT"].includes(method)) ||
        (/^\/sessions(?:\/[^/]+(?:\/set-current)?)?$/.test(path) && ["GET", "POST", "PATCH"].includes(method)) ||
        (/^\/terms(?:\/[^/]+(?:\/set-current)?)?$/.test(path) && ["GET", "POST", "PATCH"].includes(method)) ||
        ((path === "/classes" || path === "/classes/bulk-upsert" || /^\/classes\/[^/]+$/.test(path)) &&
          (method === "GET" || method === "POST" && path !== "/classes/undefined" || method === "PUT" && /^\/classes\/[^/]+$/.test(path))) ||
        ((path === "/subjects" || path === "/subjects/bulk" || /^\/subjects\/[^/]+$/.test(path)) &&
          (method === "GET" || method === "POST" || method === "PUT" && /^\/subjects\/[^/]+$/.test(path))) ||
        ((path === "/students" || path === "/students/bulk-upsert" || path === "/students/import/preview" ||
          path === "/students/import/execute" || /^\/students\/class\/[^/]+$/.test(path) || /^\/students\/[^/]+$/.test(path)) &&
          (method === "GET" || method === "POST" || method === "PUT" && /^\/students\/[^/]+$/.test(path))) ||
        ((path === "/teachers" || path === "/teachers/bulk" || /^\/teachers\/[^/]+$/.test(path)) &&
          (method === "GET" || method === "POST" || method === "PUT" && /^\/teachers\/[^/]+$/.test(path))) ||
        (["/data-import/students/preview", "/data-import/students/execute"].includes(path) && method === "POST");

      if (req.user?.role === "school_admin" && setupRoute) {
        req.school = school;
        req.billing = {
          status: "pending_payment",
          isTrial: false,
          setupOnly: true,
          paymentRequired: true,
          daysLeft: null,
        };
        return next();
      }

      return res.status(403).json({
        success: false,
        code: "PAYMENT_REQUIRED",
        message: "Your school account is created. Complete payment to unlock attendance, results, fees, report cards and the rest of EduTrack. You can continue with the limited school setup first.",
        paymentRequired: true,
        setupOnly: true,
        allowedRoutes: ["/settings/school-profile", "/sessions", "/terms", "/classes", "/subjects", "/students", "/teachers", "/data-import"],
      });
    }

    const trialExpired =
      school.subscriptionStatus === "trial" &&
      (!school.trialEndsAt || new Date(school.trialEndsAt) <= now);

    const paidSubscriptionExpired =
      ["active", "past_due"].includes(school.subscriptionStatus) &&
      (!school.subscriptionExpiresAt ||
        new Date(school.subscriptionExpiresAt) <= now);

    const subscriptionBlocked = [
      "expired",
      "cancelled",
      "suspended",
    ].includes(school.subscriptionStatus);

    if (trialExpired || paidSubscriptionExpired || subscriptionBlocked) {
      // Expiry is a billing restriction, not a platform deactivation.
      // Keep the tenant resolvable so its administrator can open the
      // dashboard and billing page, review school information, and renew.
      // All setup writes and operational modules remain blocked.
      school.billingStatus = "expired";
      school.subscriptionStatus = "expired";
      if (school.onboardingStatus !== "suspended") {
        school.onboardingStatus = "active";
      }
      school.isActive = true;
      school.isTrial = false;
      await school.save();

      const method = String(req.method || "").toUpperCase();
      let path = String(req.path || "") || "/";
      while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
      const dashboardReadRoute =
        req.user?.role === "school_admin" &&
        method === "GET" &&
        (
          path === "/dashboard/school-admin" ||
          path === "/sessions" ||
          path === "/terms" ||
          path === "/classes" ||
          path === "/students" ||
          path === "/settings/school-profile"
        );

      if (dashboardReadRoute) {
        req.school = school;
        req.billing = {
          status: "expired",
          billingMode: "legacy_subscription",
          isTrial: false,
          paymentRequired: true,
          readOnly: true,
          daysLeft: 0,
        };
        return next();
      }

      return res.status(403).json({
        success: false,
        code: trialExpired ? "TRIAL_EXPIRED" : "SUBSCRIPTION_REQUIRED",
        message: trialExpired
          ? "Your free trial has expired. You can view your dashboard, but renew to use school operations."
          : "Your school's subscription has expired. You can view your dashboard, but renew to continue school operations.",
        paymentRequired: true,
        readOnly: true,
        allowedRoutes: ["/dashboard/school-admin", "/sessions", "/terms", "/settings/school-profile", "/billing/current", "/billing/upgrade"],
      });
    }

    req.school = school;
    req.billing = {
      status: school.subscriptionStatus || school.billingStatus,
      isTrial: school.subscriptionStatus === "trial",
      daysLeft:
        school.subscriptionStatus === "trial" && school.trialEndsAt
          ? Math.max(
              0,
              Math.ceil(
                (new Date(school.trialEndsAt).getTime() - now.getTime()) /
                  (1000 * 60 * 60 * 24)
              )
            )
          : null,
    };

    return next();
  } catch (error) {
    console.error("❌ BILLING GUARD ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Billing check failed",
    });
  }
}
