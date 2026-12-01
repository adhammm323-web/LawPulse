/* Errors that are safe to show to the client. Anything else becomes a generic 500. */
"use strict";

class ApiError extends Error {
  /**
   * @param {number} status HTTP status code
   * @param {string} message message shown to the client
   * @param {Array<{field?: string, message: string}>} [errors] field-level details
   */
  constructor(status, message, errors = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }

  static badRequest(message = "Bad request.", errors) {
    return new ApiError(400, message, errors);
  }
  static unauthorized(message = "Authentication required.") {
    return new ApiError(401, message);
  }
  static forbidden(message = "You do not have access to this resource.") {
    return new ApiError(403, message);
  }
  static notFound(message = "Resource not found.") {
    return new ApiError(404, message);
  }
  static conflict(message = "Conflict.") {
    return new ApiError(409, message);
  }
  static validation(errors, message = "Validation failed.") {
    return new ApiError(422, message, errors);
  }
}

module.exports = ApiError;
