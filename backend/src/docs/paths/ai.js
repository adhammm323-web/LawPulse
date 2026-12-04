/* OpenAPI paths: AI (NER, search), admin AI stats and legal resources. */
"use strict";

const json = (schema) => ({ "application/json": { schema } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const err = (desc) => ({ description: desc, content: json(ref("Error")) });
const ok = (desc, data) => ({ description: desc, content: json({ type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, data } }) });
const page = (desc, item) => ({ description: desc, content: json({ type: "object", properties: { success: { type: "boolean" }, data: { type: "array", items: item }, meta: { allOf: [ref("PaginationMeta"), { type: "object", properties: { disclaimer: { type: "string" } } }] } } }) });
const secured = [{ bearerAuth: [] }];
const R = (n) => ({ $ref: `#/components/responses/${n}` });
const q = (name, schema) => ({ name, in: "query", schema });
const pageParams = [q("page", { type: "integer", default: 1 }), q("limit", { type: "integer", default: 20, maximum: 50 })];
const body = (schema) => ({ required: true, content: json(schema) });
const str = (extra = {}) => ({ type: "string", ...extra });
const disclaimer = str({ example: "Not legal advice. Automated results can be incomplete or wrong; consult a licensed lawyer." });
// demo provider types + the trained NER model's labels (AI_PROVIDER=ner)
const ENTITY_TYPES = ["DATE", "MONEY", "LAW_REFERENCE", "CASE_NUMBER", "COURT", "EMAIL", "PHONE", "NATIONAL_ID", "GPE", "JUDGE", "LAWYER", "ORG", "OTHER_PERSON", "PETITIONER", "PRECEDENT", "PROVISION", "RESPONDENT", "STATUTE", "WITNESS"];
const aiErrors = { 502: err("The AI provider failed (recorded as FAILED)"), 503: err("AI service is not configured"), 504: err("The AI provider timed out"), 429: err("Too many AI requests") };

const schemas = {
  NerResult: {
    type: "object",
    properties: {
      id: { type: "integer" }, provider: str({ example: "demo" }), documentId: { type: "integer", nullable: true }, inputChars: { type: "integer" },
      entities: { type: "array", items: { type: "object", properties: { type: str({ enum: ENTITY_TYPES }), text: str({ description: "National IDs are masked" }), start: { type: "integer" }, end: { type: "integer" } } } },
      counts: { type: "object", example: { LAW_REFERENCE: 2, DATE: 1 } }, latencyMs: { type: "integer" }, disclaimer,
    },
  },
  SearchResult: {
    type: "object",
    properties: {
      id: { type: "integer" }, query: str(), provider: str(), matchType: str({ enum: ["keyword", "semantic"], description: "demo = keyword" }), resultCount: { type: "integer" },
      results: { type: "array", items: { type: "object", properties: { source: str({ enum: ["faq", "legal_resource"] }), id: { type: "integer" }, title: str(), snippet: str(), url: str({ nullable: true }), score: { type: "number" } } } },
      latencyMs: { type: "integer" }, disclaimer,
    },
  },
  LegalResource: { type: "object", properties: { id: { type: "integer" }, name: str(), kind: str({ enum: ["LAW", "RULINGS", "GUIDE", "TEMPLATE"] }), sourceUrl: str({ nullable: true }), enabled: { type: "boolean" } } },
};

const resourceBody = { type: "object", required: ["name", "kind"], properties: { name: str({ minLength: 3, maxLength: 120 }), kind: str({ enum: ["LAW", "RULINGS", "GUIDE", "TEMPLATE"] }), sourceUrl: str({ format: "uri", nullable: true }), enabled: { type: "boolean" } } };

const paths = {
  "/ai/ner/analyze": {
    post: {
      tags: ["AI"], summary: "Find legal entities in a text (any logged-in user; 30 per 15 min)", security: secured,
      description: "The text is not stored, only its SHA-256, length and the entities found. `documentId` links the analysis to a document you can see.",
      requestBody: body({ type: "object", required: ["text"], properties: { text: str({ minLength: 20, maxLength: 20000 }), documentId: { type: "integer" } } }),
      responses: { 200: ok("Entities", ref("NerResult")), 404: err("Document not found"), 422: R("ValidationError"), ...aiErrors },
    },
  },
  "/ai/ner/analyze-file": {
    post: {
      tags: ["AI"], summary: "Find legal entities in a PDF (needs AI_PROVIDER=ner; 30 per 15 min)", security: secured,
      description: "Multipart upload, field `file` (PDF only, checked by its %PDF- header). The NER model service extracts the text and runs the model. The file and its text are not stored, only the SHA-256, the text length and the entities.",
      requestBody: { required: true, content: { "multipart/form-data": { schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary" } } } } } },
      responses: { 200: ok("Entities", ref("NerResult")), 413: err("File too large"), 422: R("ValidationError"), ...aiErrors },
    },
  },
  "/ai/ner/history": { get: { tags: ["AI"], summary: "My past analyses", security: secured, parameters: pageParams, responses: { 200: page("History", ref("NerResult")) } } },
  "/ai/semantic-search": {
    post: {
      tags: ["AI"], summary: "Search the platform's FAQ and enabled legal resources (30 per 15 min)", security: secured,
      description: "Only real records are returned; results the provider names that do not exist are dropped.",
      requestBody: body({ type: "object", required: ["query"], properties: { query: str({ minLength: 3, maxLength: 500 }), limit: { type: "integer", default: 10, maximum: 20 } } }),
      responses: { 200: ok("Results", ref("SearchResult")), 422: R("ValidationError"), ...aiErrors },
    },
  },
  "/ai/semantic-search/history": { get: { tags: ["AI"], summary: "My past searches", security: secured, parameters: pageParams, responses: { 200: page("History", ref("SearchResult")) } } },
  "/admin/ai/stats": {
    get: { tags: ["Admin - AI"], summary: "AI usage, failures and latency (replaces the hard-coded numbers)", security: secured, responses: { 200: ok("Stats", { type: "object" }), 403: R("Forbidden") } },
  },
  "/admin/legal-resources": {
    get: { tags: ["Admin - AI"], summary: "All legal resources", security: secured, responses: { 200: ok("Resources", { type: "array", items: ref("LegalResource") }) } },
    post: { tags: ["Admin - AI"], summary: "Add a resource (audit-logged)", security: secured, requestBody: body(resourceBody), responses: { 201: ok("Added", ref("LegalResource")), 422: R("ValidationError") } },
  },
  "/admin/legal-resources/{id}": {
    patch: {
      tags: ["Admin - AI"], summary: "Edit or enable/disable a resource (audit-logged)", security: secured,
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }],
      requestBody: body({ ...resourceBody, required: [] }), responses: { 200: ok("Updated", ref("LegalResource")), 404: R("NotFound"), 422: R("ValidationError") },
    },
  },
};

module.exports = { schemas, paths, tags: [{ name: "AI" }, { name: "Admin - AI" }] };
