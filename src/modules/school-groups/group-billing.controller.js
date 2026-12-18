import { getGroupBillingQuote } from "./group-billing.service.js";

export async function getGroupBillingQuoteHandler(req, res, next) {
  try {
    const billingCycle = String(req.query.billingCycle || "termly").trim().toLowerCase();
    const data = await getGroupBillingQuote(req.schoolGroup._id, billingCycle);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}
