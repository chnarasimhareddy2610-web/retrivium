import Item from "../models/Item.js";
import ApiError from "../utils/ApiError.js";
import {
  validateCoords,
  generateReferenceTag,
} from "../models/Item.js";
import { serializeItem, serializeItemListItem } from "../utils/items.js";

const PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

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
    const search = String(query.search).trim();
    if (search.length > 0) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
        { location: { $regex: search, $options: "i" } },
      ];
    }
  }

  return filter;
}

async function listItems(query, user = null) {
  const filter = buildFilter(query);
  const pagination = parsePagination(query);

  const conditions = user
    ? { ...filter, reporterId: user._id }
    : filter;

  const [items, total] = await Promise.all([
    Item.find(conditions)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Item.countDocuments(conditions),
  ]);

  pagination.total = total;

  return {
    items: items.map((item) => serializeItemListItem(item)),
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

  const coords = validateCoords(data.latitude, data.longitude, "item");
  const referenceTag = await generateReferenceTag(data.status || "lost");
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
    referenceTag,
  };

  const item = await Item.create(itemData);
  await item.populate("reporterId", "email fullName role");

  return serializeItem(item);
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

  const allowedUpdates = {};
  const updatableFields = [
    "name",
    "description",
    "category",
    "location",
    "zone",
    "imagePublicId",
    "latitude",
    "longitude",
    "recoveryState",
    "custodyInfo",
    "status",
    "resolvedAt",
  ];

  for (const field of updatableFields) {
    if (data[field] !== undefined && data[field] !== null) {
      if (field === "latitude" || field === "longitude") {
        const coords = validateCoords(
          data.latitude ?? item.latitude,
          data.longitude ?? item.longitude,
          "item",
        );
        if (data.latitude !== undefined) allowedUpdates.latitude = coords.latitude;
        if (data.longitude !== undefined) allowedUpdates.longitude = coords.longitude;
      } else if (field === "recoveryState" && isSecurityOrAdmin(user)) {
        allowedUpdates.recoveryState = data.recoveryState;
      } else if (field === "status" && isSecurityOrAdmin(user)) {
        allowedUpdates.status = data.status;
        if (data.status === "resolved") {
          allowedUpdates.resolvedAt = new Date();
        }
      } else {
        allowedUpdates[field] = data[field];
      }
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

module.exports = {
  listItems,
  getItemById,
  getItemByIdForSecurity,
  createItem,
  updateItem,
};
