import { config } from "../config/env.js";
import ApiError from "../utils/ApiError.js";

/**
 * Origin check for cookie-authenticated, state-changing endpoints.
 *
 * Browsers always send `Origin` on cross-site POSTs, so a mismatching value is
 * rejected. Requests without an `Origin` header (curl, server-to-server probes)
 * carry no ambient cookie from a browser context and are allowed through; the
 * wildcard CORS configuration never is.
 */
export function verifyOrigin(req, res, next) {
  const origin = req.get("origin");

  if (!origin) return next();

  if (origin !== config.clientOrigin) {
    return next(
      ApiError.forbidden("Request origin is not allowed.", { code: "ORIGIN_NOT_ALLOWED" }),
    );
  }

  return next();
}

export default verifyOrigin;
