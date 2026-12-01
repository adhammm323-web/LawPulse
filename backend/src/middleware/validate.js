/* Request validation with Zod.
   validate({ body, query, params }) parses each part and REPLACES it with the parsed value,
   so unknown keys are stripped (prevents mass assignment) and types are coerced. */
"use strict";

const ApiError = require("../utils/ApiError");

function formatIssues(issues, location) {
  return issues.map((i) => ({
    field: [location, ...i.path].join("."),
    message: i.message,
  }));
}

function validate(schemas) {
  return (req, res, next) => {
    const errors = [];
    for (const location of ["params", "query", "body"]) {
      const schema = schemas[location];
      if (!schema) continue;
      const result = schema.safeParse(req[location] ?? {});
      if (result.success) {
        // req.query is a getter in Express 5; in Express 4 it is a plain property.
        Object.defineProperty(req, location, { value: result.data, writable: true, configurable: true });
      } else {
        errors.push(...formatIssues(result.error.issues, location));
      }
    }
    if (errors.length) return next(ApiError.validation(errors));
    next();
  };
}

module.exports = validate;
