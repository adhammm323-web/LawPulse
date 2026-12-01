/* ==========================================================================
   Law Pulse — notifications.js  (9 من 13)
   عدّادات الإشعارات والشات، والتحديث كل 20 ثانية.
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

/** يحدّث عدّاد الجرس والشات (والمحامي/الأدمن كمان). */
async function refreshBadges() {
  if (!session) return;
  try {
    const { meta } = await Api.page("/notifications?unread=true&limit=1");
    setCount("notifCount", meta.unreadCount);
  } catch {
    /* badges are optional */
  }
  if (session.role === "client" || session.role === "lawyer") refreshChatBadge();
  if (session.role === "client") refreshReviewBadge();
  if (session.role === "lawyer") refreshLawyerBadge();
  if (session.role === "admin") refreshAdminBadges();
}

let chatUnread = 0;
/** عدد رسايل الشات الجديدة على زرار Chat. */
async function refreshChatBadge() {
  try {
    const { unread } = await Api.get("/conversations/unread-count");
    const grew = unread > chatUnread;
    chatUnread = unread;
    $$("[data-chat-count]").forEach((b) => {
      b.textContent = unread > 99 ? "99+" : String(unread);
      b.classList.toggle("hidden", unread === 0);
    });
    // New message while the chat is open: show it right away.
    if (grew && $("#chat").classList.contains("active")) loadChat();
  } catch {
    /* badge is optional */
  }
}

// Check for new messages / notifications every 20 s while the tab is visible.
setInterval(() => {
  if (session && document.visibilityState === "visible") refreshBadges();
}, 20000);
document.addEventListener("visibilitychange", () => {
  if (session && document.visibilityState === "visible") refreshBadges();
});
