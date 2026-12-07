import ApiError from "../utils/ApiError.js";

/**
 * Catch-all for unmatched routes. Registered after every route and before the
 * error handler, so unknown paths return a JSON 404 instead of Express' HTML
 * default.
 */
export function notFound(req, res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

export default notFound;
