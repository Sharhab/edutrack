import { z } from "zod";
import {
  registerPushDevice,
  unregisterPushDevice,
} from "./push.service.js";
import { apiResponse } from "../../utils/apiResponse.js";

const pushTokenSchema = z.object({
  expoPushToken: z.string().trim().min(20).max(200),
});

export async function registerPushTokenHandler(req, res, next) {
  try {
    const input = pushTokenSchema.parse(req.body);
    const platform = String(req.headers["x-device-platform"] || "").toLowerCase();
    if (!["ios", "android"].includes(platform)) {
      return apiResponse(res, 400, "Unsupported mobile platform");
    }

    const data = await registerPushDevice(req.user, {
      expoPushToken: input.expoPushToken,
      deviceId: req.headers["x-device-id"],
      platform,
    });
    return apiResponse(res, 200, "Push notifications enabled", data);
  } catch (error) {
    return next(error);
  }
}

export async function unregisterPushTokenHandler(req, res, next) {
  try {
    const deviceId = String(req.headers["x-device-id"] || "").trim();
    const data = await unregisterPushDevice(req.user, deviceId);
    return apiResponse(res, 200, "Push notifications disabled", data);
  } catch (error) {
    return next(error);
  }
}
