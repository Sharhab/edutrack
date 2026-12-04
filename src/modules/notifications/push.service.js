import { PushDevice } from "./push-device.model.js";
import { ApiError } from "../../utils/apiError.js";

const EXPO_TOKEN_PATTERN = /^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]+\]$/;

export async function registerPushDevice(user, input) {
  if (!EXPO_TOKEN_PATTERN.test(input.expoPushToken)) {
    throw new ApiError(400, "Invalid Expo push token");
  }

  const deviceId = String(input.deviceId || "").trim();
  if (!deviceId) throw new ApiError(400, "Mobile device ID is required");

  // A token can move to a new account after logout/account switching.
  const tokenDevice = await PushDevice.findOne({
    expoPushToken: input.expoPushToken,
  });

  if (tokenDevice) {
    await PushDevice.deleteMany({
      userId: user._id,
      deviceId,
      _id: { $ne: tokenDevice._id },
    });

    tokenDevice.userId = user._id;
    tokenDevice.schoolId = user.schoolId || null;
    tokenDevice.deviceId = deviceId;
    tokenDevice.platform = input.platform;
    tokenDevice.isActive = true;
    tokenDevice.lastUsedAt = new Date();
    await tokenDevice.save();

    return { registered: true, deviceId, platform: tokenDevice.platform };
  }

  const device = await PushDevice.findOneAndUpdate(
    { userId: user._id, deviceId },
    {
      $set: {
        schoolId: user.schoolId || null,
        expoPushToken: input.expoPushToken,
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
      ...(notification.meta && typeof notification.meta === "object" ? notification.meta : {}),
      notificationId: String(notification._id || ""),
      type: String(notification.type || "general"),
    },
  }));

  // Expo accepts batches of up to 100 messages.
  for (let offset = 0; offset < messages.length; offset += 100) {
    const batch = messages.slice(offset, offset + 100);
    const batchDevices = devices.slice(offset, offset + 100);
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(batch),
    });

    if (!response.ok) {
      throw new Error(`Expo push gateway returned HTTP ${response.status}`);
    }

    const payload = await response.json();
    const tickets = Array.isArray(payload.data) ? payload.data : [payload.data];
    await Promise.all(tickets.map(async (ticket, index) => {
      const errorCode = ticket?.details?.error;
      if (errorCode === "DeviceNotRegistered" && batchDevices[index]) {
        await PushDevice.updateOne(
          { _id: batchDevices[index]._id },
          { $set: { isActive: false } }
        );
      }
    }));
  }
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
