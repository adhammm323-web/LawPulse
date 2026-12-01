/* ==========================================================================
   Law Pulse — admin.js  (11 من 13)
   صفحات الأدمن: النظرة العامة، المحامين والتخصصات، العملاء، الشكاوى، المدفوعات، الـ AI، التقييمات.
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

/* ==========================================================================
   10. Admin pages (same shell and components as the lawyer portal)
   ========================================================================== */
async function refreshAdminBadges() {
  try {
    applyAdminCounts(await Api.get("/admin/dashboard"));
  } catch {
    /* badges are optional */
  }
}
function applyAdminCounts(d) {
  setCount("cntLawyers", d.pendingVerifications);
  setCount("cntComplaints", d.complaints.open);
  setCount("cntReviews", d.reviewsReported || 0);
}

/** نظرة عامة للأدمن: الأرقام والرسم وآخر العمليات. */
async function loadAdminOverview() {
  const attention = $("#aAttention");
  attention.replaceChildren(emptyBlock("Loading…"));
  try {
    const d = await Api.get("/admin/dashboard");
    applyAdminCounts(d);
    setText("aStatLawyers", d.users.lawyersApproved);
    setText("aStatPending", d.pendingVerifications);
    setText("aStatClients", d.users.clientsActive);
    setText("aStatComplaints", d.complaints.open);

    const max = Math.max(1, ...d.signupsByDay.map((x) => x.count));
    $("#aSignups").replaceChildren(
      ...d.signupsByDay.map((x) =>
        el(
          "div",
          { title: x.count + " sign-up(s) on " + x.date },
          el("b", { text: x.count }),
          el("i", { style: "height:" + Math.max(4, (x.count / max) * 100) + "%" }),
          x.label,
        ),
      ),
    );

    const items = [
      [d.pendingVerifications, "Lawyer requests", "Waiting for bar card review", "admin-lawyers", "Review"],
      [d.complaints.unassigned, "Unassigned complaints", "Assign a handler team", "admin-complaints", "Open"],
      [money(d.payments.heldInEscrow.amount), "Held in escrow", d.payments.heldInEscrow.count + " payment(s) waiting", "admin-payments", "View"],
      [d.contactMessagesNew, "New contact messages", "Reply by email", "admin-overview", "—"],
    ];
    attention.replaceChildren(
      ...items.map(([count, title, sub, routeId, label]) =>
        el(
          "div",
          {},
          el("span", { text: String(count) }),
          el("div", {}, el("strong", { text: title }), el("small", { text: sub })),
          label !== "—" ? el("a", { class: "btn btn-light border btn-sm fw-semibold rounded-3 ms-auto", href: "#" + routeId, text: label }) : null,
        ),
      ),
    );
  } catch (err) {
    attention.replaceChildren(errorBlock(err, loadAdminOverview));
  }
}

