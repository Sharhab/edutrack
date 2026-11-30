import express from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { requireBusiness, requireBusinessPermission } from "./business-access.js";
import { createSaleHandler, getSaleHandler, listSalesHandler } from "./sales.controller.js";

const router = express.Router({ mergeParams: true });
router.use(requireBusiness);

router.route("/sales")
  .get(requireBusinessPermission("sales.view"), asyncHandler(listSalesHandler))
  .post(requireBusinessPermission("sales.create"), asyncHandler(createSaleHandler));
router.get("/sales/:saleId", requireBusinessPermission("sales.view"), asyncHandler(getSaleHandler));

export default router;
