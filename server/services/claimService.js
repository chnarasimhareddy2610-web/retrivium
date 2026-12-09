import Item from "../models/Item.js";
import Claim from "../models/Claim.js";
import User from "../models/User.js";
import ApiError from "../utils/ApiError.js";
import { runInTransaction } from "../utils/transaction.js";
import {
  createClaimApprovedNotification,
  createClaimRejectedNotification,
} from "../utils/notifications.js";

/** Claim statuses that a reviewer may still decide. */
const REVIEWABLE_STATUSES = Object.freeze(["pending", "under_review"]);

const CLAIM_POPULATE = [
  ["itemId", "name category status location imagePublicId recoveryState"],
  ["claimantId", "email fullName studentId department year phone role"],
  ["reviewedBy", "email fullName role"],
];

/** Re-read one claim with the relations the API response needs. */
async function findSerializedClaim(claimId) {
  let query = Claim.findById(claimId);
  for (const [path, select] of CLAIM_POPULATE) query = query.populate(path, select);
  const claim = await query.lean();
  return claim ? serializeClaim(claim) : null;
}

async function createClaim(data, user) {
  if (!user) {
    throw ApiError.unauthorized("Authentication required.");
  }

  const item = await Item.findById(data.itemId).lean();
  if (!item) {
    throw ApiError.notFound("Item not found.");
  }

  if (item.status !== "found") {
    throw ApiError.badRequest("Claims can only be filed on found items.");
  }

  if (item.reporterId.equals(user._id)) {
    throw ApiError.forbidden("You cannot claim your own report.");
  }

  const existingActiveClaim = await Claim.findOne({
    itemId: data.itemId,
    claimantId: user._id,
    status: { $in: Claim.ACTIVE_STATUSES },
  }).lean();

  if (existingActiveClaim) {
    throw ApiError.conflict("You have already submitted a claim for this item.");
  }

  const notes = Claim.validateEvidence(
    data.notes,
    data.distinguishingFeatures,
    data.knownContents,
    data.contextDetails,
  );

  let claim;
  try {
    claim = await Claim.create({
      itemId: data.itemId,
      claimantId: user._id,
      status: "pending",
      notes,
      reviewedBy: null,
      reviewedAt: null,
    });
  } catch (error) {
    // Two requests can pass the check above together. The partial unique index
    // on (itemId, claimantId) for active claims stops the second insert; report
    // it exactly like the sequential duplicate, not as a generic conflict.
    if (error?.code === 11000) {
      throw ApiError.conflict("You have already submitted a claim for this item.");
    }
    throw error;
  }

  await claim.populate("itemId", "name category status location imagePublicId recoveryState");
  await claim.populate("claimantId", "email fullName studentId department year phone role");

  return serializeClaim(claim);
}

async function getClaims(query, user) {
  if (!user) {
    throw ApiError.unauthorized("Authentication required.");
  }

  const isSecurityOrAdmin = user.role === "security" || user.role === "admin";

  // Ownership is opt-in via `?mine=true` and always taken from the access
  // token — a client-supplied id is never used to decide whose claims are
  // returned. Without it, staff keep the campus-wide review list and students
  // stay scoped to their own claims.
  const onlyMine = query.mine === "true" || query.mine === "1";

  const filter = {};
  if (onlyMine || !isSecurityOrAdmin) {
    filter.claimantId = user._id;
  }

  if (query.status) {
    filter.status = query.status;
  }

  if (query.itemId) {
    filter.itemId = query.itemId;
  }

  const claims = await Claim.find(filter)
    .sort({ createdAt: -1 })
    .populate("itemId", "name category status location imagePublicId recoveryState")
    .populate("claimantId", "email fullName studentId department year phone role")
    .populate("reviewedBy", "email fullName role")
    .lean();

  return claims.map(serializeClaim);
}

/**
 * Decide one claim (approve or reject).
 *
 * The decision, the item custody stage and the claimant notification are one
 * transaction. The status change is a conditional update, so two reviewers (or
 * a double click) cannot both win: the loser writes nothing. The item stage
 * update only matches a `found` item that was not handed over, so a review can
 * never regress a completed handover.
 */
