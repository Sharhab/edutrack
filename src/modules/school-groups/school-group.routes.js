import { createSchoolGroup } from "./school-group-create.controller.js";
import { createGroupBranch } from "./school-group-branch.controller.js";
import { getGroupBillingQuoteHandler } from "./group-billing.controller.js";
import { initializeGroupCheckoutHandler, verifyGroupCheckoutHandler } from "./group-checkout.controller.js";
import { switchGroupBranchContext, returnToHomeSchoolContext } from "./group-context.controller.js";
import express from "express";
import {
  getGroupBranch,
  getSchoolGroup,
  listGroupBranches,
  listMySchoolGroups,
} from "./school-group.controller.js";
import {
  requireGroupBranchAccess,
  requireGroupMembership,
} from "./group-access.middleware.js";

const router = express.Router();

// The parent router applies protect before mounting this router.
router.post("/", createSchoolGroup);
router.get("/mine", listMySchoolGroups);
router.get("/:groupId", requireGroupMembership(), getSchoolGroup);
router.get("/:groupId/billing/quote", requireGroupMembership(), getGroupBillingQuoteHandler);
router.post("/:groupId/billing/checkout", requireGroupMembership(), initializeGroupCheckoutHandler);
router.get("/:groupId/billing/verify/:reference", requireGroupMembership(), verifyGroupCheckoutHandler);
router.get("/:groupId/branches", requireGroupMembership(), listGroupBranches);
router.post("/:groupId/branches", requireGroupMembership(), createGroupBranch);
router.post(
  "/:groupId/branches/:branchId/switch-context",
  requireGroupMembership(),
  requireGroupBranchAccess(),
  switchGroupBranchContext
);
router.post("/:groupId/return-home", requireGroupMembership({ allowSuspended: true }), returnToHomeSchoolContext);
router.get(
  "/:groupId/branches/:branchId",
  requireGroupMembership(),
  requireGroupBranchAccess(),
  getGroupBranch
);

export default router;
