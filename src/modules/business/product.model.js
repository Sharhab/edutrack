import mongoose from "mongoose";

const productSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true, index: true },
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductCategory", default: null },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  sku: { type: String, trim: true, uppercase: true, default: "" },
  barcode: { type: String, trim: true, default: "" },
  description: { type: String, trim: true, maxlength: 1000, default: "" },
  unit: { type: String, trim: true, default: "piece", maxlength: 30 },
  costPrice: { type: Number, required: true, min: 0 },
  sellingPrice: { type: Number, required: true, min: 0 },
  trackInventory: { type: Boolean, default: true },
  allowNegativeStock: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

productSchema.index({ businessId: 1, sku: 1 }, { unique: true, partialFilterExpression: { sku: { $type: "string", $gt: "" } } });
productSchema.index({ businessId: 1, name: 1 });
export const BusinessProduct = mongoose.model("BusinessProduct", productSchema);
