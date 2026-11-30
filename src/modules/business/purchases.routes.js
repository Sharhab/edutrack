import express from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { requireBusiness, requireBusinessPermission } from "./business-access.js";
import { suppliersHandler, updateSupplierHandler, purchasesHandler, receivePurchaseHandler } from "./purchases.controller.js";

const router = express.Router({ mergeParams: true });
router.use(requireBusiness);
router.get("/suppliers", requireBusinessPermission("purchases.view"), asyncHandler(suppliersHandler));
router.post("/suppliers", requireBusinessPermission("purchases.create"), asyncHandler(suppliersHandler));
router.patch("/suppliers/:supplierId", requireBusinessPermission("purchases.create"), asyncHandler(updateSupplierHandler));
router.get("/purchases", requireBusinessPermission("purchases.view"), asyncHandler(purchasesHandler));
router.post("/purchases", requireBusinessPermission("purchases.create"), asyncHandler(purchasesHandler));
router.post("/purchases/:purchaseId/receive", requireBusinessPermission("purchases.receive"), asyncHandler(receivePurchaseHandler));
export default router;
