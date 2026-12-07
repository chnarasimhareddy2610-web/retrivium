import crypto from "node:crypto";
import ApiError from "./ApiError.js";

export const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME || "";
export const CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY || "";
export const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET || "";
export const CLOUDINARY_UPLOAD_PRESET = process.env.CLOUDINARY_UPLOAD_PRESET || "";

function isConfigured() {
  return !!(
    CLOUDINARY_CLOUD_NAME &&
    CLOUDINARY_API_KEY &&
    CLOUDINARY_API_SECRET
  );
}

function configurationError() {
  return ApiError.serviceUnavailable(
    "Image uploads are not configured on the server yet.",
    { code: "IMAGE_UPLOAD_UNAVAILABLE" },
  );
}

export function cloudinaryConfigured() {
  return isConfigured();
}

export function getConfigurationError() {
  return configurationError();
}

export async function uploadToCloudinary(fileBuffer, originalFilename) {
  if (!isConfigured()) {
    throw configurationError();
  }

  const timestamp = Math.round(Date.now() / 1000);
  const folder = "retrivium/items";
  const publicId = `${folder}/${crypto.randomUUID()}`;

  const signature = crypto
    .createHmac("sha1", CLOUDINARY_API_SECRET)
    .update(
      JSON.stringify({
        cloud_name: CLOUDINARY_CLOUD_NAME,
        api_key: CLOUDINARY_API_KEY,
        public_id: publicId,
        timestamp,
        folder,
      }),
    )
    .digest("hex");

  const formData = new URLSearchParams();
  formData.append("file", fileBuffer, originalFilename || "image");
  formData.append("api_key", CLOUDINARY_API_KEY);
  formData.append("timestamp", String(timestamp));
  formData.append("public_id", publicId);
  formData.append("folder", folder);
  formData.append("signature", signature);
  formData.append("api_secret", CLOUDINARY_API_SECRET);
  formData.append("eager", "");
  formData.append("transformation", "w_1200,h_1200,c_fill,g_auto,q_auto:good");

  const response = await fetch("https://api.cloudinary.com/v1_1/upload", {
    method: "POST",
    headers: { "Content-Type": "multipart/form-data" },
    body: formData,
  });

  const result = await response.json();

  if (!response.ok) {
    const message = result.error?.message || result.error?.description || "Cloudinary upload failed";
    throw ApiError.serviceUnavailable(
      `Image upload failed: ${message}`,
      { code: "IMAGE_UPLOAD_FAILED" },
    );
  }

  return {
    publicId: result.public_id,
    url: result.secure_url,
    width: result.width,
    height: result.height,
  };
}

export async function deleteFromCloudinary(publicId) {
  if (!isConfigured()) {
    throw configurationError();
  }

  if (!publicId) return;

  const timestamp = Math.round(Date.now() / 1000);
  const signature = crypto
    .createHmac("sha1", CLOUDINARY_API_SECRET)
    .update(`public_id=${publicId}&timestamp=${timestamp}`)
    .digest("hex");

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload?public_id=${encodeURIComponent(publicId)}&timestamp=${timestamp}&signature=${signature}&api_key=${encodeURIComponent(CLOUDINARY_API_KEY)}&api_secret=${encodeURIComponent(CLOUDINARY_API_SECRET)}`,
    { method: "DELETE" },
  );

  if (!response.ok) {
    const result = await response.json();
    const message = result.error?.message || "Cloudinary deletion failed";
    console.warn(`Cloudinary deletion failed for ${publicId}: ${message}`);
    return false;
  }

  return true;
}
