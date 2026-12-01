/* ==========================================================================
   Law Pulse - REST API client for /api/v1
   - Access token lives in memory only (never localStorage). The refresh token is an HttpOnly cookie
     the page cannot read; Api.restore() and the automatic retry use it to get a new access token.
   - Responses use { success, message, data, meta? } / { success:false, message, errors[] }.
       await Api.get("/clients/dashboard")         -> data
       await Api.page("/lawyers/search?q=mona")    -> { data, meta }
       await Api.upload("/documents/upload", formData)
       await Api.download("/documents/5/download") -> saves the file
   ========================================================================== */
"use strict";

const Api = (function () {
  const BASE = "/api/v1";
  let accessToken = null;
  let refreshing = null; // one refresh at a time, shared by parallel requests

  class ApiError extends Error {
    constructor(message, status, errors) {
      super(message);
      this.status = status;
      this.errors = errors || [];
    }
  }

  function networkError() {
    const message =
      location.protocol === "file:"
        ? "Open the site from http://localhost:4000 (run npm start in backend/), not by double-clicking index.html."
        : "Cannot reach the server. Check your connection and try again.";
    return new ApiError(message, 0);
  }

  /** Builds a readable message: the server message plus the first field errors. */
  function errorFrom(body, status) {
    const errors = (body && body.errors) || [];
    let message = (body && body.message) || "Request failed (" + status + ").";
    const details = errors.map((e) => e.message).filter(Boolean);
    if (details.length && /validation|invalid|required/i.test(message)) message = details.slice(0, 3).join(" ");
    return new ApiError(message, status, errors);
  }

  async function refresh() {
    if (!refreshing) {
      refreshing = fetch(BASE + "/auth/refresh-token", {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-Requested-With": "XMLHttpRequest", Accept: "application/json" },
      })
        .then(async (res) => {
          const body = await res.json().catch(() => ({}));
          if (!res.ok) {
            accessToken = null;
            return null;
          }
          accessToken = body.data.accessToken;
          return body.data;
        })
        .catch(() => null)
        .finally(() => setTimeout(() => (refreshing = null), 0));
    }
    return refreshing;
  }

  async function send(method, path, { body, form, raw } = {}, retried = false) {
    const headers = { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (accessToken) headers.Authorization = "Bearer " + accessToken;
    if (raw && raw.headers) Object.assign(headers, raw.headers);

    let res;
    try {
      res = await fetch(BASE + path, {
        method,
        headers,
        credentials: "same-origin",
        body: form || (body === undefined ? undefined : JSON.stringify(body)),
      });
    } catch {
      throw networkError();
    }

    // Expired access token: refresh once with the cookie, then repeat the request.
    if (res.status === 401 && !retried && !path.startsWith("/auth/login") && !path.startsWith("/auth/refresh")) {
      const session = await refresh();
      if (session) return send(method, path, { body, form, raw }, true);
      if (typeof Api.onUnauthorized === "function") Api.onUnauthorized();
    }

    if (raw && raw.blob && res.ok) return res;
    const parsed = res.status === 204 ? null : await res.json().catch(() => ({}));
    if (!res.ok) throw errorFrom(parsed, res.status);
    return parsed;
  }

  const data = (p) => p.then((b) => (b ? b.data : null));

  return {
    ApiError,
    get: (path) => data(send("GET", path)),
    page: (path) => send("GET", path).then((b) => ({ data: b.data, meta: b.meta || {} })),
    post: (path, body, headers) => data(send("POST", path, { body: body || {}, raw: headers && { headers } })),
    patch: (path, body) => data(send("PATCH", path, { body: body || {} })),
    put: (path, body) => data(send("PUT", path, { body: body || {} })),
    delete: (path) => data(send("DELETE", path)),
    upload: (path, formData) => data(send("POST", path, { form: formData })),

    /** Fetches an authenticated file (e.g. the lawyer's own photo) as an object URL. */
    async blobUrl(path) {
      const res = await send("GET", path, { raw: { blob: true } });
      return URL.createObjectURL(await res.blob());
    },

    /** Downloads an authenticated file and hands it to the browser. */
    async download(path, fallbackName) {
      const res = await send("GET", path, { raw: { blob: true } });
      const disposition = res.headers.get("content-disposition") || "";
      const match = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(disposition);
      const name = match ? decodeURIComponent(match[1] || match[2]) : fallbackName || "download";
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    /** Login / register / change-password responses carry a new session. */
    setSession(sessionData) {
      accessToken = (sessionData && sessionData.accessToken) || null;
    },
    /** On page load: get a fresh access token from the refresh cookie, if there is a session. */
    async restore() {
      const session = await refresh();
      return session ? session.user : null;
    },
    async logout() {
      try {
        await send("POST", "/auth/logout");
      } catch {
        /* the session is cleared locally anyway */
      }
      accessToken = null;
    },
    hasSession: () => Boolean(accessToken),
    onUnauthorized: null,
  };
})();