// ---------- lawyers (verification) ----------
let lawyerTab = "pending";
function setupAdminLawyerTabs() {
  $$("#lawyerTabs button").forEach((btn) => {
    btn.setAttribute("role", "tab");
    btn.addEventListener("click", () => {
      lawyerTab = btn.dataset.tab;
      loadAdminLawyers();
    });
  });
}
/** المحامين حسب التاب (Pending / Approved / Rejected) مع قبول/رفض/حذف. */
async function loadAdminLawyers() {
  $$("#lawyerTabs button").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === lawyerTab);
    b.setAttribute("aria-selected", String(b.dataset.tab === lawyerTab));
  });
  const body = $("#aLawyersBody");
  body.replaceChildren(loadingRow(6));
  try {
    const { data } = await Api.page("/admin/verifications?limit=100&status=" + lawyerTab.toUpperCase());
    fillRows(
      body,
      data.map((l) =>
        el(
          "tr",
          {},
          el("td", {}, buildWho(l.fullName, l.email)),
          el("td", {}, l.barEmail || "—"),
          el("td", {}, String(l.age || "—")),
          el("td", {}, fmtDate(l.submittedAt || l.registeredAt)),
          el("td", {}, pill(l.status)),
          el(
            "td",
            {},
            el(
              "div",
              { class: "acts" },
              el(
                "button",
                { type: "button", class: "btn btn-ghost btn-sm", onclick: () => viewCard(l) },
                icon("id-card", "sm"),
                "View card (" + l.documentCount + ")",
              ),
              l.status === "PENDING"
                ? [
                    el(
                      "button",
                      { type: "button", class: "btn btn-ok btn-sm", onclick: (e) => decideLawyer(e.currentTarget, l, "approve") },
                      icon("check", "sm"),
                      "Accept",
                    ),
                    el(
                      "button",
                      { type: "button", class: "btn btn-bad btn-sm", onclick: (e) => decideLawyer(e.currentTarget, l, "reject") },
                      icon("x", "sm"),
                      "Reject",
                    ),
                  ]
                : null,
              el(
                "button",
                {
                  type: "button",
                  class: "btn btn-bad btn-sm",
                  "aria-label": "Delete " + l.fullName,
                  onclick: (e) => deleteAccount(e.currentTarget, { id: l.id, fullName: l.fullName }, loadAdminLawyers),
                },
                icon("trash-2", "sm"),
                "Delete",
              ),
            ),
          ),
        ),
      ),
      6,
      "No " + lawyerTab + " lawyers.",
    );
  } catch (err) {
    body.replaceChildren(errorRow(6, err, loadAdminLawyers));
  }
}
async function decideLawyer(button, lawyer, action) {
  let body = {};
  if (action === "reject") {
    const reason = await promptText({
      title: "Reject " + lawyer.fullName + "?",
      text: "The lawyer sees this reason and can upload new documents.",
      label: "Reason",
      minLength: 5,
      confirmText: "Reject",
      danger: true,
    });
    if (reason === null) return;
    body = { reason };
  }
  try {
    await withBusy(button, () => Api.patch("/admin/verifications/" + lawyer.id + "/" + action, body));
    closeModal();
    toast(action === "approve" ? lawyer.fullName + " approved" : lawyer.fullName + " rejected");
    loadAdminLawyers();
    refreshAdminBadges();
  } catch (err) {
    alertError(err);
  }
}
async function viewCard(lawyer) {
  try {
    const d = await Api.get("/admin/verifications/" + lawyer.id);
    const content = clone("t-modal-card");
    slot(content, "who").replaceWith(buildWho(d.fullName, d.barEmail));
    setSlotText(content, "age", d.age);
    setSlotText(content, "date", fmtDate(d.submittedAt || d.registeredAt));
    $(".cardimg", content).replaceWith(
      el(
        "div",
        { class: "schedule-list x-my-16" },
        ...(d.documents.length
          ? d.documents.map((doc) =>
              el(
                "div",
                {},
                el("span", {}, icon("id-card", "sm")),
                el(
                  "div",
                  {},
                  el("strong", { text: doc.originalName }),
                  el("small", { text: doc.type.replace("_", " ").toLowerCase() + " • " + fileSize(doc.sizeBytes) }),
                ),
                el(
                  "button",
                  {
                    type: "button",
                    class: "btn btn-light border btn-sm fw-semibold rounded-3 ms-auto",
                    onclick: (e) =>
                      withBusy(e.currentTarget, () => Api.download("/admin/verifications/" + d.id + "/documents/" + doc.id + "/file", doc.originalName)).catch(
                        alertError,
                      ),
                  },
                  "Download",
                ),
              ),
            )
          : [emptyBlock("No documents uploaded.")]),
      ),
    );
    slot(content, "close").addEventListener("click", closeModal);
    if (lawyer.status === "PENDING") {
      slot(content, "reject").addEventListener("click", (e) => decideLawyer(e.currentTarget, lawyer, "reject"));
      slot(content, "accept").addEventListener("click", (e) => decideLawyer(e.currentTarget, lawyer, "approve"));
    } else {
      slot(content, "reject").remove();
      slot(content, "accept").remove();
    }
    openModal(content);
  } catch (err) {
    alertError(err);
  }
}

