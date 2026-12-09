import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";

const ITEM_STATUS = Object.freeze(["lost", "found", "resolved"]);
const ITEM_CATEGORY = Object.freeze([
  "Electronics",
  "Documents",
  "Wallet",
  "Keys",
  "Clothing",
  "Accessories",
  "Other",
]);
const ZONE = Object.freeze([
  "Central Library",
  "CS Block",
  "Main Canteen",
  "Auditorium",
  "Hostels",
  "Other",
]);
const RECOVERY_STATE = Object.freeze([
  "at_security",
  "claim_approved",
  "handed_over",
]);

const itemSchema = new mongoose.Schema(
  {
    referenceTag: {
      type: String,
      required: [true, "Reference tag is required."],
      unique: true,
      trim: true,
      minlength: 6,
      maxlength: 24,
    },
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Reporter is required."],
      index: true,
    },
    name: {
      type: String,
      required: [true, "Item name is required."],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: null,
    },
    category: {
      type: String,
      enum: { values: ITEM_CATEGORY, message: `Category must be one of: ${ITEM_CATEGORY.join(", ")}` },
      required: true,
      default: "Other",
    },
    status: {
      type: String,
      enum: { values: ITEM_STATUS, message: `Status must be one of: ${ITEM_STATUS.join(", ")}` },
      required: true,
      default: "lost",
    },
    location: {
      type: String,
      required: [true, "Location is required."],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    zone: {
      type: String,
      enum: { values: ZONE, message: `Zone must be one of: ${ZONE.join(", ")}` },
      required: false,
      default: null,
    },
    imagePublicId: {
      type: String,
      trim: true,
      maxlength: 255,
      default: null,
    },
    latitude: {
      type: Number,
      default: null,
    },
    longitude: {
      type: Number,
      default: null,
    },
    recoveryState: {
      type: String,
      enum: { values: RECOVERY_STATE, message: `Recovery state must be one of: ${RECOVERY_STATE.join(", ")}` },
      default: null,
    },
    custodyInfo: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete ret._id;
        delete ret.id;
        return ret;
      },
    },
  },
);

itemSchema.index({ status: 1 });
itemSchema.index({ category: 1 });
itemSchema.index({ zone: 1 });
itemSchema.index({ reporterId: 1, createdAt: -1 });
itemSchema.index({ createdAt: -1 });
// Reference-tag uniqueness is enforced by the field-level `unique: true` above;
// declaring it again here duplicates the same index and triggers Mongoose's
// "Duplicate schema index on {referenceTag: 1}" warning.
itemSchema.index(
  { latitude: 1, longitude: 1 },
  { partialFilterExpression: { latitude: { $exists: true }, longitude: { $exists: true } } },
);

export function validateCoords(latitude, longitude) {
  const lat = latitude == null ? null : Number(latitude);
  const lng = longitude == null ? null : Number(longitude);

  if (lat == null && lng == null) return { latitude: null, longitude: null };
  if (lat == null || lng == null) {
    throw ApiError.badRequest(
      "Both latitude and longitude must be provided together, or both omitted.",
    );
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw ApiError.badRequest("Latitude and longitude must be valid numbers.");
  }
  if (lat < -90 || lat > 90) {
    throw ApiError.badRequest("Latitude must be between -90 and 90.");
  }
  if (lng < -180 || lng > 180) {
    throw ApiError.badRequest("Longitude must be between -180 and 180.");
  }

  return { latitude: lat, longitude: lng };
}

/**
 * Draw a reference tag candidate.
 *
 * Six random digits keep collisions rare, but the pre-check below is only an
 * optimisation: the unique index on `referenceTag` is the authority, and the
 * caller retries on a duplicate-key error when two requests draw the same
 * value at the same moment.
 */
export async function generateReferenceTag(itemStatus) {
  const prefix = itemStatus === "found" ? "REC" : "REP";
  const maxAttempts = 10;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const numeric = Math.floor(100000 + Math.random() * 900000);
    const candidate = `${prefix}-${numeric}`;
    const existing = await mongoose.models.Item.exists({ referenceTag: candidate });
    if (!existing) return candidate;
  }
  throw ApiError.conflict("Could not generate a unique reference tag. Please try again.");
}

itemSchema.statics.validateCoords = validateCoords;
itemSchema.statics.generateReferenceTag = generateReferenceTag;

const Item = mongoose.models.Item ?? mongoose.model("Item", itemSchema);

export default Item;
