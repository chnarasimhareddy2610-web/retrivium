import { apiRequest } from "./apiClient";
import { hasValidCoords } from "./geo";
import {
  createDemoItem,
  getDemoItemById,
  getDemoItems,
  IS_DEMO_MODE,
  updateDemoItem,
} from "./demoData";

/**
 * Item service backed by the Express API (`/api/items`).
 *
 * The backend stores Cloudinary public ids (`imagePublicId`) instead of storage
 * paths, and it is the authority for ownership: `reporterId` comes from the
 * access token, never from this module.
 */

const PAGE_SIZE = 100;
const MAX_PAGES = 10;

export const SIGNED_URL_EXPIRY_BUFFER_MS = 20_000;
const DEFAULT_SIGNED_URL_TTL_MS = 300_000;
const CLOUDINARY_UNAVAILABLE_COOLDOWN_MS = 30_000;

const signedImageCache = new Map();
const signedImageInFlight = new Map();
const signedImageInvalidatedListeners = new Set();
let cloudinaryUnavailableUntilMs = 0;

/** Subscribe to cache invalidation events for replaced or removed item images. */
export function onSignedImageInvalidated(listener) {
  signedImageInvalidatedListeners.add(listener);
  return () => signedImageInvalidatedListeners.delete(listener);
}

/** Invalidate cached signed URL(s) after image replacement or removal. */
export function invalidateSignedImageCache(imagePath) {
  if (imagePath) {
    signedImageCache.delete(imagePath);
  } else {
    signedImageCache.clear();
  }

  for (const listener of signedImageInvalidatedListeners) {
    try {
      listener(imagePath || null);
    } catch (error) {
      console.warn("Signed-image invalidation listener failed:", error);
    }
  }
}

/** True when a cached signed URL record has not entered the expiry buffer window. */
export function isSignedImageRecordFresh(record, now = Date.now()) {
  return Boolean(record?.url) && now < record.expiresAtMs - SIGNED_URL_EXPIRY_BUFFER_MS;
}

function computeSignedUrlExpiresAtMs(data, now = Date.now()) {
  const expiresAtSec = Number(data?.expiresAt);
  if (Number.isFinite(expiresAtSec) && expiresAtSec > 0) {
    return expiresAtSec * 1000;
  }

  const ttlSeconds = Number(data?.ttlSeconds);
  if (Number.isFinite(ttlSeconds) && ttlSeconds > 0) {
    return now + ttlSeconds * 1000;
  }

  return now + DEFAULT_SIGNED_URL_TTL_MS;
}

/** Map a frontend item payload onto the POST/PATCH /api/items contract. */
function toItemPayload(itemData = {}) {
  const payload = {};

  if (itemData.name !== undefined) payload.name = itemData.name;
  if (itemData.description !== undefined) payload.description = itemData.description || null;
  if (itemData.category !== undefined) payload.category = itemData.category;
  if (itemData.status !== undefined) payload.status = itemData.status;
  if (itemData.location !== undefined) payload.location = itemData.location;
  if (itemData.zone !== undefined) payload.zone = itemData.zone || null;
  if (itemData.latitude !== undefined) payload.latitude = itemData.latitude;
  if (itemData.longitude !== undefined) payload.longitude = itemData.longitude;
  if (itemData.imagePublicId !== undefined) payload.imagePublicId = itemData.imagePublicId;

  return payload;
}

/**
 * The backend caps a page at 100 items, so follow `pagination.hasMore` until
 * every page is collected (bounded, so a bad response can never loop forever).
 */
async function fetchItemPages(buildPath) {
  const items = [];

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const payload = await apiRequest(buildPath(page));
    const pageItems = Array.isArray(payload?.data?.items) ? payload.data.items : [];
    items.push(...pageItems);

    if (!payload?.data?.pagination?.hasMore || pageItems.length === 0) break;
  }

  return items;
}

