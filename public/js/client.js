/* ==========================================================================
   Law Pulse — client.js  (6 من 13)
   صفحات العميل: الداشبورد، الدفع، التقييم، الملفات، صفحة Reviews، الـ FAQ، والشكاوى.
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

/* ==========================================================================
   8. Client pages
   ========================================================================== */
async function loadClientDashboard() {
  const recent = $("#cRecentRequests");
  const upcoming = $("#cUpcoming");
  const docs = $("#cDocuments");
  recent.replaceChildren(emptyBlock("Loading…"));

  try {
    const [d, documents] = await Promise.all([Api.get("/clients/dashboard"), Api.page("/clients/documents?limit=50")]);
    setText("cStatActive", d.stats.activeRequests);
    setText("cStatUpcoming", d.stats.upcomingAppointments);
    setText("cStatDocs", d.stats.documents);

    recent.replaceChildren(
      ...(d.recentConsultations.length
        ? d.recentConsultations.map(consultationRow)
        : [emptyBlock("No requests yet. Find a lawyer to send your first request.")]),
    );

    const next = d.nextAppointment;
    upcoming.replaceChildren(
      next
        ? el(
            "div",
            { class: "appointment-card" },
            el("span", { class: "appointment-date" }, fmtDay(next.startsAt), el("br"), el("small", { text: fmtMonth(next.startsAt) })),
            el(
              "div",
              {},
              el("strong", { text: next.lawyer.fullName }),
              el("p", { text: next.label || "Consultation" }),
              el("small", { text: fmtClock(next.startsAt) + " • " + (MODE_LABELS[next.mode] || "") + " " }),
              pill(next.status),
            ),
          )
        : emptyBlock("No upcoming consultation."),
    );

    docs.replaceChildren(
      ...(documents.data.length
        ? documents.data.map((doc) =>
            el(
              "div",
              { class: "col-md-6" },
              el(
                "button",
                {
                  type: "button",
                  class: "document-card bg-white border rounded-3 h-100",
                  "aria-label": "Download " + doc.originalName,
                  onclick: (e) =>
                    withBusy(e.currentTarget, () => Api.download("/documents/" + doc.id + "/download", doc.originalName)).catch((err) =>
                      alertError(err, "Could not download"),
                    ),
                },
                el("span", { text: (doc.originalName.split(".").pop() || "file").toUpperCase() }),
                el(
                  "div",
                  {},
                  el("strong", { text: doc.originalName }),
                  el("small", { text: fileSize(doc.sizeBytes) + " • " + fmtDate(doc.createdAt) + (doc.isOwner ? "" : " • shared by your lawyer") }),
                ),
                icon("download", "sm"),
              ),
            ),
          )
        : [el("div", { class: "col-12" }, emptyBlock("No documents yet. Upload a file to share it with your lawyer."))]),
    );
    refreshIcons();
  } catch (err) {
    recent.replaceChildren(errorBlock(err, loadClientDashboard));
  }
}

/** One consultation in "Recent Requests", with the actions that are possible right now. */
function consultationRow(c) {
  const started = new Date(c.requestedStart) <= new Date();
  const actions = [];
  if (c.canPay) {
    actions.push(
      el(
        "button",
        { type: "button", class: "btn btn-ok btn-sm", onclick: (e) => payConsultation(e.currentTarget, c) },
        c.payment && c.payment.status === "PENDING" ? "Complete payment" : "Pay",
      ),
    );
  }
  if (c.canReview) actions.push(el("button", { type: "button", class: "btn btn-ok btn-sm", onclick: () => openReview(c) }, icon("star", "sm"), "Review"));
  if (["PENDING", "ACCEPTED"].includes(c.status) && !started) {
    actions.push(el("button", { type: "button", class: "btn btn-ghost btn-sm", onclick: (e) => cancelConsultation(e.currentTarget, c) }, "Cancel"));
  }
  const status = c.isExpired ? "EXPIRED" : c.status;
  return el(
    "div",
    { class: "request-row" },
    el(
      "div",
      {},
      el("strong", { text: c.lawyer.fullName }),
      el("span", {
        text:
          (c.subject ? c.subject + " • " + c.issueLabel : c.issueLabel + " consultation") +
          (c.payment ? " • " + STATUS[c.payment.status][0] + " " + money(c.payment.amount, c.payment.currency) : ""),
      }),
      actions.length ? el("div", { class: "acts mt-2" }, ...actions) : null,
    ),
    el("div", { class: "text-end" }, el("strong", { text: fmtDateTime(c.requestedStart) }), pill(status)),
  );
}

