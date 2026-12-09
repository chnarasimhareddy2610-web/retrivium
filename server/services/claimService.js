import Item from "../models/Item.js";
import Claim from "../models/Claim.js";
import ApiError from "../utils/ApiError.js";
import {
  createClaimApprovedNotification,
  createClaimRejectedNotification,
} from "../utils/notifications.js";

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

  const claim = await Claim.create({
    itemId: data.itemId,
    claimantId: user._id,
    status: "pending",
    notes,
    reviewedBy: null,
    reviewedAt: null,
  });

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

async function approveClaim(claimId, user) {
  if (!user) {
    throw ApiError.unauthorized("Authentication required.");
  }

  if (user.role !== "security" && user.role !== "admin") {
    throw ApiError.forbidden("Only Security or Admin can approve claims.");
  }

  // Loaded as a document (not `.lean()`) because the review decision is saved.
  const claim = await Claim.findById(claimId)
    .populate("itemId", "name category status location imagePublicId recoveryState")
    .populate("claimantId", "email fullName studentId department year phone role");

  if (!claim) {
    throw ApiError.notFound("Claim not found.");
  }

  if (claim.status !== "pending" && claim.status !== "under_review") {
    throw ApiError.badRequest("Only pending or under_review claims can be approved.");
  }

  if (claim.claimantId._id.toString() === user._id.toString()) {
    throw ApiError.forbidden("You cannot approve your own claim.");
  }

  const item = await Item.findById(claim.itemId._id).lean();
  if (!item || item.status !== "found") {
    throw ApiError.badRequest("Item is not eligible for approval.");
  }

  if (item.recoveryState === "handed_over") {
    throw ApiError.badRequest("This item has already been handed over.");
  }

  claim.status = "approved";
  claim.reviewedBy = user._id;
  claim.reviewedAt = new Date();
  await claim.save();

  await Item.findByIdAndUpdate(claim.itemId._id, {
    $set: {
      recoveryState: "claim_approved",
    },
  });

  await createClaimApprovedNotification({
    userId: claim.claimantId._id,
    itemName: claim.itemId.name,
    relatedItemId: claim.itemId._id,
    relatedClaimId: claim._id,
  });

  // Re-read the populated relations so the response reflects the item stage
  // transition and the reviewer that was just written.
  claim.depopulate("itemId");
  claim.depopulate("reviewedBy");
  await claim.populate("itemId", "name category status location imagePublicId recoveryState");
  await claim.populate("reviewedBy", "email fullName role");

  return serializeClaim(claim);
}

async function rejectClaim(claimId, rejectionReason, user) {
  if (!user) {
    throw ApiError.unauthorized("Authentication required.");
  }

  if (user.role !== "security" && user.role !== "admin") {
    throw ApiError.forbidden("Only Security or Admin can reject claims.");
  }

  // Loaded as a document (not `.lean()`) because the review decision is saved.
  const claim = await Claim.findById(claimId)
    .populate("itemId", "name category status location imagePublicId recoveryState")
    .populate("claimantId", "email fullName studentId department year phone role");

  if (!claim) {
    throw ApiError.notFound("Claim not found.");
  }

  if (claim.status !== "pending" && claim.status !== "under_review") {
    throw ApiError.badRequest("Only pending or under_review claims can be rejected.");
  }

  if (claim.claimantId._id.toString() === user._id.toString()) {
    throw ApiError.forbidden("You cannot reject your own claim.");
  }

  const feedback = Claim.validateRejectionFeedback(rejectionReason);
  claim.status = "rejected";
  claim.reviewedBy = user._id;
  claim.reviewedAt = new Date();
  claim.rejectionReason = feedback || null;
  await claim.save();

  await Item.findByIdAndUpdate(claim.itemId._id, {
    $set: {
      recoveryState: "at_security",
    },
  });

  await createClaimRejectedNotification({
    userId: claim.claimantId._id,
    itemName: claim.itemId.name,
    relatedItemId: claim.itemId._id,
    relatedClaimId: claim._id,
  });

  // Re-read the populated relations so the response reflects the item stage
  // transition and the reviewer that was just written.
  claim.depopulate("itemId");
  claim.depopulate("reviewedBy");
  await claim.populate("itemId", "name category status location imagePublicId recoveryState");
  await claim.populate("reviewedBy", "email fullName role");

  return serializeClaim(claim);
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
