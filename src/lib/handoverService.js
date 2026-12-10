import { ApiError, apiRequest, formatApiErrorMessage } from "./apiClient";
import {
  completeDemoHandover,
  getDemoApprovedClaimForItem,
  getDemoHandoverForItem,
  IS_DEMO_MODE,
} from "./demoData";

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

/**
 * Map Express API handover errors (status, code, details, message) to clear
 * user-facing guidance while preserving useful server messages.
 */
export function friendlyHandoverError(error) {
  if (!error) return "Failed to complete handover.";
  if (typeof error === "string") return error;

  const status = Number(error.status) || 0;
  const code = error.code;
  const message = typeof error.message === "string" ? error.message.trim() : "";

  if (code === "REFRESH_TOKEN_REUSED") {
    return formatApiErrorMessage(error);
  }
  if (code === "NO_ACCESS_TOKEN" || code === "INVALID_ACCESS_TOKEN" || status === 401) {
    return "You must be signed in to complete a handover.";
  }
  if (code === "INSUFFICIENT_ROLE") {
    return "Only Security Desk or Admin users can complete a handover.";
  }
  if (code === "ORIGIN_NOT_ALLOWED") {
    return "Handover blocked because this app origin is not permitted by the API.";
  }
  if (code === "INVALID_IDENTIFIER") {
    return message || "The item, claim, or receiver identifier is invalid.";
  }
  if (code === "VALIDATION_ERROR") {
    return formatApiErrorMessage(error, "Please check the handover details and try again.");
  }
  if (code === "RATE_LIMITED" || status === 429) {
    return message || "Too many requests. Please wait a moment and try again.";
  }

  switch (status) {
    case 400:
      return message || "This item cannot be handed over in its current state.";
    case 403:
      return message || "You are not allowed to complete this handover.";
    case 404:
      return message || "Item not found.";
    case 409:
      return message || "This item has already been handed over.";
    default:
      if (status >= 500) {
        return "A server error occurred while completing the handover. Please try again shortly.";
      }
      return formatApiErrorMessage(error, "Failed to complete handover.");
  }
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
    if (IS_DEMO_MODE) {
      return completeDemoHandover({
        itemId,
        claimId: claimId || null,
        receiverId,
        notes: notes?.trim() || null,
      });
    }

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
    // Preserve status, code, and details while turning API errors into clear messages.
    throw new ApiError(friendlyHandoverError(error), {
      status: error?.status ?? 0,
      code: error?.code || "HANDOVER_FAILED",
      details: error?.details ?? null,
    });
  }
}

/**
 * The approved claim for an item — the precondition for a handover.
 * Returns null when there is no approved claim.
 */
export async function fetchApprovedClaimForItem(itemId) {
  if (!itemId) return null;
  if (IS_DEMO_MODE) return getDemoApprovedClaimForItem(itemId);

  const params = new URLSearchParams({ itemId, status: "approved" });
  const payload = await apiRequest(`/api/claims?${params.toString()}`);
  const claims = payload?.data?.claims ?? [];

  return claims[0] || null;
}

/** The handover record for an item, or null when it has not been handed over. */
export async function fetchHandoverForItem(itemId) {
  if (!itemId) return null;
  if (IS_DEMO_MODE) return getDemoHandoverForItem(itemId);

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
