/* ==========================================================================
   Law Pulse — lawyer.js  (10 من 13)
   صفحات المحامي: الداشبورد والطلبات، القضايا، المواعيد، التقييمات، البروفايل والتوثيق، الإسكرو.
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

/* ==========================================================================
   9. Lawyer pages
   ========================================================================== */
let lawyerStatus = null; // verification status of the logged-in lawyer
const isApprovedLawyer = () => lawyerStatus === "APPROVED";
function notApprovedMessage() {
  return lawyerStatus === "PENDING"
    ? "Your documents are being reviewed. Requests appear here once an admin approves your account."
    : "Complete My Profile and submit your bar card to start receiving requests.";
}

async function refreshLawyerBadge() {
  try {
    const d = await Api.get("/lawyers/dashboard");
    lawyerStatus = d.verificationStatus;
    setCount("cntRequests", d.stats.pendingRequests);
    $("#cntVerification").classList.toggle("hidden", d.verificationStatus === "APPROVED");
  } catch {
    /* badge is optional */
  }
}

let lawyerRequestStatus = "PENDING";
function setupLawyerRequestTabs() {
  setupButtonGroup("#lRequestTabs button", (btn) => {
    lawyerRequestStatus = btn.dataset.status;
    loadLawyerDashboard();
  });
}

function requestDetails(r) {
  const contact = r.client.email
    ? [
        el("p", { class: "mb-1" }, el("strong", { text: "Email: " }), r.client.email),
        el("p", { class: "mb-1" }, el("strong", { text: "Phone: " }), r.client.phone || "—"),
      ]
    : [el("p", { class: "small text-secondary mb-1", text: "Contact details are shared after you accept the request." })];
  const docs = r.documents.length
    ? r.documents.map((d) =>
        el(
          "div",
          { class: "d-flex justify-content-between align-items-center gap-2 mb-1" },
          el("span", { text: d.originalName + " • " + fileSize(d.sizeBytes) }),
          el(
            "button",
            {
              type: "button",
              class: "btn btn-light border btn-sm",
              onclick: () => Api.download("/documents/" + d.id + "/download", d.originalName).catch(alertError),
            },
            "Download",
          ),
        ),
      )
    : [el("p", { class: "small text-secondary mb-0", text: "No documents attached." })];
  openModal(
    el(
      "div",
      { class: "text-start" },
      el("h3", { text: r.subject || r.issueLabel + " consultation" }),
      el("p", { class: "text-secondary mb-2", text: r.issueLabel + " • " + (MODE_LABELS[r.mode] || "") + " • " + fmtDateTime(r.requestedStart) }),
      pill(r.isExpired ? "EXPIRED" : r.status),
      el("div", { class: "divider" }),
      el("h5", { text: "Client" }),
      el("p", { class: "mb-1" }, el("strong", { text: r.client.fullName }), r.client.city ? " • " + r.client.city : ""),
      ...contact,
      el("div", { class: "divider" }),
      el("h5", { text: "Description" }),
      el("p", { class: "x-prewrap", text: r.description }),
      r.responseNote ? el("p", { class: "small text-secondary", text: "Your note: " + r.responseNote }) : null,
      el("h5", { text: "Documents" }),
      ...docs,
      el("div", { class: "mt-3 text-end" }, el("button", { type: "button", class: "btn btn-dark law-btn rounded-3", onclick: closeModal }, "Close")),
    ),
  );
}

