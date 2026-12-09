import Notification from "../models/Notification.js";

export const NOTIFICATION_TYPES = Object.freeze([
  "claim_approved",
  "claim_rejected",
  "item_handed_over",
  "item_report_received",
]);

async function createNotification({
  userId,
  type,
  title,
  message,
  relatedItemId = null,
  relatedClaimId = null,
}) {
  return Notification.create({
    userId,
    type,
    title,
    message,
    relatedItemId: relatedItemId || null,
    relatedClaimId: relatedClaimId || null,
  });
}

async function createClaimApprovedNotification({
  userId,
  itemName,
  relatedItemId,
  relatedClaimId,
}) {
  return createNotification({
    userId,
    type: "claim_approved",
    title: "Claim approved",
    message: `Your claim for "${itemName}" was approved — it is ready for handover at the Security Desk.`,
    relatedItemId,
    relatedClaimId,
  });
}

async function createClaimRejectedNotification({
  userId,
  itemName,
  relatedItemId,
  relatedClaimId,
}) {
  return createNotification({
    userId,
    type: "claim_rejected",
    title: "Claim rejected",
    message: `Your claim for "${itemName}" was rejected by Security.`,
    relatedItemId,
    relatedClaimId,
  });
}

async function createHandoverNotification({
  userId,
  itemName,
  relatedItemId,
  relatedClaimId,
}) {
  return createNotification({
    userId,
    type: "item_handed_over",
    title: "Handover complete",
    message: `Your item "${itemName}" was handed over to you at the Security Desk.`,
    relatedItemId,
    relatedClaimId,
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
