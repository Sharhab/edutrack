import mongoose from "mongoose";

const businessExpenseSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true, index: true },
  category: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, required: true, trim: true, maxlength: 500 },
  amount: { type: Number, required: true, min: 0.01 },
  paymentMethod: { type: String, enum: ["cash", "bank_transfer", "pos", "other"], default: "cash" },
  reference: { type: String, trim: true, maxlength: 120, default: "" },
  expenseDate: { type: Date, required: true, default: Date.now },
  note: { type: String, trim: true, maxlength: 500, default: "" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

businessExpenseSchema.index({ schoolId: 1, businessId: 1, expenseDate: -1 });
businessExpenseSchema.index({ businessId: 1, category: 1, expenseDate: -1 });
export const BusinessExpense = mongoose.model("BusinessExpense", businessExpenseSchema);