/**
 * Ask the API whether signed Cloudinary uploads are configured.
 * The signature endpoint validates configuration before it validates `itemId`,
 * so a 400 means "configured" and a 503 means "not configured".
 */
export async function assertImageUploadAvailable() {
  if (IS_DEMO_MODE) {
    throw new Error("Photo uploads are unavailable in Demo Mode — submit or edit without a photo.");
  }

  try {
    await apiRequest("/api/items/upload-signature");
  } catch (error) {
    if (error?.status === 503 || error?.code === "IMAGE_UPLOAD_UNAVAILABLE") {
      throw new Error(
        "Photo uploads are not configured on the server yet. Add CLOUDINARY_CLOUD_NAME, " +
          "CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET to server/.env, restart the API, " +
          "then try again — or submit this report without a photo.",
        { cause: error },
      );
    }
    if (error?.status === 400) return;
    throw error;
  }
}

/**
 * Upload an image through Cloudinary's signed upload flow.
 * The browser only ever receives the signature, the API key and the cloud name;
 * CLOUDINARY_API_SECRET stays on the server.
 *
 * Returns the stored `public_id`.
 */
export async function uploadItemImage(file, userId, itemId) {
  if (!file) return null;
  if (!userId) throw new Error("You must be signed in to upload a photo.");
  if (!itemId) throw new Error("The report must exist before its photo can be uploaded.");

  const payload = await apiRequest(
    `/api/items/upload-signature?itemId=${encodeURIComponent(itemId)}`,
  );
  const signature = payload?.data;

  if (!signature?.signature) {
    throw new Error("The server did not return a Cloudinary upload signature.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", signature.apiKey);
  formData.append("timestamp", String(signature.timestamp));
  formData.append("public_id", signature.publicId);
  if (signature.uploadPreset) formData.append("upload_preset", signature.uploadPreset);
  formData.append("signature", signature.signature);

  let response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${signature.cloudName}/image/upload`,
      { method: "POST", body: formData },
    );
  } catch (error) {
    throw new Error("Could not reach Cloudinary to upload the photo. Please try again.", {
      cause: error,
    });
  }

  const result = await response.json().catch(() => null);

  if (!response.ok || !result?.public_id) {
    throw new Error(result?.error?.message || "Cloudinary rejected the image upload.");
  }

  return result.public_id;
}

/** Remove a stored image and propagate API failures cleanly (owner-only). */
export async function removeItemImage(publicId) {
  if (!publicId) return false;
  await apiRequest(`/api/items/image/${encodeURIComponent(publicId)}`, { method: "DELETE" });
  invalidateSignedImageCache(publicId);
  return true;
}

/**
 * Upload or replace an existing item's photo through the signed Cloudinary flow
 * and persist `imagePublicId` via PATCH /api/items/:id.
 */
export async function attachItemImage(itemId, file, userId) {
  if (!itemId) throw new Error("Item ID is required.");
  if (!file) throw new Error("Please choose an image file.");
  if (!userId) throw new Error("You must be signed in to upload a photo.");

  await assertImageUploadAvailable();
  const publicId = await uploadItemImage(file, userId, itemId);
  return updateItemImagePath(itemId, publicId);
}
/** Delete a stored image (best-effort, owner-only — enforced by the API). */
export async function deleteItemImage(publicId) {
  if (!publicId) return false;

  try {
    await apiRequest(`/api/items/image/${encodeURIComponent(publicId)}`, { method: "DELETE" });
    invalidateSignedImageCache(publicId);
    return true;
  } catch (error) {
    console.warn("Could not delete item image:", error.message);
    return false;
  }
}

/**
 * Resolve a stored public id into `{ url, expiresAtMs }`, using a shared
 * in-memory cache, expiry buffer, and in-flight request deduplication.
 */
export async function getSignedImageRecord(imagePath, { forceRefresh = false } = {}) {
  if (!imagePath || IS_DEMO_MODE) return null;

  if (forceRefresh) {
    signedImageCache.delete(imagePath);
  } else {
    const cached = signedImageCache.get(imagePath);
    if (isSignedImageRecordFresh(cached)) {
      return cached;
    }
    signedImageCache.delete(imagePath);

    if (Date.now() < cloudinaryUnavailableUntilMs) {
      return null;
    }

    const existingPromise = signedImageInFlight.get(imagePath);
    if (existingPromise) {
      return existingPromise;
    }
  }

  const requestPromise = (async () => {
    try {
      const payload = await apiRequest(
        `/api/items/image-url?publicId=${encodeURIComponent(imagePath)}`,
      );
      const url = payload?.data?.url;
      if (typeof url !== "string" || !url.trim()) {
        return null;
      }

      cloudinaryUnavailableUntilMs = 0;
      const record = {
        url: url.trim(),
        expiresAtMs: computeSignedUrlExpiresAtMs(payload.data),
      };
      signedImageCache.set(imagePath, record);
      return record;
    } catch (error) {
      if (error?.status === 503 || error?.code === "IMAGE_UPLOAD_UNAVAILABLE") {
        cloudinaryUnavailableUntilMs = Date.now() + CLOUDINARY_UNAVAILABLE_COOLDOWN_MS;
      }
      // Not configured, not found, or not signed in: show the placeholder.
      console.warn("Could not resolve a signed image URL:", error?.message || error);
      return null;
    }
  })();

  signedImageInFlight.set(imagePath, requestPromise);

  try {
    return await requestPromise;
  } finally {
    if (signedImageInFlight.get(imagePath) === requestPromise) {
      signedImageInFlight.delete(imagePath);
    }
  }
}

/**
 * Resolve a stored public id into a short-lived signed delivery URL.
 *
 * The API authenticates the caller, resolves the image from MongoDB and signs
 * the (time-limited) Cloudinary URL server-side, so no public or permanent
 * image URL is ever constructed in the browser. Any failure returns null, which
 * keeps ItemImage / CampusIncidentMap on their placeholder instead of a broken
 * image.
 */
export async function getSignedImageUrl(imagePath, options = {}) {
  const record = await getSignedImageRecord(imagePath, options);
  return record?.url || null;
}

/** Fetch a single item by ID (`GET /api/items/:id`). */
export async function fetchItemById(id) {
  if (!id) throw new Error("Item ID is required.");
  if (IS_DEMO_MODE) return getDemoItemById(id);
  const payload = await apiRequest(`/api/items/${encodeURIComponent(id)}`);
  return payload?.data?.item ?? null;
}

/** Update supported fields on an item (`PATCH /api/items/:id`). */
export async function updateItem(id, itemData = {}) {
  if (!id) throw new Error("Item ID is required.");
  const body = toItemPayload(itemData);
  if (IS_DEMO_MODE) return updateDemoItem(id, body);
  const payload = await apiRequest(`/api/items/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body,
  });
  return payload?.data?.item ?? null;
}

