import Item from "../models/Item.js";
import ApiError from "../utils/ApiError.js";
import {
  validateCoords,
  generateReferenceTag,
} from "../models/Item.js";
import { serializeItem, serializeItemListItem } from "../utils/items.js";
import { buildItemImagePublicId } from "../utils/cloudinary.js";

const PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;
const MAX_SEARCH_LENGTH = 120;
const MAX_REFERENCE_TAG_ATTEMPTS = 5;

/** Escape every regular-expression metacharacter so search text is literal. */
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, parseInt(query.limit, 10) || PAGE_SIZE),
  );
  const skip = (page - 1) * limit;
  return { page, limit, skip, total: undefined };
}

function buildFilter(query) {
  const filter = {};

  if (query.status && Item.schema.path("status").enumValues.includes(query.status)) {
    filter.status = query.status;
  }

  if (query.category && Item.schema.path("category").enumValues.includes(query.category)) {
    filter.category = query.category;
  }

  if (query.zone && Item.schema.path("zone").enumValues.includes(query.zone)) {
    filter.zone = query.zone;
  }

  if (query.search) {
    // Search text is a literal, not a pattern. Without escaping, `.*` would
    // match every item and input such as `(unclosed` would make MongoDB reject
    // the query (a 500 for a client mistake). The cap keeps the scan bounded.
    const search = String(query.search).trim().slice(0, MAX_SEARCH_LENGTH);
    if (search.length > 0) {
      const pattern = escapeRegExp(search);
      filter.$or = [
        { name: { $regex: pattern, $options: "i" } },
        { description: { $regex: pattern, $options: "i" } },
        { location: { $regex: pattern, $options: "i" } },
      ];
    }
  }

  return filter;
}

async function listItems(query, user = null) {
  const filter = buildFilter(query);
  const pagination = parsePagination(query);

  // Ownership is opt-in (`?mine=true`). Browse and the Security Desk need the
  // whole campus feed, so being signed in must not narrow the result set.
  if (query.mine === "true" || query.mine === "1") {
    if (!user) {
      throw ApiError.unauthorized("Authentication required.");
    }
    filter.reporterId = user._id;
  }

  const [items, total] = await Promise.all([
    Item.find(filter)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Item.countDocuments(filter),
  ]);

  pagination.total = total;

  return {
    items: items.map((item) => serializeItemListItem(item, true)),
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      hasMore: pagination.page * pagination.limit < total,
    },
  };
}

async function getItemById(id, user = null) {
  const item = await Item.findById(id)
    .populate("reporterId", "email fullName role")
    .lean();

  if (!item) {
    throw ApiError.notFound("Item not found.");
  }

  if (user && !isSecurityOrAdmin(user) && item.reporterId?._id?.toString() !== String(user._id)) {
    item.reporterId = undefined;
  }

  return serializeItem(item, !!user);
}

function isSecurityOrAdmin(user) {
  return user?.role === "security" || user?.role === "admin";
}

async function createItem(data, user) {
  if (!user) {
    throw ApiError.unauthorized("Authentication required.");
  }

  // The photo is attached after the item exists (the signature endpoint signs
  // an id derived from a real item), so a create that carries one is refused
  // instead of being silently dropped.
  if (data.imagePublicId != null) {
    throw ApiError.badRequest(
      "Create the item first, then attach the photo through the signed upload endpoint.",
      { code: "INVALID_IMAGE_PUBLIC_ID" },
    );
  }

  const coords = validateCoords(data.latitude, data.longitude, "item");
  const description = (data.description || "").trim() || null;

  const itemData = {
    reporterId: user._id,
    name: data.name.trim(),
    description,
    category: data.category || "Other",
    status: data.status || "lost",
    location: data.location.trim(),
    zone: data.zone || null,
    imagePublicId: null,
    ...coords,
    recoveryState: (data.status || "lost") === "found" ? "at_security" : null,
    custodyInfo: (data.status || "lost") === "found" ? "Held at Security Desk" : null,
  };

  const item = await createItemDocument(itemData);
  await item.populate("reporterId", "email fullName role");

  return serializeItem(item, true);
}

/**
 * Insert an item, retrying when the unique reference-tag index rejects the
 * generated tag.
 *
 * `generateReferenceTag` checks for an existing tag first, but only the unique
 * index settles a race: two requests can pass that check with the same
 * candidate. The loser gets duplicate-key error 11000 and draws a new tag
 * instead of failing the report.
 */
async function createItemDocument(itemData) {
  let lastError = null;

  for (let attempt = 0; attempt < MAX_REFERENCE_TAG_ATTEMPTS; attempt += 1) {
    const referenceTag = await generateReferenceTag(itemData.status);

    try {
      return await Item.create({ ...itemData, referenceTag });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      lastError = error;
    }
  }

  throw new ApiError(409, "Could not allocate a unique reference tag. Please try again.", {
    code: "REFERENCE_TAG_CONFLICT",
    cause: lastError,
  });
}

