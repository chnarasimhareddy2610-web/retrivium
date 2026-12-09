import crypto from "node:crypto";
import ApiError from "./ApiError.js";

export const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME || "";
export const CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY || "";
export const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET || "";
export const CLOUDINARY_UPLOAD_PRESET = process.env.CLOUDINARY_UPLOAD_PRESET || "";

/** Folder every item photo is stored in (also part of the signed parameters). */
export const CLOUDINARY_UPLOAD_FOLDER = "retrivium/items";

/**
 * Canonical Cloudinary public id for one item's photo.
 *
 * Single source of truth for the id scheme: the upload signature signs exactly
 * this value, and every read/write path re-derives it from the item id instead
 * of trusting a client-supplied id. Nothing about the id depends on request
 * data, so it cannot be steered at another item's asset.
 *
 * @param {string | import("mongoose").Types.ObjectId} itemId
 * @returns {string}
 */
export function buildItemImagePublicId(itemId) {
  return `${CLOUDINARY_UPLOAD_FOLDER}/${itemId}/photo`;
}

/** Short lifetime for a delivered image URL. */
const IMAGE_URL_TTL_SECONDS = 300;

/**
 * Fields Cloudinary never includes in the string to sign. They still travel
 * with the request (in the multipart body or the URL), just not in the hash.
 */
const UNSIGNED_FIELDS = new Set([
  "file",
  "cloud_name",
  "resource_type",
  "api_key",
  "signature",
]);

export function cloudinaryConfigured() {
  return Boolean(
    CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET,
  );
}

export function getConfigurationError() {
  return new ApiError(503, "Image uploads are not configured on the server yet.", {
    code: "IMAGE_UPLOAD_UNAVAILABLE",
  });
}

function requireConfiguration() {
  if (!cloudinaryConfigured()) {
    throw getConfigurationError();
  }
}

/**
 * Cloudinary's documented string to sign.
 *
 * Take every parameter except `file`, `cloud_name`, `resource_type`, `api_key`
 * and `signature`, drop empty values, sort the remaining `name=value` pairs
 * alphabetically, join them with `&`, append the API secret (no delimiter) and
 * hash the result with SHA-1. The API secret itself never leaves this process.
 *
 * @param {Record<string, string|number>} params
 * @returns {string} hex signature
 */
export function signCloudinaryParams(params) {
  const stringToSign = Object.keys(params)
    .filter((key) => !UNSIGNED_FIELDS.has(key))
    .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== "")
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  return crypto
    .createHash("sha1")
    .update(stringToSign + CLOUDINARY_API_SECRET)
    .digest("hex");
}

/**
 * Signature + public parameters for a browser upload.
 *
 * The signature covers exactly the fields the browser re-sends: public_id and
 * timestamp (plus upload_preset when configured). The public id already
 * carries the folder, so no separate folder field is part of the contract.
 * Only the signature, the public API key, the cloud name and the exact signed
 * field values are returned; the browser includes the same `name=value` pairs
 * in its multipart POST or Cloudinary rejects the upload as an invalid
 * signature.
 */
export function buildItemUploadSignature(publicId) {
  requireConfiguration();

  const timestamp = Math.round(Date.now() / 1000);
  // `folder` must not be signed or sent: public_id already contains the
  // folder (`retrivium/items/<itemId>/photo`), and Cloudinary treats folder
  // as a prefix prepended to public_id. Signing/sending it would store the
  // asset at retrivium/items/retrivium/items/<itemId>/photo, which is not
  // the id the C1 canonical check derives, serves or deletes.
  const signedParams = { public_id: publicId, timestamp };
  if (CLOUDINARY_UPLOAD_PRESET) {
    signedParams.upload_preset = CLOUDINARY_UPLOAD_PRESET;
  }

  return {
    signature: signCloudinaryParams(signedParams),
    timestamp,
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    publicId,
    uploadPreset: CLOUDINARY_UPLOAD_PRESET || null,
  };
}

/**
 * Time-limited, signed delivery URL for one stored image.
 *
 * Uses Cloudinary's `private_download_url` signing contract: the signature
 * covers `public_id`, `type`, `expires_at` and `timestamp`, and the URL stops
 * working once `expires_at` passes. The server resolves the asset; the browser
 * never receives the API secret or a permanent delivery URL.
 *
 * @param {string} publicId
 * @param {{ttlSeconds?: number}} [options]
 */
export function buildSignedImageUrl(publicId, { ttlSeconds = IMAGE_URL_TTL_SECONDS } = {}) {
  requireConfiguration();

  const timestamp = Math.round(Date.now() / 1000);
  const expiresAt = timestamp + ttlSeconds;
  const type = "upload";

  const signedParams = {
    expires_at: expiresAt,
    public_id: publicId,
    timestamp,
    type,
  };

  const query = new URLSearchParams({
    public_id: publicId,
    type,
    expires_at: String(expiresAt),
    timestamp: String(timestamp),
    signature: signCloudinaryParams(signedParams),
    api_key: CLOUDINARY_API_KEY,
  });

  return {
    url: `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/download?${query.toString()}`,
    expiresAt,
    ttlSeconds,
  };
}

/**
 * Destroy a stored image.
 *
 * The destroy API is a signed POST: `public_id`, `timestamp`, `api_key` and
 * `signature` go in the form body. The API secret is only an HMAC/hash input —
 * it is never placed in a request body, query string or URL.
 */
export async function deleteFromCloudinary(publicId) {
  requireConfiguration();

  if (!publicId) return false;

  const timestamp = Math.round(Date.now() / 1000);
  const signedParams = { public_id: publicId, timestamp };

  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: CLOUDINARY_API_KEY,
    signature: signCloudinaryParams(signedParams),
  });

  let response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/destroy`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      },
    );
  } catch (error) {
    // Log the public id only — never the credentials that produced the request.
    console.warn(`Cloudinary deletion request failed for ${publicId}: ${error.message}`);
    return false;
  }

  if (!response.ok) {
    const result = await response.json().catch(() => null);
    console.warn(
      `Cloudinary deletion failed for ${publicId}: ${result?.error?.message || response.status}`,
    );
    return false;
  }

  return true;
}
