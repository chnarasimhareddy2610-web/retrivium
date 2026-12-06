import { supabase } from "./supabaseClient";
import {
  CLAIM_EVIDENCE_MAX_LENGTH,
  CLAIM_EVIDENCE_MIN_LENGTH,
  CLAIM_FEEDBACK_MAX_LENGTH,
  serializeClaimEvidence,
  claimEvidenceLengthError,
} from "./claimEvidence";

/**
 * Fetch all claims for the current authenticated user.
 */
export async function fetchMyClaims(userId) {
  if (!userId) return [];
  const { data, error } = await supabase
    .from("claims")
    .select(`
      *,
      item:items (
        id,
        name,
        category,
        status,
        location,
        image_path
      )
    `)
    .eq("claimant_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data;
}

/**
 * Submit a claim on a FOUND item.
 * Accepts structured ownership evidence fields:
 *   - notes: primary proof/description (required)
 *   - distinguishingFeatures: unique marks, scratches, stickers, identifiers
 *   - knownContents: bag contents, wallet cards, what's inside the case, etc.
 *   - contextDetails: when/where/how the claimant last had the item
 *
 * All evidence is stored in the `notes` column as one structured JSON blob.
 * The blob's length is validated here against CLAIM_EVIDENCE_MAX_LENGTH,
 * which is the same cap `claims_notes_length` enforces in the database.
 */
export async function createClaim({ itemId, userId, notes, distinguishingFeatures, knownContents, contextDetails }) {
  if (!itemId || !userId) {
    throw new Error("Missing required parameters to submit claim.");
  }

  const trimmedNotes = notes?.trim() || "";

  if (!trimmedNotes) {
    throw new Error("Proof / verification notes are required.");
  }

  // The minimum applies to the claimant's raw proof text, never to the
  // serialized blob: an empty blob already serializes to ~87 characters.
  if (trimmedNotes.length < CLAIM_EVIDENCE_MIN_LENGTH) {
    throw new Error(
      `Please describe how you can prove ownership (at least ${CLAIM_EVIDENCE_MIN_LENGTH} characters).`
    );
  }

  // Validate the exact payload that will be stored against the same cap the
  // database enforces, before any network call. Evidence is never truncated.
  const evidence = { notes, distinguishingFeatures, knownContents, contextDetails };
  const evidenceError = claimEvidenceLengthError(evidence);
  if (evidenceError) {
    throw new Error(evidenceError);
  }

  // A rejected claim no longer blocks a retry: only an ACTIVE claim counts.
  const { data: activeClaim, error: checkError } = await supabase
    .from("claims")
    .select("id")
    .eq("item_id", itemId)
    .eq("claimant_id", userId)
    .neq("status", "rejected")
    .maybeSingle();

  if (checkError) {
    console.warn("Check existing claim error:", checkError.message);
  }

  if (activeClaim) {
    throw new Error("You have already submitted a claim for this item.");
  }

  // Structured evidence is stored in the notes column as a JSON blob; that
  // blob's length is what the claims_notes_length constraint measures.
  const evidenceBlob = serializeClaimEvidence(evidence);

  const { data, error } = await supabase
    .from("claims")
    .insert({
      item_id: itemId,
      claimant_id: userId,
      status: "pending",
      notes: evidenceBlob,
    })
    .select(`
      *,
      item:items (
        id,
        name,
        category,
        status,
        location,
        image_path
      )
    `)
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("You have already submitted a claim for this item.");
    }
    if (error.code === "23514") {
      // Only the evidence length check applies to the columns written above.
      throw new Error(
        `Your ownership evidence exceeds the ${CLAIM_EVIDENCE_MAX_LENGTH}-character limit. Shorten it and try again.`
      );
    }
    if (error.code === "42501") {
      throw new Error("Claims can only be filed on found items you did not report.");
    }
    throw error;
  }

  return data;
}

/**
 * Fetch all claims for Security Desk review (pending or under_review claims).
 */
export async function fetchAllClaimsForSecurity() {
  const { data, error } = await supabase
    .from("claims")
    .select(`
      *,
      item:items (
        id,
        name,
        category,
        status,
        location,
        image_path
      ),
      claimant:profiles!claimant_id (
        id,
        display_name,
        email,
        phone,
        department,
        student_id
      )
    `)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data;
}

/**
 * Approve a claim by Security / Admin.
 * Updates claim status to 'approved', sets reviewed_by, and (server-side)
 * moves the item into the READY FOR HANDOVER custody stage.
 *
 * Note: approval no longer marks the item resolved. Under the recovery
 * lifecycle the item resolves when it is physically handed over via the
 * complete_handover() RPC. The item transition itself is performed by the
 * `claims_recovery_transition` trigger, so it happens no matter which client
 * path approves the claim.
 */
