/* AI features: entity extraction (NER) and search, behind the adapter in services/ai.
   - Not configured -> 503, nothing is recorded, nothing is made up.
   - Every call that reaches the provider is recorded (SUCCEEDED or FAILED with an error code),
     so the admin page shows real usage and failure numbers.
   - The analysed text itself is NOT stored: only its SHA-256, its length and the entities found,
     with national IDs masked. Search queries are stored because the history is the feature.
   - Every response says it is not legal advice. */
"use strict";

const crypto = require("crypto");
const prisma = require("../../config/database");
const env = require("../../config/environment");
const ApiError = require("../../utils/ApiError");
const { buildMeta } = require("../../utils/pagination");
const ai = require("../../services/ai");
const documents = require("../documents/document.service");

const DISCLAIMER = "Not legal advice. Automated results can be incomplete or wrong; consult a licensed lawyer.";

class AiCallError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new AiCallError("TIMEOUT")), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Runs one provider call; returns { value, latencyMs } or throws { code, latencyMs }. */
async function run(fn) {
  const started = Date.now();
  try {
    const value = await withTimeout(Promise.resolve().then(fn), env.AI_TIMEOUT_MS);
    return { value, latencyMs: Date.now() - started };
  } catch (err) {
    // eslint-disable-next-line no-console
    if (!env.isTest) console.error("[ai]", err.code || err.message);
    let code = "PROVIDER_ERROR";
    if (err instanceof AiCallError || ["TIMEOUT", "UNAVAILABLE"].includes(err?.code)) code = err.code;
    else if (err instanceof ApiError) code = "INVALID_INPUT"; // the provider rejected the input (e.g. not a readable PDF)
    const e = new AiCallError(code);
    e.latencyMs = Date.now() - started;
    if (err instanceof ApiError) e.http = err;
    throw e;
  }
}

function toHttpError(err) {
  if (err.http) return err.http;
  if (err.code === "TIMEOUT") return new ApiError(504, "The AI service took too long to answer. Please try again.");
  if (err.code === "UNAVAILABLE") return new ApiError(503, "The AI model service is not running. Please try again later.");
  return new ApiError(502, "The AI service failed to answer. Please try again later.");
}

const mask = (e) => (e.type === "NATIONAL_ID" ? { ...e, text: e.text.slice(0, 3) + "*".repeat(e.text.length - 5) + e.text.slice(-2) } : e);

function countByType(entities) {
  const counts = {};
  for (const e of entities) counts[e.type] = (counts[e.type] || 0) + 1;
  return counts;
}

// ---------------------------------------------------------------------------
// NER

async function analyze(user, { text, documentId }) {
  const adapter = ai.current();
  if (documentId) await documents.get(documentId, user); // 404 unless the caller may see it
  const base = { userId: user.id, documentId: documentId || null, inputSha256: crypto.createHash("sha256").update(text).digest("hex"), inputChars: text.length, provider: adapter.name };

  let out;
  try {
    out = await run(() => adapter.extractEntities(text));
  } catch (err) {
    await prisma.aiDocumentAnalysis.create({ data: { ...base, status: "FAILED", errorCode: err.code, latencyMs: err.latencyMs } });
    throw toHttpError(err);
  }
  const entities = (out.value.entities || [])
    .filter((e) => e && typeof e.type === "string" && typeof e.text === "string")
    .map(({ type, text: t, start, end }) => mask({ type, text: t, start, end }));
  const row = await prisma.aiDocumentAnalysis.create({ data: { ...base, status: "SUCCEEDED", entities, latencyMs: out.latencyMs } });
  return {
    id: row.id, provider: adapter.name, documentId: row.documentId, inputChars: row.inputChars,
    entities, counts: countByType(entities), latencyMs: out.latencyMs, createdAt: row.createdAt, disclaimer: DISCLAIMER,
  };
}

/** A PDF uploaded on the AI Tools page: the model service reads its text and finds the entities.
    Like analyze(), the file and its text are NOT stored: only the SHA-256, the text length and the entities. */
async function analyzeFile(user, file) {
  const adapter = ai.current();
  if (typeof adapter.extractFromPdf !== "function") throw new ApiError(503, "PDF analysis needs the NER model service (AI_PROVIDER=ner).");
  if (!file || !file.buffer?.length) throw ApiError.validation([{ field: "file", message: "Choose a PDF file." }]);
  if (file.buffer.subarray(0, 5).toString("latin1") !== "%PDF-") throw ApiError.validation([{ field: "file", message: "Only PDF files can be analysed." }]);
  const base = { userId: user.id, documentId: null, inputSha256: crypto.createHash("sha256").update(file.buffer).digest("hex"), provider: adapter.name };
  const filename = String(file.originalname || "document.pdf").replace(/[^\w .()-]/g, "_").slice(0, 120);

  let out;
  try {
    out = await run(() => adapter.extractFromPdf(file.buffer, filename));
  } catch (err) {
    await prisma.aiDocumentAnalysis.create({ data: { ...base, inputChars: 0, status: "FAILED", errorCode: err.code, latencyMs: err.latencyMs } });
    throw toHttpError(err);
  }
  const entities = (out.value.entities || []).map(({ type, text: t, start, end }) => mask({ type, text: t, start, end }));
  const inputChars = (out.value.text || "").length;
  const row = await prisma.aiDocumentAnalysis.create({ data: { ...base, inputChars, status: "SUCCEEDED", entities, latencyMs: out.latencyMs } });
  return {
    id: row.id, provider: adapter.name, filename, inputChars, entities, counts: countByType(entities),
    latencyMs: out.latencyMs, createdAt: row.createdAt, disclaimer: DISCLAIMER,
  };
}

