import { initializeGroupSubscriptionCheckout } from "./group-checkout.service.js";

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
