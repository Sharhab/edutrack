import express from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { requireBusiness, requireBusinessPermission } from "./business-access.js";
import { expensesHandler, updateExpenseHandler, deleteExpenseHandler } from "./expenses.controller.js";
import { businessSummaryHandler, salesReportHandler } from "./reports.controller.js";

const router = express.Router({ mergeParams: true });
router.use(requireBusiness);

router.get("/expenses", requireBusinessPermission("expenses.view"), asyncHandler(expensesHandler));
router.post("/expenses", requireBusinessPermission("expenses.create"), asyncHandler(expensesHandler));
router.patch("/expenses/:expenseId", requireBusinessPermission("expenses.create"), asyncHandler(updateExpenseHandler));
router.delete("/expenses/:expenseId", requireBusinessPermission("expenses.approve"), asyncHandler(deleteExpenseHandler));
router.get("/reports/summary", requireBusinessPermission("reports.view"), asyncHandler(businessSummaryHandler));
router.get("/reports/sales", requireBusinessPermission("reports.view"), asyncHandler(salesReportHandler));

export default router;
