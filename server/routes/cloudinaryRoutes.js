import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import Item from "../models/Item.js";
import ApiError from "../utils/ApiError.js";
import {
  buildItemImagePublicId,
  buildItemUploadSignature,
  buildSignedImageUrl,
  cloudinaryConfigured,
  deleteFromCloudinary,
  getConfigurationError,
} from "../utils/cloudinary.js";

/**
 * Cloudinary routes, mounted under `/api/items`.
 *
 * The API secret stays in this process: the browser receives a signature and
 * the public API key, uploads the file straight to Cloudinary, then stores only
 * the resulting `public_id` on the item.
 */

const router = Router();

/** Signed parameters for one item's photo (owner only). */
router.get("/upload-signature", requireAuth, async (req, res, next) => {
  try {
    if (!cloudinaryConfigured()) {
      throw getConfigurationError();
    }

    const { itemId } = req.query;
    if (!itemId) {
      throw ApiError.badRequest("itemId is required.");
    }

    const item = await Item.findById(itemId).lean();
    if (!item) {
      throw ApiError.notFound("Item not found.");
    }

    if (item.reporterId.toString() !== req.user._id.toString()) {
      throw ApiError.forbidden("You can only upload images for your own items.");
    }

    // The id is derived from the item, never from the request, so the signature
    // can only ever authorise an upload to this item's own asset.
    const publicId = buildItemImagePublicId(item._id);
    res.json({ success: true, data: buildItemUploadSignature(publicId) });
  } catch (error) {
    next(error);
  }
});

/**
 * Short-lived signed delivery URL for a stored image.
 *
 * The image is resolved from the database by its public id, so the caller must
 * hold an access token and the photo must belong to an item that still exists.
 * The returned URL expires (see `buildSignedImageUrl`) instead of being a
 * permanent, shareable link.
 */
router.get("/image-url", requireAuth, async (req, res, next) => {
  try {
    const publicId = String(req.query.publicId || "").trim();
    if (!publicId) {
      throw ApiError.badRequest("publicId is required.");
    }

    const item = await Item.findOne({ imagePublicId: publicId }).select("_id").lean();
    if (!item) {
      throw ApiError.notFound("Image not found.");
    }

    // Only this item's own asset may be signed. A row whose stored id is not
    // the canonical id for that item (legacy or tampered data) is refused
    // rather than used to sign an arbitrary asset.
    if (publicId !== buildItemImagePublicId(item._id)) {
      throw ApiError.notFound("Image not found.");
    }

    if (!cloudinaryConfigured()) {
      throw getConfigurationError();
    }

    res.set("Cache-Control", "no-store");
    res.json({ success: true, data: buildSignedImageUrl(publicId) });
  } catch (error) {
    next(error);
  }
});

/** Detach and destroy an item's photo (owner only). */
router.delete("/image/:publicId", requireAuth, async (req, res, next) => {
  try {
    if (!cloudinaryConfigured()) {
      throw getConfigurationError();
    }

    const { publicId } = req.params;
    const item = await Item.findOne({
      imagePublicId: publicId,
      reporterId: req.user._id,
    }).lean();

    if (!item) {
      throw ApiError.forbidden("You can only delete images for your own items.");
    }

    // Defence in depth: the stored id must also be this item's canonical id
    // before anything is destroyed in Cloudinary, so a row pointing at a
    // foreign asset can never be used to delete it.
    if (publicId !== buildItemImagePublicId(item._id)) {
      throw ApiError.forbidden("You can only delete images for your own items.");
    }

    const deleted = await deleteFromCloudinary(publicId);
    if (!deleted) {
      throw new ApiError(502, "The image could not be deleted. Please try again later.", {
        code: "IMAGE_DELETE_FAILED",
      });
    }

    await Item.findByIdAndUpdate(item._id, {
      $set: { imagePublicId: null },
    });

    res.json({ success: true, data: { deleted: true } });
  } catch (error) {
    next(error);
  }
});

export default router;
