// Tests for public/api.js (the only file that talks to the server). fetch is replaced by a fake.

import { describe, it, expect, beforeEach, vi } from "vitest";
import { load } from "./load.cjs";

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  headers: new Map(),
});

let Api;
beforeEach(() => {
  globalThis.fetch = vi.fn();
  ({ Api } = load(["api.js"], ["Api"])); // fresh client (no token) for every test
});

describe("Api", () => {
  it("get() returns data and sends the JSON headers", async () => {
    fetch.mockResolvedValueOnce(reply(200, { success: true, data: { id: 5 } }));
    expect(await Api.get("/lawyers/5")).toEqual({ id: 5 });
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe("/api/v1/lawyers/5");
    expect(opts.method).toBe("GET");
    expect(opts.headers["X-Requested-With"]).toBe("XMLHttpRequest");
  });

  it("page() returns data + meta for lists", async () => {
    fetch.mockResolvedValueOnce(reply(200, { success: true, data: [1, 2], meta: { page: 1, total: 2 } }));
    expect(await Api.page("/lawyers/search")).toEqual({ data: [1, 2], meta: { page: 1, total: 2 } });
  });

  it("post() sends a JSON body and the access token after login", async () => {
    Api.setSession({ accessToken: "abc" });
    fetch.mockResolvedValueOnce(reply(201, { success: true, data: { id: 61 } }));
    await Api.post("/clients/consultations", { subject: "Lease review" });
    const [, opts] = fetch.mock.calls[0];
    expect(opts.headers.Authorization).toBe("Bearer abc");
    expect(opts.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(opts.body)).toEqual({ subject: "Lease review" });
  });

  it("turns a validation error into a readable message", async () => {
    fetch.mockResolvedValueOnce(
      reply(422, { success: false, message: "Validation failed.", errors: [{ field: "body.subject", message: "Subject must be at least 5 characters." }] }),
    );
    await expect(Api.post("/clients/consultations", {})).rejects.toMatchObject({ status: 422, message: "Subject must be at least 5 characters." });
  });

  it("on 401 refreshes the token once and repeats the request", async () => {
    Api.setSession({ accessToken: "old" });
    fetch
      .mockResolvedValueOnce(reply(401, { success: false, message: "Access token expired." }))
      .mockResolvedValueOnce(reply(200, { success: true, data: { accessToken: "new", user: {} } })) // refresh
      .mockResolvedValueOnce(reply(200, { success: true, data: { ok: true } })); // retry
    expect(await Api.get("/clients/dashboard")).toEqual({ ok: true });
    expect(fetch.mock.calls[1][0]).toBe("/api/v1/auth/refresh-token");
    expect(fetch.mock.calls[2][1].headers.Authorization).toBe("Bearer new");
  });

  it("reports a network problem clearly", async () => {
    fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(Api.get("/health")).rejects.toMatchObject({ status: 0 });
  });
});