/** داشبورد المحامي: الأرقام، الطلبات (حسب التاب)، ومواعيد النهارده. */
async function loadLawyerDashboard() {
  const body = $("#lRequestsBody");
  body.replaceChildren(loadingRow(5));
  try {
    const d = await Api.get("/lawyers/dashboard");
    lawyerStatus = d.verificationStatus;
    setText("lStatActive", d.stats.activeCases);
    setText("lStatActiveSub", d.stats.updatedToday + " updated today");
    setText("lStatRating", d.rating.count ? d.rating.average.toFixed(1) + " ⭐" : "New");
    setText("lStatPending", d.stats.pendingRequests);
    setText("lStatPendingSub", d.stats.newRequestsToday + " new today");
    setCount("cntRequests", d.stats.pendingRequests);
    $("#cntVerification").classList.toggle("hidden", isApprovedLawyer());
    setText("lEscAvailable", money(d.escrow.available, d.escrow.currency));
    setText("lEscPending", money(d.escrow.held, d.escrow.currency));
    setText("lEscTotal", money(d.escrow.released, d.escrow.currency));

    if (!isApprovedLawyer()) {
      body.replaceChildren(
        el(
          "tr",
          {},
          el(
            "td",
            { colspan: 5 },
            el(
              "div",
              { class: "empty-state" },
              el("span", { text: notApprovedMessage() }),
              el("a", { class: "btn btn-light border btn-sm", href: "#lawyer-profile", text: "Open My Profile" }),
            ),
          ),
        ),
      );
      $("#lToday").replaceChildren(emptyBlock("Nothing scheduled for today."));
      return;
    }

    const query = "limit=20" + (lawyerRequestStatus ? "&status=" + lawyerRequestStatus : "");
    const [requests, schedule] = await Promise.all([Api.page("/lawyers/consultations?" + query), Api.get("/lawyers/schedule?days=14")]);
    fillRows(
      body,
      requests.data.map((r) =>
        el(
          "tr",
          {},
          el("td", {}, buildWho(r.client.fullName, MODE_LABELS[r.mode])),
          el(
            "td",
            { title: r.description },
            r.subject ? el("div", {}, el("strong", { text: r.subject }), el("br"), el("small", { class: "text-secondary", text: r.issueLabel })) : r.issueLabel,
          ),
          el("td", {}, fmtDateTime(r.requestedStart)),
          el("td", {}, pill(r.isExpired ? "EXPIRED" : r.status)),
          el(
            "td",
            {},
            el(
              "div",
              { class: "acts" },
              el("button", { type: "button", class: "btn btn-ghost btn-sm", onclick: () => requestDetails(r) }, icon("eye", "sm"), "Details"),
              r.status === "PENDING" && !r.isExpired
                ? el(
                    "button",
                    { type: "button", class: "btn btn-ok btn-sm", onclick: (e) => decideRequest(e.currentTarget, r, "ACCEPT") },
                    icon("check", "sm"),
                    "Accept",
                  )
                : null,
              r.status === "PENDING"
                ? el(
                    "button",
                    { type: "button", class: "btn btn-bad btn-sm", onclick: (e) => decideRequest(e.currentTarget, r, "REJECT") },
                    icon("x", "sm"),
                    "Decline",
                  )
                : null,
              r.status === "ACCEPTED" && new Date(r.requestedStart) > new Date()
                ? el("button", { type: "button", class: "btn btn-bad btn-sm", onclick: (e) => lawyerCancel(e.currentTarget, r) }, icon("x", "sm"), "Cancel")
                : null,
            ),
          ),
        ),
      ),
      5,
      { PENDING: "No pending requests. You are all caught up.", ACCEPTED: "No accepted consultations yet." }[lawyerRequestStatus] ||
        "No consultation requests yet.",
    );
    renderSchedule($("#lToday"), schedule.today, "Nothing scheduled for today.", (a) => fmtClock(a.startsAt));
  } catch (err) {
    body.replaceChildren(errorRow(5, err, loadLawyerDashboard));
  }
}

async function lawyerCancel(button, c) {
  const reason = await promptText({
    title: "Cancel this consultation?",
    text: c.client.fullName + " will be notified, the case is closed and the appointment cancelled. If it was paid, the Law Pulse team handles the refund.",
    label: "Reason for the client",
    minLength: 5,
    confirmText: "Cancel consultation",
    danger: true,
  });
  if (reason === null) return;
  try {
    await withBusy(button, () => Api.patch("/lawyers/consultations/" + c.id + "/cancel", { reason }));
    toast("Consultation cancelled");
    loadLawyerDashboard();
  } catch (err) {
    alertError(err);
  }
}