// ---------- clients ----------
async function loadAdminClients() {
  const body = $("#aClientsBody");
  body.replaceChildren(loadingRow(4));
  try {
    const { data } = await Api.page("/admin/clients?limit=100&sort=createdAt:desc");
    fillRows(
      body,
      data.map((c) => {
        const active = c.status === "ACTIVE";
        return el(
          "tr",
          {},
          el("td", {}, buildWho(c.fullName, c.email)),
          el("td", { class: "num" }, String(c.consultationCount)),
          el("td", {}, pill(c.status), c.suspendReason ? el("small", { class: "x-sub-block", text: c.suspendReason }) : null),
          el(
            "td",
            {},
            el(
              "div",
              { class: "acts" },
              el("button", {
                type: "button",
                class: "toggle" + (active ? " on" : ""),
                role: "switch",
                "aria-checked": String(active),
                "aria-label": (active ? "Suspend " : "Reactivate ") + c.fullName,
                onclick: (e) => toggleClient(e.currentTarget, c),
              }),
              el(
                "button",
                {
                  type: "button",
                  class: "btn btn-bad btn-sm",
                  "aria-label": "Delete " + c.fullName,
                  onclick: (e) => deleteAccount(e.currentTarget, c, loadAdminClients),
                },
                icon("trash-2", "sm"),
                "Delete",
              ),
            ),
          ),
        );
      }),
      4,
      "No clients yet.",
    );
  } catch (err) {
    body.replaceChildren(errorRow(4, err, loadAdminClients));
  }
}
/** Admin deletes a client or lawyer account. The server refuses while consultations / cases / escrow are open. */
async function deleteAccount(button, user, reload) {
  const reason = await promptText({
    title: "Delete " + user.fullName + "?",
    text: "The account is closed for good: the person can no longer log in, their name, email and phone are erased, and a lawyer disappears from Find Lawyer. Past consultations, payments and reviews stay for the records. This cannot be undone.",
    label: "Reason (optional)",
    required: false,
    confirmText: "Delete account",
    danger: true,
  });
  if (reason === null) return;
  try {
    await withBusy(button, () => Api.delete("/admin/users/" + user.id + (reason ? "?reason=" + encodeURIComponent(reason) : "")));
    toast(user.fullName + " deleted");
    reload();
    refreshAdminBadges();
  } catch (err) {
    alertError(err, "Could not delete");
  }
}

async function toggleClient(button, client) {
  if (client.status === "SUSPENDED") {
    try {
      await withBusy(button, () => Api.patch("/admin/users/" + client.id + "/status", { status: "ACTIVE" }));
      toast(client.fullName + " reactivated");
      loadAdminClients();
    } catch (err) {
      alertError(err);
    }
    return;
  }

  const content = clone("t-modal-suspend");
  setSlotText(content, "title", "Suspend " + client.fullName + "?");
  const reason = $("textarea", content);
  reason.id = "suspendReason";
  slot(content, "cancel").addEventListener("click", closeModal);
  slot(content, "suspend").addEventListener("click", async (e) => {
    if (reason.value.trim().length < 5) {
      setFieldState(reason, "Please add a reason (at least 5 characters).");
      return reason.focus();
    }
    try {
      await withBusy(e.currentTarget, () => Api.patch("/admin/users/" + client.id + "/status", { status: "SUSPENDED", reason: reason.value.trim() }));
      closeModal();
      toast(client.fullName + " suspended");
      loadAdminClients();
    } catch (err) {
      setFieldState(reason, err.message);
    }
  });
  openModal(content);
}

