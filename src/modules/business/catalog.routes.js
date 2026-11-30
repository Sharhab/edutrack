import express from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { requireBusiness, requireBusinessPermission } from "./business-access.js";
import { categoriesHandler, productsHandler, updateProductHandler, inventoryHandler, stockAdjustmentHandler, stockMovementsHandler } from "./catalog.controller.js";

const router = express.Router({ mergeParams: true });
router.use(requireBusiness);

router.get("/categories", requireBusinessPermission("products.view"), asyncHandler(categoriesHandler));
router.post("/categories", requireBusinessPermission("products.create"), asyncHandler(categoriesHandler));
router.get("/products", requireBusinessPermission("products.view"), asyncHandler(productsHandler));
router.post("/products", requireBusinessPermission("products.create"), asyncHandler(productsHandler));
router.patch("/products/:productId", requireBusinessPermission("products.update"), asyncHandler(updateProductHandler));
router.get("/inventory", requireBusinessPermission("inventory.view"), asyncHandler(inventoryHandler));
router.post("/inventory/adjustments", requireBusinessPermission("inventory.adjust"), asyncHandler(stockAdjustmentHandler));
router.get("/inventory/movements", requireBusinessPermission("inventory.view"), asyncHandler(stockMovementsHandler));

export default router;
