/* ==========================================================================
   Law Pulse — main.js  (13 من 13)
   التشغيل: ربط كل صفحة بدالة التحميل بتاعتها، الضغطات العامة، وتشغيل التطبيق. لازم يتحمّل آخر واحد.
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

/* ==========================================================================
   11. Global click hooks + keyboard
   ========================================================================== */
// data-nav="page" -> portal page   data-logout -> log out   data-book -> book consultation
// data-menu / data-close-menu -> mobile drawer
document.addEventListener("click", (e) => {
  const target = e.target;

  if (target.closest("[data-logout]")) return logout();
  if (target.closest("[data-menu]")) return openSidebar();
  if (target.closest("[data-close-menu]")) return closeSidebar();
  if (target.closest("[data-book]")) return bookSelectedLawyer();
  if (target.closest("#accountBtn")) return openAccount();

  const navTarget = target.closest("[data-nav]");
  if (navTarget) return navigate(navTarget.dataset.nav);

  // same-page menu links: close the drawer even if the hash does not change
  if (target.closest("#appContainer .nav-btn[href]")) closeSidebar();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "accountBtn") return openAccount();
  if (e.key !== "Escape") return;
  closeModal();
  closeSidebar();
});

// logos: hide when the image is missing (no inline handlers, the CSP forbids them)
$$("img.preloader-img, img.sidebar-logo, img.footer-logo").forEach((img) => {
  img.addEventListener("error", () => (img.style.display = "none"), { once: true });
});

const PAGE_LOADERS = {
  lawyers: loadDirectory,
  dashboard: loadClientDashboard,
  reviews: loadClientReviews,
  "my-cases": loadClientCases,
  chat: loadChat,
  faq: loadFaq,
  complaints: loadClientComplaints,
  "ai-tools": loadAiTools,
  "lawyer-dashboard": loadLawyerDashboard,
  "lawyer-cases": loadLawyerCases,
  "lawyer-schedule": loadLawyerSchedule,
  "lawyer-rating": loadLawyerRating,
  "lawyer-profile": loadLawyerProfile,
  "lawyer-premium": loadLawyerPremium,
  "lawyer-escrow": loadLawyerEscrow,
  "admin-overview": loadAdminOverview,
  "admin-lawyers": () => {
    loadAdminLawyers();
    loadAdminSpecs();
  },
  "admin-clients": loadAdminClients,
  "admin-complaints": loadAdminComplaints,
  "admin-payments": loadAdminPayments,
  "admin-ai": loadAdminAi,
  "admin-reviews": loadAdminReviews,
};

/* ==========================================================================
   12. Start
   ========================================================================== */
renderAuth();
setupAuth();
setupDirectoryFilters();
setupLawyerSearch();
setupForms();
setupDocumentUpload();
setupChat();
setupAiTools();
setupLawyerProfile();
setupLawyerRequestTabs();
setupAdminReviewTabs();
setupAdminLawyerTabs();
setupToolbar();
$("#editAvailabilityBtn").addEventListener("click", openAvailabilityEditor);
$("#addResourceBtn").addEventListener("click", openAddResource);
$("#addSpecBtn").addEventListener("click", () => openSpecForm(null));

// restore the last opened lawyer profile (if any)
try {
  const saved = Number(localStorage.getItem("lp_selected_lawyer"));
  if (saved > 0) selectedLawyer = saved;
} catch {
  /* ignore */
}

refreshIcons();
startApp(); // preloader -> (saved session) -> login / portal