// ---------- complaints ----------
const TEAMS = [
  ["SUPPORT", "Support"],
  ["TECH", "Tech"],
  ["PAYMENTS", "Payments"],
  ["LEGAL_REVIEW", "Legal Review"],
];
async function loadAdminComplaints() {
  const body = $("#aComplaintsBody");
  body.replaceChildren(loadingRow(6));
  try {
    const { data } = await Api.page("/admin/complaints?limit=100");
    fillRows(
      body,
      data.map((c) => {
        const select = el(
          "select",
          { class: "mini-select", "aria-label": "Handler team for " + c.ref },
          el("option", { value: "", text: "Unassigned" }),
          ...TEAMS.map(([v, label]) => el("option", { value: v, selected: v === c.handlerTeam, text: label })),
        );
        select.addEventListener("change", () => updateComplaint(c, { status: c.status, handlerTeam: select.value || null }, select));
        const closed = ["RESOLVED", "REJECTED"].includes(c.status);
        return el(
          "tr",
          {},
          el("td", {}, el("strong", { text: c.ref })),
          el(
            "td",
            { class: "wrap" },
            el("span", { text: c.subject }),
            el("small", { class: "x-sub-block", text: "by " + c.user.fullName + " (" + c.user.role.toLowerCase() + ")" }),
          ),
          el("td", {}, c.categoryLabel),
          el("td", {}, pill(complaintStatus(c.status))),
          el("td", {}, select),
          el(
            "td",
            {},
            el(
              "div",
              { class: "acts" },
              el("button", { type: "button", class: "btn btn-ghost btn-sm", onclick: () => viewComplaint(c.id) }, icon("eye", "sm"), "View"),
              closed
                ? el(
                    "button",
                    { type: "button", class: "btn btn-ghost btn-sm", onclick: (e) => updateComplaint(c, { status: "IN_REVIEW" }, e.currentTarget) },
                    "Reopen",
                  )
                : el(
                    "button",
                    { type: "button", class: "btn btn-ok btn-sm", onclick: (e) => updateComplaint(c, { status: "RESOLVED" }, e.currentTarget) },
                    icon("check", "sm"),
                    "Resolve",
                  ),
            ),
          ),
        );
      }),
      6,
      "No complaints.",
    );
  } catch (err) {
    body.replaceChildren(errorRow(6, err, loadAdminComplaints));
  }
}
async function updateComplaint(complaint, changes, control) {
  if (control) control.disabled = true;
  try {
    await Api.patch("/admin/complaints/" + complaint.id + "/status", changes);
    if ("handlerTeam" in changes) toast(changes.handlerTeam ? "Assigned to " + TEAMS.find((t) => t[0] === changes.handlerTeam)[1] : "Unassigned");
    else toast(complaint.ref + " — " + STATUS[complaintStatus(changes.status)][0]);
    closeModal();
    loadAdminComplaints();
    refreshAdminBadges();
  } catch (err) {
    if (control) control.disabled = false;
    alertError(err);
  }
}
async function viewComplaint(id) {
  try {
    const c = await Api.get("/admin/complaints/" + id);
    const reply = el("textarea", {
      class: "form-control shadow-none",
      rows: "3",
      maxlength: "2000",
      id: "complaintReply",
      placeholder: "Write a reply to the user…",
    });
    const closed = ["RESOLVED", "REJECTED"].includes(c.status);
    const actions = el(
      "div",
      {},
      el("div", { class: "mb-3 mt-3" }, el("label", { for: "complaintReply", text: "Reply (the user is notified)" }), reply),
      el(
        "div",
        { class: "x-actions" },
        el("button", { type: "button", class: "btn btn-ghost", onclick: closeModal, text: "Close" }),
        !closed
          ? el("button", { type: "button", class: "btn btn-bad", onclick: (e) => updateComplaint(c, { status: "REJECTED" }, e.currentTarget), text: "Reject" })
          : null,
        !closed
          ? el("button", {
              type: "button",
              class: "btn btn-ghost",
              onclick: (e) => updateComplaint(c, { status: "RESOLVED" }, e.currentTarget),
              text: "Mark resolved",
            })
          : null,
        el("button", {
          type: "button",
          class: "btn btn-primary",
          text: "Send reply",
          onclick: async (e) => {
            if (reply.value.trim().length < 5) return setFieldState(reply, "Write at least 5 characters.");
            try {
              await withBusy(e.currentTarget, () => Api.post("/admin/complaints/" + c.id + "/response", { message: reply.value.trim() }));
              toast("Reply sent");
              viewComplaint(c.id);
              loadAdminComplaints();
            } catch (err) {
              setFieldState(reply, err.message);
            }
          },
        }),
      ),
    );
    openModal(complaintView(c, true, actions));
  } catch (err) {
    alertError(err);
  }
}

