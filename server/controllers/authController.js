import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { config } from "../config/env.js";
import User from "../models/User.js";
import RefreshSession from "../models/RefreshSession.js";
import ApiError from "../utils/ApiError.js";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  hashToken,
  issueAccessToken,
  issueRefreshToken,
  verifyRefreshToken,
} from "../utils/tokens.js";
import {
  REFRESH_COOKIE_NAME,
  clearRefreshCookie,
  setRefreshCookie,
} from "../utils/cookies.js";

/**
 * Authentication controller.
 *
 * Response contract (documented in README):
 *   success: { success: true, data: { user, accessToken, tokenType, expiresIn } }
 *   failure: { success: false, error: { message, code?, details? } }
 *
 * The refresh token is only ever written to an HttpOnly cookie; it is never
 * part of a JSON body.
 */

// Compared against when the account does not exist, so a failed login takes a
// similar amount of time either way and does not reveal which emails exist.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  crypto.randomBytes(24).toString("hex"),
  config.bcryptRounds,
);

function truncate(value, maxLength) {
  if (!value) return null;
  return String(value).slice(0, maxLength);
}

function accessTokenPayload(user) {
  return {
    accessToken: issueAccessToken(user),
    tokenType: "Bearer",
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  };
}

function successBody(user) {
  return { success: true, data: { user: user.toPublicJSON(), ...accessTokenPayload(user) } };
}

/** Drop undefined/null/empty optional profile values before they reach Mongo. */
function definedProfileFields(source) {
  return Object.fromEntries(
    Object.entries(source).filter(([, value]) => typeof value === "string" && value.length > 0),
  );
}

/** Create a refresh session record and the matching token/cookie payload. */
async function createRefreshSession(user, req, familyId = crypto.randomUUID()) {
  const session = new RefreshSession({
    user: user._id,
    family: familyId,
    tokenHash: `pending:${crypto.randomUUID()}`,
    expiresAt: new Date(Date.now() + 60_000),
    userAgent: truncate(req.get("user-agent"), 300),
    ipAddress: truncate(req.ip, 64),
  });

  const { token, expiresAt } = issueRefreshToken({
    userId: String(user._id),
    familyId,
    sessionId: String(session._id),
  });

  session.tokenHash = hashToken(token);
  session.expiresAt = expiresAt;
  await session.save();

  return { session, token };
}

