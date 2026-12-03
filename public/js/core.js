/* ==========================================================================
   Law Pulse — core.js  (1 من 13)
   الأدوات المشتركة: الإعدادات، $ و $$ و el، التواريخ والفلوس، الرسايل، الجداول، المودال.
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

// ---------- Settings you may want to change ----------
const CONFIG = {
  PRELOADER_MS: 1200, // minimum time the preloader stays on screen
  TIMEZONE: "Africa/Cairo", // lawyer hours and all displayed times
};

/* ==========================================================================
   1. Small helpers
   ========================================================================== */
function $(selector, root = document) {
  return root.querySelector(selector);
}
/**
 * كل العناصر اللي تطابق الـ selector كـ Array (اختصار لـ querySelectorAll).
 * @param {string} selector
 * @param {ParentNode} [root=document]
 * @returns {Element[]}
 */
function $$(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}
/**
 * نسخة جديدة من <template> بالـ id بتاعه.
 * @param {string} templateId
 * @returns {DocumentFragment}
 */
function clone(templateId) {
  return document.getElementById(templateId).content.cloneNode(true);
}
/**
 * زي clone بس بيرجّع أول عنصر جوه القالب.
 * @param {string} templateId
 * @returns {Element}
 */
function cloneEl(templateId) {
  return clone(templateId).firstElementChild;
}
/**
 * العنصر اللي عليه data-slot="name" جوه root.
 * @param {ParentNode} root
 * @param {string} name
 */
function slot(root, name) {
  return root.querySelector('[data-slot="' + name + '"]');
}
/** يحط نص (آمن، textContent) في data-slot معيّن. */
function setSlotText(root, name, value) {
  slot(root, name).textContent = value;
}
/** يرسم أيقونات Lucide الجديدة اللي اتضافت للصفحة. */
function refreshIcons() {
  if (window.lucide) window.lucide.createIcons();
}
/** الحروف الأولى من الاسم ("Mona Adel" -> "MA"). */
function getInitials(name) {
  return (
    String(name || "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0])
      .join("")
      .toUpperCase() || "LP"
  );
}
function capitalize(text) {
  const s = String(text || "");
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}
function scrollToTop() {
  window.scrollTo({ top: 0, behavior: "instant" });
}
function newKey() {
  return window.crypto && crypto.randomUUID ? crypto.randomUUID() : "k" + Date.now() + Math.random().toString(36).slice(2);
}

// el("div", { class: "x", text: "hi", onclick: fn }, child1, child2)
function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2), value);
    } else node.setAttribute(key, value === true ? "" : value);
  });
  children.flat().forEach((child) => {
    if (child == null || child === false) return;
    node.append(child instanceof Node ? child : String(child));
  });
  return node;
}
/** أيقونة Lucide (عنصر <i data-lucide>). */
function icon(name, size) {
  return el("i", { "data-lucide": name, class: "ic" + (size ? " " + size : "") });
}

