/* ==========================================================================
   Law Pulse — directory.js  (4 من 13)
   Find Lawyer: البحث والفلاتر والترتيب والصفحات، وكروت المحامين، وبروفايل المحامي.
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

/* ==========================================================================
   6. Client: lawyer directory + profiles (verified lawyers from the database)
   ========================================================================== */
let selectedLawyer = null; // lawyer id
let directoryArea = "";
let directoryTimer = null;
let directoryPage = 1;
let directoryRequest = 0; // ignore answers to older searches
const DIRECTORY_LIMIT = 12;
let specializations = null;

/** قايمة التخصصات (بتتجاب مرة واحدة وتتحفظ). */
async function getSpecializations() {
  if (!specializations) specializations = await Api.get("/specializations");
  return specializations;
}

/** صورة دايرة فيها الحروف الأولى، لما المحامي مالوش صورة. */
function fallbackAvatar(name) {
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'>" +
    "<rect width='100%' height='100%' fill='#0a0a0a'/>" +
    "<text x='50%' y='50%' fill='#c59b27' font-size='72' font-family='Arial' font-weight='700' " +
    "text-anchor='middle' dominant-baseline='central'>" +
    getInitials(name) +
    "</text></svg>";
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
/** يحط صورة المحامي، ولو فشلت يحط الحروف الأولى. */
function setAvatar(img, name, photoUrl) {
  img.alt = name;
  img.onerror = null;
  if (photoUrl) {
    img.onerror = () => {
      img.onerror = null;
      img.src = fallbackAvatar(name);
    };
    img.src = photoUrl;
  } else {
    img.src = fallbackAvatar(name);
  }
}
const MODE_LABELS = { ONLINE: "Online", IN_PERSON: "In person", BOTH: "Online / In person" };
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** أزرار التخصصات في Find Lawyer. */
async function setupDirectoryFilters() {
  const box = $("#practiceFilters");
  try {
    const list = await getSpecializations();
    box.replaceChildren(
      el("button", { type: "button", class: "active", "data-area": "", text: "All" }),
      ...list.filter((s) => s.lawyerCount > 0).map((s) => el("button", { type: "button", "data-area": s.slug, text: s.name })),
    );
  } catch {
    /* the name search still works */
  }
  setupButtonGroup("#practiceFilters button", (btn) => {
    directoryArea = btn.dataset.area;
    directoryPage = 1;
    loadDirectory();
  });
}

/** البحث بالاسم، والترتيب، وأزرار الصفحات. */
function setupLawyerSearch() {
  $("#lawyerSearch").addEventListener("input", () => {
    clearTimeout(directoryTimer);
    directoryTimer = setTimeout(() => {
      directoryPage = 1;
      loadDirectory();
    }, 250);
  });
  $("#lawyerSort").addEventListener("change", () => {
    directoryPage = 1;
    loadDirectory();
  });
  $("#lawyerPrev").addEventListener("click", () => {
    if (directoryPage > 1) {
      directoryPage -= 1;
      loadDirectory().then(scrollToTop);
    }
  });
  $("#lawyerNext").addEventListener("click", () => {
    directoryPage += 1;
    loadDirectory().then(scrollToTop);
  });
}

/** يجيب المحامين من /lawyers/search بالفلاتر الحالية ويرسم الكروت والصفحات. */
async function loadDirectory() {
  const grid = $("#lawyerGrid");
  const notFound = $("#lawyerNotFound");
  const pager = $("#lawyerPager");
  const q = $("#lawyerSearch").value.trim();
  const params = new URLSearchParams({ limit: String(DIRECTORY_LIMIT), page: String(directoryPage), sort: $("#lawyerSort").value });
  if (q) params.set("q", q);
  if (directoryArea) params.set("specialization", directoryArea);
  const requestId = ++directoryRequest;
  notFound.classList.add("hidden");
  grid.setAttribute("aria-busy", "true");
  if (!grid.children.length) grid.replaceChildren(el("div", { class: "col-12" }, emptyBlock("Loading lawyers…")));
  try {
    const { data, meta } = await Api.page("/lawyers/search?" + params);
    if (requestId !== directoryRequest) return; // a newer search is on its way
    if (!data.length && directoryPage > 1) {
      directoryPage = 1;
      return loadDirectory();
    }
    grid.replaceChildren(...data.map(directoryCard));
    notFound.classList.toggle("hidden", data.length !== 0);
    setText("lawyerCount", meta.total ? meta.total + (meta.total === 1 ? " lawyer" : " lawyers") : "");
    pager.classList.toggle("hidden", !meta.totalPages || meta.totalPages <= 1);
    setText("lawyerPageInfo", "Page " + meta.page + " of " + (meta.totalPages || 1));
    $("#lawyerPrev").disabled = meta.page <= 1;
    $("#lawyerNext").disabled = !meta.totalPages || meta.page >= meta.totalPages;
  } catch (err) {
    if (requestId !== directoryRequest) return;
    pager.classList.add("hidden");
    grid.replaceChildren(el("div", { class: "col-12" }, errorBlock(err, loadDirectory)));
  } finally {
    if (requestId === directoryRequest) grid.removeAttribute("aria-busy");
  }
}

/**
 * كارت محامي واحد من القالب t-directory-card.
 * @param {Object} lawyer  محامي جاي من الـ API
 */
function directoryCard(lawyer) {
  const card = clone("t-directory-card");
  setAvatar(slot(card, "photo"), lawyer.fullName, lawyer.photoUrl);
  setSlotText(card, "name", lawyer.fullName);
  setSlotText(card, "title", lawyer.title || "Lawyer");
  setSlotText(card, "location", lawyer.location || "Egypt");
  const view = slot(card, "view");
  view.setAttribute("aria-label", "View profile of " + lawyer.fullName);
  view.addEventListener("click", () => openLawyerProfile(lawyer.id));
  return card;
}

/** يفتح بروفايل المحامي ويفتكره (localStorage) لو حصل refresh. */
function openLawyerProfile(id) {
  selectedLawyer = id;
  try {
    localStorage.setItem("lp_selected_lawyer", String(id));
  } catch {
    /* ignore */
  }
  navigate("profile");
}

function hoursText(slots) {
  if (!slots.length) return "No hours published yet.";
  const byDay = {};
  slots.forEach((s) => (byDay[s.weekday] = (byDay[s.weekday] ? byDay[s.weekday] + ", " : "") + s.startTime + "–" + s.endTime));
  return Object.keys(byDay)
    .map((d) => DAY_NAMES[d].slice(0, 3) + " " + byDay[d])
    .join(" · ");
}

/** يرسم صفحة البروفايل: البيانات، المواعيد، والتقييمات. */
async function renderLawyerProfile(id) {
  $("#profileAbout").textContent = "Loading…";
  try {
    const [p, hours, reviews] = await Promise.all([
      Api.get("/lawyers/" + id),
      Api.get("/lawyers/" + id + "/availability").catch(() => ({ slots: [] })),
      Api.page("/lawyers/" + id + "/reviews?limit=6").catch(() => ({ data: [], meta: {} })),
    ]);
    setAvatar($("#profileImage"), p.fullName, p.photoUrl);
    $("#profileName").textContent = p.fullName;
    $("#profileRole").textContent = (p.title || "Lawyer") + " • " + (p.location || "Egypt");
    $("#profileRating").textContent = p.ratingCount ? "★ " + p.ratingAvg.toFixed(1) + " (" + p.ratingCount + " reviews)" : "";
    $("#profileAbout").textContent = p.bio || "This lawyer has not written a description yet.";
    $("#profileExperience").textContent = p.yearsExperience != null ? p.yearsExperience + " years" : "—";
    $("#profileLanguages").textContent = p.languages || "—";
    $("#profileResponseTime").textContent = p.responseTime || "—";
    $("#profileConsultation").textContent = MODE_LABELS[p.consultationMode] || "—";
    $("#profileLocation").textContent = p.location || "Egypt";
    $("#profileFee").textContent = p.consultationFee ? money(p.consultationFee, p.currency) : "Not set";
    $("#profilePracticeAreas").replaceChildren(...p.specializations.map((s) => el("span", { text: s.name })));
    $("#profileHours").replaceChildren(
      ...(hours.slots.length
        ? groupSlots(hours.slots).map(([day, text]) => el("div", {}, el("span", { text: day }), el("strong", { text })))
        : [emptyBlock("No hours published yet.")]),
    );
    const summary = reviews.meta.summary;
    $("#profileReviewSummary").textContent =
      summary && summary.count ? summary.average.toFixed(1) + " ★ from " + summary.count + " review(s)" : "No reviews yet.";
    $("#profileReviews").replaceChildren(...reviews.data.map((r) => reviewCard(r)));
    $("#consultationLawyerName").textContent = p.fullName;
    $("#consultationHours").textContent =
      "Available (Cairo time): " + hoursText(hours.slots) + (p.consultationFee ? " · Fee " + money(p.consultationFee, p.currency) : "");
  } catch (err) {
    $("#profileAbout").textContent = err.status === 404 ? "This lawyer is no longer available." : err.message;
  }
}
function groupSlots(slots) {
  const byDay = new Map();
  slots.forEach((s) => byDay.set(s.weekday, (byDay.get(s.weekday) ? byDay.get(s.weekday) + ", " : "") + s.startTime + " – " + s.endTime));
  return [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([d, text]) => [DAY_NAMES[d], text]);
}
/** كارت تقييم واحد (ومعاه رد المحامي لو موجود). */
function reviewCard(r, actions) {
  return el(
    "div",
    { class: "col-md-4" },
    el(
      "div",
      { class: "review-card bg-white border rounded-3 h-100" },
      el("div", { class: "review-top" }, el("strong", { text: r.reviewer }), el("span", { text: stars(r.rating) })),
      el("p", { text: r.comment || "No comment." }),
      r.reply
        ? el(
            "div",
            { class: "review-reply" },
            el("strong", { text: "Reply from " + (r.lawyer ? r.lawyer.fullName : "the lawyer") }),
            el("span", { text: r.reply.text }),
          )
        : null,
      el("small", {
        text: fmtDate(r.createdAt) + (r.status === "HIDDEN" ? " • Hidden by moderation" : "") + (r.report ? " • Reported, waiting for an admin" : ""),
      }),
      actions || null,
    ),
  );
}

/* Lawyer: reply to a review or ask admins to check it. */
function lawyerReviewActions(r) {
  const acts = [
    el(
      "button",
      { type: "button", class: "btn btn-light border btn-sm", onclick: () => replyToReview(r) },
      icon("message-square", "sm"),
      r.reply ? "Edit reply" : "Reply",
    ),
  ];
  if (r.reply)
    acts.push(el("button", { type: "button", class: "btn btn-ghost btn-sm", onclick: (e) => removeReviewReply(e.currentTarget, r) }, "Remove reply"));
  if (!r.report && r.status !== "HIDDEN")
    acts.push(el("button", { type: "button", class: "btn btn-ghost btn-sm", onclick: () => reportReview(r) }, icon("flag", "sm"), "Report"));
  return el("div", { class: "review-acts" }, ...acts);
}
async function replyToReview(r) {
  const text = await promptText({
    title: r.reply ? "Edit your reply" : "Reply to " + r.reviewer,
    text: "Your reply is public on your profile.",
    label: "Reply",
    minLength: 3,
    maxLength: 1000,
    initial: r.reply ? r.reply.text : "",
    confirmText: "Save reply",
  });
  if (text === null) return;
  try {
    await Api.put("/lawyers/reviews/" + r.id + "/reply", { reply: text });
    toast("Reply saved");
    loadLawyerRating();
  } catch (err) {
    alertError(err);
  }
}
async function removeReviewReply(button, r) {
  if (!(await confirmAction("Remove your reply?", "It will no longer show on your profile.", "Remove"))) return;
  try {
    await withBusy(button, () => Api.delete("/lawyers/reviews/" + r.id + "/reply"));
    toast("Reply removed");
    loadLawyerRating();
  } catch (err) {
    alertError(err);
  }
}
async function reportReview(r) {
  const reason = await promptText({
    title: "Report this review?",
    text: "An admin will check it. It stays visible until they decide.",
    label: "What is wrong with it?",
    minLength: 10,
    confirmText: "Report",
    danger: true,
  });
  if (reason === null) return;
  try {
    await Api.post("/lawyers/reviews/" + r.id + "/report", { reason });
    toast("Review reported");
    loadLawyerRating();
  } catch (err) {
    alertError(err);
  }
}

async function renderConsultationHeader(id) {
  if ($("#consultationLawyerName").dataset.id === String(id)) return;
  $("#consultationLawyerName").dataset.id = String(id);
  renderLawyerProfile(id);
}

/** يفتح فورم الحجز للمحامي المختار. */
function bookSelectedLawyer() {
  if (!selectedLawyer) {
    toast("Choose a lawyer first");
    return navigate("lawyers");
  }
  navigate("consultation");
}