/** قبول أو رفض طلب استشارة. */
async function decideRequest(button, request, decision) {
  let note;
  if (decision === "REJECT") {
    note = await promptText({
      title: "Decline this request?",
      text: request.client.fullName + " will be notified.",
      label: "Message to the client (optional)",
      required: false,
      confirmText: "Decline",
      danger: true,
    });
    if (note === null) return;
  }
  try {
    await withBusy(button, () => Api.patch("/lawyers/consultations/" + request.id + "/respond", { decision, ...(note && { note }) }));
    toast(decision === "ACCEPT" ? "Request accepted — case opened for " + request.client.fullName : "Request declined");
    loadLawyerDashboard();
  } catch (err) {
    alertError(err);
  }
}

function renderSchedule(container, items, emptyText, badge) {
  container.replaceChildren(
    ...(items.length
      ? items.map((a) =>
          el(
            "div",
            {},
            el("span", {}, badge(a)),
            el("div", {}, el("strong", { text: a.client.fullName }), el("small", { text: (a.label || "Appointment") + " • " + (MODE_LABELS[a.mode] || "") })),
          ),
        )
      : [emptyBlock(emptyText)]),
  );
}

const CASE_NEXT = { OPEN: ["IN_PROGRESS", "CLOSED"], IN_PROGRESS: ["UNDER_REVIEW", "CLOSED"], UNDER_REVIEW: ["IN_PROGRESS", "CLOSED"], CLOSED: [] };

/** قضايا المحامي، ومنها زرار "Meeting done" بعد الميعاد. */
async function loadLawyerCases() {
  const body = $("#lCasesBody");
  body.replaceChildren(loadingRow(5));
  if (lawyerStatus === null) await refreshLawyerBadge();
  if (!isApprovedLawyer()) {
    ["lCaseActive", "lCaseReview", "lCaseDone"].forEach((id) => setText(id, "0"));
    body.replaceChildren(emptyRow(5, notApprovedMessage()));
    $("#lDeadlines").replaceChildren(emptyBlock("No upcoming deadlines."));
    return;
  }
  try {
    const [cases, accepted] = await Promise.all([Api.page("/lawyers/cases?limit=100"), Api.page("/lawyers/consultations?status=ACCEPTED&limit=100")]);
    const counts = cases.meta.counts || {};
    setText("lCaseActive", (counts.OPEN || 0) + (counts.IN_PROGRESS || 0));
    setText("lCaseReview", counts.UNDER_REVIEW || 0);
    setText("lCaseDone", counts.CLOSED || 0);
    const acceptedById = new Map(accepted.data.map((c) => [c.id, c]));

    fillRows(
      body,
      cases.data.map((c) => {
        const select = el(
          "select",
          { class: "mini-select", "aria-label": "Status of " + c.title + " for " + c.client.fullName, disabled: c.status === "CLOSED" },
          el("option", { value: c.status, selected: true, text: STATUS[c.status][0] }),
          ...CASE_NEXT[c.status].map((s) => el("option", { value: s, text: "→ " + STATUS[s][0] })),
        );
        select.addEventListener("change", () => updateCaseStatus(c, select));
        const consultation = acceptedById.get(c.consultationId);
        const canComplete = consultation && new Date(consultation.requestedStart) <= new Date();
        return el(
          "tr",
          {},
          el("td", {}, el("strong", { text: c.client.fullName })),
          el("td", {}, c.title),
          el("td", {}, pill(c.status)),
          el("td", {}, (c.nextAction || "—") + (c.dueDate ? " • " + fmtShortDate(c.dueDate) : "")),
          el(
            "td",
            {},
            el(
              "div",
              { class: "acts" },
              select,
              canComplete
                ? el(
                    "button",
                    {
                      type: "button",
                      class: "btn btn-ok btn-sm",
                      title: "The meeting took place",
                      onclick: (e) => completeConsultation(e.currentTarget, consultation),
                    },
                    icon("check", "sm"),
                    "Meeting done",
                  )
                : null,
            ),
          ),
        );
      }),
      5,
      "No cases yet. Accept a consultation request to open one.",
    );

    const deadlines = cases.data
      .filter((c) => c.dueDate && c.status !== "CLOSED")
      .sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
      .slice(0, 3);
    $("#lDeadlines").replaceChildren(
      ...(deadlines.length
        ? deadlines.map((c) => el("div", {}, el("strong", { text: fmtShortDate(c.dueDate) }), el("span", { text: c.client.fullName + " — " + c.nextAction })))
        : [emptyBlock("No upcoming deadlines.")]),
    );
  } catch (err) {
    body.replaceChildren(errorRow(5, err, loadLawyerCases));
  }
}

