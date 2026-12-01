/* optionalAuthenticate: sets req.user when a valid access token is sent, otherwise continues
   as an anonymous request. Never fails; use only on public endpoints that work either way. */
"use strict";

const authenticate = require("./authenticate");

module.exports = function optionalAuthenticate(req, res, next) {
  if (!req.get("authorization")) return next();
  authenticate(req, res, () => next()); // any auth error -> anonymous
};
