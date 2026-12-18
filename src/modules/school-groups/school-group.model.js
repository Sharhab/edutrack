import mongoose from "mongoose";

const brandColorsSchema = new mongoose.Schema(
  {
    primary: { type: String, default: "" },
    secondary: { type: String, default: "" },
    accent: { type: String, default: "" },
    background: { type: String, default: "" },
    surface: { type: String, default: "" },
    text: { type: String, default: "" },
  },
  { _id: false }
);

const schoolGroupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    },
    ownerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    sharedBranding: {
      name: { type: String, trim: true, default: "" },
      logo: { type: String, trim: true, default: "" },
      motto: { type: String, trim: true, default: "" },
      themeColor: { type: String, trim: true, default: "#06b6d4" },
      brandColors: { type: brandColorsSchema, default: () => ({}) },
    },
    status: {
      type: String,
      enum: ["draft", "active", "suspended"],
      default: "draft",
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

schoolGroupSchema.index({ slug: 1 }, { unique: true });
schoolGroupSchema.index({ ownerUserId: 1, status: 1 });

export const SchoolGroup =
  mongoose.models.SchoolGroup ||
  mongoose.model("SchoolGroup", schoolGroupSchema);

export default SchoolGroup;
