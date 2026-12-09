import ApiError from "../utils/ApiError.js";

/**
 * Turn Zod issues into client-facing `{ field, message }` details.
 *
 * A strict object reports every unknown key as one `unrecognized_keys` issue
 * with an empty `path`, so the key name would otherwise be lost. Give each
 * rejected key its own detail instead.
 */
function toDetails(issues) {
  return issues.flatMap((issue) => {
    if (issue.code === "unrecognized_keys" && Array.isArray(issue.keys)) {
      return issue.keys.map((key) => ({
        field: String(key),
        message: `Unrecognized key: ${JSON.stringify(String(key))}.`,
      }));
    }

    return [{ field: issue.path.join(".") || "_", message: issue.message }];
  });
}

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
      const details = toDetails(result.error.issues);

      return next(
        ApiError.badRequest("Validation failed.", { code: "VALIDATION_ERROR", details }),
      );
    }

    req.validatedBody = result.data;
    return next();
  };
}

export default validateBody;
