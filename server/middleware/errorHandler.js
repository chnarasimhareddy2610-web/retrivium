import ApiError from "../utils/ApiError.js";

/**
 * Turn driver errors into controlled HTTP errors.
 *
 * - A malformed MongoDB id is client input, not a server fault: it becomes a
 *   400 instead of a 500.
 * - A document that fails Mongoose validation (an enum or a length rule) is
 *   reported as a 400 with per-field details.
 * - A duplicate-key error (unique index) is a 409 conflict, never a 500.
 *
 * Anything else is returned unchanged, so the usual "hide unexpected errors"
 * rule still applies.
 */
function normalizeError(error) {
  if (error instanceof ApiError) return error;

  if (error?.name === "CastError") {
    const field = error.path || "value";
    const isId = error.kind === "ObjectId";
    return ApiError.badRequest(
      isId ? `"${field}" is not a valid id.` : `"${field}" has an invalid value.`,
      { code: isId ? "INVALID_IDENTIFIER" : "INVALID_VALUE" },
    );
  }

  if (error?.name === "ValidationError" && error.errors && typeof error.errors === "object") {
    const details = Object.entries(error.errors).map(([field, issue]) => ({
      field,
      message: issue?.message || "Invalid value.",
    }));

    return ApiError.badRequest("Validation failed.", { code: "VALIDATION_ERROR", details });
  }

  if (error?.code === 11000) {
    const fields = Object.keys(error.keyPattern ?? {});
    return ApiError.conflict("A record with these details already exists.", {
      code: "DUPLICATE_KEY",
      details: fields.map((field) => ({ field, message: "This value is already in use." })),
    });
  }

  return error;
}

/**
 * Centralised error handler.
 *
 * - Unexpected (non-operational) errors never leak their message or stack to
 *   the client; in production they are replaced with a generic message.
 * - Server-side logging keeps the stack, but never the request body or
 *   credentials.
 */
// Express identifies error handlers by arity (4), so `next` must stay.
export function errorHandler(error, req, res, next) {
  const normalized = normalizeError(error);
  const statusCode = Number.isInteger(normalized?.statusCode) ? normalized.statusCode : 500;
  const isOperational = normalized?.isOperational === true && statusCode < 500;

  if (!isOperational || statusCode >= 500) {
    console.error(
      `[api] ${req.method} ${req.originalUrl} failed:`,
      error?.stack ?? error?.message ?? error,
    );
  }

  const body = {
    success: false,
    error: {
      message: isOperational ? normalized.message : "Internal server error.",
      ...(isOperational && normalized.code ? { code: normalized.code } : {}),
      ...(isOperational && normalized.details ? { details: normalized.details } : {}),
    },
  };

  if (res.headersSent) {
    return next(normalized);
  }

  return res.status(statusCode).json(body);
}

export default errorHandler;