/** Insert a new item; the reporter is taken from the access token. */
export async function insertItem(itemData) {
  const body = toItemPayload(itemData);
  if (IS_DEMO_MODE) return createDemoItem(body);
  const payload = await apiRequest("/api/items", {
    method: "POST",
    body,
  });

  return payload.data.item;
}

/** Attach (or replace) the stored Cloudinary public id on an item. */
export async function updateItemImagePath(id, imagePublicId) {
  const payload = await apiRequest(`/api/items/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: { imagePublicId },
  });

  if (imagePublicId) {
    invalidateSignedImageCache(imagePublicId);
  }
  if (id) {
    invalidateSignedImageCache(`retrivium/items/${id}/photo`);
  }

  return payload.data.item;
}

/** Fetch every item for Browse (newest first, paged). */
export async function fetchAllItems() {
  if (IS_DEMO_MODE) return getDemoItems();
  return fetchItemPages((page) => `/api/items?page=${page}&limit=${PAGE_SIZE}`);
}

/** Fetch only the signed-in user's reports (server-scoped ownership). */
export async function fetchMyItems(userId) {
  if (!userId) return [];
  if (IS_DEMO_MODE) {
    return getDemoItems().filter((item) => item.reporterId === userId);
  }
  return fetchItemPages((page) => `/api/items?mine=true&page=${page}&limit=${PAGE_SIZE}`);
}

/** Fetch every item for the Security Desk console (Security/Admin only). */
export async function fetchSecurityItems() {
  if (IS_DEMO_MODE) return getDemoItems();
  return fetchItemPages((page) => `/api/security/items?page=${page}&limit=${PAGE_SIZE}`);
}

/**
 * Create a report: insert the row, then attach the photo when one was chosen.
 *
 * The photo is uploaded after the insert because the signature endpoint signs a
 * public id derived from an existing item the caller owns. Availability is
 * checked first, so a server without Cloudinary credentials fails before any
 * row is created.
 */
export async function createReport({
  userId,
  name,
  location,
  status,
  category,
  description,
  imageFile,
  latitude,
  longitude,
  zone,
}) {
  if (!userId) throw new Error("You must be signed in to submit a report.");
  if (!name?.trim()) throw new Error("Item name is required.");
  if (!location?.trim()) throw new Error("Location is required.");

  if (imageFile) await assertImageUploadAvailable();

  const dbStatus = (status || "Lost").toLowerCase();
  const coords = hasValidCoords(latitude, longitude)
    ? { latitude: Number(latitude), longitude: Number(longitude) }
    : { latitude: null, longitude: null };

  const item = await insertItem({
    name: name.trim(),
    description: description?.trim() || `${status || "Lost"} item reported at ${location.trim()}`,
    category: category || "Other",
    status: dbStatus,
    location: location.trim(),
    zone: zone || null,
    ...coords,
  });

  if (!imageFile) return item;

  try {
    const publicId = await uploadItemImage(imageFile, userId, item.id);
    await updateItemImagePath(item.id, publicId);
    return { ...item, imagePublicId: publicId };
  } catch (error) {
    // The report already exists; say so instead of implying nothing was saved.
    throw new Error(`Your report was saved, but the photo could not be attached: ${error.message}`, {
      cause: error,
    });
  }
}

/**
 * Normalize an API item into the shape the existing UI expects.
 */
export function normalizeDbItem(row) {
  if (!row) return null;

  const rawStatus = row.status || "lost";
  const uiStatus = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).toLowerCase();

  const coords = hasValidCoords(row.latitude, row.longitude)
    ? { latitude: Number(row.latitude), longitude: Number(row.longitude) }
    : { latitude: null, longitude: null };

  const createdAt = row.createdAt || row.created_at || null;
  const imagePublicId = row.imagePublicId || row.image_path || null;
  const reporterId = row.reporterId || row.reporter_id || null;

  return {
    id: row.id || row._id,
    name: row.name,
    location: row.location,
    zone: row.zone || null,
    latitude: coords.latitude,
    longitude: coords.longitude,
    // Custody/recovery stage (at_security | claim_approved | handed_over).
    recoveryState: row.recoveryState || row.recovery_state || null,
    status: uiStatus,
    category: row.category || "Other",
    date: createdAt
      ? new Date(createdAt).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "",
    tag: row.referenceTag || row.reference_tag || "",
    description: row.description || "",
    custody: row.custodyInfo || row.custody_info || null,
    reportedBy: reporterId, // user id; compared with the signed-in user
    image: null,
    // ItemImage/CampusIncidentMap still receive a public id here; delivery is
    // not exposed by the API yet, so they fall back to the placeholder.
    image_path: imagePublicId,
    imagePublicId,
    markerId: null,
    _fromDb: true,
    created_at: createdAt,
    updatedAt: row.updatedAt || null,
    resolvedAt: row.resolvedAt || null,
  };
}
