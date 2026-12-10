import { apiRequest } from "./apiClient";
import {
  CLAIM_EVIDENCE_MIN_LENGTH,
  CLAIM_FEEDBACK_MAX_LENGTH,
  claimEvidenceLengthError,
} from "./claimEvidence";
import {
  approveDemoClaim,
  createDemoClaim,
  getAllDemoClaims,
  getDemoClaims,
  IS_DEMO_MODE,
  rejectDemoClaim,
} from "./demoData";

/**
 * Claim service backed by the Express API (`/api/claims`).
 *
 * Reviewer identity, ownership rules and the evidence/rejection limits are all
 * enforced by the server; this module only prevents obviously invalid input from
 * reaching it and never rewrites or truncates evidence.
 */

/**
 * Fetch only the signed-in user's own claims.
 *
 * `mine=true` is authoritative on the server: the claimant is always the
 * access-token user, so staff dashboards show their personal claims instead of
 * the campus-wide review list.
 */
export async function fetchMyClaims(userId) {
  if (!userId) return [];
  if (IS_DEMO_MODE) return getDemoClaims();

  const payload = await apiRequest("/api/claims?mine=true");
  return payload?.data?.claims ?? [];
}

/**
 * Submit a claim on a FOUND item.
 *
 * `notes` is the required proof of ownership; the optional fields add structured
 * evidence. The server serializes them and enforces the same 20/4000 caps.
 */
export async function createClaim({
  itemId,
  userId,
  notes,
  distinguishingFeatures,
  knownContents,
  contextDetails,
}) {
  if (!itemId || !userId) {
    throw new Error("Missing required parameters to submit claim.");
  }

  const trimmedNotes = notes?.trim() || "";

  if (!trimmedNotes) {
    throw new Error("Proof / verification notes are required.");
  }

  // The minimum applies to the claimant's raw proof text, never to the
  // serialized blob.
  if (trimmedNotes.length < CLAIM_EVIDENCE_MIN_LENGTH) {
    throw new Error(
      `Please describe how you can prove ownership (at least ${CLAIM_EVIDENCE_MIN_LENGTH} characters).`,
    );
  }

  // Validate the exact payload the server will store; evidence is never
  // truncated, so an over-long submission is rejected with guidance.
  const evidenceError = claimEvidenceLengthError({
    notes: trimmedNotes,
    distinguishingFeatures,
    knownContents,
    contextDetails,
  });
  if (evidenceError) throw new Error(evidenceError);

  if (IS_DEMO_MODE) {
    return createDemoClaim({
      itemId,
      notes: trimmedNotes,
      distinguishingFeatures,
      knownContents,
      contextDetails,
    });
  }

  const payload = await apiRequest("/api/claims", {
    method: "POST",
    body: {
      itemId,
      notes: trimmedNotes,
      distinguishingFeatures: distinguishingFeatures?.trim() || null,
      knownContents: knownContents?.trim() || null,
      contextDetails: contextDetails?.trim() || null,
    },
  });

  return payload.data.claim;
}

/**
 * Fetch every claim for Security Desk review (Security/Admin only — the API
 * rejects students and only ever returns their own claims).
 */
export async function fetchAllClaimsForSecurity(query = {}) {
  if (IS_DEMO_MODE) return getAllDemoClaims(query);

  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.itemId) params.set("itemId", query.itemId);

  const suffix = params.toString() ? `?${params.toString()}` : "";
  const payload = await apiRequest(`/api/claims${suffix}`);
  return payload?.data?.claims ?? [];
}

/**
 * Approve a claim (Security/Admin only).
 * The reviewer comes from the server session, so no reviewer id is sent.
 */
export async function approveClaim({ claimId }) {
  if (!claimId) throw new Error("Missing parameters to approve claim.");
  if (IS_DEMO_MODE) return approveDemoClaim({ claimId });

  const payload = await apiRequest(`/api/claims/${encodeURIComponent(claimId)}/approve`, {
    method: "POST",
  });

  return payload.data.claim;
}

/**
 * Reject a claim with optional feedback for the claimant.
 * Feedback lives in its own field, so the evidence blob is preserved exactly.
 */
export async function rejectClaim({ claimId, rejectionReason }) {
  if (!claimId) throw new Error("Missing parameters to reject claim.");

  const feedback = rejectionReason?.trim() || "";

  if (feedback.length > CLAIM_FEEDBACK_MAX_LENGTH) {
    throw new Error(
      `Rejection feedback is too long (${feedback.length}/${CLAIM_FEEDBACK_MAX_LENGTH} characters). Shorten it and try again.`,
    );
  }

  if (IS_DEMO_MODE) {
    return rejectDemoClaim({ claimId, rejectionReason: feedback || null });
  }

  const payload = await apiRequest(`/api/claims/${encodeURIComponent(claimId)}/reject`, {
    method: "POST",
    body: { rejectionReason: feedback || null },
  });

  return payload.data.claim;
}

/**
 * Normalize an API claim (or a legacy Supabase-shaped row) for the UI.
 * `notes` may be the structured evidence JSON blob or legacy plain text.
 */
