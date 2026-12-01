/* OpenAPI 3 description. Each module adds its paths here as it is built. */
"use strict";

const auth = require("./paths/auth");
const directory = require("./paths/directory");
const booking = require("./paths/booking");
const support = require("./paths/support");
const payments = require("./paths/payments");
const ai = require("./paths/ai");
const admin = require("./paths/admin");
const chat = require("./paths/chat");

const errorResponse = {
  type: "object",
  properties: {
    success: { type: "boolean", example: false },
    message: { type: "string", example: "Validation failed." },
    errors: {
      type: "array",
      items: {
        type: "object",
        properties: { field: { type: "string" }, message: { type: "string" } },
      },
    },
  },
};

module.exports = {
  openapi: "3.0.3",
  info: {
    title: "Law Pulse API",
    version: "1.0.0",
    description:
      "REST API for the Law Pulse legal platform (clients, lawyers, admins). " +
      "All responses use the envelope `{ success, message, data }` or `{ success:false, message, errors }`.",
  },
  servers: [{ url: "/api/v1" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    schemas: {
      Error: errorResponse,
      ...auth.schemas,
      ...directory.schemas,
      ...booking.schemas,
      ...support.schemas,
      ...payments.schemas,
      ...ai.schemas,
      ...admin.schemas,
      PaginationMeta: {
        type: "object",
        properties: {
          page: { type: "integer" },
          limit: { type: "integer" },
          total: { type: "integer" },
          totalPages: { type: "integer" },
        },
      },
    },
    responses: {
      Unauthorized: { description: "Not logged in or token expired", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      Forbidden: { description: "Wrong role", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      NotFound: { description: "Not found (also returned for other users' resources)", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      ValidationError: { description: "Invalid input", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
    },
  },
  tags: [{ name: "Health" }, ...auth.tags, ...directory.tags, ...booking.tags, ...support.tags, ...payments.tags, ...ai.tags, ...admin.tags, ...chat.tags],
  paths: {
    ...auth.paths,
    ...directory.paths,
    ...booking.paths,
    ...support.paths,
    ...payments.paths,
    ...ai.paths,
    ...admin.paths,
    ...chat.paths,
    "/health": {
      get: {
        tags: ["Health"],
        summary: "API and database health check",
        responses: {
          200: { description: "Healthy" },
          503: { description: "Database not reachable", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
        },
      },
    },
  },
};
