import Notification from "../models/Notification.js";

export const NOTIFICATION_TYPES = Object.freeze([
  "claim_approved",
  "claim_rejected",
  "item_handed_over",
  "item_report_received",
]);

/**
 * Store one notification.
 *
 * `session` is optional. Pass a transaction session when the notification is
 * part of a larger multi-document write (the handover does) so it is rolled
 * back together with the rest of the write.
 */
async function createNotification({
  userId,
  type,
  title,
  message,
  relatedItemId = null,
  relatedClaimId = null,
  session = null,
}) {
  const [notification] = await Notification.create(
    [
      {
        userId,
        type,
        title,
        message,
        relatedItemId: relatedItemId || null,
        relatedClaimId: relatedClaimId || null,
      },
    ],
    session ? { session } : {},
  );

  return notification;
}

async function createClaimApprovedNotification({
  userId,
  itemName,
  relatedItemId,
  relatedClaimId,
  session = null,
}) {
  return createNotification({
    userId,
    type: "claim_approved",
    title: "Claim approved",
    message: `Your claim for "${itemName}" was approved — it is ready for handover at the Security Desk.`,
    relatedItemId,
    relatedClaimId,
    session,
  });
}

async function createClaimRejectedNotification({
  userId,
  itemName,
  relatedItemId,
  relatedClaimId,
  session = null,
}) {
  return createNotification({
    userId,
    type: "claim_rejected",
    title: "Claim rejected",
    message: `Your claim for "${itemName}" was rejected by Security.`,
    relatedItemId,
    relatedClaimId,
    session,
  });
}

async function createHandoverNotification({
  userId,
  itemName,
  relatedItemId,
  relatedClaimId,
  session = null,
}) {
  return createNotification({
    userId,
    type: "item_handed_over",
    title: "Handover complete",
    message: `Your item "${itemName}" was handed over to you at the Security Desk.`,
    relatedItemId,
    relatedClaimId,
    session,
  });
}

// NOTIFICATION_TYPES is already exported by its `export const` declaration
// above, so it must not be listed again here (a duplicate named export is a
// syntax error).
export {
  createNotification,
  createClaimApprovedNotification,
  createClaimRejectedNotification,
  createHandoverNotification,
};
