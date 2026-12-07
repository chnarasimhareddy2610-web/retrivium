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
  const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500;
  const isOperational = error?.isOperational === true && statusCode < 500;

  if (!isOperational || statusCode >= 500) {
    console.error(
      `[api] ${req.method} ${req.originalUrl} failed:`,
      error?.stack ?? error?.message ?? error,
    );
  }

  const body = {
    success: false,
    error: {
      message: isOperational ? error.message : "Internal server error.",
      ...(isOperational && error.code ? { code: error.code } : {}),
      ...(isOperational && error.details ? { details: error.details } : {}),
    },
  };

  if (res.headersSent) {
    return next(error);
  }

  return res.status(statusCode).json(body);
}

export default errorHandler;
