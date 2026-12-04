/* AI provider adapters (NER + semantic search).

   Every adapter has the same shape:
     name                                      stored in the history tables
     matchType                                 "keyword" | "semantic" (shown to users)
     extractEntities(text)                  -> { entities: [{ type, text, start, end }] }
     search(query, { corpus, limit })       -> { results: [{ source, id, score }] }   (ids from the corpus only)

   Adapters:
   - "demo": rule-based extraction (regular expressions, English + Arabic) and keyword ranking over the
     platform's own FAQ and legal-resource records. Never invents results; refused in production.
   - "ner": the team's trained legal NER model (BiLSTM + char CNN + CRF) served by ai-service/ (Python,
     FastAPI). Also reads PDFs: extractFromPdf(buffer) -> { text, entities }. Search uses the keyword ranking.
   With AI_PROVIDER=none every AI endpoint answers 503. */
"use strict";

const env = require("../../config/environment");
const ApiError = require("../../utils/ApiError");

// ---------------------------------------------------------------------------
// Demo NER: patterns, most specific first. Overlaps keep the earlier/longer match.

const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";
const AR_MONTHS = "يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر";

const PATTERNS = [
  ["EMAIL", /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
  ["NATIONAL_ID", /(?<!\d)[23]\d{13}(?!\d)/g], // Egyptian national ID (14 digits)
  ["PHONE", /(?<![\d+])(?:\+20[\s-]?|0)1[0125](?:[\s-]?\d){8}(?!\d)/g],
  ["CASE_NUMBER", /\bCase\s+No\.?\s*\d+(?:\s*\/\s*\d{2,4}|\s+of\s+\d{4})?/gi],
  ["CASE_NUMBER", /(?:القضية|الدعوى|الطعن)\s+رقم\s+\d+(?:\s+لسنة\s+\d{2,4})?/g],
  ["LAW_REFERENCE", /\b(?:Law|Decree|Resolution)\s+No\.?\s*\d+(?:\s*(?:\/|of)\s*\d{4})?/gi],
  ["LAW_REFERENCE", /\bArticles?\s+\d+(?:\s*\(\d+\))?(?:\s+(?:and|to|-)\s+\d+)?/gi],
  ["LAW_REFERENCE", /(?:القانون|قانون|القرار|قرار)\s+رقم\s+\d+(?:\s+لسنة\s+\d{4})?/g],
  ["LAW_REFERENCE", /(?:المادة|مادة|المواد)\s+\d+(?:\s+(?:و|إلى|الى)\s*\d+)?/g],
  ["COURT", /\b(?:Supreme\s+Constitutional\s+Court|Court\s+of\s+Cassation|(?:(?:Economic|Family|Administrative|Criminal|Civil|Misdemeanou?r|Labou?r)\s+)?Court(?:\s+of\s+(?:Appeals?|First\s+Instance))?(?:\s+of\s+[A-Z][a-z]+)?)/g],
  ["COURT", /محكمة\s+(?:النقض|الاستئناف|الأسرة|الاسرة|الجنايات|الجنح|القضاء\s+الإداري|القضاء\s+الاداري|العمال|الاقتصادية|أول\s+درجة|الدستورية\s+العليا)(?:\s+ب[\p{L}]+)?/gu],
  ["MONEY", /(?:EGP|USD|EUR|LE|E£|\$|€)\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s?(?:EGP|USD|EUR|LE|pounds?|dollars?|جنيه(?:ا|ات)?|دولار)/gi],
  ["DATE", new RegExp(`\\b\\d{1,2}\\s+(?:${MONTHS})\\.?,?\\s+\\d{4}\\b|\\b(?:${MONTHS})\\.?\\s+\\d{1,2},?\\s+\\d{4}\\b`, "gi")],
  ["DATE", new RegExp(`\\d{1,2}\\s+(?:${AR_MONTHS})\\s+\\d{4}`, "g")],
  ["DATE", /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g],
];

function extract(text) {
  const found = [];
  for (const [type, re] of PATTERNS) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) {
      const value = m[0].trim();
      if (!value) continue;
      const start = m.index + m[0].indexOf(value);
      found.push({ type, text: value, start, end: start + value.length });
    }
  }
  // Keep non-overlapping matches: earlier first, then longer first.
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept = [];
  let lastEnd = -1;
  for (const e of found) {
    if (e.start >= lastEnd) {
      kept.push(e);
      lastEnd = e.end;
    }
  }
  return kept;
}

// ---------------------------------------------------------------------------
// Demo search: keyword ranking (idf-weighted share of the query terms each record contains).

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "is", "are", "be", "can", "i", "my", "me", "we", "you", "your",
  "it", "this", "that", "with", "do", "does", "how", "what", "when", "where", "which", "who", "why", "at", "by", "from", "as",
  "في", "من", "على", "إلى", "الى", "عن", "ما", "هل", "كيف", "متى", "أين", "و", "أو", "او", "هذا", "هذه", "التي", "الذي", "مع",
]);

