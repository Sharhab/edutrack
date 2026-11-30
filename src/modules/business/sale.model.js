import mongoose from "mongoose";

const saleItemSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "BusinessProduct", required: true },
  name: { type: String, required: true, trim: true },
  sku: { type: String, default: "" },
  quantity: { type: Number, required: true, min: 0.000001 },
  unitPrice: { type: Number, required: true, min: 0 },
  unitCost: { type: Number, required: true, min: 0 },
  lineTotal: { type: Number, required: true, min: 0 },
}, { _id: false });

const salePaymentSchema = new mongoose.Schema({
  method: { type: String, enum: ["cash", "bank_transfer", "pos", "other"], required: true },
  amount: { type: Number, required: true, min: 0 },
  reference: { type: String, trim: true, maxlength: 120, default: "" },
  paidAt: { type: Date, default: Date.now },
}, { _id: false });

const saleSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true, index: true },
  receiptNumber: { type: String, required: true, trim: true },
  idempotencyKey: { type: String, required: true, trim: true },
  items: { type: [saleItemSchema], required: true },
  subtotal: { type: Number, required: true, min: 0 },
  discount: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 },
  amountPaid: { type: Number, required: true, min: 0 },
  balanceDue: { type: Number, required: true, min: 0 },
  paymentStatus: { type: String, enum: ["unpaid", "partial", "paid"], required: true },
  status: { type: String, enum: ["completed", "voided", "refunded"], default: "completed" },
  payments: { type: [salePaymentSchema], default: [] },
  customer: {
    name: { type: String, trim: true, maxlength: 120, default: "" },
    phone: { type: String, trim: true, maxlength: 40, default: "" },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", default: null },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: "Parent", default: null },
  },
  note: { type: String, trim: true, maxlength: 500, default: "" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

saleSchema.index({ businessId: 1, receiptNumber: 1 }, { unique: true });
saleSchema.index({ businessId: 1, idempotencyKey: 1 }, { unique: true });
saleSchema.index({ schoolId: 1, businessId: 1, createdAt: -1 });

export const BusinessSale = mongoose.model("BusinessSale", saleSchema);
