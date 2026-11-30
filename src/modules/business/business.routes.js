import express from "express";
import { authorize } from "../../middlewares/role.middleware.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  createBusinessHandler,
  getBusinessHandler,
  listBusinessesHandler,
  updateBusinessHandler,
} from "./business.controller.js";

const router = express.Router();

// Global API routing already applies JWT authentication and tenant resolution.
// Business administration is initially restricted to school administrators.
router.use(authorize("school_admin"));

router.route("/")
  .get(asyncHandler(listBusinessesHandler))
  .post(asyncHandler(createBusinessHandler));

router.route("/:businessId")
  .get(asyncHandler(getBusinessHandler))
  .patch(asyncHandler(updateBusinessHandler));

export default router;
