import { z } from "zod";

/**
 * Request validation schemas for the auth API.
 *
 * Schemas are strict: unknown keys (notably `role`) are rejected with a 400
 * instead of being silently ignored, so a public request can never attempt
 * privilege escalation without an explicit, auditable error.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// bcrypt only consumes the first 72 bytes of a password; reject longer input
// instead of silently truncating it.
const PASSWORD_MAX_LENGTH = 72;

// A character limit is not a byte limit: 40 accented letters are 80 UTF-8
// bytes. Registration checks both, because a longer hash input would be
// truncated and two different passwords could then authenticate as equal.
// Login keeps the character limit only, so an account created before this
// check can still sign in with its original password.
const PASSWORD_MAX_BYTES = 72;

const withinPasswordByteLimit = (password) =>
  Buffer.byteLength(password, "utf8") <= PASSWORD_MAX_BYTES;

const emailField = z
  .string({ error: "Email is required." })
  .trim()
  .toLowerCase()
  .max(254, "Email must be at most 254 characters.")
  .regex(EMAIL_PATTERN, "Enter a valid email address.");

const optionalText = (max, message) => z.string().trim().max(max, message).optional().nullable();

export const registerSchema = z
  .object({
    fullName: z
      .string({ error: "Full name is required." })
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(80, "Full name must be at most 80 characters."),
    email: emailField,
    password: z
      .string({ error: "Password is required." })
      .min(8, "Password must be at least 8 characters.")
      .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`)
      .refine(withinPasswordByteLimit, {
        message: `Password must be at most ${PASSWORD_MAX_BYTES} bytes (accented and emoji characters use more than one byte).`,
      }),
    studentId: optionalText(32, "Student ID must be at most 32 characters."),
    department: optionalText(80, "Department must be at most 80 characters."),
    year: optionalText(20, "Year must be at most 20 characters."),
    phone: optionalText(24, "Phone must be at most 24 characters."),
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailField,
    password: z
      .string({ error: "Password is required." })
      .min(1, "Password is required.")
      .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`),
  })
  .strict();

export const PASSWORD_LIMITS = Object.freeze({
  min: 8,
  max: PASSWORD_MAX_LENGTH,
});
