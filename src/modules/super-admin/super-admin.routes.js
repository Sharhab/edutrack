import express from "express";
import { protect } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  controlTenantHandler,
  deleteTenantHandler,
  getTenantHandler,
  listTenantsHandler,
  superAdminDashboardHandler,
  updateTenantHandler,
  schoolMonitoringHandler,
  listSchoolAdminsHandler,
  resetSchoolAdminPasswordHandler,\n  listTenantSessionsHandler,\n  createTenantSessionHandler,\n  setTenantCurrentSessionHandler,\n  listTenantTermsHandler,\n  createTenantTermHandler,\n  updateTenantTermDatesHandler,\n  setTenantCurrentTermHandler,
} from "./super-admin.controller.js";
import { createSchool } from "../schools/school.controller.js";

const router = express.Router();

router.use(authorize("super_admin"));

router.get("/dashboard", asyncHandler(superAdminDashboardHandler));
router.get(
  "/school-monitoring",
  asyncHandler(schoolMonitoringHandler)
);
router.get("/tenants", asyncHandler(listTenantsHandler));
router.post("/tenants", asyncHandler(createSchool));
router.get("/tenants/:id/admins", asyncHandler(listSchoolAdminsHandler));
router.post(
  "/tenants/:id/admins/:adminId/reset-password",
  asyncHandler(resetSchoolAdminPasswordHandler)
);
router.get("/tenants/:id", asyncHandler(getTenantHandler));
router.put("/tenants/:id", asyncHandler(updateTenantHandler));
router.delete("/tenants/:id", asyncHandler(deleteTenantHandler));
router.patch(
  "/tenants/:id/control",
  asyncHandler(controlTenantHandler)
);

export default router;


// Academic sessions and term dates for a selected tenant.
router.get("/tenants/:id/academic/sessions", asyncHandler(listTenantSessionsHandler));
router.post("/tenants/:id/academic/sessions", asyncHandler(createTenantSessionHandler));
router.patch("/tenants/:id/academic/sessions/:sessionId/current", asyncHandler(setTenantCurrentSessionHandler));
router.get("/tenants/:id/academic/terms", asyncHandler(listTenantTermsHandler));
router.post("/tenants/:id/academic/terms", asyncHandler(createTenantTermHandler));
router.patch("/tenants/:id/academic/terms/:termId/dates", asyncHandler(updateTenantTermDatesHandler));
router.patch("/tenants/:id/academic/terms/:termId/current", asyncHandler(setTenantCurrentTermHandler));
