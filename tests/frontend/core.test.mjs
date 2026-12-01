// Tests for public/js/core.js (the shared helpers). Run: npm run test:web

import { describe, it, expect, beforeEach, vi } from "vitest";
import { load } from "./load.cjs";

const core = load(
  ["js/core.js"],
  [
    "$",
    "$$",
    "el",
    "clone",
    "slot",
    "setSlotText",
    "getInitials",
    "money",
    "stars",
    "fileSize",
    "cairoToIso",
    "fmtAgo",
    "pill",
    "setText",
    "setCount",
    "setupButtonGroup",
    "fillRows",
    "emptyRow",
    "modalCancelButton",
  ],
);

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("el() — builds elements safely", () => {
  it("sets class, attributes and children", () => {
    const node = core.el("div", { class: "card", "data-id": "7" }, core.el("strong", { text: "Mona" }), " Adel");
    expect(node.className).toBe("card");
    expect(node.dataset.id).toBe("7");
    expect(node.textContent).toBe("Mona Adel");
  });

  it("puts text as plain text, so HTML in user data never runs (XSS)", () => {
    const node = core.el("p", { text: '<img src=x onerror="alert(1)">' });
    expect(node.querySelector("img")).toBeNull();
    expect(node.textContent).toBe('<img src=x onerror="alert(1)">');
  });

  it("turns on* functions into event listeners and skips empty values", () => {
    const onclick = vi.fn();
    const btn = core.el("button", { onclick, disabled: false, title: null }, null, false);
    btn.click();
    expect(onclick).toHaveBeenCalledTimes(1);
    expect(btn.hasAttribute("disabled")).toBe(false);
    expect(btn.hasAttribute("title")).toBe(false);
    expect(btn.childNodes).toHaveLength(0);
  });
});

describe("$ / $$ / templates", () => {
  it("find elements and fill template slots", () => {
    document.body.innerHTML = `<ul><li>a</li><li>b</li></ul>
      <template id="t-card"><div class="card"><h5 data-slot="name"></h5></div></template>`;
    expect(core.$("li").textContent).toBe("a");
    expect(core.$$("li")).toHaveLength(2);
    expect(Array.isArray(core.$$("li"))).toBe(true);
    const card = core.clone("t-card");
    core.setSlotText(card, "name", "Youssef Kamel");
    expect(core.slot(card, "name").textContent).toBe("Youssef Kamel");
  });
});

describe("formatting", () => {
  it("initials, money, stars, file sizes", () => {
    expect(core.getInitials("Mona Adel")).toBe("MA");
    expect(core.getInitials("")).toBe("LP");
    expect(core.money(750, "EGP")).toBe("EGP 750.00");
    expect(core.stars(4)).toBe("★★★★☆");
    expect(core.fileSize(2048)).toMatch(/KB/);
  });

  it("converts a Cairo date + time to the right instant (winter and summer time)", () => {
    expect(new Date(core.cairoToIso("2026-12-02", "10:00")).toISOString()).toBe("2026-12-02T08:00:00.000Z"); // UTC+2
    expect(new Date(core.cairoToIso("2026-07-15", "10:00")).toISOString()).toBe("2026-07-15T07:00:00.000Z"); // UTC+3
  });

  it("says how long ago", () => {
    expect(core.fmtAgo(new Date().toISOString())).toBe("now");
    expect(core.fmtAgo(new Date(Date.now() - 3 * 3600 * 1000).toISOString())).toBe("3h");
  });

  it("status pills use the shared labels", () => {
    const p = core.pill("ACCEPTED");
    expect(p.textContent).toBe("Accepted");
    expect(p.className).toContain("success");
    expect(core.pill("SOMETHING_NEW").textContent).toBe("Something new");
  });
});

describe("page helpers", () => {
  it("setText and setCount (hidden when zero)", () => {
    document.body.innerHTML = `<span id="title"></span><span id="cnt" class="hidden"></span>`;
    core.setText("title", "Hello");
    core.setText("missing", "ignored"); // no crash when the element is not there
    expect(document.getElementById("title").textContent).toBe("Hello");
    core.setCount("cnt", 3);
    expect(document.getElementById("cnt").classList.contains("hidden")).toBe(false);
    core.setCount("cnt", 0);
    expect(document.getElementById("cnt").classList.contains("hidden")).toBe(true);
  });

  it("setupButtonGroup keeps exactly one button active", () => {
    document.body.innerHTML = `<div id="tabs"><button class="active" data-status="PENDING"></button><button data-status="ACCEPTED"></button><button data-status=""></button></div>`;
    const picked = [];
    core.setupButtonGroup("#tabs button", (btn) => picked.push(btn.dataset.status));
    const [a, b] = core.$$("#tabs button");
    expect(a.getAttribute("aria-pressed")).toBe("true");
    b.click();
    expect(picked).toEqual(["ACCEPTED"]);
    expect(core.$$("#tabs button.active")).toEqual([b]);
    expect(a.getAttribute("aria-pressed")).toBe("false");
    expect(b.getAttribute("aria-pressed")).toBe("true");
  });

  it("fillRows shows an empty row when there is no data", () => {
    document.body.innerHTML = `<table><tbody id="b"></tbody></table>`;
    const body = core.$("#b");
    core.fillRows(body, [], 4, "No requests yet.");
    expect(body.textContent).toContain("No requests yet.");
    expect(body.querySelector("td").getAttribute("colspan")).toBe("4");
  });

  it("modalCancelButton builds the shared Cancel button", () => {
    const btn = core.modalCancelButton();
    expect(btn.textContent).toBe("Cancel");
    expect(btn.className).toBe("btn btn-ghost");
  });
});