export function normalizeDbClaim(row) {
  if (!row) return null;

  const item = row.item || null;
  const claimant = row.claimant || null;
  const createdAt = row.createdAt || row.created_at || null;

  let evidenceNotes = "No details provided.";
  let distinguishingFeatures = null;
  let knownContents = null;
  let contextDetails = null;
  let legacyRejectionFeedback = null;

  if (row.notes) {
    try {
      const parsed = JSON.parse(row.notes);
      evidenceNotes = parsed.notes || "No details provided.";
      distinguishingFeatures = parsed.distinguishingFeatures || null;
      knownContents = parsed.knownContents || null;
      contextDetails = parsed.contextDetails || null;
      legacyRejectionFeedback = parsed.rejectionFeedback || null;
    } catch {
      // Legacy plain-text notes — display as-is.
      evidenceNotes = row.notes;
    }
  }

  // Current field wins; legacy rows carried feedback inside the notes JSON.
  const rejectionFeedback =
    row.rejectionReason || row.rejection_reason || legacyRejectionFeedback || null;

  return {
    id: row.id || row._id,
    itemId:
      (typeof row.itemId === "object" ? row.itemId?.id || row.itemId?._id : row.itemId) ||
      row.item_id ||
      item?.id ||
      item?._id ||
      null,
    itemName: item?.name || "Found Item",
    itemLocation: item?.location || "",
    itemCategory: item?.category || "Other",
    itemImagePath: item?.imagePublicId ?? item?.image_path ?? null,
    itemStatus: item?.status || "found",
    status: mapClaimStatus(row.status),
    rawStatus: row.status ? String(row.status).toLowerCase().trim() : "",
    date: createdAt
      ? new Date(createdAt).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "Recently",
    claimantId: row.claimantId || row.claimant_id || claimant?.id || null,
    claimantName: claimant?.fullName || claimant?.display_name || "Student User",
    claimantEmail: claimant?.email || "",
    claimantPhone: claimant?.phone || "",
    claimantDept: claimant?.department || "",
    claimantStudentId: claimant?.studentId || claimant?.student_id || "",
    notes: evidenceNotes,
    distinguishingFeatures,
    knownContents,
    contextDetails,
    rejectionFeedback,
    reviewedBy: row.reviewedBy || row.reviewed_by || null,
    reviewedAt: row.reviewedAt || row.reviewed_at || null,
    _fromDb: true,
  };
}

function mapClaimStatus(status) {
  switch (status?.toLowerCase()) {
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    case "under_review":
    case "under review":
      return "Under Review";
    case "pending":
    default:
      return "Pending";
  }
}

export const ACTIVE_CLAIM_STATUSES = new Set(["pending", "under_review", "approved"]);

/** Return normalized lowercase claim status (`pending`, `under_review`, `approved`, `rejected`). */
export function getNormalizedClaimStatus(claim) {
  const raw = claim?.rawStatus ?? claim?.status ?? "";
  const normalized = String(raw).toLowerCase().trim();
  if (normalized === "under review") return "under_review";
  return normalized;
}

/** True when a claim is still active (`pending`, `under_review`, or `approved`). */
export function isActiveClaim(claim) {
  return ACTIVE_CLAIM_STATUSES.has(getNormalizedClaimStatus(claim));
}

/** Collect string item IDs that already have an active claim. */
export function getActiveClaimedItemIds(claims = []) {
  const ids = new Set();
  for (const claim of claims) {
    if (claim?.itemId && isActiveClaim(claim)) {
      ids.add(String(claim.itemId));
    }
  }
  return ids;
}

/**
 * Evaluate whether a found item can be claimed by the current user.
 * Shared across the manual claim dropdown, `/claims?itemId=...`, and submit checks.
 */
export function getItemClaimEligibility(
  item,
  { userId = null, isSecurity = false, activeClaimedItemIds = new Set() } = {},
) {
  if (isSecurity) {
    return {
      eligible: false,
      status: "unavailable",
      message: "Security Desk and Admin users review claims here rather than submitting student claims.",
    };
  }
  if (!item || !item._fromDb) {
    return {
      eligible: false,
      status: "invalid",
      message: "The requested item could not be found or is no longer available to claim.",
    };
  }
  if (userId && item.reportedBy === userId) {
    return {
      eligible: false,
      status: "own",
      message: "You cannot claim an item that you reported.",
    };
  }
  if (item.recoveryState === "handed_over") {
    return {
      eligible: false,
      status: "unavailable",
      message: "This item has already been handed over to its owner.",
    };
  }
  if (item.recoveryState === "claim_approved") {
    return {
      eligible: false,
      status: "unavailable",
      message: "An ownership claim for this item has already been approved.",
    };
  }
  if (item.status !== "Found") {
    return {
      eligible: false,
      status: "unavailable",
      message: "Claims can only be filed on found items awaiting recovery.",
    };
  }
  if (activeClaimedItemIds.has(String(item.id))) {
    return {
      eligible: false,
      status: "already_claimed",
      message: "You already have an active claim for this item.",
    };
  }

  return { eligible: true, status: "eligible", message: "" };
}
