import mongoose from "mongoose";

const inventoryBalanceSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true, index: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "BusinessProduct", required: true, index: true },
  quantity: { type: Number, required: true, default: 0, min: 0 },
}, { timestamps: true });
inventoryBalanceSchema.index({ businessId: 1, productId: 1 }, { unique: true });

const stockMovementSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true, index: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "BusinessProduct", required: true, index: true },
  type: { type: String, enum: ["opening", "purchase", "sale", "adjustment_in", "adjustment_out", "return_in", "damage", "transfer_in", "transfer_out"], required: true },
  quantity: { type: Number, required: true, min: 0.000001 },
  balanceAfter: { type: Number, required: true, min: 0 },
  note: { type: String, trim: true, maxlength: 500, default: "" },
  reference: { type: String, trim: true, maxlength: 120, default: "" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });
stockMovementSchema.index({ businessId: 1, productId: 1, createdAt: -1 });

export const InventoryBalance = mongoose.model("InventoryBalance", inventoryBalanceSchema);
export const StockMovement = mongoose.model("StockMovement", stockMovementSchema);
