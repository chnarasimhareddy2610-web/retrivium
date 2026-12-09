import Item from "../models/Item.js";
import ApiError from "../utils/ApiError.js";

const REFERENCE_TAG_PREFIXES = Object.freeze({
  found: "REC",
  lost: "REP",
});

async function generateReferenceTag(itemStatus) {
  const attempts = 10;
  const prefix = REFERENCE_TAG_PREFIXES[itemStatus] || "REF";

  for (let attempt = 0; attempt < attempts; attempt++) {
    const segment = Math.floor(1000 + Math.random() * 9000);
    const candidate = `${prefix}-${segment}`;
    const existing = await Item.exists({ referenceTag: candidate });
    if (!existing) return candidate;
  }

  throw ApiError.conflict("Unable to generate unique reference tag after multiple attempts.");
}

/**
 * Reporter id as a string.
 * `reporterId` is a raw ObjectId in lean queries and a populated document in
 * detail/create responses, so both shapes are handled explicitly.
 */
function reporterIdOf(reporter) {
  if (!reporter) return null;
  if (typeof reporter === "object" && reporter._id) return reporter._id.toString();
  return String(reporter);
}

function serializeItem(item, includeReporter = false) {
  const obj = {
    id: item._id.toString(),
    referenceTag: item.referenceTag,
    name: item.name,
    description: item.description || null,
    category: item.category,
    status: item.status,
    location: item.location,
    zone: item.zone || null,
    imagePublicId: item.imagePublicId || null,
    latitude: item.latitude,
    longitude: item.longitude,
    recoveryState: item.recoveryState || null,
    custodyInfo: item.custodyInfo || null,
    resolvedAt: item.resolvedAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };

  if (includeReporter) {
    obj.reporterId = reporterIdOf(item.reporterId);
  }

  return obj;
}

function serializeItemListItem(item, includeReporter = false) {
  const base = serializeItem(item, includeReporter);
  return {
    ...base,
    _id: undefined,
    id: base.id,
  };
}

async function findById(id) {
  return Item.findById(id).populate("reporterId", "email fullName role");
}

async function existsWithTag(referenceTag) {
  return Item.exists({ referenceTag });
}

export {
  reporterIdOf,
  generateReferenceTag,
  serializeItem,
  serializeItemListItem,
  findById,
  existsWithTag,
  REFERENCE_TAG_PREFIXES,
};
