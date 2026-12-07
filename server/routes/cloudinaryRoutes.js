import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { cloudinaryConfigured } from "../utils/cloudinary.js";
import { uploadToCloudinary, deleteFromCloudinary } from "../utils/cloudinary.js";
import Item from "../models/Item.js";
import {
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET,
  CLOUDINARY_UPLOAD_PRESET,
} from "../utils/cloudinary.js";
import crypto from "node:crypto";

const router = Router();

router.get("/upload-signature", requireAuth, async (req, res) => {
  if (!cloudinaryConfigured()) {
    return res.status(503).json({
      success: false,
      error: {
        message: "Image uploads are not configured on the server yet.",
        code: "IMAGE_UPLOAD_UNAVAILABLE",
      },
    });
  }

  const { itemId } = req.query;
  if (!itemId) {
    return res.status(400).json({
      success: false,
      error: {
        message: "itemId is required.",
        code: "VALIDATION_ERROR",
      },
    });
  }

  const item = await Item.findById(itemId).lean();
  if (!item) {
    return res.status(404).json({
      success: false,
      error: {
        message: "Item not found.",
        code: "NOT_FOUND",
      },
    });
  }

  if (item.reporterId.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      error: {
        message: "You can only upload images for your own items.",
        code: "FORBIDDEN",
      },
    });
  }

  const timestamp = Math.round(Date.now() / 1000);
  const folder = "retrivium/items";
  const publicId = `${folder}/${item._id}/photo`;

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

  return res.json({
    success: true,
    data: {
      signature,
      timestamp,
      cloudName: CLOUDINARY_CLOUD_NAME,
      apiKey: CLOUDINARY_API_KEY,
      publicId,
      folder,
      uploadPreset: CLOUDINARY_UPLOAD_PRESET || null,
    },
  });
});

router.post("/upload", requireAuth, async (req, res) => {
  if (!cloudinaryConfigured()) {
    return res.status(503).json({
      success: false,
      error: {
        message: "Image uploads are not configured on the server yet.",
        code: "IMAGE_UPLOAD_UNAVAILABLE",
      },
    });
  }

  const { itemId, file } = req.body;
  if (!itemId || !file) {
    return res.status(400).json({
      success: false,
      error: {
        message: "itemId and file are required.",
        code: "VALIDATION_ERROR",
      },
    });
  }

  const item = await Item.findById(itemId).lean();
  if (!item) {
    return res.status(404).json({
      success: false,
      error: {
        message: "Item not found.",
        code: "NOT_FOUND",
      },
    });
  }

  if (item.reporterId.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      error: {
        message: "You can only upload images for your own items.",
        code: "FORBIDDEN",
      },
    });
  }

  try {
    const result = await uploadToCloudinary(
      Buffer.from(file, "base64"),
      "photo.jpg",
      req.body.contentType || "image/jpeg",
    );

    await Item.findByIdAndUpdate(itemId, {
      $set: { imagePublicId: result.publicId },
    });

    return res.json({
      success: true,
      data: {
        publicId: result.publicId,
        url: result.url,
        width: result.width,
        height: result.height,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: {
        message: error.message || "Upload failed",
        code: error.code || "UPLOAD_FAILED",
      },
    });
  }
});

router.delete("/image/:publicId", requireAuth, async (req, res) => {
  if (!cloudinaryConfigured()) {
    return res.status(503).json({
      success: false,
      error: {
        message: "Image uploads are not configured on the server yet.",
        code: "IMAGE_UPLOAD_UNAVAILABLE",
      },
    });
  }

  const { publicId } = req.params;
  const item = await Item.findOne({
    imagePublicId: publicId,
    reporterId: req.user._id,
  }).lean();

  if (!item) {
    return res.status(403).json({
      success: false,
      error: {
        message: "You can only delete images for your own items.",
        code: "FORBIDDEN",
      },
    });
  }

  try {
    await deleteFromCloudinary(publicId);
    await Item.findByIdAndUpdate(item._id, {
      $set: { imagePublicId: null },
    });

    return res.json({
      success: true,
      data: {
        deleted: true,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: {
        message: error.message || "Deletion failed",
        code: error.code || "DELETE_FAILED",
      },
    });
  }
});

export default router;
