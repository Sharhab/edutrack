import express from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { requireBusiness } from "./business-access.js";
import { createSaleHandler, getSaleHandler, listSalesHandler } from "./sales.controller.js";

const router = express.Router({ mergeParams: true });
router.use(requireBusiness);

router.route("/sales")
  .get(asyncHandler(listSalesHandler))
  .post(asyncHandler(createSaleHandler));
router.get("/sales/:saleId", asyncHandler(getSaleHandler));

export default router;