function tokens(s) {
  return (String(s).toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]+/gu) || [])
    .map((t) => t.replace(/^(?:ال)(?=[\p{L}]{3,})/u, "")) // Arabic definite article
    .map((t) => (t.length > 4 && /^[a-z]+$/.test(t) ? t.replace(/(?:ing|ed|es|s)$/, "") : t)) // light English stemming
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

function rank(query, corpus, limit) {
  const q = [...new Set(tokens(query))];
  if (!q.length) return [];
  const docs = corpus.map((d) => ({ ...d, terms: new Set(tokens(d.text)) }));
  const idf = Object.fromEntries(q.map((t) => {
    const df = docs.filter((d) => d.terms.has(t)).length;
    return [t, Math.log(1 + (docs.length + 1) / (df + 1))];
  }));
  const total = q.reduce((sum, t) => sum + idf[t], 0);
  return docs
    .map((d) => ({ source: d.source, id: d.id, score: Math.round((q.filter((t) => d.terms.has(t)).reduce((s, t) => s + idf[t], 0) / total) * 1000) / 1000 }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.id - b.id)
    .slice(0, limit);
}

const demo = {
  name: "demo",
  matchType: "keyword",
  async extractEntities(text) {
    return { entities: extract(text) };
  },
  async search(query, { corpus, limit }) {
    return { results: rank(query, corpus, limit) };
  },
};

// ---------------------------------------------------------------------------
// NER model: the team's trained legal NER (BiLSTM + char CNN + CRF) in ai-service/ (Python / FastAPI).
// The URL is fixed in the server config; the timeout is enforced by the caller (ai.service run()) and by
// the abort signal here, so a stuck service never holds a request open.

const SERVICE_LABELS = new Set(["CASE_NUMBER", "COURT", "DATE", "GPE", "JUDGE", "LAWYER", "ORG", "OTHER_PERSON", "PETITIONER", "PRECEDENT", "PROVISION", "RESPONDENT", "STATUTE", "WITNESS"]);

async function callService(path, init) {
  const headers = { Accept: "application/json", ...(init.headers || {}) };
  if (env.AI_SERVICE_KEY) headers["X-AI-Key"] = env.AI_SERVICE_KEY;
  let res;
  try {
    res = await fetch(new URL(path, env.AI_SERVICE_URL), { ...init, headers, signal: AbortSignal.timeout(env.AI_TIMEOUT_MS) });
  } catch (err) {
    throw Object.assign(new Error("AI service unreachable"), { code: err?.name === "TimeoutError" ? "TIMEOUT" : "UNAVAILABLE" });
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    // 4xx from the service = the input (e.g. not a real PDF): shown to the user; 5xx = provider error.
    if (res.status >= 400 && res.status < 500) throw new ApiError(422, typeof body.detail === "string" ? body.detail : "The AI service could not read this input.");
    throw Object.assign(new Error("AI service error " + res.status), { code: "PROVIDER_ERROR" });
  }
  return body;
}

/** Keeps only well-formed entities with known labels; offsets are re-checked against the text. */
function fromService(entities, text) {
  return (Array.isArray(entities) ? entities : [])
    .filter((e) => e && SERVICE_LABELS.has(e.label) && typeof e.text === "string" && Number.isInteger(e.start) && Number.isInteger(e.end))
    .filter((e) => e.start >= 0 && e.end <= text.length && e.start < e.end)
    .map((e) => ({ type: e.label, text: e.text, start: e.start, end: e.end }));
}

const ner = {
  name: "ner-bilstm-crf",
  matchType: "keyword",
  async extractEntities(text) {
    const out = await callService("/predict", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
    return { entities: fromService(out.entities, text) };
  },
  /** PDF -> { text, entities }: the service extracts the text (PyMuPDF) and runs the model on it. */
  async extractFromPdf(buffer, filename) {
    const form = new FormData();
    form.append("file", new Blob([buffer], { type: "application/pdf" }), filename || "document.pdf");
    const out = await callService("/extract", { method: "POST", body: form });
    const text = typeof out.text === "string" ? out.text : "";
    return { text, entities: fromService(out.entities, text) };
  },
  async search(query, { corpus, limit }) {
    return { results: rank(query, corpus, limit) }; // the NER model does not do search
  },
};

const ADAPTERS = { demo, ner };

/** The configured adapter, or 503 when AI is not set up (never a made-up answer). */
function current() {
  const adapter = ADAPTERS[env.AI_PROVIDER];
  if (!adapter) throw new ApiError(503, "AI service is not configured.");
  return adapter;
}

module.exports = { current, extract, rank, tokens };
