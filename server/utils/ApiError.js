/**
 * Operational HTTP error.
 *
 * `isOperational` distinguishes expected failures (bad input, missing record,
 * forbidden action) from unexpected ones (bugs, driver failures), so the error
 * handler knows when it is safe to show the message to a caller.
 */
export class ApiError extends Error {
  constructor(statusCode, message, options = {}) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = options.code ?? null;
    this.details = options.details ?? null;
    this.isOperational = options.isOperational ?? true;
    Error.captureStackTrace?.(this, ApiError);
  }

  static badRequest(message, options) {
    return new ApiError(400, message, options);
  }

  static unauthorized(message = "Authentication required.", options) {
    return new ApiError(401, message, options);
  }

  static forbidden(message = "You are not allowed to perform this action.", options) {
    return new ApiError(403, message, options);
  }

  static notFound(message = "Resource not found.", options) {
    return new ApiError(404, message, options);
  }

  static conflict(message, options) {
    return new ApiError(409, message, options);
  }
}

export default ApiError;
