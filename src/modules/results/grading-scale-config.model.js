import mongoose from "mongoose";

const gradeBandSchema = new mongoose.Schema({
  grade: { type: String, required: true, trim: true },
  minScore: { type: Number, required: true, min: 0, max: 100 },
  maxScore: { type: Number, required: true, min: 0, max: 100 },
  remark: { type: String, required: true, trim: true },
}, { _id: false });

const gradingScaleConfigSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
  scope: { type: String, enum: ["school", "level", "class"], required: true },
  scopeKey: { type: String, required: true, trim: true },
  level: { type: String, default: "" },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: "Class", default: null },
  bands: { type: [gradeBandSchema], default: [] },
}, { timestamps: true });

gradingScaleConfigSchema.index({ schoolId: 1, scope: 1, scopeKey: 1 }, { unique: true });

export const GradingScaleConfig = mongoose.model("GradingScaleConfig", gradingScaleConfigSchema);