async function updateCaseStatus(legalCase, select) {
  const next = select.value;
  if (next === "CLOSED" && !(await confirmAction("Close this case?", "Closing is final and cancels its future appointments.", "Close case"))) {
    select.value = legalCase.status;
    return;
  }
  select.disabled = true;
  try {
    await Api.patch("/cases/" + legalCase.id + "/status", { status: next });
    toast(legalCase.client.fullName + " — " + STATUS[next][0]);
    loadLawyerCases();
  } catch (err) {
    select.value = legalCase.status;
    select.disabled = false;
    alertError(err);
  }
}

async function completeConsultation(button, consultation) {
  const ok = await confirmAction(
    "Mark the meeting as done?",
    "The client can then leave a review, and the payment can be released by the Law Pulse team.",
    "Mark done",
  );
  if (!ok) return;
  try {
    await withBusy(button, () => Api.patch("/lawyers/consultations/" + consultation.id + "/complete"));
    toast("Consultation completed");
    loadLawyerCases();
  } catch (err) {
    alertError(err);
  }
}

let availability = [];
async function loadLawyerSchedule() {
  const list = $("#lUpcoming");
  list.replaceChildren(emptyBlock("Loading…"));
  try {
    const hours = await Api.get("/lawyers/availability");
    availability = hours.slots;
    renderAvailability();
    if (lawyerStatus === null) await refreshLawyerBadge();
    if (!isApprovedLawyer()) {
      list.replaceChildren(emptyBlock(notApprovedMessage()));
      $("#caseSelect").replaceChildren(el("option", { value: "", text: "No open cases" }));
      return;
    }
    const [cases, schedule] = await Promise.all([Api.page("/lawyers/cases?limit=100"), Api.get("/lawyers/schedule?days=30")]);
    const select = $("#caseSelect");
    const current = select.value;
    const open = cases.data.filter((c) => c.status !== "CLOSED");
    select.replaceChildren(
      el("option", { value: "", text: open.length ? "Select case" : "No open cases" }),
      ...open.map((c) => el("option", { value: String(c.id), text: c.client.fullName + " — " + c.title })),
    );
    select.value = current;
    renderSchedule(list, schedule.upcoming, "No upcoming appointments.", (a) => [
      fmtDay(a.startsAt),
      el("br"),
      el("small", { text: fmtMonth(a.startsAt) + " " + fmtClock(a.startsAt) }),
    ]);
  } catch (err) {
    list.replaceChildren(errorBlock(err, loadLawyerSchedule));
  }
}
function renderAvailability() {
  const groups = groupSlots(availability);
  $("#availabilityGrid").replaceChildren(
    ...(groups.length
      ? groups.map(([day, text]) => el("div", {}, el("strong", { text: day }), el("span", { text })))
      : [emptyBlock("No hours set yet. Clients cannot book you until you add some.")]),
  );
}
function openAvailabilityEditor() {
  const rows = DAY_NAMES.map((day, weekday) => {
    const first = availability.find((s) => s.weekday === weekday);
    const on = el("input", { type: "checkbox", id: "av-on-" + weekday, checked: Boolean(first) });
    const start = el("input", { type: "time", class: "form-control shadow-none", value: first ? first.startTime : "10:00", "aria-label": day + " start" });
    const end = el("input", {
      type: "time",
      class: "form-control shadow-none",
      value: first ? (first.endTime === "24:00" ? "23:59" : first.endTime) : "16:00",
      "aria-label": day + " end",
    });
    return {
      weekday,
      on,
      start,
      end,
      node: el(
        "div",
        { class: "d-flex align-items-center gap-2 mb-2" },
        on,
        el("label", { for: "av-on-" + weekday, class: "mb-0", style: "width:110px", text: day }),
        start,
        el("span", { text: "–" }),
        end,
      ),
    };
  });
  const multi = DAY_NAMES.some((_, d) => availability.filter((s) => s.weekday === d).length > 1);
  const errorBox = el("p", { class: "form-alert hidden" });
  const form = el(
    "form",
    { novalidate: true },
    el("h3", { class: "x-mb-12", text: "Weekly hours (Cairo time)" }),
    multi ? el("p", { class: "x-modal-p2", text: "Some days have more than one window; saving here keeps one window per day." }) : null,
    ...rows.map((r) => r.node),
    errorBox,
    el("div", { class: "x-actions" }, modalCancelButton(), el("button", { type: "submit", class: "btn btn-primary", text: "Save hours" })),
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const slots = rows
      .filter((r) => r.on.checked)
      .map((r) => ({ weekday: r.weekday, startTime: r.start.value, endTime: r.end.value === "23:59" ? "24:00" : r.end.value }));
    try {
      const saved = await withBusy($("[type='submit']", form), () => Api.put("/lawyers/availability", { slots }));
      availability = saved.slots;
      renderAvailability();
      closeModal();
      toast("Hours saved");
    } catch (err) {
      errorBox.textContent = err.message;
      errorBox.classList.remove("hidden");
    }
  });
  openModal(form);
}

