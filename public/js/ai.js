/* ==========================================================================
   Law Pulse — ai.js  (8 من 13)
   أدوات الـ AI: تحليل النص والبحث في المصادر القانونية.
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

// ---------- AI tools ----------
const ENTITY_LABELS = {
  DATE: "Date",
  MONEY: "Amount",
  LAW_REFERENCE: "Law / article",
  CASE_NUMBER: "Case number",
  COURT: "Court",
  EMAIL: "Email",
  PHONE: "Phone",
  NATIONAL_ID: "National ID",
  // labels of the trained legal NER model (AI_PROVIDER=ner)
  STATUTE: "Law / statute",
  PROVISION: "Article / section",
  PRECEDENT: "Precedent",
  JUDGE: "Judge",
  LAWYER: "Lawyer",
  PETITIONER: "Petitioner",
  RESPONDENT: "Respondent",
  WITNESS: "Witness",
  OTHER_PERSON: "Other person",
  ORG: "Organization",
  GPE: "Place",
};

/** يعرض نتيجة التحليل: عدد العناصر، وكل نوع والقيم اللي اتلقت (من غير تكرار). */
function showNerResult(r, source) {
  const groups = {};
  r.entities.forEach((x) => {
    const list = (groups[x.type] = groups[x.type] || []);
    if (!list.includes(x.text)) list.push(x.text);
  });
  $("#nerResult").replaceChildren(
    el("p", { class: "small text-secondary", text: (source ? source + " • " : "") + r.entities.length + " item(s) found • " + r.disclaimer }),
    ...(r.entities.length
      ? Object.keys(groups).map((type) =>
          el(
            "div",
            { class: "mb-2" },
            el("strong", { text: (ENTITY_LABELS[type] || type) + ": " }),
            el("div", { class: "practice-tags" }, ...groups[type].map((t) => el("span", { text: t }))),
          ),
        )
      : [emptyBlock("Nothing recognisable was found in this text.")]),
  );
}

function setupAiTools() {
  $("#nerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = $("#nerText");
    const fileInput = $("#nerFile");
    const file = fileInput.files[0];
    const button = $("[type='submit']", e.target);
    const out = $("#nerResult");
    // A chosen PDF wins over the text box.
    if (file) {
      setFieldState(text, "");
      if (!/\.pdf$/i.test(file.name)) return setFieldState(fileInput, "Choose a PDF file.");
      setFieldState(fileInput, "");
      const form = new FormData();
      form.append("file", file);
      try {
        const r = await withBusy(button, () => Api.upload("/ai/ner/analyze-file", form));
        showNerResult(r, r.filename);
      } catch (err) {
        out.replaceChildren(errorBlock(err));
      }
      return;
    }
    if (text.value.trim().length < 20) return setFieldState(text, "Paste at least 20 characters of text, or upload a PDF.");
    setFieldState(text, "");
    try {
      const r = await withBusy(button, () => Api.post("/ai/ner/analyze", { text: text.value.trim() }));
      showNerResult(r);
    } catch (err) {
      out.replaceChildren(errorBlock(err));
    }
  });

  $("#searchForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = $("#searchQuery");
    if (q.value.trim().length < 3) return setFieldState(q, "Search for at least 3 characters.");
    setFieldState(q, "");
    runSearch(q.value.trim(), $("[type='submit']", e.target));
  });
}
async function runSearch(query, button) {
  const out = $("#searchResult");
  try {
    const r = await withBusy(button || $("#searchForm [type='submit']"), () => Api.post("/ai/semantic-search", { query }));
    out.replaceChildren(
      ...(r.results.length
        ? r.results.map((x) =>
            el(
              "div",
              {},
              el("span", {}, icon(x.source === "faq" ? "circle-help" : "landmark", "sm")),
              el("div", {}, el("strong", { text: x.title }), el("small", { text: x.snippet })),
              x.source === "faq" ? el("a", { class: "btn btn-light border btn-sm fw-semibold rounded-3 ms-auto", href: "#faq", text: "FAQ" }) : null,
            ),
          )
        : [emptyBlock("No matching answers. Try other words or contact support.")]),
      el("p", { class: "small text-secondary mt-2", text: (r.matchType === "keyword" ? "Keyword search • " : "") + r.disclaimer }),
    );
    refreshIcons();
    loadSearchHistory();
  } catch (err) {
    out.replaceChildren(errorBlock(err));
  }
}
async function loadSearchHistory() {
  try {
    const { data } = await Api.page("/ai/semantic-search/history?limit=8");
    $("#searchHistory").replaceChildren(
      ...(data.length
        ? data.map((h) =>
            el("span", {
              role: "button",
              tabindex: "0",
              text: h.query,
              onclick: () => {
                $("#searchQuery").value = h.query;
                runSearch(h.query);
              },
            }),
          )
        : [emptyBlock("No searches yet.")]),
    );
  } catch {
    /* history is optional */
  }
}
function loadAiTools() {
  loadSearchHistory();
}
