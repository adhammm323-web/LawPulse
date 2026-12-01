/* OpenAPI paths: chat and a lawyer's public weekly hours. */
"use strict";

const json = (schema) => ({ "application/json": { schema } });
const ok = (desc, data) => ({ description: desc, content: json({ type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, data } }) });
const secured = [{ bearerAuth: [] }];
const R = (n) => ({ $ref: `#/components/responses/${n}` });
const idParam = { name: "id", in: "path", required: true, schema: { type: "integer" } };
const tags = ["Chat"];

const message = { type: "object", properties: { id: { type: "integer" }, body: { type: "string" }, at: { type: "string", format: "date-time" }, mine: { type: "boolean" }, readAt: { type: "string", format: "date-time", nullable: true } } };
const conversation = {
  type: "object",
  properties: {
    id: { type: "integer" },
    other: { type: "object", properties: { id: { type: "integer" }, fullName: { type: "string" }, role: { type: "string" }, subtitle: { type: "string" }, active: { type: "boolean" } } },
    case: { type: "object", nullable: true, properties: { id: { type: "integer" }, title: { type: "string" } } },
    lastMessage: { type: "object", nullable: true, properties: { body: { type: "string" }, at: { type: "string", format: "date-time" }, mine: { type: "boolean" } } },
    unreadCount: { type: "integer" },
  },
};

const paths = {
  "/conversations": {
    get: {
      tags, summary: "My conversations (client or lawyer)", security: secured,
      description: "A conversation exists for each client/lawyer pair with an ACCEPTED or COMPLETED consultation; it is created on first use.",
      responses: { 200: ok("Conversations", { type: "array", items: conversation }), 403: R("Forbidden") },
    },
  },
  "/conversations/unread-count": {
    get: {
      tags, summary: "How many chat messages are waiting for me (Chat menu badge)", security: secured,
      responses: { 200: { description: "Count", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, data: { type: "object", properties: { unread: { type: "integer" } } } } } } } }, 401: { description: "Not signed in" } },
    },
  },
  "/conversations/{id}/messages": {
    get: {
      tags, summary: "Messages, oldest first (marks the other side's messages and their MESSAGE notification read)", security: secured,
      parameters: [idParam, { name: "before", in: "query", schema: { type: "integer" }, description: "Message id for older pages" }, { name: "limit", in: "query", schema: { type: "integer", default: 50, maximum: 100 } }],
      responses: { 200: ok("Messages", { type: "object", properties: { conversation, messages: { type: "array", items: message }, hasMore: { type: "boolean" } } }), 404: R("NotFound") },
    },
    post: {
      tags, summary: "Send a message (60 per minute); the other side gets a MESSAGE notification", security: secured, parameters: [idParam],
      requestBody: { required: true, content: json({ type: "object", required: ["body"], properties: { body: { type: "string", minLength: 1, maxLength: 2000 } } }) },
      responses: { 201: ok("Sent", message), 404: R("NotFound"), 409: { description: "The other account is not active" }, 422: R("ValidationError") },
    },
  },
  "/lawyers/{id}/availability": {
    get: {
      tags: ["Lawyer directory"], summary: "Weekly hours of an approved lawyer (public)", parameters: [idParam],
      responses: { 200: ok("Hours", { $ref: "#/components/schemas/Availability" }), 404: R("NotFound") },
    },
  },
};

module.exports = { schemas: {}, paths, tags: [{ name: "Chat" }] };
