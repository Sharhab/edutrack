import { PushDevice } from "./push-device.model.js";
import { ApiError } from "../../utils/apiError.js";

const EXPO_TOKEN_PATTERN = /^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]+\]$/;

export async function registerPushDevice(user, input) {
  if (!EXPO_TOKEN_PATTERN.test(input.expoPushToken)) {
    throw new ApiError(400, "Invalid Expo push token");
  }

  const deviceId = String(input.deviceId || "").trim();
  if (!deviceId) throw new ApiError(400, "Mobile device ID is required");

  await PushDevice.updateOne(
    { userId: user._id, deviceId },
    { $set: { isActive: false } }
  );

  const device = await PushDevice.findOneAndUpdate(
    { expoPushToken: input.expoPushToken },
    {
      $set: {
        userId: user._id,
        schoolId: user.schoolId || null,
        deviceId,
        platform: input.platform,
        isActive: true,
        lastUsedAt: new Date(),
      },
    },
    { new: true, upsert: true, runValidators: true }
  );

  return { registered: true, deviceId: device.deviceId, platform: device.platform };
}

export async function unregisterPushDevice(user, deviceId) {
  await PushDevice.updateOne(
    { userId: user._id, deviceId, isActive: true },
    { $set: { isActive: false } }
  );
  return { unregistered: true };
}

export async function sendPushToUser(userId, notification) {
  const devices = await PushDevice.find({ userId, isActive: true }).lean();
  if (!devices.length) return;

  const messages = devices.map((device) => ({
    to: device.expoPushToken,
    sound: "default",
    title: String(notification.title || "EduTrack"),
    body: String(notification.message || ""),
    data: {
      notificationId: String(notification._id || ""),
      type: String(notification.type || "general"),
      ...(notification.meta && typeof notification.meta === "object" ? notification.meta : {}),
    },
  }));

  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Accept-Encoding": "gzip, deflate",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(messages),
  });

  if (!response.ok) {
    throw new Error(`Expo push gateway returned HTTP ${response.status}`);
  }

  const payload = await response.json();
  const tickets = Array.isArray(payload.data) ? payload.data : [payload.data];
  await Promise.all(tickets.map(async (ticket, index) => {
    const errorCode = ticket?.details?.error;
    if (errorCode === "DeviceNotRegistered" && devices[index]) {
      await PushDevice.updateOne(
        { _id: devices[index]._id },
        { $set: { isActive: false } }
      );
    }
  }));
}

export async function deactivatePushDevice(userId, deviceId) {
  if (!deviceId) return;
  await PushDevice.updateOne(
    { userId, deviceId },
    { $set: { isActive: false } }
  );
}

export async function deactivateAllPushDevices(userId) {
  await PushDevice.updateMany(
    { userId, isActive: true },
    { $set: { isActive: false } }
  );
}
