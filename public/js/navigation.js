/* ==========================================================================
   Law Pulse — navigation.js  (3 من 13)
   التنقل بين الصفحات بالـ hash (#lawyers ...) والقائمة الجانبية.
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

/* ==========================================================================
   5. Portal navigation (hash based) + page loaders
   ========================================================================== */

function navigate(id) {
  if (window.location.hash === "#" + id) route();
  else window.location.hash = id; // fires "hashchange" -> route()
}

/** يقرا الـ hash ويفتح الصفحة لو مسموحة للدور ده، وإلا يرجّعه لصفحته الرئيسية. */
function route() {
  if (!session) return;
  const config = PORTAL[session.role];
  let id = window.location.hash.slice(1);

  // a role cannot open another role's pages -> send it home
  if (!config.pages.includes(id)) {
    id = config.home;
    history.replaceState(null, "", "#" + id);
  }
  showPage(id);
}

/** يظهّر section الصفحة، ويلوّن لينكها في القائمة، ويشغّل دالة تحميل بياناتها. */
function showPage(id) {
  $$(".page-view").forEach((page) => page.classList.toggle("active", page.id === id));

  const navId = PARENT_NAV[id] || id;
  $$("#appContainer .nav-btn[href]").forEach((link) => {
    const active = link.getAttribute("href") === "#" + navId;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  const search = $("#adminSearch");
  if (search) search.value = "";

  closeSidebar();
  scrollToTop();
  if (id === "profile" && selectedLawyer) renderLawyerProfile(selectedLawyer);
  // Only clients book; lawyers browse the directory to see colleagues.
  $$("[data-book]").forEach((b) => b.classList.toggle("hidden", session.role !== "client"));
  if (id === "consultation" && selectedLawyer) renderConsultationHeader(selectedLawyer);
  if (PAGE_LOADERS[id]) PAGE_LOADERS[id]();
}

window.addEventListener("hashchange", route);

// mobile drawer
function openSidebar() {
  screens.portal.classList.add("sidebar-open");
  $("[data-menu]").setAttribute("aria-expanded", "true");
}
function closeSidebar() {
  screens.portal.classList.remove("sidebar-open");
  const btn = $("[data-menu]");
  if (btn) btn.setAttribute("aria-expanded", "false");
}