// ---------- payments ----------
function paymentState(p) {
  if (p.escrow === "HELD") return p.openComplaint ? "DISPUTE" : p.consultation && p.consultation.status === "COMPLETED" ? "HELD" : "SERVICE";
  if (p.escrow === "RELEASED") return "RELEASED";
  if (p.escrow === "REFUNDED") return "REFUNDED";
  return p.status;
}
async function loadAdminPayments() {
  const body = $("#aPaymentsBody");
  body.replaceChildren(loadingRow(6));
  try {
    const { data, meta } = await Api.page("/admin/payments?limit=100");
    const t = meta.totals;
    setText("aPayReleased", money(t.released.amount));
    setText("aPayHeld", money(t.readyToRelease.amount));
    setText("aPayService", money(t.inService.amount));
    setText("aPayDispute", money(t.inDispute.amount));
    fillRows(
      body,
      data.map((p) => {
        const state = paymentState(p);
        const acts = [];
        if (state === "HELD")
          acts.push(
            el("button", { type: "button", class: "btn btn-ok btn-sm", onclick: (e) => releasePayment(e.currentTarget, p) }, icon("check", "sm"), "Release"),
          );
        if (state === "DISPUTE") acts.push(el("a", { class: "btn btn-ghost btn-sm", href: "#admin-complaints" }, "Review " + p.openComplaint.ref));
        if (["HELD", "SERVICE", "DISPUTE"].includes(state))
          acts.push(el("button", { type: "button", class: "btn btn-bad btn-sm", onclick: (e) => refundPayment(e.currentTarget, p) }, "Refund"));
        return el(
          "tr",
          {},
          el("td", {}, el("strong", { text: p.ref }), el("small", { class: "x-sub-block", text: fmtDate(p.createdAt) })),
          el("td", {}, p.client.fullName),
          el("td", {}, p.lawyer.fullName),
          el("td", { class: "num" }, money(p.amount, p.currency)),
          el("td", {}, pill(state)),
          el("td", {}, acts.length ? el("div", { class: "acts" }, ...acts) : el("span", { class: "x-muted", text: "—" })),
        );
      }),
      6,
      "No payments yet.",
    );
  } catch (err) {
    body.replaceChildren(errorRow(6, err, loadAdminPayments));
  }
}
async function releasePayment(button, payment) {
  const ok = await confirmAction(
    "Release funds?",
    "Release " + money(payment.amount, payment.currency) + " (" + payment.ref + ") to " + payment.lawyer.fullName + "?",
    "Release",
  );
  if (!ok) return;
  try {
    await withBusy(button, () => Api.post("/escrow/" + payment.id + "/release", {}));
    toast("Funds released to " + payment.lawyer.fullName);
    loadAdminPayments();
    refreshAdminBadges();
  } catch (err) {
    alertError(err);
  }
}
async function refundPayment(button, payment) {
  const reason = await promptText({
    title: "Refund " + payment.ref + "?",
    text: money(payment.amount, payment.currency) + " goes back to " + payment.client.fullName + ". This cannot be undone.",
    label: "Reason",
    minLength: 5,
    confirmText: "Refund",
    danger: true,
  });
  if (reason === null) return;
  try {
    await withBusy(button, () => Api.post("/escrow/" + payment.id + "/refund", { reason }));
    toast(payment.ref + " refunded");
    loadAdminPayments();
  } catch (err) {
    alertError(err);
  }
}

// ---------- AI & legal resources ----------
async function loadAdminAi() {
  loadAdminResources();
  try {
    const s = await Api.get("/admin/ai/stats");
    setText("aiStatTotal", s.searches.last30Days + s.nerAnalyses.last30Days);
    setText("aiStatNer", s.nerAnalyses.last30Days);
    setText("aiStatSearch", s.searches.last30Days);
    setText("aiStatFailed", s.searches.failed + s.nerAnalyses.failed);
    setText("aiStatProvider", s.configured ? "Provider: " + s.provider : "AI is switched off");
    const total = s.searches.total + s.nerAnalyses.total;
    const share = (n) => (total ? Math.round((n / total) * 100) : 0);
    $("#aiUsage").replaceChildren(
      ...[
        ["Document Analyzer", s.nerAnalyses.total],
        ["Smart Search", s.searches.total],
      ].flatMap(([label, n]) => [
        el("div", {}, el("span", { text: label }), el("b", { text: share(n) + "%" })),
        el("div", { class: "rating-bar" }, el("i", { style: "width:" + share(n) + "%" })),
      ]),
      el("p", { class: "small text-secondary mt-2", text: total + " request(s) in total • " + s.activeUsersLast30Days + " active user(s) in 30 days" }),
    );
  } catch (err) {
    $("#aiUsage").replaceChildren(errorBlock(err, loadAdminAi));
  }
}
async function loadAdminResources() {
  const body = $("#aResourcesBody");
  body.replaceChildren(loadingRow(3));
  try {
    const resources = await Api.get("/admin/legal-resources");
    fillRows(
      body,
      resources.map((r) =>
        el(
          "tr",
          {},
          el("td", {}, el("div", { class: "who" }, el("span", { class: "ico i-gold x-ico-36" }, icon("landmark")), el("b", { text: r.name }))),
          el("td", {}, capitalize(r.kind)),
          el(
            "td",
            {},
            el("button", {
              type: "button",
              class: "toggle" + (r.enabled ? " on" : ""),
              role: "switch",
              "aria-checked": String(r.enabled),
              "aria-label": (r.enabled ? "Disable " : "Enable ") + r.name,
              onclick: (e) => toggleResource(e.currentTarget, r),
            }),
          ),
        ),
      ),
      3,
      "No resources yet.",
    );
  } catch (err) {
    body.replaceChildren(errorRow(3, err, loadAdminResources));
  }
}
async function toggleResource(button, resource) {
  try {
    await withBusy(button, () => Api.patch("/admin/legal-resources/" + resource.id, { enabled: !resource.enabled }));
    toast(resource.name + (resource.enabled ? " disabled" : " enabled"));
    loadAdminResources();
  } catch (err) {
    alertError(err);
  }
}
function openAddResource() {
  const name = el("input", { class: "form-control shadow-none", id: "resourceName", maxlength: "120", placeholder: "e.g. Personal Status Law" });
  const kind = el(
    "select",
    { class: "form-control shadow-none", id: "resourceKind" },
    ...["Law", "Rulings", "Guide", "Template"].map((k) => el("option", { value: k.toUpperCase(), text: k })),
  );
  const form = el(
    "form",
    { novalidate: true },
    el("h3", { class: "x-mb-12", text: "Add legal resource" }),
    el("div", { class: "mb-3" }, el("label", { for: "resourceName", text: "Name" }), name),
    el("div", { class: "mb-3" }, el("label", { for: "resourceKind", text: "Type" }), kind),
    el("div", { class: "x-actions" }, modalCancelButton(), el("button", { type: "submit", class: "btn btn-primary", text: "Add resource" })),
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (name.value.trim().length < 3) return setFieldState(name, "Please enter at least 3 characters.");
    try {
      await withBusy($("[type='submit']", form), () => Api.post("/admin/legal-resources", { name: name.value.trim(), kind: kind.value }));
      closeModal();
      toast("Resource added");
      loadAdminResources();
    } catch (err) {
      setFieldState(name, err.message);
    }
  });
  openModal(el("div", { class: "portal-modal" }, form));
}