async function loadLawyerRating() {
  const box = $("#rReviews");
  box.replaceChildren(el("div", { class: "col-12" }, emptyBlock("Loading…")));
  try {
    const reviews = await Api.page("/lawyers/reviews?limit=6");
    const s = reviews.meta.summary;
    setText("rOverall", s.count ? s.average.toFixed(1) + " ⭐" : "—");
    setText("rOverallSub", s.count ? "Based on " + s.count + " published review(s)." : "No reviews yet. Clients can review after a completed consultation.");
    setText("rReviewCount", s.count);
    $("#rBars").replaceChildren(
      ...[5, 4, 3, 2, 1].flatMap((n) => {
        const count = s.distribution[n] || 0;
        const pct = s.count ? Math.round((count / s.count) * 100) : 0;
        return [
          el("div", {}, el("span", { text: n + " star" + (n > 1 ? "s" : "") }), el("b", { text: count })),
          el("div", { class: "rating-bar" }, el("i", { style: "width:" + pct + "%" })),
        ];
      }),
    );
    box.replaceChildren(
      ...(reviews.data.length
        ? reviews.data.map((r) => reviewCard(r, lawyerReviewActions(r)))
        : [el("div", { class: "col-12" }, emptyBlock("No reviews yet."))]),
    );
    refreshIcons();

    if (lawyerStatus === null) await refreshLawyerBadge();
    if (isApprovedLawyer()) {
      const total = (status) => Api.page("/lawyers/consultations?status=" + status + "&limit=1").then((r) => r.meta.total);
      const [completed, acceptedNow, rejected] = await Promise.all([total("COMPLETED"), total("ACCEPTED"), total("REJECTED")]);
      setText("rCompleted", completed);
      const answered = completed + acceptedNow + rejected;
      setText("rAcceptRate", answered ? Math.round(((completed + acceptedNow) / answered) * 100) + "%" : "—");
    } else {
      setText("rCompleted", "0");
      setText("rAcceptRate", "—");
    }
  } catch (err) {
    box.replaceChildren(el("div", { class: "col-12" }, errorBlock(err, loadLawyerRating)));
  }
}

// ---------- own profile + verification ----------
let mySpecIds = new Set();
/** صفحة My Profile: البيانات، التخصصات، الصورة، والتوثيق. */
async function loadLawyerProfile() {
  try {
    const [{ user }, status, specs] = await Promise.all([Api.get("/lawyers/profile"), Api.get("/verification/status"), getSpecializations()]);
    const p = user.profile;
    lawyerStatus = status.status;
    $("#cntVerification").classList.toggle("hidden", status.status === "APPROVED");
    const form = $("#lawyerProfileForm");
    form.dataset.exists = p.title && p.bio ? "1" : "";
    $("#lpTitle").value = p.title || "";
    $("#lpFee").value = p.consultationFee || "";
    $("#lpBio").value = p.bio || "";
    $("#lpYears").value = p.yearsExperience != null ? p.yearsExperience : "";
    $("#lpLanguages").value = p.languages || "";
    $("#lpLocation").value = p.location || "";
    $("#lpMode").value = p.consultationMode || "BOTH";
    $("#lpResponse").value = p.responseTime || "";
    renderOwnPhoto(user.fullName, p.photoUrl);
    mySpecIds = new Set(p.specializations.map((s) => s.id));
    $("#lpSpecs").replaceChildren(
      ...specs.map((s) => {
        const b = el("button", { type: "button", class: mySpecIds.has(s.id) ? "active" : "", "aria-pressed": String(mySpecIds.has(s.id)), text: s.name });
        b.addEventListener("click", () => {
          if (mySpecIds.has(s.id)) mySpecIds.delete(s.id);
          else if (mySpecIds.size >= 5) return toast("Choose at most 5 practice areas");
          else mySpecIds.add(s.id);
          b.classList.toggle("active", mySpecIds.has(s.id));
          b.setAttribute("aria-pressed", String(mySpecIds.has(s.id)));
        });
        return b;
      }),
    );
    renderVerification(status);
  } catch (err) {
    setText("verifyText", err.message);
  }
}

