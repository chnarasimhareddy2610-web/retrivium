import { apiRequest } from "./apiClient";

/**
 * Item recovery / handover service.
 *
 * The completion step is not enforced in the browser: the Express API
 * authorises the caller as Security/Admin, requires an approved claim whose
 * claimant matches the receiver, and writes the handover record + resolves the
 * item atomically. Button visibility in the UI is cosmetic only.
 */

/** Human labels for the custody stage stored on `recoveryState`. */
export const RECOVERY_LABELS = {
  at_security: "Held by Security",
  claim_approved: "Ready for handover",
  handed_over: "Handed over",
};

/** Null-safe label lookup (legacy rows have no recovery state). */
export function recoveryLabel(state) {
  if (!state) return null;
  return RECOVERY_LABELS[state] || null;
}

/** Map server error text to something a human can act on. */
function friendlyHandoverError(raw = "") {
  const message = String(raw);

  if (message.includes("handover_forbidden") || message.includes("Only Security Desk")) {
    return "Only Security Desk or Admin users can complete a handover.";
  }
  if (message.includes("already been handed over") || message.includes("already_handed_over")) {
    return "This item has already been handed over.";
  }
  if (message.includes("No approved claim") || message.includes("claim_not_approved")) {
    return "The claim for this item is not approved yet.";
  }
  if (message.includes("claim_required")) {
    return "No claim exists for this item, so it cannot be handed over.";
  }
  if (message.includes("receiver_must_match_approved_claim") || message.includes("Receiver must be")) {
    return "The receiver must be the approved claimant.";
  }
  if (message.includes("invalid_transition") || message.includes("not a found item")) {
    return "This item is not awaiting a handover.";
  }
  if (message.includes("Item not found") || message.includes("item_not_found")) {
    return "Item not found.";
  }
  if (message.includes("not_authenticated") || message.includes("Authentication required")) {
    return "You must be signed in to complete a handover.";
  }
  return message;
}

/**
 * Complete a physical handover (Security/Admin only — enforced server-side).
 *
 * @param {string} itemId     item being handed over
 * @param {string} claimId    approved claim (optional; the server uses the
 *                            latest approved claim when omitted)
 * @param {string} receiverId must equal the approved claimant
 * @param {string} notes      optional free-text note (server caps it at 500)
 * @returns the created handover record
 */
export async function completeHandover({ itemId, claimId, receiverId, notes }) {
  if (!itemId || !receiverId) {
    throw new Error("Missing parameters to complete handover.");
  }

  try {
    const payload = await apiRequest(
      `/api/security/items/${encodeURIComponent(itemId)}/handover`,
      {
        method: "POST",
        body: {
          claimId: claimId || null,
          receiverId,
          notes: notes?.trim() || null,
        },
      },
    );

    return payload.data.handover;
  } catch (error) {
    // Keep the original failure attached so the underlying status/code is not
    // lost while the message is made human-readable.
    throw new Error(friendlyHandoverError(error.message), { cause: error });
  }
}

/**
 * The approved claim for an item — the precondition for a handover.
 * Returns null when there is no approved claim.
 */
export async function fetchApprovedClaimForItem(itemId) {
  if (!itemId) return null;

  const params = new URLSearchParams({ itemId, status: "approved" });
  const payload = await apiRequest(`/api/claims?${params.toString()}`);
  const claims = payload?.data?.claims ?? [];

  return claims[0] || null;
}

/** The handover record for an item, or null when it has not been handed over. */
export async function fetchHandoverForItem(itemId) {
  if (!itemId) return null;

  const payload = await apiRequest(
    `/api/security/items/${encodeURIComponent(itemId)}/handover`,
  );

  return payload?.data?.handover ?? null;
}

/** Normalize an API handover row for UI consumption. */
export function normalizeHandover(row) {
  if (!row) return null;

  return {
    id: row.id || row._id,
    itemId: row.itemId || row.item_id || null,
    claimId: row.claimId || row.claim_id || null,
    receiverId: row.receiverId || row.receiver_id || null,
    receiverName: row.receiver?.fullName || row.receiver?.display_name || "",
    performedById: row.performedBy || row.performed_by || null,
    performedByName: row.performer?.fullName || row.performer?.display_name || "",
    notes: row.notes || "",
    handedOverAt: row.handedOverAt || row.handed_over_at || row.createdAt || null,
    createdAt: row.createdAt || row.created_at || null,
    _fromDb: true,
  };
}
