export const CLAIM_EVIDENCE_MAX_LENGTH = 4000;
export const CLAIM_EVIDENCE_MIN_LENGTH = 20;
export const CLAIM_FEEDBACK_MAX_LENGTH = 1000;

function serializeClaimEvidence({
  notes,
  distinguishingFeatures,
  knownContents,
  contextDetails,
} = {}) {
  return JSON.stringify({
    notes: typeof notes === "string" ? notes.trim() : "",
    distinguishingFeatures:
      typeof distinguishingFeatures === "string" ? distinguishingFeatures.trim() : null,
    knownContents:
      typeof knownContents === "string" ? knownContents.trim() : null,
    contextDetails:
      typeof contextDetails === "string" ? contextDetails.trim() : null,
  });
}

export function claimEvidenceLength(evidence = {}) {
  return serializeClaimEvidence(evidence).length;
}

export function claimEvidenceLengthError(evidence = {}) {
  const length = claimEvidenceLength(evidence);
  if (length <= CLAIM_EVIDENCE_MAX_LENGTH) return null;

  const fields = [
    { key: "notes", label: "Proof of Ownership" },
    { key: "distinguishingFeatures", label: "Distinguishing Features" },
    { key: "knownContents", label: "Known Contents" },
    { key: "contextDetails", label: "When & Where You Last Had It" },
  ];

  let longestField = "Proof of Ownership";
  let longestLength = 0;

  for (const field of fields) {
    const value = evidence[field.key];
    const length = typeof value === "string" ? value.trim().length : 0;
    if (length > longestLength) {
      longestLength = length;
      longestField = field.label;
    }
  }

  const excess = length - CLAIM_EVIDENCE_MAX_LENGTH;
  return `Your ownership evidence is too long: ${length} of ${CLAIM_EVIDENCE_MAX_LENGTH} characters once formatted. Shorten "${longestField}" by about ${excess} character${excess === 1 ? "" : "s"} — it is never shortened automatically.`;
}
