import { Notification } from "./notification.model.js";
import { ApiError } from "../../utils/apiError.js";

// Notifications belong to both an account and its tenant. Including schoolId
// prevents a notification created for another tenant from leaking if user
// records are ever migrated, merged, or reused across tenant contexts.
function notificationScope(user) {
  return {
    userId: user._id,
    schoolId: user.schoolId ?? null,
  };
}

export async function listNotifications(user) {
  return Notification.find(notificationScope(user)).sort({ createdAt: -1 });
}

export async function markNotificationRead(id, user) {
  const doc = await Notification.findOne({
    _id: id,
    ...notificationScope(user),
  });

  if (!doc) {
    throw new ApiError(404, "Notification not found");
  }

  doc.isRead = true;
  await doc.save();

  return doc;
}

export async function markAllNotificationsRead(user) {
  await Notification.updateMany(
    { ...notificationScope(user), isRead: false },
    { isRead: true }
  );

  return { updated: true };
}

import { sendPushToUser } from "./push.service.js";

export async function createNotification(payload) {
  const notification = await Notification.create(payload);

  // Push delivery is best-effort; preserve the in-app notification even if
  // the Expo gateway is unavailable or a device token is invalid.
  void sendPushToUser(notification.userId, notification.toObject()).catch(() => {});

  return notification;
}
