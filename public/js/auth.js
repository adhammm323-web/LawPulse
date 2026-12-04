/* ==========================================================================
   Law Pulse — auth.js  (2 من 13)
   الشاشات (preloader / دخول / بوابة)، تسجيل الدخول والتسجيل، والدخول والخروج من البوابة.
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

/* ==========================================================================
   2. Screens (auth / portal) + preloader
   ========================================================================== */
const screens = {
  auth: $("#auth"),
  portal: $("#appContainer"),
};

function showScreen(name) {
  Object.keys(screens).forEach((key) => {
    const node = screens[key];
    const active = key === name;
    node.classList.toggle("hidden", !active);
    node.classList.remove("screen-in");
    if (active) {
      void node.offsetWidth; // restart the fade-in animation
      node.classList.add("screen-in");
    }
  });
  scrollToTop();
}

function hidePreloader() {
  const preloader = $("#preloader");
  if (!preloader) return;
  preloader.classList.add("hide");
  setTimeout(() => preloader.remove(), 600);
}

/** أول ما الصفحة تفتح: preloader، وبعدين صفحة الدخول (الجلسة القديمة بتتقفل). */
async function startApp() {
  const minDelay = new Promise((resolve) => setTimeout(resolve, CONFIG.PRELOADER_MS));
  const pageLoaded = new Promise((resolve) => {
    if (document.readyState === "complete") resolve();
    else window.addEventListener("load", resolve, { once: true });
  });
  const safePageLoad = Promise.race([pageLoaded, new Promise((r) => setTimeout(r, 4000))]);

  // Every page load (refresh) starts at Login / Sign up: the previous session is ended on the
  // server (refresh token revoked, cookie cleared) instead of being resumed.
  const ended = Api.logout().catch(() => null);
  await Promise.all([ended, minDelay, safePageLoad]);
  if (window.location.hash) history.replaceState(null, "", window.location.pathname);
  showScreen("auth");
  hidePreloader();
}

/* ==========================================================================
   3. Auth (Login / Sign up)
   ========================================================================== */
let role = "client";
let mode = "login";
let session = null;

const roleNames = { client: "Client", lawyer: "Lawyer", admin: "Admin" };

/** يرسم شاشة الدخول/التسجيل حسب الدور (عميل/محامي/أدمن) والوضع (login/signup). */
function renderAuth() {
  if (role === "admin") mode = "login"; // admins cannot sign up
  const isSignup = mode === "signup";

  $$(".role").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.role === role);
    btn.setAttribute("aria-pressed", String(btn.dataset.role === role));
  });
  $$("#modeSeg button").forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === mode));
  $$(".signup-only").forEach((node) => node.classList.toggle("hidden", !isSignup));

  $("#modeSeg").classList.toggle("hidden", role === "admin");
  $(".lawyer-only").classList.toggle("hidden", !(isSignup && role === "lawyer"));
  $("#adminNote").classList.toggle("hidden", role !== "admin");
  $("#switchLine").classList.toggle("hidden", role === "admin");
  $$("#switchLine [data-show-mode]").forEach((node) => {
    node.classList.toggle("hidden", node.dataset.showMode !== mode);
  });
  $("#authForm input[name='password']").autocomplete = isSignup ? "new-password" : "current-password";

  if (isSignup) {
    $("#authTitle").textContent = "Create your " + roleNames[role].toLowerCase() + " account";
    $("#authSub").textContent = "It only takes a minute.";
    $("#authBtn").textContent = role === "lawyer" ? "Create lawyer account" : "Create account";
  } else {
    $("#authTitle").textContent = "Welcome back";
    $("#authSub").textContent = "Choose your portal and log in to continue.";
    $("#authBtn").textContent = "Login as " + roleNames[role];
  }

  $$("#authForm .field").forEach((field) => {
    field.classList.remove("invalid");
    const err = $(".err", field);
    if (err) err.textContent = "";
  });
  showAuthError("");
}

function showError(fieldName, message) {
  const field = $('[data-f="' + fieldName + '"]');
  if (!field) return;
  field.classList.toggle("invalid", Boolean(message));
  $(".err", field).textContent = message || "";
}
function showAuthError(message) {
  const box = $("#authError");
  box.textContent = message || "";
  box.classList.toggle("hidden", !message);
}