async function cancelConsultation(button, c) {
  const reason = await promptText({
    title: "Cancel this consultation?",
    text: "The lawyer will be notified. Paid consultations are refunded by the Law Pulse team.",
    label: "Reason (optional)",
    required: false,
    confirmText: "Cancel consultation",
    danger: true,
  });
  if (reason === null) return;
  try {
    await withBusy(button, () => Api.patch("/clients/consultations/" + c.id + "/cancel", reason ? { reason } : {}));
    toast("Consultation cancelled");
    loadClientDashboard();
  } catch (err) {
    alertError(err);
  }
}

async function payConsultation(button, c) {
  const ok = await confirmAction(
    "Pay for this consultation?",
    "The fee is held safely in escrow and only released to " + c.lawyer.fullName + " after the consultation.",
    "Continue",
  );
  if (!ok) return;
  try {
    const payment = await withBusy(button, () => Api.post("/payments", { consultationId: c.id }, { "Idempotency-Key": newKey() }));
    if (payment.status === "SUCCEEDED") return loadClientDashboard();
    if (payment.nextAction && payment.nextAction.type === "demo_confirm") return demoCheckout(payment);
    alertSuccess("Checkout started", "Complete the payment with the payment provider.");
  } catch (err) {
    alertError(err, err.status === 503 ? "Payments are not available yet" : "Could not start the payment");
  }
}

/** The local test provider has no payment page: this modal plays its part. */
function demoCheckout(payment) {
  const result = (outcome) => async (e) => {
    try {
      const p = await withBusy(e.currentTarget, () => Api.post(payment.nextAction.url.replace(/^\/api\/v1/, ""), { outcome }));
      closeModal();
      if (p.status === "SUCCEEDED") alertSuccess("Payment received", money(p.amount, p.currency) + " is held in escrow (" + p.ref + ").");
      else alertError(new Error("The payment did not go through. You can try again."), "Payment failed");
      loadClientDashboard();
    } catch (err) {
      alertError(err);
    }
  };
  openModal(
    el(
      "div",
      {},
      el("h3", { class: "x-mb-12", text: "Test payment " + payment.ref }),
      el("p", { class: "x-modal-p2", text: "This server uses the demo payment provider, so no real card is charged. Choose the result to simulate." }),
      el("p", {}, el("strong", { text: money(payment.amount, payment.currency) })),
      el(
        "div",
        { class: "x-actions" },
        el("button", { type: "button", class: "btn btn-ghost", onclick: closeModal, text: "Later" }),
        el("button", { type: "button", class: "btn btn-bad", onclick: result("failed"), text: "Simulate decline" }),
        el("button", { type: "button", class: "btn btn-primary", onclick: result("succeeded"), text: "Simulate success" }),
      ),
    ),
  );
}

