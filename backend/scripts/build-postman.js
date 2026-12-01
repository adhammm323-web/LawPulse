/* Builds the Postman collection + local environment from the OpenAPI description, so the two never drift.
   Run: npm run docs:postman   -> docs/postman/LawPulse.postman_collection.json
                                  docs/postman/LawPulse.local.postman_environment.json
   Logging in (or registering / refreshing) saves the access token into the environment automatically. */
"use strict";

process.env.NODE_ENV = process.env.NODE_ENV || "test";
const fs = require("fs");
const path = require("path");
const openapi = require("../src/docs/openapi");

const OUT = path.join(__dirname, "..", "docs", "postman");
const resolve = (schema) => (schema && schema.$ref ? openapi.components.schemas[schema.$ref.split("/").pop()] : schema);

/** A small example value for a JSON schema (examples and enums first). */
function example(schema, depth = 0) {
  schema = resolve(schema) || {};
  if (schema.example !== undefined) return schema.example;
  if (schema.default !== undefined) return schema.default;
  if (schema.enum) return schema.enum[0];
  if (schema.allOf) return Object.assign({}, ...schema.allOf.map((s) => example(s, depth + 1)));
  switch (schema.type) {
    case "object": {
      if (depth > 3) return {};
      const props = schema.properties || {};
      const required = schema.required || Object.keys(props);
      return Object.fromEntries(required.filter((k) => props[k]).map((k) => [k, example(props[k], depth + 1)]));
    }
    case "array": return [example(schema.items, depth + 1)];
    case "integer": return schema.minimum || 1;
    case "number": return schema.minimum || 1;
    case "boolean": return true;
    default:
      if (schema.format === "date-time") return new Date(Date.now() + 7 * 86400000).toISOString();
      if (schema.format === "email") return "someone@example.com";
      if (schema.format === "uri") return "https://example.com";
      return "text";
  }
}

const SAVES_TOKEN = new Set(["/auth/login", "/auth/register", "/auth/refresh-token", "/auth/change-password"]);
const COOKIE_AUTH = new Set(["/auth/refresh-token", "/auth/logout"]);

function request(pathKey, method, op) {
  const secured = (op.security || []).some((s) => s.bearerAuth);
  const header = [];
  if (secured) header.push({ key: "Authorization", value: "Bearer {{accessToken}}" });
  if (COOKIE_AUTH.has(pathKey) || pathKey.startsWith("/auth/")) header.push({ key: "X-Requested-With", value: "XMLHttpRequest" });
  for (const p of (op.parameters || []).filter((x) => x.in === "header")) {
    header.push({ key: p.name, value: p.name === "Idempotency-Key" ? "{{$guid}}" : "", ...(p.name !== "Idempotency-Key" && { description: p.description || "" }) });
  }

  const pathParams = (op.parameters || []).filter((p) => p.in === "path");
  const query = (op.parameters || []).filter((p) => p.in === "query").map((p) => ({ key: p.name, value: String(p.schema && p.schema.default !== undefined ? p.schema.default : ""), disabled: true, description: p.description || "" }));
  const segments = pathKey.split("/").filter(Boolean).map((s) => s.replace(/^\{(\w+)\}$/, ":$1"));

  const req = {
    method: method.toUpperCase(),
    header,
    url: {
      raw: "{{baseUrl}}/" + segments.join("/"),
      host: ["{{baseUrl}}"],
      path: segments,
      ...(query.length && { query }),
      ...(pathParams.length && { variable: pathParams.map((p) => ({ key: p.name, value: "1" })) }),
    },
    description: [op.description, op.summary].filter(Boolean).join("\n\n"),
  };

  const content = op.requestBody && op.requestBody.content;
  if (content && content["multipart/form-data"]) {
    const formSchema = resolve(content["multipart/form-data"].schema);
    const props = formSchema.properties || {};
    const needed = formSchema.required || [];
    req.body = {
      mode: "formdata",
      formdata: Object.entries(props).map(([k, s]) => (s.format === "binary" ? { key: k, type: "file", src: [] } : { key: k, value: String(example(s)), type: "text", disabled: !needed.includes(k) })),
    };
  } else if (content && content["application/json"]) {
    header.push({ key: "Content-Type", value: "application/json" });
    req.body = { mode: "raw", raw: JSON.stringify(example(content["application/json"].schema), null, 2), options: { raw: { language: "json" } } };
  }

  const item = { name: `${req.method} ${pathKey} — ${op.summary || ""}`.trim(), request: req };
  if (SAVES_TOKEN.has(pathKey)) {
    item.event = [{
      listen: "test",
      script: { type: "text/javascript", exec: ["const body = pm.response.json();", "if (body && body.data && body.data.accessToken) pm.environment.set('accessToken', body.data.accessToken);"] },
    }];
  }
  return item;
}

const folders = new Map();
for (const [pathKey, ops] of Object.entries(openapi.paths)) {
  for (const [method, op] of Object.entries(ops)) {
    const tag = (op.tags && op.tags[0]) || "Other";
    if (!folders.has(tag)) folders.set(tag, []);
    folders.get(tag).push(request(pathKey, method, op));
  }
}

// Ready-to-run login requests for the three demo roles (passwords come from the environment).
const loginFor = (roleName) => ({
  name: `Login as demo ${roleName}`,
  event: [{ listen: "test", script: { type: "text/javascript", exec: ["const body = pm.response.json();", "if (body && body.data) pm.environment.set('accessToken', body.data.accessToken);"] } }],
  request: {
    method: "POST",
    header: [{ key: "Content-Type", value: "application/json" }, { key: "X-Requested-With", value: "XMLHttpRequest" }],
    url: { raw: "{{baseUrl}}/auth/login", host: ["{{baseUrl}}"], path: ["auth", "login"] },
    body: { mode: "raw", raw: JSON.stringify({ email: `{{${roleName}Email}}`, password: `{{${roleName}Password}}` }, null, 2), options: { raw: { language: "json" } } },
  },
});

const order = ["Health", "Auth"];
const collection = {
  info: {
    name: "Law Pulse API",
    description: openapi.info.description + "\n\nRun a \"Start here\" login first; the access token is saved to the environment. Generated from src/docs/openapi.js by scripts/build-postman.js.",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  item: [
    { name: "Start here", item: [loginFor("client"), loginFor("lawyer"), loginFor("admin")] },
    ...[...folders.entries()]
      .sort(([a], [b]) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b))
      .map(([name, item]) => ({ name, item })),
  ],
};

const environment = {
  name: "Law Pulse - local",
  values: [
    { key: "baseUrl", value: "http://localhost:4000/api/v1", enabled: true },
    { key: "accessToken", value: "", enabled: true },
    { key: "clientEmail", value: "client@lawpulse.test", enabled: true },
    { key: "clientPassword", value: "", enabled: true },
    { key: "lawyerEmail", value: "lawyer@lawpulse.test", enabled: true },
    { key: "lawyerPassword", value: "", enabled: true },
    { key: "adminEmail", value: "admin@lawpulse.test", enabled: true },
    { key: "adminPassword", value: "", enabled: true },
  ],
  _postman_variable_scope: "environment",
};

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "LawPulse.postman_collection.json"), JSON.stringify(collection, null, 2) + "\n");
fs.writeFileSync(path.join(OUT, "LawPulse.local.postman_environment.json"), JSON.stringify(environment, null, 2) + "\n");
const count = [...folders.values()].reduce((n, f) => n + f.length, 0);
console.log(`Postman collection: ${count} requests in ${folders.size} folders -> docs/postman/`);
