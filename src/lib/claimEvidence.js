/**
 * Claim evidence serialization and length rules.
 *
 * `claims.notes` stores the claimant's structured ownership evidence as one
 * JSON blob. The database enforces the same total cap as
 * CLAIM_EVIDENCE_MAX_LENGTH (see
 * supabase/migrations/20261206_claims_evidence_and_retry_repair.sql), so
 * client validation and the column constraint always agree.
 *
 * Evidence is never truncated — callers surface an explicit error instead, so
 * a claimant never loses part of their proof of ownership silently.
 */

// Keep in sync with claims_notes_length in the migration.
export const CLAIM_EVIDENCE_MAX_LENGTH = 4000;

// Mirrors the minimum enforced by the claim form.
export const CLAIM_EVIDENCE_MIN_LENGTH = 20;

// Keep in sync with claims_rejection_reason_length in the migration.
export const CLAIM_FEEDBACK_MAX_LENGTH = 1000;

// Field labels used to tell the claimant which part to shorten.
const EVIDENCE_FIELD_LABELS = [
  ["notes", "Proof of Ownership"],
  ["distinguishingFeatures", "Distinguishing Features"],
  ["knownContents", "Known Contents"],
  ["contextDetails", "When & Where You Last Had It"],
];

function cleanText(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Serialize structured evidence exactly as it is stored in `claims.notes`.
 * Legacy plain-text rows are a different shape and are left untouched.
 */
export function serializeClaimEvidence({
  notes,
  distinguishingFeatures,
  knownContents,
  contextDetails,
} = {}) {
  return JSON.stringify({
    notes: cleanText(notes),
    distinguishingFeatures: cleanText(distinguishingFeatures),
    knownContents: cleanText(knownContents),
    contextDetails: cleanText(contextDetails),
  });
}

/**
 * Length of the serialized blob. JS counts UTF-16 code units while Postgres
 * counts characters, so this is never smaller than the database's count — a
 * blob that passes here cannot be rejected by the constraint.
 */
export function claimEvidenceLength(evidence = {}) {
  return serializeClaimEvidence(evidence).length;
}

/**
 * Returns a user-facing message when the evidence would not fit, else null.
 * Names the largest field so the claimant knows what to shorten.
 */
export function claimEvidenceLengthError(evidence = {}) {
  const length = claimEvidenceLength(evidence);
  if (length <= CLAIM_EVIDENCE_MAX_LENGTH) return null;

  let longestLabel = "Proof of Ownership";
  let longestLength = -1;
  for (const [key, label] of EVIDENCE_FIELD_LABELS) {
    const fieldLength = cleanText(evidence?.[key])?.length || 0;
    if (fieldLength > longestLength) {
      longestLength = fieldLength;
      longestLabel = label;
    }
  }

  const excess = length - CLAIM_EVIDENCE_MAX_LENGTH;
  return `Your ownership evidence is too long: ${length} of ${CLAIM_EVIDENCE_MAX_LENGTH} characters once formatted. Shorten "${longestLabel}" by about ${excess} character${excess === 1 ? "" : "s"} — it is never shortened automatically.`;
}
