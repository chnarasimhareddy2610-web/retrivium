import { z } from "zod";

export const CLAIM_EVIDENCE_MIN_LENGTH = 20;
export const CLAIM_EVIDENCE_MAX_LENGTH = 4000;
export const CLAIM_FEEDBACK_MAX_LENGTH = 1000;

const notesField = z
  .string()
  .trim()
  .min(CLAIM_EVIDENCE_MIN_LENGTH, `Proof of ownership must be at least ${CLAIM_EVIDENCE_MIN_LENGTH} characters.`)
  .max(CLAIM_EVIDENCE_MAX_LENGTH, `Proof of ownership must be at most ${CLAIM_EVIDENCE_MAX_LENGTH} characters.`);

export const claimCreateSchema = z
  .object({
    itemId: z
      .string()
      .trim()
      .min(1, "Item ID is required."),
    notes: notesField,
    distinguishingFeatures: z
      .string()
      .trim()
      .max(1000, "Distinguishing features must be at most 1000 characters.")
      .optional()
      .nullable(),
    knownContents: z
      .string()
      .trim()
      .max(1000, "Known contents must be at most 1000 characters.")
      .optional()
      .nullable(),
    contextDetails: z
      .string()
      .trim()
      .max(1000, "Context details must be at most 1000 characters.")
      .optional()
      .nullable(),
  })
  .strict();

export const claimFeedbackSchema = z
  .object({
    rejectionReason: z
      .string()
      .trim()
      .max(CLAIM_FEEDBACK_MAX_LENGTH, `Rejection feedback must be at most ${CLAIM_FEEDBACK_MAX_LENGTH} characters.`)
      .nullable()
      .optional(),
  })
  .strict();
