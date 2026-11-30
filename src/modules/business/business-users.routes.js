import express from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { requireBusiness, requireBusinessPermission } from "./business-access.js";
import { businessUsersHandler, updateBusinessUserHandler } from "./business-users.controller.js";

const router = express.Router({ mergeParams: true });
router.use(requireBusiness);
router.get("/staff", requireBusinessPermission("business.manage_users"), asyncHandler(businessUsersHandler));
router.post("/staff", requireBusinessPermission("business.manage_users"), asyncHandler(businessUsersHandler));
router.patch("/staff/:membershipId", requireBusinessPermission("business.manage_users"), asyncHandler(updateBusinessUserHandler));

export default router;