async function updateItem(id, data, user) {
  const item = await Item.findById(id).populate("reporterId", "email fullName role");
  if (!item) {
    throw ApiError.notFound("Item not found.");
  }

  if (!isSecurityOrAdmin(user)) {
    if (item.reporterId?._id?.toString() !== String(user._id)) {
      throw ApiError.forbidden("You can only update your own reports.");
    }

    const preventedFields = ["recoveryState", "status"];
    const updatedPrevented = Object.keys(data).some((key) =>
      preventedFields.includes(key) && data[key] !== item[key],
    );
    if (updatedPrevented) {
      throw ApiError.forbidden(
        "Students cannot modify system-controlled fields. Contact Security for assistance.",
      );
    }
  }

  // A client-supplied image id is only accepted when it is exactly the id the
  // signed upload endpoint issues for THIS item. Without this check an owner
  // could point their row at another item's asset and have it signed or
  // destroyed on their behalf.
  if (data.imagePublicId != null && data.imagePublicId !== buildItemImagePublicId(item._id)) {
    throw ApiError.badRequest(
      "Image public id does not belong to this item. Upload the photo through the signed upload endpoint.",
      { code: "INVALID_IMAGE_PUBLIC_ID" },
    );
  }

  const allowedUpdates = {};

  // Explicit nulls are honoured, never silently dropped. These fields are
  // intentionally nullable, so null clears them; the strict validator has
  // already refused a null for every other field.
  const CLEARABLE_FIELDS = new Set(["description", "zone", "imagePublicId", "custodyInfo"]);

  // Coordinates are cleared together: half a location would leave a row that
  // cannot be plotted on the map.
  if (data.latitude !== undefined || data.longitude !== undefined) {
    const clearingLatitude = data.latitude === null;
    const clearingLongitude = data.longitude === null;

    if (clearingLatitude || clearingLongitude) {
      if (!(clearingLatitude && clearingLongitude)) {
        throw ApiError.badRequest(
          "Send latitude and longitude together as null to remove the location, or leave both out.",
          { code: "INVALID_COORDINATES", details: [
            { field: "latitude", message: "Both coordinates must be cleared together." },
          ] },
        );
      }

      allowedUpdates.latitude = null;
      allowedUpdates.longitude = null;
    } else {
      const coords = validateCoords(
        data.latitude ?? item.latitude,
        data.longitude ?? item.longitude,
        "item",
      );
      if (data.latitude !== undefined) allowedUpdates.latitude = coords.latitude;
      if (data.longitude !== undefined) allowedUpdates.longitude = coords.longitude;
    }
  }

  const updatableFields = [
    "name",
    "description",
    "category",
    "location",
    "zone",
    "imagePublicId",
    "recoveryState",
    "custodyInfo",
    "status",
    "resolvedAt",
  ];

  for (const field of updatableFields) {
    const value = data[field];
    if (value === undefined) continue;

    if (value === null) {
      if (!CLEARABLE_FIELDS.has(field)) {
        // Defence in depth: the strict validator should have refused this.
        throw ApiError.badRequest(`"${field}" cannot be null.`, {
          code: "VALIDATION_ERROR",
          details: [{ field, message: `"${field}" cannot be null.` }],
        });
      }

      allowedUpdates[field] = null;
      continue;
    }

    if (field === "recoveryState" && isSecurityOrAdmin(user)) {
      allowedUpdates.recoveryState = value;
    } else if (field === "status" && isSecurityOrAdmin(user)) {
      allowedUpdates.status = value;
      if (value === "resolved") {
        allowedUpdates.resolvedAt = new Date();
      }
    } else {
      allowedUpdates[field] = value;
    }
  }

  // Mirrors the Supabase items_recovery_guard trigger: resolving an item
  // outside the handover flow must not leave a stale custody stage behind, or
  // a resolved item would still read "Held by Security". The handover service
  // sets `handed_over` in its own transaction and is not affected.
  if (allowedUpdates.status === "resolved") {
    const stage = allowedUpdates.recoveryState ?? item.recoveryState;
    if (stage === "at_security" || stage === "claim_approved") {
      allowedUpdates.recoveryState = null;
    }
  }

  if (Object.keys(allowedUpdates).length === 0) {
    throw ApiError.badRequest("No valid fields to update.");
  }

  Object.assign(item, allowedUpdates);
  await item.save();
  await item.populate("reporterId", "email fullName role");

  return serializeItem(item, false);
}

async function getItemByIdForSecurity(id) {
  const item = await Item.findById(id)
    .populate("reporterId", "email fullName studentId department year phone role")
    .lean();

  if (!item) {
    throw ApiError.notFound("Item not found.");
  }

  return item;
}

export {
  listItems,
  getItemById,
  getItemByIdForSecurity,
  createItem,
  updateItem,
};