// ---------- admin: reviews moderation ----------
let reviewTab = "reported";
function setupAdminReviewTabs() {
  setupButtonGroup("#reviewTabs button", (btn) => {
    reviewTab = btn.dataset.tab;
    loadAdminReviews();
  });
}
/** مراجعة التقييمات: المُبلَّغ عنها / الكل / المخفية. */
async function loadAdminReviews() {
  const body = $("#aReviewsBody");
  body.replaceChildren(loadingRow(6));
  const query = { reported: "reported=true", all: "", hidden: "status=HIDDEN" }[reviewTab];
  try {
    const { data } = await Api.page("/admin/reviews?limit=50" + (query ? "&" + query : ""));
    fillRows(
      body,
      data.map((r) =>
        el(
          "tr",
          {},
          el(
            "td",
            { class: "x-wrap" },
            el("b", { text: stars(r.rating) }),
            el("br"),
            el("span", { text: r.comment || "No comment." }),
            r.reply ? el("div", { class: "review-reply" }, el("strong", { text: "Lawyer's reply" }), el("span", { text: r.reply.text })) : null,
          ),
          el("td", {}, r.lawyer.fullName),
          el("td", {}, r.client.fullName),
          el("td", { class: "x-wrap" }, r.report ? el("span", {}, el("b", { text: fmtDate(r.report.at) + ": " }), r.report.reason) : "—"),
          el("td", {}, pill(r.status)),
          el(
            "td",
            {},
            el(
              "div",
              { class: "acts" },
              r.status === "PUBLISHED"
                ? el(
                    "button",
                    { type: "button", class: "btn btn-bad btn-sm", onclick: (e) => moderateReview(e.currentTarget, r, "HIDDEN") },
                    icon("eye-off", "sm"),
                    "Hide",
                  )
                : null,
              r.status === "HIDDEN"
                ? el(
                    "button",
                    { type: "button", class: "btn btn-ok btn-sm", onclick: (e) => moderateReview(e.currentTarget, r, "PUBLISHED") },
                    icon("eye", "sm"),
                    "Publish",
                  )
                : null,
              r.report && r.status === "PUBLISHED"
                ? el(
                    "button",
                    { type: "button", class: "btn btn-ghost btn-sm", onclick: (e) => moderateReview(e.currentTarget, r, "PUBLISHED") },
                    "Keep & close report",
                  )
                : null,
            ),
          ),
        ),
      ),
      6,
      { reported: "No reported reviews. Nothing to check.", hidden: "No hidden reviews." }[reviewTab] || "No reviews yet.",
    );
  } catch (err) {
    body.replaceChildren(errorRow(6, err, loadAdminReviews));
  }
}
async function moderateReview(button, r, status) {
  const keeping = status === r.status;
  const reason = await promptText({
    title: keeping ? "Keep this review?" : status === "HIDDEN" ? "Hide this review?" : "Publish this review again?",
    text: keeping
      ? "The report is closed and " + r.lawyer.fullName + " is told."
      : status === "HIDDEN"
        ? "The client is told and the lawyer's rating is recalculated."
        : "The lawyer's rating is recalculated.",
    label: "Note (optional)",
    required: false,
    confirmText: keeping ? "Keep review" : status === "HIDDEN" ? "Hide" : "Publish",
    danger: status === "HIDDEN",
  });
  if (reason === null) return;
  try {
    await withBusy(button, () => Api.patch("/admin/reviews/" + r.id + "/status", { status, ...(reason && { reason }) }));
    toast(keeping ? "Report closed" : status === "HIDDEN" ? "Review hidden" : "Review published");
    loadAdminReviews();
    refreshAdminBadges();
  } catch (err) {
    alertError(err);
  }
}

