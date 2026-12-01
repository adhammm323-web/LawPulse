/* Central error handler. Always answers with
   { success: false, message, errors: [] }
   and never leaks stack traces, SQL or internal messages in production. */
"use strict";

const { Prisma } = require("@prisma/client");
const env = require("../config/environment");
const ApiError = require("../utils/ApiError");

function fromPrisma(err) {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case "P2002": {
        const target = [].concat(err.meta?.target || []).join(", ");
        return new ApiError(409, "A record with this value already exists.", target ? [{ field: target, message: "Must be unique." }] : []);
      }
      case "P2025":
        return ApiError.notFound();
      case "P2003":
        return ApiError.conflict("This action conflicts with related records.");
      default:
        return null;
    }
  }
  if (err instanceof Prisma.PrismaClientInitializationError) {
    return new ApiError(503, "The database is not available. Please try again shortly.");
  }
  return null;
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let apiError = null;

  if (err instanceof ApiError) apiError = err;
  else if (err?.type === "entity.parse.failed") apiError = ApiError.badRequest("Invalid JSON body.");
  else if (err?.type === "entity.too.large") apiError = new ApiError(413, "Request body is too large.");
  else if (err?.name === "MulterError") {
    apiError = err.code === "LIMIT_FILE_SIZE"
      ? new ApiError(413, "The file is too large.")
      : ApiError.badRequest("Invalid file upload.");
  } else apiError = fromPrisma(err);

  if (!apiError) {
    // Unexpected: log everything server-side, show nothing internal to the client.
    // eslint-disable-next-line no-console
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    apiError = new ApiError(500, "Something went wrong. Please try again.");
    if (!env.isProduction && err?.message) apiError.errors = [{ message: err.message }];
  } else if (apiError.status === 503) {
    // eslint-disable-next-line no-console
    console.error("[db]", err.message);
  }

  if (res.headersSent) return res.end();
  res.status(apiError.status).json({
    success: false,
    message: apiError.message,
    errors: apiError.errors || [],
  });
}

module.exports = errorHandler;