const VERIFY_TEXT = {
  DRAFT: ["Get verified", "Complete your profile and upload your bar association card, then submit them for review."],
  PENDING: ["Under review", "An admin is checking your documents. You will be notified when it is done."],
  APPROVED: ["You are verified", "Your profile is public and clients can book you."],
  REJECTED: ["Changes needed", "Your request was not approved. Update your documents and submit again."],
};
function renderVerification(status) {
  const [title, text] = VERIFY_TEXT[status.status];
  setText("verifyChip", STATUS[status.status][0]);
  setText("verifyTitle", title);
  setText("verifyText", text + (status.rejectionReason && status.status === "REJECTED" ? " Reason: " + status.rejectionReason : ""));
  const button = $("#verifySubmitBtn");
  button.classList.toggle("hidden", !["DRAFT", "REJECTED"].includes(status.status));
  button.disabled = !status.canSubmit;
  button.title = status.canSubmit ? "" : "Complete the checklist first";
  $("#verifyChecklist").replaceChildren(
    el("p", { text: (status.requirements.profileComplete ? "✓ " : "○ ") + "Profile with title, bio, fee and a practice area" }),
    el("p", { text: (status.requirements.hasBarCard ? "✓ " : "○ ") + "Bar association card uploaded" }),
  );
  $("#verifyDocs").replaceChildren(
    ...(status.documents.length
      ? status.documents.map((d) =>
          el(
            "div",
            {},
            el("span", {}, icon("file-check", "sm")),
            el(
              "div",
              {},
              el("strong", { text: d.originalName }),
              el("small", { text: d.type.replace("_", " ").toLowerCase() + " • " + fileSize(d.sizeBytes) + " • " + fmtDate(d.uploadedAt) }),
            ),
          ),
        )
      : [emptyBlock("No documents uploaded yet.")]),
  );
  $("#vdFile").disabled = status.status === "APPROVED" || status.status === "PENDING";
  refreshIcons();
}

let ownPhotoUrl = null;
async function renderOwnPhoto(name, photoUrl) {
  const img = $("#lpPhoto");
  $("#lpPhotoRemove").classList.toggle("hidden", !photoUrl);
  if (ownPhotoUrl) URL.revokeObjectURL(ownPhotoUrl);
  ownPhotoUrl = null;
  if (!photoUrl) return setAvatar(img, name);
  try {
    // The lawyer's own photo needs the access token (it is private until approval).
    ownPhotoUrl = await Api.blobUrl("/lawyers/profile/photo");
    img.src = ownPhotoUrl;
    img.alt = name;
  } catch {
    setAvatar(img, name);
  }
}

