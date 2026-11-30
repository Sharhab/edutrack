import mongoose from "mongoose";

const purchaseItemSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "BusinessProduct", required: true },
  productName: { type: String, required: true, trim: true },
  quantity: { type: Number, required: true, min: 0.000001 },
  unitCost: { type: Number, required: true, min: 0 },
  lineTotal: { type: Number, required: true, min: 0 },
}, { _id: false });

const purchaseSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true, index: true },
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: "BusinessSupplier", default: null },
  purchaseNumber: { type: String, required: true, trim: true },
  items: { type: [purchaseItemSchema], required: true },
  subtotal: { type: Number, required: true, min: 0 },
  additionalCost: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 },
  amountPaid: { type: Number, default: 0, min: 0 },
  balanceDue: { type: Number, required: true, min: 0 },
  paymentStatus: { type: String, enum: ["unpaid", "partial", "paid"], default: "unpaid" },
  status: { type: String, enum: ["draft", "received", "cancelled"], default: "draft" },
  receivedAt: { type: Date, default: null },
  receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  note: { type: String, trim: true, maxlength: 500, default: "" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

purchaseSchema.index({ businessId: 1, purchaseNumber: 1 }, { unique: true });
purchaseSchema.index({ schoolId: 1, businessId: 1, createdAt: -1 });
export const BusinessPurchase = mongoose.model("BusinessPurchase", purchaseSchema);