async function nerHistory(user, { page, limit }) {
  const where = { userId: user.id };
  const [rows, total] = await Promise.all([
    prisma.aiDocumentAnalysis.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.aiDocumentAnalysis.count({ where }),
  ]);
  return {
    items: rows.map((r) => ({
      id: r.id, status: r.status, provider: r.provider, documentId: r.documentId, inputChars: r.inputChars,
      entities: r.entities || [], counts: countByType(r.entities || []), errorCode: r.errorCode, createdAt: r.createdAt,
    })),
    meta: { ...buildMeta({ page, limit }, total), disclaimer: DISCLAIMER },
  };
}

// ---------------------------------------------------------------------------
// Search over the platform's own knowledge: published FAQ entries and enabled legal resources.

async function loadCorpus() {
  const [faqs, resources] = await Promise.all([
    prisma.faq.findMany({ where: { isPublished: true }, select: { id: true, question: true, answer: true, category: true } }),
    prisma.legalResource.findMany({ where: { enabled: true }, select: { id: true, name: true, kind: true, sourceUrl: true } }),
  ]);
  const docs = [
    ...faqs.map((f) => ({ source: "faq", id: f.id, text: `${f.question} ${f.answer} ${f.category || ""}`, title: f.question, snippet: f.answer, url: null })),
    ...resources.map((r) => ({ source: "legal_resource", id: r.id, text: `${r.name} ${r.kind}`, title: r.name, snippet: `${r.kind.toLowerCase()} resource`, url: r.sourceUrl })),
  ];
  return docs;
}

async function search(user, { query, limit }) {
  const adapter = ai.current();
  const corpus = await loadCorpus();
  const byKey = new Map(corpus.map((d) => [`${d.source}:${d.id}`, d]));
  const base = { userId: user.id, query, provider: adapter.name };

  let out;
  try {
    out = await run(() => adapter.search(query, { corpus: corpus.map(({ source, id, text }) => ({ source, id, text })), limit }));
  } catch (err) {
    await prisma.aiSearchHistory.create({ data: { ...base, status: "FAILED", errorCode: err.code, latencyMs: err.latencyMs } });
    throw toHttpError(err);
  }
  // Only records that really exist in our corpus are returned, whatever the provider says.
  const results = (out.value.results || [])
    .map((r) => ({ r, d: byKey.get(`${r.source}:${r.id}`) }))
    .filter(({ d }) => d)
    .slice(0, limit)
    .map(({ r, d }) => ({ source: d.source, id: d.id, title: d.title, snippet: d.snippet.length > 240 ? d.snippet.slice(0, 237) + "..." : d.snippet, url: d.url, score: Number(r.score) || 0 }));
  const row = await prisma.aiSearchHistory.create({
    data: { ...base, status: "SUCCEEDED", resultCount: results.length, results: results.map(({ source, id, title, score }) => ({ source, id, title, score })), latencyMs: out.latencyMs },
  });
  return { id: row.id, query, provider: adapter.name, matchType: adapter.matchType, resultCount: results.length, results, latencyMs: out.latencyMs, createdAt: row.createdAt, disclaimer: DISCLAIMER };
}

async function searchHistory(user, { page, limit }) {
  const where = { userId: user.id };
  const [rows, total] = await Promise.all([
    prisma.aiSearchHistory.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.aiSearchHistory.count({ where }),
  ]);
  return {
    items: rows.map((r) => ({ id: r.id, query: r.query, status: r.status, provider: r.provider, resultCount: r.resultCount, results: r.results || [], errorCode: r.errorCode, createdAt: r.createdAt })),
    meta: { ...buildMeta({ page, limit }, total), disclaimer: DISCLAIMER },
  };
}

// ---------------------------------------------------------------------------
// Admin numbers for the "AI" page (replaces the hard-coded stats).

async function adminStats() {
  const since = new Date(Date.now() - 30 * 86400000);
  const stat = async (model) => {
    const [total, last30Days, failed, avg] = await Promise.all([
      prisma[model].count(),
      prisma[model].count({ where: { createdAt: { gte: since } } }),
      prisma[model].count({ where: { status: "FAILED" } }),
      prisma[model].aggregate({ where: { status: "SUCCEEDED" }, _avg: { latencyMs: true } }),
    ]);
    return { total, last30Days, failed, avgLatencyMs: avg._avg.latencyMs === null ? null : Math.round(avg._avg.latencyMs) };
  };
  const [searches, nerAnalyses, users30, resources, enabledResources] = await Promise.all([
    stat("aiSearchHistory"),
    stat("aiDocumentAnalysis"),
    prisma.user.count({ where: { OR: [{ aiSearches: { some: { createdAt: { gte: since } } } }, { aiAnalyses: { some: { createdAt: { gte: since } } } }] } }),
    prisma.legalResource.count(),
    prisma.legalResource.count({ where: { enabled: true } }),
  ]);
  return {
    provider: env.AI_PROVIDER, configured: env.AI_PROVIDER !== "none",
    searches, nerAnalyses, activeUsersLast30Days: users30,
    legalResources: { total: resources, enabled: enabledResources },
  };
}

module.exports = { analyze, analyzeFile, nerHistory, search, searchHistory, adminStats, DISCLAIMER };
