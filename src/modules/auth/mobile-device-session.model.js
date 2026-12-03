import mongoose from "mongoose";

const mobileDeviceSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", default: null, index: true },
    role: { type: String, required: true, enum: ["school_admin", "teacher", "student", "parent", "super_admin"] },
    deviceId: { type: String, required: true, trim: true, maxlength: 160 },
    deviceName: { type: String, trim: true, maxlength: 160, default: "Unknown device" },
    platform: { type: String, enum: ["ios", "android", "unknown"], default: "unknown" },
    refreshTokenHash: { type: String, required: true, unique: true, select: false },
    usedRefreshTokenHashes: { type: [String], default: [], select: false },
    expiresAt: { type: Date, required: true, index: true },
    revokedAt: { type: Date, default: null, index: true },
    lastUsedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

mobileDeviceSessionSchema.index({ userId: 1, deviceId: 1, revokedAt: 1 });

export const MobileDeviceSession =
  mongoose.models.MobileDeviceSession ||
  mongoose.model("MobileDeviceSession", mobileDeviceSessionSchema);
