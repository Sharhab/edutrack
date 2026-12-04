import mongoose from "mongoose";

const pushDeviceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      default: null,
      index: true,
    },
    expoPushToken: {
      type: String,
      required: true,
      trim: true,
      unique: true,
      maxlength: 200,
    },
    deviceId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    platform: {
      type: String,
      enum: ["ios", "android"],
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

pushDeviceSchema.index({ userId: 1, deviceId: 1 }, { unique: true });

export const PushDevice =
  mongoose.models.PushDevice ||
  mongoose.model("PushDevice", pushDeviceSchema);