// ---------- time (everything is shown in Cairo time, like the lawyers' hours) ----------
function toDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + "T12:00:00Z") : new Date(value);
}
const fmt = (opts) => new Intl.DateTimeFormat("en-US", { timeZone: CONFIG.TIMEZONE, ...opts });
/** تاريخ بتوقيت القاهرة، مثلًا "Nov 30, 2026". */
function fmtDate(value) {
  return value ? fmt({ month: "short", day: "2-digit", year: "numeric" }).format(toDate(value)) : "—";
}
function fmtShortDate(value) {
  return value ? fmt({ day: "2-digit", month: "short" }).format(toDate(value)) : "—";
}
function fmtClock(value) {
  return value ? fmt({ hour: "2-digit", minute: "2-digit" }).format(new Date(value)) : "";
}
/** تاريخ + ساعة بتوقيت القاهرة. */
function fmtDateTime(value) {
  return value ? fmtDate(value) + " • " + fmtClock(value) : "—";
}
function fmtDay(value) {
  return fmt({ day: "2-digit" }).format(new Date(value));
}
function fmtMonth(value) {
  return fmt({ month: "short" }).format(new Date(value)).toUpperCase();
}
/** "من قد إيه": now / 5m / 3h / 2d. */
function fmtAgo(iso) {
  if (!iso) return "";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "now";
  if (minutes < 60) return minutes + "m";
  if (minutes < 1440) return Math.round(minutes / 60) + "h";
  return Math.round(minutes / 1440) + "d";
}
/** "2026-12-01" + "14:30" read as Cairo wall-clock time -> ISO instant. */
function cairoToIso(date, time) {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi);
  const offsetAt = (instant) => {
    const p = Object.fromEntries(
      fmt({ year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        .formatToParts(new Date(instant))
        .map((x) => [x.type, x.value]),
    );
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - instant;
  };
  let instant = wall - offsetAt(wall);
  instant = wall - offsetAt(instant); // second pass settles summer-time changes
  return new Date(instant).toISOString();
}
/** مبلغ بالعملة، مثلًا "EGP 750.00". */
function money(amount, currency) {
  return (currency || "EGP") + " " + Number(amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function stars(n) {
  const r = Math.round(Number(n) || 0);
  return "★★★★★".slice(0, r) + "☆☆☆☆☆".slice(0, 5 - r);
}
function fileSize(bytes) {
  return bytes > 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
}

// ---------- one status-pill style for every table on every dashboard ----------
const STATUS = {
  // consultations
  PENDING: ["Pending", "pending"],
  ACCEPTED: ["Accepted", "success"],
  REJECTED: ["Declined", "danger"],
  CANCELLED: ["Cancelled", "danger"],
  COMPLETED: ["Completed", "success"],
  EXPIRED: ["Expired", "danger"],
  // cases
  OPEN: ["Open", "pending"],
  IN_PROGRESS: ["In Progress", "progress"],
  UNDER_REVIEW: ["Under Review", "review"],
  CLOSED: ["Closed", "success"],
  // verification
  DRAFT: ["Draft", "review"],
  APPROVED: ["Approved", "success"],
  // complaints
  IN_REVIEW: ["In Review", "review"],
  RESOLVED: ["Resolved", "success"],
  COMPLAINT_OPEN: ["Open", "danger"],
  COMPLAINT_REJECTED: ["Rejected", "danger"],
  // accounts
  ACTIVE: ["Active", "success"],
  SUSPENDED: ["Suspended", "danger"],
  // payments / escrow
  SUCCEEDED: ["Paid", "success"],
  FAILED: ["Failed", "danger"],
  REFUNDED: ["Refunded", "review"],
  HELD: ["Ready to release", "pending"],
  SERVICE: ["In Service", "review"],
  DISPUTE: ["Dispute", "danger"],
  RELEASED: ["Released", "success"],
  HOLD: ["Held", "pending"],
  RELEASE: ["Released", "success"],
  REFUND: ["Refunded", "review"],
  SCHEDULED: ["Scheduled", "progress"],
  // reviews
  PUBLISHED: ["Published", "success"],
  HIDDEN: ["Hidden", "danger"],
};
/** شارة الحالة الملوّنة (Pending / Accepted ...) من جدول STATUS. */
function pill(status) {
  const [label, cls] = STATUS[status] || [capitalize(String(status).replace(/_/g, " ")), "review"];
  return el("b", { class: "status-pill " + cls, text: label });
}

// ---------- feedback ----------
// no scrollbar compensation: SweetAlert2 can leave padding-right on <body> after quick re-opens
const SWAL_DEFAULTS = { scrollbarPadding: false, heightAuto: false, confirmButtonColor: "#0a0a0a" };
/** رسالة صغيرة بتظهر تحت وتختفي لوحدها. */
function toast(message) {
  $$(".toast").forEach((old) => old.remove());
  const node = cloneEl("t-toast");
  node.appendChild(document.createTextNode(message));
  document.body.appendChild(node);
  refreshIcons();
  setTimeout(() => node.remove(), 2600);
}
// SweetAlert2 renders `title` as HTML, so every title goes through `titleText` (plain text):
// titles can contain names and other text that users typed.
function alertSuccess(title, text) {
  if (window.Swal) return window.Swal.fire({ ...SWAL_DEFAULTS, icon: "success", titleText: title, text });
  toast(title);
}
/** يعرض رسالة الخطأ اللي جاية من السيرفر في نافذة. */
function alertError(err, title) {
  const text = (err && err.message) || String(err);
  if (window.Swal) return window.Swal.fire({ ...SWAL_DEFAULTS, icon: "error", titleText: title || "Something went wrong", text });
  toast(text);
}
/** نافذة تأكيد (نعم / لأ). بترجع true لو المستخدم وافق. */
async function confirmAction(title, text, confirmText) {
  if (!window.Swal) return window.confirm(title + "\n\n" + text);
  const result = await window.Swal.fire({
    ...SWAL_DEFAULTS,
    icon: "question",
    titleText: title,
    text,
    showCancelButton: true,
    confirmButtonText: confirmText || "Confirm",
  });
  return result.isConfirmed;
}

// disable a button while its request runs
async function withBusy(button, task) {
  if (!button || button.disabled) return;
  const label = button.innerHTML;
  button.disabled = true;
  button.classList.add("is-busy");
  try {
    return await task();
  } finally {
    button.disabled = false;
    button.classList.remove("is-busy");
    if (button.isConnected) button.innerHTML = label;
    refreshIcons();
  }
}

// ---------- lists / tables ----------
function emptyRow(colspan, text) {
  return el("tr", {}, el("td", { colspan, class: "empty-cell", text }));
}
function loadingRow(colspan) {
  return emptyRow(colspan, "Loading…");
}
function emptyBlock(text) {
  return el("p", { class: "empty-state", text });
}
function errorBlock(err, retry) {
  return el(
    "div",
    { class: "empty-state error" },
    el("span", { text: (err && err.message) || "Could not load data." }),
    retry ? el("button", { type: "button", class: "btn btn-light border btn-sm", onclick: retry, text: "Try again" }) : null,
  );
}
function errorRow(colspan, err, retry) {
  return el("tr", {}, el("td", { colspan }, errorBlock(err, retry)));
}
/** يملا tbody بالصفوف، أو صف "فاضي" لو مفيش بيانات. */
function fillRows(tbody, rows, colspan, emptyText) {
  tbody.replaceChildren(...(rows.length ? rows : [emptyRow(colspan, emptyText)]));
  refreshIcons();
}
function buildWho(name, sub) {
  const node = cloneEl("t-who");
  setSlotText(node, "avatar", getInitials(name));
  setSlotText(node, "name", name);
  setSlotText(node, "sub", sub || "");
  return node;
}
/** يحط نص في عنصر بالـ id (لو العنصر موجود). */
function setText(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = value;
}
/** رقم العدّاد على القائمة، ويختفي لو صفر. */
function setCount(id, value) {
  const node = document.getElementById(id);
  if (!node) return;
  node.textContent = value;
  node.classList.toggle("hidden", !value);
}

/**
 * مجموعة أزرار يتختار منها واحد بس (فلاتر، تابات).
 * لما زرار يتداس: يبقى active والباقي لأ، وبعدين onSelect(btn) تشتغل.
 * @param {string} selector  مثلًا "#lRequestTabs button"
 * @param {(btn: HTMLButtonElement) => void} onSelect
 */
function setupButtonGroup(selector, onSelect) {
  const buttons = $$(selector);
  buttons.forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.classList.contains("active")));
    btn.addEventListener("click", () => {
      buttons.forEach((b) => {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-pressed", String(b === btn));
      });
      onSelect(btn);
    });
  });
}

