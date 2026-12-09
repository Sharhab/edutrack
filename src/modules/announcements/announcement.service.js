
import { Announcement } from "./announcement.model.js";
import { ApiError } from "../../utils/apiError.js";
import { Parent } from "../parents/parent.model.js";
import { createNotification } from "../notifications/notification.service.js";

function getAnnouncementFilter(user) {
  const filter = {
    schoolId: user.schoolId,
  };

  switch (user.role) {
    case "school_admin":
      break;

    case "teacher":
      filter.audience = { $in: ["all", "teachers"] };
      break;

    case "parent":
      filter.audience = { $in: ["all", "parents"] };
      break;

    case "student":
      filter.audience = { $in: ["all", "students"] };
      break;

    default:
      throw new ApiError(403, "You cannot access announcements");
  }

  return filter;
}

export async function createAnnouncement(payload, user) {
  const announcement = await Announcement.create({
    schoolId: user.schoolId,
    title: payload.title,
    message: payload.message,
    audience: payload.audience,
    createdBy: user._id,
  });

  // Only notify parent accounts in this school, and only when the
  // announcement is intended for parents or the whole school.
  if (["all", "parents"].includes(announcement.audience)) {
    try {
      const parents = await Parent.find({
        schoolId: user.schoolId,
      }).select("userId").lean();

      const parentUserIds = [
        ...new Set(
          parents
            .map((parent) => String(parent.userId || ""))
            .filter(Boolean)
        ),
      ];

      const message = String(announcement.message || "").trim();
      const preview =
        message.length > 180 ? `${message.slice(0, 177)}...` : message;

      await Promise.allSettled(
        parentUserIds.map((userId) =>
          createNotification({
            schoolId: user.schoolId,
            userId,
            title: announcement.title,
            message: preview || "A new school announcement is available.",
            type: "announcement",
            meta: {
              announcementId: String(announcement._id),
            },
          })
        )
      );
    } catch (notificationError) {
      // Announcement creation is already persisted; notification failures
      // must not make the publisher think the announcement was rejected.
      console.error("PARENT ANNOUNCEMENT NOTIFICATION ERROR:", notificationError);
    }
  }

  return announcement;
}

export async function listAnnouncements(user) {
  return Announcement.find(getAnnouncementFilter(user))
    .populate("createdBy", "firstName lastName role")
    .sort({ createdAt: -1 })
    .lean();
}

export async function getAnnouncementById(id, user) {
  const doc = await Announcement.findOne({
    ...getAnnouncementFilter(user),
    _id: id,
  })
    .populate("createdBy", "firstName lastName role")
    .lean();

  if (!doc) {
    throw new ApiError(404, "Announcement not found");
  }

  return doc;
}

export async function updateAnnouncement(id, payload, user) {
  const doc = await Announcement.findOne({
    _id: id,
    schoolId: user.schoolId,
  });

  if (!doc) {
    throw new ApiError(404, "Announcement not found");
  }

  if (payload.title !== undefined) doc.title = payload.title;
  if (payload.message !== undefined) doc.message = payload.message;
  if (payload.audience !== undefined) doc.audience = payload.audience;

  await doc.save();

  return Announcement.findById(doc._id).populate(
    "createdBy",
    "firstName lastName role"
  );
}

export async function deleteAnnouncement(id, user) {
  const doc = await Announcement.findOneAndDelete({
    _id: id,
    schoolId: user.schoolId,
  });

  if (!doc) {
    throw new ApiError(404, "Announcement not found");
  }

  return { deleted: true };
}
