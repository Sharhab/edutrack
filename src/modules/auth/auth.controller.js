import { z } from "zod";
import { loginSchema, changePasswordSchema } from "./auth.validation.js";
import { loginUser, logoutUser, changeUserPassword } from "./auth.service.js";
import { apiResponse } from "../../utils/apiResponse.js";
import { deactivateAllPushDevices } from "../notifications/push.service.js";
import {
  createMobileSession,
  refreshMobileSession,
  revokeMobileSession,
  revokeAllMobileSessions,
  listMobileSessions,
  revokeOwnedMobileSession,
} from "./mobile-session.service.js";

const AUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "none",
  path: "/",
  maxAge: 24 * 60 * 60 * 1000,
};

function isMobileClient(req) {
  return String(req.headers["x-client-type"] || "").toLowerCase() === "mobile";
}

function getDeviceInfo(req) {
  return {
    deviceId: req.headers["x-device-id"],
    deviceName: req.headers["x-device-name"],
    platform: req.headers["x-device-platform"],
  };
}

export async function login(req, res, next) {
  try {
    const parsed = loginSchema.parse(req.body);
    const data = await loginUser(parsed);

    if (isMobileClient(req)) {
      const mobileSession = await createMobileSession(data.user, getDeviceInfo(req));
      data.token = mobileSession.token;
      data.refreshToken = mobileSession.refreshToken;
      data.user = mobileSession.user;
    } else {
      res.cookie("token", data.token, AUTH_COOKIE_OPTIONS);
    }

    return apiResponse(res, 200, "Login successful", data);
  } catch (error) {
    return next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    const parsed = z.object({
      refreshToken: z.string().min(40).max(200),
    }).parse(req.body);
    const data = await refreshMobileSession(parsed.refreshToken);
    return apiResponse(res, 200, "Session refreshed", data);
  } catch (error) {
    return next(error);
  }
}

export async function me(req, res, next) {
  try {
    return apiResponse(res, 200, "Current user fetched", req.user);
  } catch (error) {
    return next(error);
  }
}

export async function changePassword(req, res, next) {
  try {
    const parsed = changePasswordSchema.parse(req.body);
    await changeUserPassword({
      authenticatedUser: req.user,
      currentPassword: parsed.currentPassword,
      newPassword: parsed.newPassword,
    });
    await revokeAllMobileSessions(req.user._id);
    await deactivateAllPushDevices(req.user._id);
    res.clearCookie("token", AUTH_COOKIE_OPTIONS);
    return apiResponse(
      res,
      200,
      "Password changed successfully. Please log in again.",
      { requiresLogin: true }
    );
  } catch (error) {
    return next(error);
  }
}

export async function logout(req, res, next) {
  try {
    await revokeMobileSession(req.authSessionId);
    const data = await logoutUser();
    res.clearCookie("token", AUTH_COOKIE_OPTIONS);
    return apiResponse(res, 200, "Logout successful", data);
  } catch (error) {
    return next(error);
  }
}

export async function listDevices(req, res, next) {
  try {
    const data = await listMobileSessions(req.user._id, req.authSessionId);
    return apiResponse(res, 200, "Device sessions fetched", data);
  } catch (error) {
    return next(error);
  }
}

export async function revokeDevice(req, res, next) {
  try {
    const data = await revokeOwnedMobileSession(req.user._id, req.params.sessionId);
    return apiResponse(res, 200, "Device session revoked", data);
  } catch (error) {
    return next(error);
  }
}
