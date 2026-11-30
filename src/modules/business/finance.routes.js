import express from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { requireBusiness } from "./business-access.js";
import { expensesHandler, updateExpenseHandler, deleteExpenseHandler } from "./expenses.controller.js";
import { businessSummaryHandler, salesReportHandler } from "./reports.controller.js";

const router = express.Router({ mergeParams: true });
router.use(requireBusiness);

router.route("/expenses").get(asyncHandler(expensesHandler)).post(asyncHandler(expensesHandler));
router.patch("/expenses/:expenseId", asyncHandler(updateExpenseHandler));
router.delete("/expenses/:expenseId", asyncHandler(deleteExpenseHandler));
router.get("/reports/summary", asyncHandler(businessSummaryHandler));
router.get("/reports/sales", asyncHandler(salesReportHandler));

export default router;
