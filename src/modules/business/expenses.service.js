import mongoose from "mongoose";
import { ApiError } from "../../utils/apiError.js";
import { BusinessExpense } from "./expense.model.js";

export async function createExpense(payload, business, userId) {
  return BusinessExpense.create({
    ...payload,
    schoolId: business.schoolId,
    businessId: business._id,
    expenseDate: payload.expenseDate ? new Date(payload.expenseDate) : new Date(),
    createdBy: userId,
  });
}

export async function listExpenses(business, query = {}) {
  const filter = { schoolId: business.schoolId, businessId: business._id };
  if (query.from || query.to) {
    filter.expenseDate = {};
    if (query.from) filter.expenseDate.$gte = new Date(query.from);
    if (query.to) filter.expenseDate.$lte = new Date(query.to);
  }
  return BusinessExpense.find(filter).sort({ expenseDate: -1 }).limit(200).lean();
}

export async function updateExpense(expenseId, payload, business) {
  if (!mongoose.isValidObjectId(expenseId)) throw new ApiError(400, "Invalid expense ID");
  const update = { ...payload };
  if (update.expenseDate) update.expenseDate = new Date(update.expenseDate);
  const expense = await BusinessExpense.findOneAndUpdate(
    { _id: expenseId, schoolId: business.schoolId, businessId: business._id },
    { $set: update },
    { new: true, runValidators: true }
  );
  if (!expense) throw new ApiError(404, "Expense not found");
  return expense;
}

export async function deleteExpense(expenseId, business) {
  if (!mongoose.isValidObjectId(expenseId)) throw new ApiError(400, "Invalid expense ID");
  const expense = await BusinessExpense.findOneAndDelete({
    _id: expenseId,
    schoolId: business.schoolId,
    businessId: business._id,
  });
  if (!expense) throw new ApiError(404, "Expense not found");
  return { deleted: true, expenseId };
}