// ---------- admin: practice areas (specializations) ----------
async function loadAdminSpecs() {
  const body = $("#aSpecsBody");
  body.replaceChildren(loadingRow(4));
  try {
    const list = await Api.get("/admin/specializations");
    fillRows(
      body,
      list.map((sp) =>
        el(
          "tr",
          {},
          el("td", {}, el("b", { text: sp.name })),
          el("td", {}, el("code", { text: sp.slug })),
          el("td", {}, String(sp.lawyerCount)),
          el(
            "td",
            {},
            el(
              "div",
              { class: "acts" },
              el("button", { type: "button", class: "btn btn-ghost btn-sm", onclick: () => openSpecForm(sp) }, icon("pencil", "sm"), "Rename"),
              el(
                "button",
                {
                  type: "button",
                  class: "btn btn-bad btn-sm",
                  disabled: sp.lawyerCount > 0,
                  title: sp.lawyerCount > 0 ? "Used by " + sp.lawyerCount + " lawyer(s)" : "",
                  onclick: (e) => deleteSpec(e.currentTarget, sp),
                },
                icon("trash-2", "sm"),
                "Delete",
              ),
            ),
          ),
        ),
      ),
      4,
      "No practice areas yet.",
    );
  } catch (err) {
    body.replaceChildren(errorRow(4, err, loadAdminSpecs));
  }
}

function openSpecForm(spec) {
  const name = el("input", {
    class: "form-control shadow-none",
    id: "specName",
    maxlength: "80",
    value: spec ? spec.name : "",
    placeholder: "e.g. Maritime Law",
  });
  const form = el(
    "form",
    { novalidate: true },
    el("h3", { class: "x-mb-12", text: spec ? "Rename practice area" : "Add practice area" }),
    el("div", { class: "mb-3" }, el("label", { for: "specName", text: "Name" }), name),
    el("div", { class: "x-actions" }, modalCancelButton(), el("button", { type: "submit", class: "btn btn-primary", text: spec ? "Save" : "Add" })),
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const value = name.value.trim();
    if (value.length < 2) return setFieldState(name, "Please enter at least 2 characters.");
    try {
      await withBusy($("[type='submit']", form), () =>
        spec ? Api.patch("/admin/specializations/" + spec.id, { name: value }) : Api.post("/admin/specializations", { name: value }),
      );
      closeModal();
      specializations = null; // filters and the lawyer profile form reload the list
      toast(spec ? "Practice area renamed" : "Practice area added");
      loadAdminSpecs();
    } catch (err) {
      setFieldState(name, err.message);
    }
  });
  openModal(el("div", { class: "portal-modal" }, form));
  name.focus();
}

async function deleteSpec(button, spec) {
  if (!(await confirmAction("Delete " + spec.name + "?", "No lawyer uses it. This cannot be undone.", "Delete"))) return;
  try {
    await withBusy(button, () => Api.delete("/admin/specializations/" + spec.id));
    specializations = null;
    toast("Practice area deleted");
    loadAdminSpecs();
  } catch (err) {
    alertError(err);
  }
}
