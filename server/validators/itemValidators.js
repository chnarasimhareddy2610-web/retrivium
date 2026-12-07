import { z } from "zod";

export const ITEM_CATEGORIES = [
  "Electronics",
  "Documents",
  "Wallet",
  "Keys",
  "Clothing",
  "Accessories",
  "Other",
];

export const ZONES = [
  "Central Library",
  "CS Block",
  "Main Canteen",
  "Auditorium",
  "Hostels",
  "Other",
];

export const ITEM_STATUS = ["lost", "found", "resolved"];

export const itemCreateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Item name must be at least 2 characters.")
      .max(120, "Item name must be at most 120 characters."),
    description: z
      .string()
      .trim()
      .max(2000, "Description must be at most 2000 characters.")
      .optional()
      .nullable(),
    category: z.enum(ITEM_CATEGORIES).default("Other"),
    status: z.enum(ITEM_STATUS).default("lost"),
    location: z
      .string()
      .trim()
      .min(2, "Location must be at least 2 characters.")
      .max(120, "Location must be at most 120 characters."),
    zone: z.enum(ZONES).optional().nullable(),
    latitude: z
      .number({ required_error: "Latitude must be a number." })
      .min(-90, "Latitude must be between -90 and 90.")
      .max(90, "Latitude must be between -90 and 90.")
      .optional()
      .nullable(),
    longitude: z
      .number({ required_error: "Longitude must be a number." })
      .min(-180, "Longitude must be between -180 and 180.")
      .max(180, "Longitude must be between -180 and 180.")
      .optional()
      .nullable(),
    imagePublicId: z
      .string()
      .trim()
      .max(255, "Image public ID must be at most 255 characters.")
      .optional()
      .nullable(),
  })
  .strict();

export const itemUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Item name must be at least 2 characters.")
      .max(120, "Item name must be at most 120 characters.")
      .optional(),
    description: z
      .string()
      .trim()
      .max(2000, "Description must be at most 2000 characters.")
      .optional()
      .nullable(),
    category: z.enum(ITEM_CATEGORIES).optional(),
    status: z.enum(ITEM_STATUS).optional(),
    location: z
      .string()
      .trim()
      .min(2, "Location must be at least 2 characters.")
      .max(120, "Location must be at most 120 characters.")
      .optional(),
    zone: z.enum(ZONES).optional().nullable(),
    latitude: z
      .number({ required_error: "Latitude must be a number." })
      .min(-90, "Latitude must be between -90 and 90.")
      .max(90, "Latitude must be between -90 and 90.")
      .optional()
      .nullable(),
    longitude: z
      .number({ required_error: "Longitude must be a number." })
      .min(-180, "Longitude must be between -180 and 180.")
      .max(180, "Longitude must be between -180 and 180.")
      .optional()
      .nullable(),
    imagePublicId: z
      .string()
      .trim()
      .max(255, "Image public ID must be at most 255 characters.")
      .optional()
      .nullable(),
    recoveryState: z
      .enum(["at_security", "claim_approved", "handed_over"])
      .optional(),
    custodyInfo: z
      .string()
      .trim()
      .max(200, "Custody info must be at most 200 characters.")
      .optional()
      .nullable(),
    resolvedAt: z.date().optional(),
  })
  .strict();


