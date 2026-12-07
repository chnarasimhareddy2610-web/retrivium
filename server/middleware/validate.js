import ApiError from "../utils/ApiError.js";

/**
 * Validate `req.body` against a zod schema.
 *
 * On success the parsed (and normalised) value is exposed as
 * `req.validatedBody`; controllers never read `req.body` directly, so a field
 * the schema does not declare cannot reach the database.
 */
export function validateBody(schema) {
  return function validate(req, res, next) {
    const result = schema.safeParse(req.body ?? {});

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join(".") || "_",
        message: issue.message,
      }));

      return next(
        ApiError.badRequest("Validation failed.", { code: "VALIDATION_ERROR", details }),
      );
    }

    req.validatedBody = result.data;
    return next();
  };
}

export default validateBody;
