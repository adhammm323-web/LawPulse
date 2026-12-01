/* ==========================================================================
   Law Pulse — toolbar.js  (12 من 13)
   الشريط اللي فوق: فلتر جداول الأدمن، جرس الإشعارات، وتغيير الباسورد (للكل).
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

// ---------- toolbar: admin table filter + keyword jump; notifications for everyone ----------
function setupToolbar() {
  const keywords = {
    lawyer: "admin-lawyers",
    client: "admin-clients",
    complaint: "admin-complaints",
    payment: "admin-payments",
    escrow: "admin-payments",
    resource: "admin-ai",
    ai: "admin-ai",
    overview: "admin-overview",
  };
  const input = $("#adminSearch");

  input.addEventListener("input", () => {
    const query = input.value.trim().toLowerCase();
    const page = $(".page-view.active");
    if (!page) return;
    $$("[data-filterable] tbody tr", page).forEach((row) => {
      if ($(".empty-cell", row)) return;
      row.classList.toggle("hidden", Boolean(query) && !row.textContent.toLowerCase().includes(query));
    });
  });
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const text = input.value.trim().toLowerCase();
    const hit = Object.keys(keywords).find((key) => new RegExp("\\b" + key).test(text));
    if (hit) {
      input.value = "";
      navigate(keywords[hit]);
    } else if (text && !$$(".page-view.active [data-filterable] tbody tr:not(.hidden)").length) {
      toast("No results for “" + input.value.trim() + "”");
    }
  });

  $("#notifBtn").addEventListener("click", async (e) => {
    try {
      const { data } = await withBusy(e.currentTarget, () => Api.page("/notifications?limit=20"));
      const pages = session ? PORTAL[session.role].pages : [];
      openModal(
        el(
          "div",
          {},
          el("h3", { class: "x-mb-12", text: "Notifications" }),
          data.length
            ? el(
                "div",
                { class: "schedule-list" },
                ...data.map((n) => {
                  const target = n.link && pages.includes(n.link.replace(/^#/, "")) ? n.link : null;
                  return el(
                    "div",
                    {},
                    el("span", {}, icon(n.type === "MESSAGE" ? "message-circle" : n.isRead ? "bell" : "bell-dot", "sm")),
                    el("div", {}, el("strong", { text: n.title }), el("small", { text: n.body + " • " + fmtAgo(n.createdAt) })),
                    target
                      ? el("a", { class: "btn btn-light border btn-sm fw-semibold rounded-3 ms-auto", href: target, onclick: closeModal, text: "Open" })
                      : null,
                  );
                }),
              )
            : emptyBlock("No notifications yet."),
          el("div", { class: "x-actions" }, el("button", { type: "button", class: "btn btn-ghost", onclick: closeModal, text: "Close" })),
        ),
      );
      if (data.some((n) => !n.isRead)) {
        await Api.patch("/notifications/read-all");
        setCount("notifCount", 0);
      }
    } catch (err) {
      alertError(err);
    }
  });
}

// ---------- account: change password ----------
function openAccount() {
  if (!session) return;
  const field = (id, label, auto) =>
    el(
      "div",
      { class: "mb-3" },
      el("label", { for: id, text: label }),
      el("input", { class: "form-control shadow-none", id, type: "password", autocomplete: auto }),
    );
  const form = el(
    "form",
    { novalidate: true },
    el("h3", { class: "x-mb-12", text: "Account" }),
    el("p", { class: "x-modal-p2", text: session.name + " • " + (session.user.email || "") + " • " + roleNames[session.role] }),
    el("h4", { text: "Change password" }),
    field("pwCurrent", "Current password", "current-password"),
    field("pwNew", "New password (8+ characters, a letter and a number)", "new-password"),
    field("pwConfirm", "Confirm new password", "new-password"),
    el(
      "div",
      { class: "x-actions" },
      el("button", { type: "button", class: "btn btn-ghost", onclick: closeModal, text: "Close" }),
      el("button", { type: "submit", class: "btn btn-primary", text: "Change password" }),
    ),
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const cur = $("#pwCurrent"),
      next = $("#pwNew"),
      conf = $("#pwConfirm");
    setFieldState(cur, cur.value ? "" : "Enter your current password.");
    setFieldState(next, strongPassword(next.value) ? "" : "At least 8 characters with a letter and a number.");
    setFieldState(conf, conf.value === next.value ? "" : "Passwords do not match.");
    if (!cur.value || !strongPassword(next.value) || conf.value !== next.value) return;
    try {
      const result = await withBusy($("[type='submit']", form), () =>
        Api.patch("/auth/change-password", { currentPassword: cur.value, newPassword: next.value, confirmPassword: conf.value }),
      );
      Api.setSession(result);
      closeModal();
      alertSuccess("Password changed", "Other devices were logged out.");
    } catch (err) {
      setFieldState(cur, err.message);
    }
  });
  openModal(form);
}