/** نافذة تقييم المحامي (نجوم + تعليق). */
function openReview(c, after) {
  let rating = 5;
  const starRow = el("div", { class: "practice-tags filter-tags", role: "radiogroup", "aria-label": "Rating" });
  const drawStars = () =>
    starRow.replaceChildren(
      ...[1, 2, 3, 4, 5].map((n) =>
        el("button", {
          type: "button",
          class: n <= rating ? "active" : "",
          role: "radio",
          "aria-checked": String(n === rating),
          "aria-label": n + " star" + (n > 1 ? "s" : ""),
          text: "★",
          onclick: () => {
            rating = n;
            drawStars();
          },
        }),
      ),
    );
  drawStars();
  const comment = el("textarea", {
    class: "form-control shadow-none",
    rows: "3",
    maxlength: "1000",
    id: "reviewComment",
    placeholder: "How was your consultation? (optional)",
  });
  const form = el(
    "form",
    { novalidate: true },
    el("h3", { class: "x-mb-12", text: "Review " + c.lawyer.fullName }),
    el("div", { class: "mb-3" }, starRow),
    el("div", { class: "mb-3" }, el("label", { for: "reviewComment", text: "Comment" }), comment),
    el("div", { class: "x-actions" }, modalCancelButton(), el("button", { type: "submit", class: "btn btn-primary", text: "Submit review" })),
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = comment.value.trim();
    if (text && text.length < 3) return setFieldState(comment, "Write at least 3 characters or leave it empty.");
    try {
      await withBusy($("[type='submit']", form), () =>
        Api.post("/lawyers/" + c.lawyer.id + "/reviews", { consultationId: c.id, rating, ...(text && { comment: text }) }),
      );
      closeModal();
      alertSuccess("Thank you", "Your review was sent to " + c.lawyer.fullName + " and helps other clients.");
      (after || loadClientDashboard)();
      refreshReviewBadge();
    } catch (err) {
      setFieldState(comment, err.message);
    }
  });
  openModal(form);
}

/* ---------- client: reviews page ---------- */
async function loadClientReviews() {
  const waiting = $("#toReviewList");
  const mine = $("#myReviewsList");
  waiting.replaceChildren(emptyBlock("Loading…"));
  mine.replaceChildren(el("div", { class: "col-12" }, emptyBlock("Loading…")));
  try {
    const [completed, reviews] = await Promise.all([Api.page("/clients/consultations?status=COMPLETED&limit=100"), Api.page("/clients/reviews?limit=50")]);
    const todo = completed.data.filter((c) => c.canReview);
    setCount("cntToReview", todo.length);
    waiting.replaceChildren(
      ...(todo.length
        ? todo.map((c) =>
            el(
              "div",
              { class: "request-row" },
              el(
                "div",
                {},
                el("strong", { text: c.lawyer.fullName }),
                el("span", { text: (c.subject || c.issueLabel + " consultation") + " • " + fmtDate(c.requestedStart) }),
              ),
              el(
                "div",
                { class: "text-end" },
                el(
                  "button",
                  { type: "button", class: "btn btn-ok btn-sm", onclick: () => openReview(c, loadClientReviews) },
                  icon("star", "sm"),
                  "Write review",
                ),
              ),
            ),
          )
        : [emptyBlock("Nothing to review right now. After a consultation is completed it appears here.")]),
    );
    mine.replaceChildren(
      ...(reviews.data.length
        ? reviews.data.map((r) =>
            el(
              "div",
              { class: "col-md-6 col-xl-4" },
              el(
                "div",
                { class: "review-card bg-white border rounded-3 h-100" },
                el("div", { class: "review-top" }, el("strong", { text: r.lawyer.fullName }), el("span", { text: stars(r.rating) })),
                el("p", { text: r.comment || "No comment." }),
                r.reply
                  ? el("div", { class: "review-reply" }, el("strong", { text: "Reply from " + r.lawyer.fullName }), el("span", { text: r.reply.text }))
                  : null,
                el("small", { text: fmtDate(r.createdAt) + (r.status === "HIDDEN" ? " • Hidden by moderation" : " • Visible on the lawyer's profile") }),
              ),
            ),
          )
        : [el("div", { class: "col-12" }, emptyBlock("You have not written a review yet."))]),
    );
    refreshIcons();
  } catch (err) {
    waiting.replaceChildren(errorBlock(err, loadClientReviews));
    mine.replaceChildren();
  }
}

