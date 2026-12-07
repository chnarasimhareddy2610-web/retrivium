import mongoose from "mongoose";
import Item from "../models/Item.js";
import Claim from "../models/Claim.js";
import HandoverRecord from "../models/HandoverRecord.js";
import ApiError from "../utils/ApiError.js";
import { createHandoverNotification } from "../utils/notifications.js";

async function performHandover(itemId, claimId, receiverId, performerId, notes = null) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const item = await Item.findById(itemId).session(session).lean();
    if (!item) {
      throw ApiError.notFound("Item not found.");
    }

    if (item.status !== "found") {
      throw ApiError.badRequest("Item is not a found item awaiting handover.");
    }

    if (item.recoveryState === "handed_over") {
      throw ApiError.badRequest("This item has already been handed over.");
    }

    let claim;
    if (claimId) {
      claim = await Claim.findOne({
        _id: claimId,
        itemId,
        status: "approved",
      })
        .session(session)
        .populate("claimantId", "email fullName studentId department year phone role")
        .lean();
    } else {
      claim = await Claim.findOne({
        itemId,
        status: "approved",
      })
        .session(session)
        .sort({ reviewedAt: -1 })
        .populate("claimantId", "email fullName studentId department year phone role")
        .lean();
    }

    if (!claim) {
      throw ApiError.badRequest("No approved claim exists for this item.");
    }

    if (!receiverId) {
      throw ApiError.badRequest("Receiver ID is required.");
    }

    if (!claim.claimantId._id.equals(receiverId)) {
      throw ApiError.forbidden("Receiver must be the approved claimant.");
    }

    const existingHandover = await HandoverRecord.findOne({
      itemId,
    }).session(session);
    if (existingHandover) {
      throw ApiError.conflict("This item has already been handed over.");
    }

    if (!performerId) {
      throw ApiError.badRequest("Performer ID is required.");
    }

    const handoverRecord = await HandoverRecord.create([{
      itemId,
      claimId: claim._id,
      receiverId,
      performedBy: performerId,
      handedOverAt: new Date(),
      notes: notes ? String(notes).trim().slice(0, 500) : null,
    }], { session });

    await Item.findByIdAndUpdate(itemId, {
      $set: {
        status: "resolved",
        recoveryState: "handed_over",
        resolvedAt: new Date(),
      },
    }, { session });

    await createHandoverNotification({
      userId: claim.claimantId._id,
      itemName: item.name,
      relatedItemId: item._id,
      relatedClaimId: claim._id,
    });

    await session.commitTransaction();

    const fullHandover = await HandoverRecord.findById(handoverRecord[0]._id)
      .populate("receiverId", "email fullName studentId department year phone role")
      .populate("performedBy", "email fullName role")
      .populate("claimId", "status notes")
      .populate("itemId", "name category status location imagePublicId recoveryState")
      .lean();

    return serializeHandover(fullHandover);
  } catch (error) {
    await session.abortTransaction().catch(() => {});
    throw error;
  } finally {
    session.endSession();
  }
}

async function getHandoverByItemId(itemId, user = null) {
  const handover = await HandoverRecord.findOne({ itemId })
    .populate("receiverId", "email fullName studentId department year phone role")
    .populate("performedBy", "email fullName role")
    .populate("claimId", "status notes")
    .populate("itemId", "name category status location imagePublicId recoveryState")
    .lean();

  if (!handover) {
    return null;
  }

  if (user && !isSecurityOrAdmin(user)) {
    if (handover.receiverId?._id?.toString() !== String(user._id) &&
        handover.performedBy?._id?.toString() !== String(user._id)) {
      return null;
    }
  }

  return serializeHandover(handover);
}

function isSecurityOrAdmin(user) {
  return user?.role === "security" || user?.role === "admin";
}

function serializeHandover(handover) {
  if (!handover) return null;

  return {
    id: handover._id.toString(),
    itemId: handover.itemId?._id?.toString() || null,
    claimId: handover.claimId?._id?.toString() || null,
    receiverId: handover.receiverId?._id?.toString() || null,
    receiver: handover.receiverId
      ? {
          id: handover.receiverId._id.toString(),
          email: handover.receiverId.email,
          fullName: handover.receiverId.fullName,
          studentId: handover.receiverId.studentId,
          department: handover.receiverId.department,
          year: handover.receiverId.year,
          phone: handover.receiverId.phone,
          role: handover.receiverId.role,
        }
      : null,
    performedBy: handover.performedBy?._id?.toString() || null,
    performer: handover.performedBy
      ? {
          id: handover.performedBy._id.toString(),
          email: handover.performedBy.email,
          fullName: handover.performedBy.fullName,
          role: handover.performedBy.role,
        }
      : null,
    notes: handover.notes || null,
    handedOverAt: handover.handedOverAt,
    createdAt: handover.createdAt,
    updatedAt: handover.updatedAt,
    item: handover.itemId
      ? {
          id: handover.itemId._id.toString(),
          name: handover.itemId.name,
          category: handover.itemId.category,
          status: handover.itemId.status,
          location: handover.itemId.location,
          imagePublicId: handover.itemId.imagePublicId,
          recoveryState: handover.itemId.recoveryState,
        }
      : null,
  };
}

module.exports = {
  performHandover,
  getHandoverByItemId,
  serializeHandover,
};
