import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { User } from "../users/user.model.js";
import { MobileDeviceSession } from "./mobile-device-session.model.js";
import { generateToken } from "../../utils/generateToken.js";
import { ApiError } from "../../utils/apiError.js";

const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function newRefreshToken() {
  return randomBytes(48).toString("base64url");
}

function publicUser(user) {
  return {
    _id: String(user._id),
    id: String(user._id),
    schoolId: user.schoolId ? String(user.schoolId) : null,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    ...(user.studentId ? { studentId: String(user.studentId) } : {}),
    mustChangePassword: Boolean(user.mustChangePassword),
  };
}

export async function createMobileSession(user, device = {}) {
  const refreshToken = newRefreshToken();
  const session = await MobileDeviceSession.create({
    userId: user._id,
    schoolId: user.schoolId || null,
    role: user.role,
    deviceId: String(device.deviceId || "unknown").trim().slice(0, 160),
    deviceName: String(device.deviceName || "Unknown device").trim().slice(0, 160),
    platform: ["ios", "android"].includes(device.platform) ? device.platform : "unknown",
    refreshTokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    lastUsedAt: new Date(),
  });

  return {
    token: generateToken(user, String(session._id)),
    refreshToken,
    user: publicUser(user),
  };
}

export async function refreshMobileSession(rawRefreshToken) {
  if (typeof rawRefreshToken !== "string" || rawRefreshToken.length < 40 || rawRefreshToken.length > 200) {
    throw new ApiError(401, "Refresh token is invalid or expired. Please sign in again.");
  }

  const presentedHash = hashToken(rawRefreshToken);
  let session = await MobileDeviceSession.findOne({
    refreshTokenHash: presentedHash,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  }).select("+refreshTokenHash +usedRefreshTokenHashes");

  if (!session) {
    const reusedSession = await MobileDeviceSession.findOne({
      usedRefreshTokenHashes: presentedHash,
      revokedAt: null,
    }).select("+refreshTokenHash +usedRefreshTokenHashes");

    if (reusedSession) {
      reusedSession.revokedAt = new Date();
      await reusedSession.save();
    }
    throw new ApiError(401, "Refresh token is invalid or expired. Please sign in again.");
  }

  const user = await User.findById(session.userId).select("-passwordHash");
  const passwordChangedAfterSession =
    user?.passwordChangedAt &&
    session.createdAt &&
    new Date(user.passwordChangedAt).getTime() > new Date(session.createdAt).getTime();

  const schoolChanged =
    String(user?.schoolId || "") !== String(session.schoolId || "");

  if (!user || !user.isActive || user.role !== session.role || passwordChangedAfterSession || schoolChanged) {
    session.revokedAt = new Date();
    await session.save();
    throw new ApiError(401, "Account is unavailable. Please sign in again.");
  }

  const nextRefreshToken = newRefreshToken();
  const nextHash = hashToken(nextRefreshToken);
  const now = new Date();

  const rotated = await MobileDeviceSession.findOneAndUpdate(
    {
      _id: session._id,
      refreshTokenHash: presentedHash,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: { refreshTokenHash: nextHash, lastUsedAt: now },
      $push: {
        usedRefreshTokenHashes: {
          $each: [presentedHash],
          $slice: -100,
        },
      },
    },
    { new: true }
  );

  if (!rotated) {
    const racedSession = await MobileDeviceSession.findById(session._id).select("+usedRefreshTokenHashes");
    if (racedSession?.usedRefreshTokenHashes?.includes(presentedHash) && !racedSession.revokedAt) {
      racedSession.revokedAt = now;
      await racedSession.save();
    }
    throw new ApiError(401, "Refresh token has already been used. Please sign in again.");
  }

  return {
    token: generateToken(user, String(rotated._id)),
    refreshToken: nextRefreshToken,
    user: publicUser(user),
  };
}

export async function revokeMobileSession(sessionId) {
  if (!sessionId) return { success: true };
  await MobileDeviceSession.updateOne(
    { _id: sessionId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  return { success: true };
}

export async function revokeAllMobileSessions(userId) {
  await MobileDeviceSession.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  return { success: true };
}

export async function listMobileSessions(userId, currentSessionId = null) {
  const sessions = await MobileDeviceSession.find({
    userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .select("deviceId deviceName platform createdAt lastUsedAt expiresAt")
    .sort({ lastUsedAt: -1 })
    .lean();

  return sessions.map((session) => ({
    id: String(session._id),
    deviceId: session.deviceId,
    deviceName: session.deviceName,
    platform: session.platform,
    createdAt: session.createdAt,
    lastUsedAt: session.lastUsedAt,
    expiresAt: session.expiresAt,
    isCurrent: String(session._id) === String(currentSessionId),
  }));
}

export async function revokeOwnedMobileSession(userId, sessionId) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw new ApiError(404, "Device session not found");
  }

  const result = await MobileDeviceSession.updateOne(
    { _id: sessionId, userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  if (!result.matchedCount) {
    throw new ApiError(404, "Device session not found");
  }
  return { success: true };
}