function setupLawyerProfile() {
  $("#lpPhotoFile").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return alertError(new Error("The photo must be 2 MB or smaller."), "Could not upload");
    const form = new FormData();
    form.append("file", file);
    try {
      toast("Uploading photo…");
      await Api.upload("/lawyers/profile/photo", form);
      toast("Photo updated");
      loadLawyerProfile();
    } catch (err) {
      alertError(err, "Could not upload");
    }
  });
  $("#lpPhotoRemove").addEventListener("click", async (e) => {
    if (!(await confirmAction("Remove your photo?", "Your initials will be shown instead.", "Remove"))) return;
    try {
      await withBusy(e.currentTarget, () => Api.delete("/lawyers/profile/photo"));
      toast("Photo removed");
      loadLawyerProfile();
    } catch (err) {
      alertError(err);
    }
  });

  $("#lawyerProfileForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const v = (id) => $("#" + id).value.trim();
    const body = {
      title: v("lpTitle"),
      bio: v("lpBio"),
      consultationFee: Number(v("lpFee")),
      specializationIds: [...mySpecIds],
      consultationMode: v("lpMode"),
      ...(v("lpYears") && { yearsExperience: Number(v("lpYears")) }),
      ...(v("lpLanguages") && { languages: v("lpLanguages") }),
      ...(v("lpLocation") && { location: v("lpLocation") }),
      ...(v("lpResponse") && { responseTime: v("lpResponse") }),
    };
    let bad = false;
    const check = (id, ok, msg) => {
      setFieldState($("#" + id), ok ? "" : msg);
      if (!ok) bad = true;
    };
    check("lpTitle", body.title.length >= 2, "Enter your professional title.");
    check("lpBio", body.bio.length >= 30, "Write at least 30 characters about yourself.");
    check("lpFee", body.consultationFee > 0, "Enter your consultation fee.");
    if (!body.specializationIds.length) {
      toast("Choose at least one practice area");
      bad = true;
    }
    if (bad) return;
    try {
      await withBusy($("[type='submit']", form), () => (form.dataset.exists ? Api.patch("/lawyers/profile", body) : Api.post("/lawyers/profile", body)));
      toast("Profile saved");
      loadLawyerProfile();
    } catch (err) {
      alertError(err, "Could not save");
    }
  });

  $("#vdFile").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const form = new FormData();
    form.append("type", $("#vdType").value);
    form.append("file", file);
    try {
      toast("Uploading " + file.name + "…");
      await Api.upload("/lawyers/verification-documents", form);
      toast("Document uploaded");
      loadLawyerProfile();
    } catch (err) {
      alertError(err, "Could not upload");
    }
  });

  $("#verifySubmitBtn").addEventListener("click", async (e) => {
    try {
      await withBusy(e.currentTarget, () => Api.post("/verification/submit"));
      alertSuccess("Submitted", "An admin will review your documents. You will be notified.");
      loadLawyerProfile();
    } catch (err) {
      alertError(err);
    }
  });
}

// ---------- premium + escrow (no fake money movement) ----------
async function loadLawyerPremium() {
  const button = $("#premiumBtn");
  try {
    const { user } = await Api.get("/lawyers/profile");
    const active = user.profile.isPremium;
    button.disabled = true;
    button.textContent = active ? "✓ Premium active" : "Coming soon";
    setText(
      "premiumNote",
      active ? (user.profile.premiumUntil ? "Active until " + fmtDate(user.profile.premiumUntil) + "." : "") : "Online subscriptions are not available yet.",
    );
  } catch {
    button.disabled = true;
  }
}

async function loadLawyerEscrow() {
  const body = $("#escBody");
  body.replaceChildren(loadingRow(4));
  try {
    const [{ balances }, tx] = await Promise.all([Api.get("/escrow/balance"), Api.page("/escrow/transactions?limit=50")]);
    const b = balances[0];
    setText("escAvailable", money(b.available, b.currency));
    setText("escPending", money(b.held, b.currency));
    setText("escTotal", money(b.released, b.currency));
    $("#withdrawBtn").disabled = true;
    setText(
      "withdrawNote",
      Number(b.available) > 0
        ? "Online withdrawals are not available yet. The Law Pulse team pays released funds to you directly."
        : "Released funds will appear here.",
    );
    fillRows(
      body,
      tx.data.map((t) =>
        el(
          "tr",
          {},
          el("td", {}, el("strong", { text: t.payment ? t.payment.ref : "—" }), el("small", { class: "x-sub-block", text: fmtDate(t.createdAt) })),
          el("td", {}, t.payment ? t.payment.client : "—"),
          el("td", {}, pill(t.type)),
          el("td", { class: "num" }, money(t.amount, t.currency)),
        ),
      ),
      4,
      "No escrow transactions yet.",
    );
  } catch (err) {
    body.replaceChildren(errorRow(4, err, loadLawyerEscrow));
  }
}