async function refreshReviewBadge() {
  try {
    const { data } = await Api.page("/clients/consultations?status=COMPLETED&limit=100");
    setCount("cntToReview", data.filter((c) => c.canReview).length);
  } catch {
    /* optional */
  }
}

function setupDocumentUpload() {
  $("#docUpload").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return alertError(new Error("The file is larger than 10 MB."), "Could not upload");
    const form = new FormData();
    form.append("file", file);
    try {
      toast("Uploading " + file.name + "…");
      await Api.upload("/documents/upload", form);
      toast("Uploaded " + file.name);
      loadClientDashboard();
    } catch (err) {
      alertError(err, "Could not upload");
    }
  });
}

// ---------- FAQ ----------
async function loadFaq() {
  const box = $("#faqList");
  if (box.dataset.loaded) return;
  box.replaceChildren(emptyBlock("Loading…"));
  try {
    const faqs = await Api.get("/faqs");
    box.replaceChildren(...faqs.map((f, i) => el("details", { open: i === 0 }, el("summary", { text: f.question }), el("p", { text: f.answer }))));
    box.dataset.loaded = "1";
  } catch (err) {
    box.replaceChildren(errorBlock(err, loadFaq));
  }
}

// ---------- complaints ----------
const complaintStatus = (s) => (s === "OPEN" ? "COMPLAINT_OPEN" : s === "REJECTED" ? "COMPLAINT_REJECTED" : s);

async function loadClientComplaints() {
  const box = $("#cComplaints");
  box.replaceChildren(emptyBlock("Loading…"));
  try {
    const { data } = await Api.page("/complaints?limit=50");
    box.replaceChildren(
      ...(data.length
        ? data.map((c) =>
            el(
              "div",
              { class: "request-row" },
              el(
                "div",
                {},
                el("strong", { text: c.ref }),
                el("span", {
                  text: c.subject + " • " + c.categoryLabel + (c.responseCount ? " • " + c.responseCount + " repl" + (c.responseCount > 1 ? "ies" : "y") : ""),
                }),
                el(
                  "div",
                  { class: "acts mt-2" },
                  el("button", { type: "button", class: "btn btn-ghost btn-sm", onclick: () => viewMyComplaint(c.id) }, icon("eye", "sm"), "View"),
                ),
              ),
              el("div", { class: "text-end" }, el("strong", { text: fmtDate(c.createdAt) }), pill(complaintStatus(c.status))),
            ),
          )
        : [emptyBlock("You have not submitted anything yet.")]),
    );
    refreshIcons();
  } catch (err) {
    box.replaceChildren(errorBlock(err, loadClientComplaints));
  }
}

async function viewMyComplaint(id) {
  try {
    const c = await Api.get("/complaints/" + id);
    openModal(complaintView(c, false));
  } catch (err) {
    alertError(err);
  }
}

function complaintView(c, asAdmin, extra) {
  return el(
    "div",
    {},
    el("h3", { class: "x-mb-12", text: c.ref + " — " + c.subject }),
    el(
      "div",
      { class: "x-mb-12" },
      pill(complaintStatus(c.status)),
      " ",
      el("span", {
        class: "x-muted",
        text: c.categoryLabel + (asAdmin && c.user ? " • by " + c.user.fullName + " (" + c.user.email + ")" : "") + " • " + fmtDate(c.createdAt),
      }),
    ),
    el("p", { class: "doc-preview", text: c.details }),
    el("h4", { class: "mt-3", text: "Replies" }),
    c.responses.length
      ? el(
          "div",
          { class: "schedule-list" },
          ...c.responses.map((r) =>
            el(
              "div",
              {},
              el("span", {}, icon("message-circle", "sm")),
              el(
                "div",
                {},
                el("strong", { text: typeof r.from === "string" ? r.from : r.from.fullName }),
                el("small", { text: r.message + " • " + fmtDateTime(r.createdAt) }),
              ),
            ),
          ),
        )
      : emptyBlock("No replies yet."),
    extra || el("div", { class: "x-actions" }, el("button", { type: "button", class: "btn btn-ghost", onclick: closeModal, text: "Close" })),
  );
}

