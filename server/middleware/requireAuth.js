import User from "../models/User.js";
import ApiError from "../utils/ApiError.js";
import { verifyAccessToken } from "../utils/tokens.js";

/**
 * Require a valid access token.
 *
 * The token only proves who the caller is; the user document is re-read from
 * MongoDB on every request so a revoked/deleted account or a role changed by an
 * administrator takes effect immediately. Anything the client sends about its
 * own identity (body, headers, query) is ignored.
 */
export async function requireAuth(req, res, next) {
  const header = req.get("authorization") ?? "";
  const [scheme, token] = header.split(" ");

  if (!token || scheme?.toLowerCase() !== "bearer") {
    return next(ApiError.unauthorized("Authentication required.", { code: "NO_ACCESS_TOKEN" }));
  }

  const payload = verifyAccessToken(token);
  if (!payload?.sub) {
    return next(
      ApiError.unauthorized("Invalid or expired access token.", {
        code: "INVALID_ACCESS_TOKEN",
      }),
    );
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    return next(
      ApiError.unauthorized("Invalid or expired access token.", {
        code: "INVALID_ACCESS_TOKEN",
      }),
    );
  }

  req.user = user;
  req.auth = {
    userId: String(user._id),
    role: user.role,
    tokenExpiresAt: payload.exp ? new Date(payload.exp * 1_000) : null,
  };

  return next();
}

export default requireAuth;