// ---------- modal ----------
function openModal(content) {
  const modalEl = cloneEl("t-modal");
  $(".box", modalEl).appendChild(content);
  modalEl.addEventListener("click", (e) => {
    if (e.target.classList.contains("modal")) closeModal();
  });
  $("#modalRoot").replaceChildren(modalEl);
  refreshIcons();
  const focusable = $("input, textarea, select, button", modalEl);
  if (focusable) focusable.focus();
}
function closeModal() {
  $("#modalRoot").replaceChildren();
}
/** زرار "Cancel" اللي بيقفل أي نافذة (modal). */
function modalCancelButton() {
  return el("button", { type: "button", class: "btn btn-ghost", onclick: closeModal, text: "Cancel" });
}
/** Small modal with one text field; resolves with the trimmed text or null. */
function promptText({
  title,
  text,
  label,
  placeholder,
  minLength = 0,
  maxLength = 300,
  initial = "",
  confirmText = "Confirm",
  danger = false,
  required = true,
}) {
  return new Promise((resolve) => {
    const input = el("textarea", {
      class: "form-control shadow-none",
      rows: "3",
      maxlength: String(maxLength),
      placeholder: placeholder || "",
      id: "promptInput",
    });
    input.value = initial;
    const done = (value) => {
      closeModal();
      resolve(value);
    };
    const form = el(
      "form",
      { novalidate: true },
      el("h3", { class: "x-mb-12", text: title }),
      text ? el("p", { class: "x-modal-p2", text }) : null,
      el("div", { class: "mb-3" }, el("label", { for: "promptInput", text: label || "Reason" }), input),
      el(
        "div",
        { class: "x-actions" },
        el("button", { type: "button", class: "btn btn-ghost", onclick: () => done(null), text: "Cancel" }),
        el("button", { type: "submit", class: "btn " + (danger ? "btn-bad" : "btn-primary"), text: confirmText }),
      ),
    );
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const value = input.value.trim();
      if ((required || value) && value.length < minLength) return setFieldState(input, "Please write at least " + minLength + " characters.");
      done(value);
    });
    openModal(form);
  });
}
