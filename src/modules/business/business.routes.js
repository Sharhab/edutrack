import express from "express";
import catalogRoutes from "./catalog.routes.js";
import salesRoutes from "./sales.routes.js";
import purchasesRoutes from "./purchases.routes.js";
import financeRoutes from "./finance.routes.js";
import businessUsersRoutes from "./business-users.routes.js";
import { authorize } from "../../middlewares/role.middleware.js";
import { requireBusiness, requireBusinessPermission } from "./business-access.js";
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
router.use((req, res, next) => {
  if (req.user?.role === "school_admin") return next();
  if (req.params.businessId) return next();
  return authorize("school_admin")(req, res, next);
});

router.route("/")
  .get(asyncHandler(listBusinessesHandler))
  .post(asyncHandler(createBusinessHandler));

router.use("/:businessId", catalogRoutes);
router.use("/:businessId", salesRoutes);
router.use("/:businessId", purchasesRoutes);
router.use("/:businessId", financeRoutes);
router.use("/:businessId", businessUsersRoutes);

router.get("/:businessId", requireBusiness, requireBusinessPermission("business.view"), asyncHandler(getBusinessHandler));
router.patch("/:businessId", requireBusiness, requireBusinessPermission("business.update"), asyncHandler(updateBusinessHandler));

export default router;
