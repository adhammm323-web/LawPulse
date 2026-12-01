// Vitest for the web app (public/). Run: npm run test:web
"use strict";

module.exports = {
  test: {
    environment: "jsdom",
    include: ["tests/frontend/**/*.test.mjs"],
  },
};