/** Revoke every still-active session in a rotation family. */
async function revokeFamily(familyId) {
  await RefreshSession.updateMany(
    { family: familyId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

/**
 * POST /api/auth/register
 * Public registration always creates a `student` account.
 */
export async function register(req, res, next) {
  const { fullName, email, password, studentId, department, year, phone } = req.validatedBody;

  const existing = await User.exists({ email });
  if (existing) {
    return next(
      ApiError.conflict("An account with this email already exists.", { code: "EMAIL_IN_USE" }),
    );
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);

  let user;
  try {
    user = await User.create({
      email,
      passwordHash,
      fullName,
      // Hard-coded: a public request can never choose its role.
      role: "student",
      ...definedProfileFields({ studentId, department, year, phone }),
    });
  } catch (error) {
    // Concurrent registrations race past the exists() check.
    if (error?.code === 11000) {
      return next(
        ApiError.conflict("An account with this email already exists.", { code: "EMAIL_IN_USE" }),
      );
    }
    throw error;
  }

  const { token, session } = await createRefreshSession(user, req);
  setRefreshCookie(res, token, session.expiresAt);

  return res.status(201).json(successBody(user));
}

/**
 * POST /api/auth/login
 * Generic failure message; never distinguishes unknown email from bad password.
 */
export async function login(req, res, next) {
  const { email, password } = req.validatedBody;

  const user = await User.findByEmail(email, { withPassword: true });
  const passwordMatches = await bcrypt.compare(
    password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  if (!user || !passwordMatches) {
    return next(
      ApiError.unauthorized("Invalid email or password.", { code: "INVALID_CREDENTIALS" }),
    );
  }

  user.passwordHash = undefined;
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });

  const { token, session } = await createRefreshSession(user, req);
  setRefreshCookie(res, token, session.expiresAt);

  return res.json(successBody(user));
}

/**
 * POST /api/auth/refresh
 * Rotates the refresh token: the presented token is revoked and replaced.
 * A revoked token being presented again revokes the whole family.
 */
export async function refresh(req, res, next) {
  const presentedToken = req.cookies?.[REFRESH_COOKIE_NAME];

  if (!presentedToken) {
    clearRefreshCookie(res);
    return next(
      ApiError.unauthorized("No refresh token provided.", { code: "NO_REFRESH_TOKEN" }),
    );
  }

  const payload = verifyRefreshToken(presentedToken);
  if (!payload) {
    clearRefreshCookie(res);
    return next(
      ApiError.unauthorized("Invalid or expired refresh token.", {
        code: "INVALID_REFRESH_TOKEN",
      }),
    );
  }

  const session = await RefreshSession.findOne({ tokenHash: hashToken(presentedToken) });
  if (!session) {
    clearRefreshCookie(res);
    return next(
      ApiError.unauthorized("Invalid or expired refresh token.", {
        code: "INVALID_REFRESH_TOKEN",
      }),
    );
  }

  // Replay of an already rotated/revoked token: assume theft, kill the chain.
  if (session.revokedAt) {
    await revokeFamily(session.family);
    clearRefreshCookie(res);
    return next(
      ApiError.unauthorized("Refresh token was already used. Please sign in again.", {
        code: "REFRESH_TOKEN_REUSED",
      }),
    );
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    await revokeFamily(session.family);
    clearRefreshCookie(res);
    return next(
      ApiError.unauthorized("Invalid or expired refresh token.", {
        code: "INVALID_REFRESH_TOKEN",
      }),
    );
  }

  const user = await User.findById(session.user);
  if (!user) {
    await revokeFamily(session.family);
    clearRefreshCookie(res);
    return next(
      ApiError.unauthorized("Invalid or expired refresh token.", {
        code: "INVALID_REFRESH_TOKEN",
      }),
    );
  }

  // Atomic claim: of two concurrent refreshes with the same token, only one wins.
  const claimed = await RefreshSession.findOneAndUpdate(
    { _id: session._id, revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!claimed) {
    await revokeFamily(session.family);
    clearRefreshCookie(res);
    return next(
      ApiError.unauthorized("Refresh token was already used. Please sign in again.", {
        code: "REFRESH_TOKEN_REUSED",
      }),
    );
  }

  const { session: nextSession, token } = await createRefreshSession(user, req, session.family);
  await RefreshSession.updateOne(
    { _id: claimed._id },
    { $set: { replacedBySession: nextSession._id } },
  );

  setRefreshCookie(res, token, nextSession.expiresAt);

  return res.json(successBody(user));
}

/**
 * POST /api/auth/logout
 * Idempotent: revokes the presented session family and clears the cookie even
 * when the token is missing, malformed or already expired.
 */
export async function logout(req, res) {
  const presentedToken = req.cookies?.[REFRESH_COOKIE_NAME];

  if (presentedToken) {
    const session = await RefreshSession.findOne({ tokenHash: hashToken(presentedToken) })
      .select("family")
      .lean();

    if (session?.family) {
      await revokeFamily(session.family);
    }
  }

  clearRefreshCookie(res);

  return res.json({ success: true, data: { message: "Signed out." } });
}

/**
 * GET /api/auth/me
 * Identity comes from the verified access token and the database, never from
 * client-supplied ids.
 */
export async function me(req, res) {
  return res.json({ success: true, data: { user: req.user.toPublicJSON() } });
}

export default { register, login, refresh, logout, me };
