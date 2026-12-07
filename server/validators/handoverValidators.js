import { z } from "zod";

export const handoverSchema = z
  .object({
    itemId: z
      .string()
      .trim()
      .min(1, "Item ID is required.")
      .optional(),
    claimId: z
      .string()
      .trim()
      .min(1, "Claim ID is required.")
      .optional()
      .nullable(),
    receiverId: z
      .string()
      .trim()
      .min(1, "Receiver ID is required."),
    notes: z
      .string()
      .trim()
      .max(500, "Notes must be at most 500 characters.")
      .optional()
      .nullable(),
  })
  .strict();

export const handoverQuerySchema = z
  .object({
    itemId: z
      .string()
      .trim()
      .min(1, "Item ID is required.")
      .optional(),
  })
  .strict();
