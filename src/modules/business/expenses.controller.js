import { createExpenseSchema, updateExpenseSchema } from "./expenses.validation.js";
import { createExpense, listExpenses, updateExpense, deleteExpense } from "./expenses.service.js";

export async function expensesHandler(req, res) {
  if (req.method === "POST") {
    const data = await createExpense(createExpenseSchema.parse(req.body), req.business, req.user._id);
    return res.status(201).json({ success: true, message: "Expense recorded", data });
  }
  const data = await listExpenses(req.business, req.query);
  return res.json({ success: true, data });
}
export async function updateExpenseHandler(req, res) {
  const data = await updateExpense(req.params.expenseId, updateExpenseSchema.parse(req.body), req.business);
  return res.json({ success: true, message: "Expense updated", data });
}
export async function deleteExpenseHandler(req, res) {
  const data = await deleteExpense(req.params.expenseId, req.business);
  return res.json({ success: true, message: "Expense deleted", data });
}
