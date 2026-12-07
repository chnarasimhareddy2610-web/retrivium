import ApiError from "../utils/ApiError.js";
import { ROLES, normalizeRole } from "../utils/roles.js";

/**
 * Restrict a route to one or more roles.
 *
 * Must run after `requireAuth`, which loads the user from MongoDB: the role used
 * here always comes from the database, never from the request body or token
 * claim. Accepts both `requireRole("security", "admin")` and
 * `requireRole(["security", "admin"])`.
 */
export function requireRole(...roles) {
  const allowed = [...new Set(roles.flat().map((role) => normalizeRole(role)).filter(Boolean))];

  if (allowed.length === 0) {
    throw new Error("requireRole needs at least one role.");
  }

  const unknown = allowed.filter((role) => !ROLES.includes(role));
  if (unknown.length > 0) {
    throw new Error(`requireRole received unknown role(s): ${unknown.join(", ")}`);
  }

  return function authorize(req, res, next) {
    if (!req.user) {
      return next(ApiError.unauthorized("Authentication required.", { code: "NO_ACCESS_TOKEN" }));
    }

    const role = normalizeRole(req.user.role);
    if (!allowed.includes(role)) {
      return next(
        ApiError.forbidden("You do not have access to this resource.", {
          code: "INSUFFICIENT_ROLE",
        }),
      );
    }

    return next();
  };
}

export default requireRole;