async function reviewClaim(claimId, user, decision, rejectionReason) {
  if (!user) {
    throw ApiError.unauthorized("Authentication required.");
  }

  if (user.role !== "security" && user.role !== "admin") {
    throw ApiError.forbidden(
      decision === "approved"
        ? "Only Security or Admin can approve claims."
        : "Only Security or Admin can reject claims.",
    );
  }

  const feedback =
    decision === "rejected" ? Claim.validateRejectionFeedback(rejectionReason) : null;

  await runInTransaction(async (session) => {
    // Raw ids (no populate) so a deleted item or claimant cannot crash this with
    // a null relation.
    const claim = await Claim.findById(claimId).session(session).lean();
    if (!claim) {
      throw ApiError.notFound("Claim not found.");
    }

    if (!REVIEWABLE_STATUSES.includes(claim.status)) {
      throw ApiError.badRequest(
        decision === "approved"
          ? "Only pending or under_review claims can be approved."
          : "Only pending or under_review claims can be rejected.",
      );
    }

    const claimant = await User.findById(claim.claimantId).session(session).lean();
    if (!claimant) {
      throw ApiError.badRequest("This claim has no claimant account.");
    }

    if (String(claim.claimantId) === String(user._id)) {
      throw ApiError.forbidden(
        decision === "approved"
          ? "You cannot approve your own claim."
          : "You cannot reject your own claim.",
      );
    }

    const item = await Item.findById(claim.itemId).session(session).lean();

    if (decision === "approved") {
      if (!item || item.status !== "found") {
        throw ApiError.badRequest("Item is not eligible for approval.");
      }
      if (item.recoveryState === "handed_over") {
        throw ApiError.badRequest("This item has already been handed over.");
      }
    }

    // Atomic decision: only one request can move a pending claim out of review,
    // so a repeated or racing review cannot store a second outcome.
    const decided = await Claim.findOneAndUpdate(
      { _id: claim._id, status: { $in: REVIEWABLE_STATUSES } },
      {
        $set: {
          status: decision,
          reviewedBy: user._id,
          reviewedAt: new Date(),
          rejectionReason: feedback,
        },
      },
      { session, returnDocument: "after" },
    );

    if (!decided) {
      throw ApiError.conflict("This claim was already reviewed.");
    }

    if (item) {
      // A rejection must not erase the stage of another claim that is still
      // approved for the same item. Read the remaining approved claims inside
      // the transaction, so a concurrent approval either commits before this
      // read or conflicts on the same item document and is retried.
      let nextStage = "claim_approved";
      if (decision === "rejected") {
        const anotherApprovedClaim = await Claim.findOne({
          _id: { $ne: claim._id },
          itemId: claim.itemId,
          status: "approved",
        })
          .session(session)
          .select("_id")
          .lean();
        nextStage = anotherApprovedClaim ? "claim_approved" : "at_security";
      }

      const stage = await Item.findOneAndUpdate(
        {
          _id: item._id,
          status: "found",
          recoveryState: { $ne: "handed_over" },
        },
        { $set: { recoveryState: nextStage } },
        { session, returnDocument: "after" },
      );

      // Approval promises handover readiness. If the item stopped being a found
      // item in the meantime, roll the decision back instead of storing a
      // ready-for-handover claim on an item that cannot be handed over.
      if (!stage && decision === "approved") {
        throw ApiError.conflict("The item is no longer awaiting this claim.");
      }
    }

    const notification = {
      userId: claimant._id,
      itemName: item?.name ?? "your item",
      relatedItemId: claim.itemId,
      relatedClaimId: claim._id,
      session,
    };

    if (decision === "approved") {
      await createClaimApprovedNotification(notification);
    } else {
      await createClaimRejectedNotification(notification);
    }
  });

  const serialized = await findSerializedClaim(claimId);
  if (!serialized) {
    throw ApiError.notFound("Claim not found.");
  }

  return serialized;
}

async function approveClaim(claimId, user) {
  return reviewClaim(claimId, user, "approved", null);
}

async function rejectClaim(claimId, rejectionReason, user) {
  return reviewClaim(claimId, user, "rejected", rejectionReason);
}

function serializeClaim(claim) {
  return {
    id: claim._id.toString(),
    itemId: claim.itemId?._id?.toString() || null,
    claimantId: claim.claimantId?._id?.toString() || null,
    status: claim.status,
    notes: claim.notes || null,
    rejectionReason: claim.rejectionReason || null,
    reviewedBy: claim.reviewedBy?._id?.toString() || null,
    reviewedAt: claim.reviewedAt,
    createdAt: claim.createdAt,
    updatedAt: claim.updatedAt,
    item: claim.itemId
      ? {
          id: claim.itemId._id.toString(),
          name: claim.itemId.name,
          category: claim.itemId.category,
          status: claim.itemId.status,
          location: claim.itemId.location,
          imagePublicId: claim.itemId.imagePublicId,
          recoveryState: claim.itemId.recoveryState,
        }
      : null,
    claimant: claim.claimantId
      ? {
          id: claim.claimantId._id.toString(),
          email: claim.claimantId.email,
          fullName: claim.claimantId.fullName,
          studentId: claim.claimantId.studentId,
          department: claim.claimantId.department,
          year: claim.claimantId.year,
          phone: claim.claimantId.phone,
          role: claim.claimantId.role,
        }
      : null,
    reviewedByUser: claim.reviewedBy
      ? {
          id: claim.reviewedBy._id.toString(),
          email: claim.reviewedBy.email,
          fullName: claim.reviewedBy.fullName,
          role: claim.reviewedBy.role,
        }
      : null,
  };
}

export {
  createClaim,
  getClaims,
  approveClaim,
  rejectClaim,
  serializeClaim,
};