function isEmail(value) {
  return /^\S+@\S+\.\S+$/.test(value || "");
}
function strongPassword(value) {
  return (value || "").length >= 8 && /\p{L}/u.test(value) && /\d/.test(value);
}

function validateAuth(data, isSignup) {
  let valid = true;
  function check(field, condition, message) {
    showError(field, condition ? "" : message);
    if (!condition) valid = false;
  }

  check("email", isEmail(data.email), "Enter a valid email");
  if (isSignup) check("password", strongPassword(data.password), "At least 8 characters with a letter and a number");
  else check("password", Boolean(data.password), "Enter your password");

  if (isSignup) {
    check("name", (data.name || "").trim().length >= 3, "Enter your full name");
    check("phone", /^\+?[0-9][0-9\s-]{6,18}[0-9]$/.test((data.phone || "").trim()), "Enter a valid phone number");
    check("confirm", data.confirm && data.confirm === data.password, "Passwords do not match");

    if (role === "lawyer") {
      const age = Number(data.age);
      check("barEmail", isEmail(data.barEmail), "Enter your bar association email");
      check("age", age >= 21 && age <= 80, "Enter a valid age (21–80)");
    }
  }
  return valid;
}

/** Puts server field errors next to the matching inputs. */
function showServerFieldErrors(err) {
  const map = { fullName: "name", confirmPassword: "confirm" };
  (err.errors || []).forEach((e) => showError(map[e.field] || e.field, e.message));
}

/** يربط أزرار وفورم الدخول والتسجيل. */
function setupAuth() {
  $$(".role").forEach((btn) => {
    btn.addEventListener("click", () => {
      role = btn.dataset.role;
      renderAuth();
    });
  });
  $$("#modeSeg button").forEach((btn) => {
    btn.addEventListener("click", () => {
      mode = btn.dataset.mode;
      renderAuth();
    });
  });
  $$("#switchLine a").forEach((link) => {
    link.setAttribute("href", "#");
    link.addEventListener("click", (e) => {
      e.preventDefault();
      mode = link.dataset.switchTo;
      renderAuth();
    });
  });
  $$(".eye").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = btn.parentElement.querySelector("input");
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
  });
  $("#authForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    showAuthError("");

    const data = Object.fromEntries(new FormData(e.target));
    const isSignup = mode === "signup" && role !== "admin";
    if (!validateAuth(data, isSignup)) return;

    const button = $("#authBtn");
    button.disabled = true;
    button.textContent = "Please wait…";
    try {
      const result = isSignup
        ? await Api.post("/auth/register", {
            role,
            fullName: data.name,
            email: data.email,
            phone: data.phone,
            password: data.password,
            confirmPassword: data.confirm,
            ...(role === "lawyer" && { barEmail: data.barEmail, age: Number(data.age) }),
          })
        : await Api.post("/auth/login", { email: data.email, password: data.password, role });

      Api.setSession(result);
      e.target.reset();
      enterPortal(result.user, { fresh: isSignup });
    } catch (err) {
      showServerFieldErrors(err);
      showAuthError(err.message);
    } finally {
      button.disabled = false;
      if (!session) renderAuthButtonOnly();
    }
  });
}
function renderAuthButtonOnly() {
  const isSignup = mode === "signup";
  $("#authBtn").textContent = isSignup ? (role === "lawyer" ? "Create lawyer account" : "Create account") : "Login as " + roleNames[role];
}

/* ==========================================================================
   4. Entering / leaving the portal (role redirect)
   ========================================================================== */
