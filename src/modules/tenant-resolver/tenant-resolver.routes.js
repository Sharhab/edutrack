import express from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  getPublicTenantPageHandler,\n  getPublicTrustSnapshotHandler,
  resolveTenantByDomainHandler,
  resolveTenantBySlugHandler,
} from "./tenant-resolver.controller.js";

const router = express.Router();

router.get("/tenant/slug/:slug", asyncHandler(resolveTenantBySlugHandler));
router.get("/tenant/domain/:domain", asyncHandler(resolveTenantByDomainHandler));
router.get("/tenant-page/:slug", asyncHandler(getPublicTenantPageHandler));\nrouter.get("/trust", asyncHandler(getPublicTrustSnapshotHandler));

export default router;