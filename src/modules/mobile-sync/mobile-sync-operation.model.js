import mongoose from "mongoose";

const mobileSyncOperationSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    operationId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    payloadHash: {
      type: String,
      required: true,
      select: false,
    },
    feature: {
      type: String,
      enum: ["attendance-register"],
      required: true,
    },
    operation: {
      type: String,
      enum: ["save-class-register"],
      required: true,
    },
    status: {
      type: String,
      enum: ["processing", "completed", "failed"],
      default: "processing",
      index: true,
    },
    result: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    lastError: {
      type: String,
      default: "",
      maxlength: 1000,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

mobileSyncOperationSchema.index(
  { schoolId: 1, userId: 1, operationId: 1 },
  { unique: true }
);

export const MobileSyncOperation =
  mongoose.models.MobileSyncOperation ||
  mongoose.model("MobileSyncOperation", mobileSyncOperationSchema);
