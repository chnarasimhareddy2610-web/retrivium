import mongoose from "mongoose";
import Item from "../models/Item.js";
import Claim from "../models/Claim.js";
import HandoverRecord from "../models/HandoverRecord.js";
import ApiError from "../utils/ApiError.js";
import { runInTransaction } from "../utils/transaction.js";
import { createHandoverNotification } from "../utils/notifications.js";

/**
 * Complete a handover.
 *
 * The whole decision is one multi-document write: the item is resolved, the
 * handover record is created and the claimant is notified. Every write runs in
 * a single transaction on one session, so a partial failure cannot leave an
 * item resolved without a record, or a notification for a handover that was
 * rolled back.
 *
 * Two concurrency rules back the transaction up:
 * - the item is resolved with a conditional update, so a second handover of
 *   the same item matches no document and fails instead of writing again;
 * - `HandoverRecord.itemId` is unique, so even a racing insert cannot create a
 *   duplicate record.
 *
 * A concurrent writer makes MongoDB abort one of the transactions with a
 * `TransientTransactionError` label. `runInTransaction` retries that a bounded
 * number of times.
 */
async function performHandover(itemId, claimId, receiverId, performerId, notes = null) {
  const handoverId = await runInTransaction(async (session) => {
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

    // A deleted or unpopulated claimant would otherwise crash on `.equals()`
    // below and surface as an opaque 500.
    if (!claim.claimantId?._id) {
      throw ApiError.badRequest("The approved claim has no claimant account.");
    }

    if (!receiverId) {
      throw ApiError.badRequest("Receiver ID is required.");
    }

    if (!mongoose.isValidObjectId(receiverId)) {
      throw ApiError.badRequest('"receiverId" is not a valid id.', {
        code: "INVALID_IDENTIFIER",
      });
    }

    if (!claim.claimantId._id.equals(receiverId)) {
      throw ApiError.forbidden("Receiver must be the approved claimant.");
    }

    if (!performerId) {
      throw ApiError.badRequest("Performer ID is required.");
    }

    const existingHandover = await HandoverRecord.findOne({
      itemId,
    }).session(session);
    if (existingHandover) {
      throw ApiError.conflict("This item has already been handed over.");
    }

    const handedOverAt = new Date();

    // Conditional resolve: only an item that is still `found` and not already
    // handed over can be moved. A concurrent handover leaves this update with
    // no matching document, so no second record is written.
    const resolvedItem = await Item.findOneAndUpdate(
      {
        _id: itemId,
        status: "found",
        recoveryState: { $ne: "handed_over" },
      },
      {
        $set: {
          status: "resolved",
          recoveryState: "handed_over",
          resolvedAt: handedOverAt,
        },
      },
      { session, returnDocument: "after" },
    );

    if (!resolvedItem) {
      throw ApiError.conflict("This item has already been handed over.");
    }

    const [handoverRecord] = await HandoverRecord.create(
      [
        {
          itemId,
          claimId: claim._id,
          receiverId,
          performedBy: performerId,
          handedOverAt,
          notes: notes ? String(notes).trim().slice(0, 500) : null,
        },
      ],
      { session },
    );

    // Inside the session on purpose: a notification must never outlive a
    // rolled-back handover.
    await createHandoverNotification({
      userId: claim.claimantId._id,
      itemName: item.name,
      relatedItemId: item._id,
      relatedClaimId: claim._id,
      session,
    });

    return handoverRecord._id;
  });

  const fullHandover = await HandoverRecord.findById(handoverId)
    .populate("receiverId", "email fullName studentId department year phone role")
    .populate("performedBy", "email fullName role")
    .populate("claimId", "status notes")
    .populate("itemId", "name category status location imagePublicId recoveryState")
    .lean();

  return serializeHandover(fullHandover);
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

export {
  performHandover,
  getHandoverByItemId,
  serializeHandover,
};
