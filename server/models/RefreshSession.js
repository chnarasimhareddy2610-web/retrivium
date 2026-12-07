import mongoose from "mongoose";

/**
 * Refresh token sessions.
 *
 * Only a SHA-256 hash of the refresh token is stored, so a database leak does
 * not hand out usable tokens. Rotation keeps one "family" per login: every
 * rotation revokes the previous record and links to its replacement, which lets
 * the API detect a replayed token and revoke the whole chain.
 */
const refreshSessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    tokenHash: { type: String, required: true, unique: true },
    family: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedBySession: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RefreshSession",
      default: null,
    },
    userAgent: { type: String, maxlength: 300, default: null },
    ipAddress: { type: String, maxlength: 64, default: null },
  },
  { timestamps: true, versionKey: false },
);

// MongoDB removes expired sessions on its own; the API still checks expiry so a
// lagging TTL monitor can never extend a session.
refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
refreshSessionSchema.index({ user: 1, createdAt: -1 });

const RefreshSession =
  mongoose.models.RefreshSession ?? mongoose.model("RefreshSession", refreshSessionSchema);

export default RefreshSession;
