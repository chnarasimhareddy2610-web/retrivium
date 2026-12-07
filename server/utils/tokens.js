import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "../config/env.js";

/**
 * JWT helpers.
 *
 * Access tokens are short-lived bearer tokens held in memory by the client.
 * Refresh tokens live in an HttpOnly cookie and are stored server-side only as
 * a SHA-256 hash. Both are signed with the same secret but carry a `type` claim
 * and a fixed issuer/audience, so one can never be used as the other.
 */

const ISSUER = "retrivium-api";
const AUDIENCE = "retrivium-web";
const ALGORITHM = "HS256";

const DURATION_PATTERN = /^(\d+)([smhd])$/;
const UNIT_SECONDS = { s: 1, m: 60, h: 3_600, d: 86_400 };

/** Convert a duration like "15m" or "7d" into seconds. */
export function durationToSeconds(duration) {
  const match = DURATION_PATTERN.exec(String(duration ?? "").trim());
  if (!match) {
    throw new Error("Token duration must look like 900s, 15m, 12h or 7d.");
  }
  return Number(match[1]) * UNIT_SECONDS[match[2]];
}

export const ACCESS_TOKEN_TTL_SECONDS = durationToSeconds(config.accessTokenTtl);

export function issueAccessToken(user) {
  return jwt.sign({ type: "access", role: user.role }, config.jwtAccessSecret, {
    subject: String(user._id),
    expiresIn: config.accessTokenTtl,
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithm: ALGORITHM,
  });
}

/**
 * Issue a refresh token bound to one session record.
 * @returns {{ token: string, expiresAt: Date, expiresInSeconds: number }}
 */
export function issueRefreshToken({ userId, familyId, sessionId }) {
  const token = jwt.sign({ type: "refresh", family: familyId }, config.jwtAccessSecret, {
    subject: String(userId),
    jwtid: String(sessionId),
    expiresIn: config.refreshTokenTtl,
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithm: ALGORITHM,
  });

  const decoded = jwt.decode(token);
  return {
    token,
    expiresAt: new Date(decoded.exp * 1_000),
    expiresInSeconds: decoded.exp - decoded.iat,
  };
}

function verifyToken(token, expectedType) {
  if (typeof token !== "string" || token.length === 0) return null;
  try {
    const payload = jwt.verify(token, config.jwtAccessSecret, {
      algorithms: [ALGORITHM],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    return payload?.type === expectedType ? payload : null;
  } catch {
    return null;
  }
}

export function verifyAccessToken(token) {
  return verifyToken(token, "access");
}

export function verifyRefreshToken(token) {
  return verifyToken(token, "refresh");
}

/** SHA-256 hex digest used as the stored refresh-token identifier. */
export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}
