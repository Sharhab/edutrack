import { getGroupBillingQuote } from "./group-billing.service.js";

export async function getGroupBillingQuoteHandler(req, res, next) {
  try {
    if (!["owner", "group_admin"].includes(req.groupMembership?.role)) {
      return res.status(403).json({
        success: false,
        message: "Only the group owner or a group administrator can view group billing.",
      });
    }
    const billingCycle = String(req.query.billingCycle || "termly").trim().toLowerCase();
    const data = await getGroupBillingQuote(req.schoolGroup._id, billingCycle);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}
