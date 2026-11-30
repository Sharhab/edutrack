import mongoose from "mongoose";

const productCategorySchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 500, default: "" },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

productCategorySchema.index({ businessId: 1, name: 1 }, { unique: true });
export const ProductCategory = mongoose.model("ProductCategory", productCategorySchema);
