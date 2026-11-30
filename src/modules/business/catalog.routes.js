import express from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { requireBusiness } from "./business-access.js";
import { categoriesHandler, productsHandler, updateProductHandler, inventoryHandler, stockAdjustmentHandler, stockMovementsHandler } from "./catalog.controller.js";

const router = express.Router({ mergeParams: true });
router.use(requireBusiness);

router.route("/categories").get(asyncHandler(categoriesHandler)).post(asyncHandler(categoriesHandler));
router.route("/products").get(asyncHandler(productsHandler)).post(asyncHandler(productsHandler));
router.patch("/products/:productId", asyncHandler(updateProductHandler));
router.get("/inventory", asyncHandler(inventoryHandler));
router.post("/inventory/adjustments", asyncHandler(stockAdjustmentHandler));
router.get("/inventory/movements", asyncHandler(stockMovementsHandler));

export default router;
