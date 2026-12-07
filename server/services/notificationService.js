import Notification from "../models/Notification.js";
import ApiError from "../utils/ApiError.js";

async function getUserNotifications(userId) {
  if (!userId) {
    throw ApiError.unauthorized("Authentication required.");
  }

  const notifications = await Notification.find({ userId })
    .sort({ createdAt: -1 })
    .lean();

  return notifications.map(notify => ({
    id: notify._id.toString(),
    type: notify.type,
    title: notify.title,
    message: notify.message,
    relatedItemId: notify.relatedItemId?._id?.toString() || null,
    relatedClaimId: notify.relatedClaimId?._id?.toString() || null,
    readAt: notify.readAt,
    createdAt: notify.createdAt,
    updatedAt: notify.updatedAt,
    isRead: !!notify.readAt,
  }));
}

async function markNotificationRead(notificationId, userId) {
  if (!userId) {
    throw ApiError.unauthorized("Authentication required.");
  }

  const notification = await Notification.findOne({
    _id: notificationId,
    userId,
  }).lean();

  if (!notification) {
    throw ApiError.notFound("Notification not found.");
  }

  notification.readAt = new Date();
  await Notification.updateOne(
    { _id: notificationId },
    { $set: { readAt: notification.readAt } },
  );

  return {
    id: notificationId,
    readAt: notification.readAt,
    isRead: true,
  };
}

async function markAllNotificationsRead(userId) {
  if (!userId) {
    throw ApiError.unauthorized("Authentication required.");
  }

  const result = await Notification.updateMany(
    { userId, readAt: null },
    { $set: { readAt: new Date() } },
  );

  return {
    modifiedCount: result.modifiedCount,
    message: "All notifications marked as read.",
  };
}

async function getUnreadCount(userId) {
  if (!userId) {
    throw ApiError.unauthorized("Authentication required.");
  }

  const count = await Notification.countDocuments({
    userId,
    readAt: null,
  });

  return count;
}

module.exports = {
  getUserNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getUnreadCount,
};