// ---------- my cases ----------
let selectedClientCase = null;

/** صفحة "My Cases": قضايا العميل على الشمال، وتفاصيل القضية المختارة على اليمين. */
async function loadClientCases() {
  const list = $("#clientCasesList");
  const detail = $("#clientCaseDetail");
  list.replaceChildren(emptyBlock("Loading…"));
  detail.replaceChildren();
  try {
    const { data } = await Api.page("/clients/cases?limit=100");
    if (!data.length) {
      list.replaceChildren(emptyBlock("No cases yet. Request a consultation from Find Lawyer."));
      detail.replaceChildren(emptyBlock("When a lawyer accepts your consultation, the case details appear here."));
      return;
    }
    if (!data.some((c) => c.id === selectedClientCase)) selectedClientCase = data[0].id;
    list.replaceChildren(
      ...data.map((c) =>
        el(
          "button",
          {
            type: "button",
            class: "case-item" + (c.id === selectedClientCase ? " active" : ""),
            "aria-pressed": String(c.id === selectedClientCase),
            onclick: () => {
              selectedClientCase = c.id;
              loadClientCases();
            },
          },
          el("strong", { text: c.title }),
          el("span", { text: c.lawyer.fullName + " • updated " + fmtDate(c.updatedAt) }),
          pill(c.status),
        ),
      ),
    );
    await showClientCase(selectedClientCase);
  } catch (err) {
    list.replaceChildren(errorBlock(err, loadClientCases));
  }
}

/** تفاصيل قضية واحدة: الحالة، والخطوة الجاية، وتحديثات المحامي، والمواعيد. */
async function showClientCase(id) {
  const box = $("#clientCaseDetail");
  box.replaceChildren(emptyBlock("Loading…"));
  try {
    const c = await Api.get("/cases/" + id);
    box.replaceChildren(
      el(
        "div",
        { class: "case-head" },
        el(
          "div",
          {},
          el("h3", { text: c.title }),
          el("p", { class: "text-secondary", text: "Lawyer: " + c.lawyer.fullName + " • opened " + fmtDate(c.createdAt) }),
        ),
        pill(c.status),
      ),
      c.nextAction
        ? el(
            "div",
            { class: "case-next" },
            icon("flag", "sm"),
            el("span", { text: "Next step: " + c.nextAction + (c.dueDate ? " • " + fmtDate(c.dueDate) : "") }),
          )
        : null,
      el("h4", { text: "Updates from your lawyer" }),
      c.updates.length
        ? el(
            "ol",
            { class: "case-updates" },
            ...c.updates.map((u) => el("li", {}, el("small", { text: fmtDateTime(u.createdAt) + " • " + u.author.fullName }), el("p", { text: u.note }))),
          )
        : emptyBlock("No updates yet. Your lawyer's notes will appear here."),
      el("h4", { text: "Meetings" }),
      c.appointments.length
        ? el(
            "div",
            { class: "schedule-list" },
            ...c.appointments.map((a) =>
              el(
                "div",
                {},
                el("span", {}, icon("calendar", "sm")),
                el(
                  "div",
                  {},
                  el("strong", { text: a.label }),
                  el("small", { text: fmtDateTime(a.startsAt) + " • " + (a.mode === "ONLINE" ? "Online" : "In person") }),
                ),
                pill(a.status),
              ),
            ),
          )
        : emptyBlock("No meetings booked."),
      el(
        "div",
        { class: "case-actions" },
        el("a", { class: "btn btn-primary btn-sm", href: "#chat" }, icon("message-circle", "sm"), "Message your lawyer"),
        el("a", { class: "btn btn-ghost btn-sm", href: "#dashboard" }, icon("file-text", "sm"), "My documents"),
      ),
    );
    refreshIcons();
  } catch (err) {
    box.replaceChildren(errorBlock(err, () => showClientCase(id)));
  }
}
