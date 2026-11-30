import mongoose from "mongoose";

const businessSchema = new mongoose.Schema({
  schoolId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "School",
    required: true,
    index: true,
  },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, required: true, trim: true, lowercase: true },
  businessType: {
    type: String,
    enum: ["general", "uniform_shop", "bookshop", "canteen", "clinic", "pharmacy", "printing", "other"],
    default: "general",
  },
  description: { type: String, trim: true, maxlength: 1000, default: "" },
  ownershipType: {
    type: String,
    enum: ["school_owned", "independent"],
    default: "school_owned",
  },
  currency: { type: String, uppercase: true, trim: true, default: "NGN" },
  allowStudentPurchases: { type: Boolean, default: false },
  allowParentPurchases: { type: Boolean, default: false },
  status: { type: String, enum: ["active", "inactive", "archived"], default: "active" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

businessSchema.index({ schoolId: 1, slug: 1 }, { unique: true });
businessSchema.index({ schoolId: 1, status: 1, createdAt: -1 });

export const Business = mongoose.model("Business", businessSchema);
export default Business;