export async function approveClaim({ claimId, itemId, reviewerId }) {
  if (!claimId || !reviewerId) {
    throw new Error("Missing parameters to approve claim.");
  }

  // 1. Update claim status to 'approved'
  const { data: updatedClaim, error: claimError } = await supabase
    .from("claims")
    .update({
      status: "approved",
      reviewed_by: reviewerId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", claimId)
    .select(`
      *,
      item:items (
        id,
        name,
        category,
        status,
        location,
        image_path
      ),
      claimant:profiles!claimant_id (
        id,
        display_name,
        email,
        phone,
        department,
        student_id
      )
    `)
    .single();

  if (claimError) throw claimError;

  // 2. Read the item back: the `claims_recovery_transition` trigger has
  //    already advanced its custody stage to 'claim_approved' (ready for
  //    handover). Returning it lets callers refresh UI state without
  //    assuming what happened server-side.
  let updatedItem = null;
  if (itemId) {
    const { data: itemRow, error: itemError } = await supabase
      .from("items")
      .select("id, status, recovery_state")
      .eq("id", itemId)
      .maybeSingle();

    if (itemError) {
      console.warn("Could not refresh item after approval:", itemError.message);
    } else {
      updatedItem = itemRow || null;
    }
  }

  return { ...updatedClaim, updatedItem };
}

/**
 * Reject a claim by Security / Admin.
 * Optionally accepts a rejectionReason string which is stored in the
 * dedicated rejection_reason column so the claimant can read Security's
 * feedback. The submitted evidence blob is never rewritten.
 */
export async function rejectClaim({ claimId, reviewerId, rejectionReason }) {
  if (!claimId || !reviewerId) {
    throw new Error("Missing parameters to reject claim.");
  }

  const feedback = rejectionReason?.trim() || null;

  if (feedback && feedback.length > CLAIM_FEEDBACK_MAX_LENGTH) {
    throw new Error(
      `Rejection feedback is too long (${feedback.length}/${CLAIM_FEEDBACK_MAX_LENGTH} characters). Shorten it and try again.`
    );
  }

  // Feedback goes to its own column, so the claimant's evidence is preserved
  // byte-for-byte and can never overflow the notes length limit.
  const updatePayload = {
    status: "rejected",
    reviewed_by: reviewerId,
    reviewed_at: new Date().toISOString(),
    rejection_reason: feedback,
  };

  const { data, error } = await supabase
    .from("claims")
    .update(updatePayload)
    .eq("id", claimId)
    .select(`
      *,
      item:items (
        id,
        name,
        category,
        status,
        location,
        image_path
      ),
      claimant:profiles!claimant_id (
        id,
        display_name,
        email,
        phone,
        department,
        student_id
      )
    `)
    .single();

  if (error) throw error;
  return data;
}

/**
 * Normalize DB claim row for UI consumption.
 * The `notes` column may be a JSON blob (structured evidence) or a plain string
 * (legacy rows). Both cases are handled safely.
 */
export function normalizeDbClaim(row) {
  // Parse structured evidence blob if present; fall back to plain string.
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

  // Current column wins; legacy rows carried feedback inside the notes JSON.
  const rejectionFeedback = row.rejection_reason || legacyRejectionFeedback || null;

  return {
    id: row.id,
    itemId: row.item_id,
    itemName: row.item?.name || "Found Item",
    itemLocation: row.item?.location || "",
    itemCategory: row.item?.category || "Other",
    itemImagePath: row.item?.image_path || null,
    itemStatus: row.item?.status || "found",
    status: mapClaimStatus(row.status),
    rawStatus: row.status,
    date: row.created_at
      ? new Date(row.created_at).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "Recently",
    claimantId: row.claimant_id,
    claimantName: row.claimant?.display_name || "Student User",
    claimantEmail: row.claimant?.email || "",
    claimantPhone: row.claimant?.phone || "",
    claimantDept: row.claimant?.department || "",
    claimantStudentId: row.claimant?.student_id || "",
    // Structured evidence fields (null for legacy claims).
    notes: evidenceNotes,
    distinguishingFeatures,
    knownContents,
    contextDetails,
    // Security feedback on rejection (null unless rejected with feedback).
    rejectionFeedback,
    reviewedBy: row.reviewed_by || null,
    reviewedAt: row.reviewed_at || null,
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
