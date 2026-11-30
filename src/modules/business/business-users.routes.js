import express from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { requireBusiness } from "./business-access.js";
import { businessUsersHandler, updateBusinessUserHandler } from "./business-users.controller.js";

const router = express.Router({ mergeParams: true });
router.use(requireBusiness);
router.route("/staff").get(asyncHandler(businessUsersHandler)).post(asyncHandler(businessUsersHandler));
router.patch("/staff/:membershipId", asyncHandler(updateBusinessUserHandler));

export default router;
