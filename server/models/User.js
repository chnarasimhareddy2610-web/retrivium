import mongoose from "mongoose";

/** Roles recognised by the application (mirrors src/lib/roleUtils.js). */
export const USER_ROLES = Object.freeze(["student", "security", "admin"]);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, "Email is required."],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [EMAIL_PATTERN, "Email is not valid."],
    },
    // bcrypt hash only - never the plaintext password. `select: false` keeps it
    // out of every query result unless explicitly requested.
    passwordHash: {
      type: String,
      required: [true, "Password hash is required."],
      select: false,
    },
    fullName: {
      type: String,
      required: [true, "Full name is required."],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    studentId: { type: String, trim: true, maxlength: 32, default: null },
    department: { type: String, trim: true, maxlength: 80, default: null },
    // Free text on purpose: the existing profile UI shows values like "3rd Year".
    year: { type: String, trim: true, maxlength: 20, default: null },
    phone: { type: String, trim: true, maxlength: 24, default: null },
    avatarUrl: { type: String, trim: true, maxlength: 2048, default: null },
    role: {
      type: String,
      enum: { values: USER_ROLES, message: "Role must be student, security or admin." },
      required: true,
      default: "student",
    },
    lastLoginAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret._id;
        delete ret.id;
        return ret;
      },
    },
  },
);

userSchema.index({ role: 1 });

/**
 * Look up a user by email, optionally loading the password hash for a login
 * comparison. Email is normalised the same way the schema stores it.
 */
userSchema.statics.findByEmail = function findByEmail(email, { withPassword = false } = {}) {
  const normalized = String(email ?? "").trim().toLowerCase();
  const query = this.findOne({ email: normalized });
  if (withPassword) query.select("+passwordHash");
  return query;
};

/**
 * Safe shape for API responses. Never includes the password hash, refresh
 * tokens or internal Mongo fields; `id` is the string form of `_id`.
 */
userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: String(this._id),
    email: this.email,
    fullName: this.fullName,
    studentId: this.studentId ?? null,
    department: this.department ?? null,
    year: this.year ?? null,
    phone: this.phone ?? null,
    avatarUrl: this.avatarUrl ?? null,
    role: this.role,
    createdAt: this.createdAt ?? null,
    updatedAt: this.updatedAt ?? null,
  };
};

const User = mongoose.models.User ?? mongoose.model("User", userSchema);

export default User;
