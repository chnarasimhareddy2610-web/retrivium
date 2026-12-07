import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";

const CLAIM_STATUS = Object.freeze(["pending", "under_review", "approved", "rejected"]);

const claimSchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      required: [true, "Item is required."],
      index: true,
    },
    claimantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Claimant is required."],
      index: true,
    },
    status: {
      type: String,
      enum: { values: CLAIM_STATUS, message: `Claim status must be one of: ${CLAIM_STATUS.join(", ")}` },
      required: true,
      default: "pending",
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 4000,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete ret._id;
        delete ret.id;
        return ret;
      },
    },
  },
);

claimSchema.index({ itemId: 1, claimantId: 1, status: 1 });
claimSchema.index({ claimantId: 1, createdAt: -1 });
claimSchema.index({ status: 1 });

claimSchema.index(
  { itemId: 1, claimantId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["pending", "under_review", "approved"] },
    },
  },
);

claimSchema.statics.ACTIVE_STATUSES = ["pending", "under_review", "approved"];
claimSchema.statics.rejected = "rejected";

function validateEvidence(notes, distinguishingFeatures, knownContents, contextDetails) {
  const trimmedNotes = notes == null ? "" : String(notes).trim();
  if (trimmedNotes.length === 0) {
    throw ApiError.badRequest("Proof / verification notes are required.");
  }
  if (trimmedNotes.length < 20) {
    throw ApiError.badRequest(
      "Please describe how you can prove ownership (at least 20 characters).",
    );
  }

  const evidence = {
    notes: trimmedNotes,
    distinguishingFeatures: distinguishingFeatures == null ? null : String(distinguishingFeatures).trim(),
    knownContents: knownContents == null ? null : String(knownContents).trim(),
    contextDetails: contextDetails == null ? null : String(contextDetails).trim(),
  };

  const serialized = JSON.stringify(evidence);
  if (serialized.length > 4000) {
    let longestLabel = "Proof of Ownership";
    let longestLength = -1;
    const fields = [
      ["notes", "Proof of Ownership"],
      ["distinguishingFeatures", "Distinguishing Features"],
      ["knownContents", "Known Contents"],
      ["contextDetails", "When & Where You Last Had It"],
    ];
    for (const [key, label] of fields) {
      const value = evidence[key];
      const length = value == null ? 0 : value.length;
      if (length > longestLength) {
        longestLength = length;
        longestLabel = label;
      }
    }
    const excess = serialized.length - 4000;
    throw ApiError.badRequest(
      `Your ownership evidence is too long: ${serialized.length} of 4000 characters once formatted. Shorten "${longestLabel}" by about ${excess} character${excess === 1 ? "" : "s"} — it is never shortened automatically.`,
    );
  }

  return serialized;
}

function validateRejectionFeedback(reason) {
  if (reason == null || reason === "") return null;
  const trimmed = String(reason).trim();
  if (trimmed.length > 1000) {
    throw ApiError.badRequest(
      `Rejection feedback is too long (${trimmed.length}/1000 characters). Shorten it and try again.`,
    );
  }
  return trimmed;
}

claimSchema.statics.validateEvidence = validateEvidence;
claimSchema.statics.validateRejectionFeedback = validateRejectionFeedback;

const Claim = mongoose.models.Claim ?? mongoose.model("Claim", claimSchema);

export default Claim;
