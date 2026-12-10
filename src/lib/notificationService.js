import { apiRequest } from "./apiClient";
import {
  getDemoNotifications,
  IS_DEMO_MODE,
  markAllDemoNotificationsRead,
  markDemoNotificationRead,
} from "./demoData";

/**
 * Notification service backed by the Express API (`/api/notifications`).
 *
 * The server derives the user from the access token, so one account can never
 * read or update another account's notifications.
 */

/** Fetch the signed-in user's notifications, newest first. */
export async function fetchMyNotifications(userId) {
  if (!userId) return [];
  if (IS_DEMO_MODE) return getDemoNotifications();

  const payload = await apiRequest("/api/notifications");
  return payload?.data?.notifications ?? [];
}

/** Mark a single notification as read (must belong to the caller). */
export async function markNotificationRead(notificationId, userId) {
  if (!notificationId || !userId) return null;
  if (IS_DEMO_MODE) return markDemoNotificationRead(notificationId);

  const payload = await apiRequest(
    `/api/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: "PATCH" },
  );

  return payload?.data?.notification ?? null;
}

/** Mark every notification for the caller as read. */
export async function markAllNotificationsRead(userId) {
  if (!userId) return null;
  if (IS_DEMO_MODE) return markAllDemoNotificationsRead();

  const payload = await apiRequest("/api/notifications/read-all", { method: "POST" });
  return payload?.data ?? null;
}

/** Normalize an API notification row for UI rendering. */
export function normalizeDbNotification(row) {
  if (!row) return null;

  const createdAt = row.createdAt || row.created_at || null;
  // The API serializes both fields (`isRead` is derived from `readAt`), so
  // prefer the flag and fall back to the timestamp when it is absent.
  const readAt = row.readAt ?? row.read_at ?? null;
  const isRead = row.isRead ?? Boolean(readAt);

  const claimId = row.relatedClaimId || row.related_claim_id;
  const itemId = row.relatedItemId || row.related_item_id;

  return {
    id: row.id || row._id,
    type: row.type || "info",
    title: row.title,
    message: row.message,
    read: Boolean(isRead),
    time: createdAt
      ? new Date(createdAt).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "Just now",
    link: claimId ? "/claims" : itemId ? `/items/${encodeURIComponent(itemId)}` : "/browse",
    _fromDb: true,
  };
}