const PORTAL = {
  client: {
    home: "home",
    nav: "clientNav",
    pages: ["home", "lawyers", "profile", "consultation", "dashboard", "my-cases", "chat", "reviews", "faq", "complaints", "ai-tools", "contact"],
    footer: [
      ["home", "Home"],
      ["lawyers", "Lawyers"],
      ["contact", "Contact"],
    ],
  },
  lawyer: {
    home: "lawyer-dashboard",
    nav: "lawyerNav",
    pages: [
      "lawyer-dashboard",
      "lawyers",
      "profile",
      "lawyer-cases",
      "lawyer-schedule",
      "lawyer-rating",
      "lawyer-profile",
      "chat",
      "ai-tools",
      "lawyer-premium",
      "lawyer-escrow",
    ],
    footer: [
      ["lawyer-dashboard", "Dashboard"],
      ["lawyer-cases", "Cases"],
      ["lawyer-escrow", "Escrow"],
    ],
  },
  admin: {
    home: "admin-overview",
    nav: "adminNav",
    pages: ["admin-overview", "admin-lawyers", "admin-clients", "admin-complaints", "admin-reviews", "admin-payments", "admin-ai"],
    footer: [
      ["admin-overview", "Overview"],
      ["admin-lawyers", "Lawyers"],
      ["admin-payments", "Payments"],
    ],
  },
};
// sub-pages highlight their parent menu item
const PARENT_NAV = { profile: "lawyers", consultation: "lawyers" };

/** API user -> what the pages need. */
function toSessionUser(user) {
  return { ...user, role: String(user.role).toLowerCase(), name: user.fullName };
}

/** يدخّل المستخدم بوابته بعد الدخول: القائمة، والصفحة الرئيسية، والعدّادات. */
function enterPortal(apiUser, options = {}) {
  const user = toSessionUser(apiUser);
  session = { role: user.role, name: user.name, user };
  setupPortal(user);
  showScreen("portal");

  const config = PORTAL[user.role];
  const current = window.location.hash.slice(1);
  let start = config.home;
  // a new lawyer account starts on the profile page to get verified
  if (user.role === "lawyer" && user.profile && user.profile.verificationStatus !== "APPROVED") start = "lawyer-profile";
  if (!(options.restore && config.pages.includes(current))) history.replaceState(null, "", "#" + start);
  route();
  refreshBadges();
  if (!options.restore) toast(options.fresh ? "Welcome to Law Pulse, " + user.name.split(" ")[0] : "Welcome, " + user.name.split(" ")[0]);
}

function setupPortal(user) {
  Object.keys(PORTAL).forEach((key) => {
    $("#" + PORTAL[key].nav).classList.toggle("hidden", key !== user.role);
  });
  $("#portalName").textContent = user.name;
  $("#portalRole").textContent = roleNames[user.role];
  $("#portalAvatar").textContent = getInitials(user.name);
  $("#mobileAvatar").textContent = getInitials(user.name);
  $("#lawyerWelcomeName").textContent = user.name.split(" ")[0];
  $("#adminWelcomeName").textContent = user.name.split(" ")[0];
  $("#consultationName").value = user.role === "client" ? user.name : "";
  $("#contactName").value = user.name;
  $("#contactEmail").value = user.email || "";
  // the toolbar holds the notifications bell for everyone; the table filter is for admins
  $("#adminToolbar").classList.remove("hidden");
  $("#adminSearch").classList.toggle("hidden", user.role !== "admin");

  $("#footerLinks").replaceChildren(...PORTAL[user.role].footer.map(([id, label]) => el("a", { href: "#" + id, text: label })));
  refreshIcons();
}

/** يقفل الجلسة في السيرفر ويرجّع لشاشة الدخول. */
async function logout(options = {}) {
  if (!options.silent) await Api.logout();
  else Api.setSession(null);
  session = null;
  try {
    localStorage.removeItem("lp_selected_lawyer");
  } catch {
    /* ignore */
  }
  selectedLawyer = null;
  activeConversation = null;

  closeModal();
  closeSidebar();
  $$(".page-view").forEach((page) => page.classList.remove("active"));
  $$("#appContainer form").forEach((form) => {
    form.reset();
    clearFormValidation(form);
  });

  $("#authForm").reset();
  $$("#authForm input[name='password'], #authForm input[name='confirm']").forEach((input) => (input.type = "password"));
  role = "client";
  mode = "login";
  renderAuth();

  history.replaceState(null, "", window.location.pathname + window.location.search);
  showScreen("auth");
  if (options.message) showAuthError(options.message);
}

// the refresh failed while logged in = the session ended (expired, suspended, logged out elsewhere)
Api.onUnauthorized = () => {
  if (session) logout({ silent: true, message: "Your session has ended. Please log in again." });
};
