"use strict";

const clientService = require("./client.service");
const { ok } = require("../../utils/response");

async function getProfile(req, res) {
  ok(res, { user: await clientService.getProfile(req.user.id) });
}

async function updateProfile(req, res) {
  ok(res, { user: await clientService.updateProfile(req.user.id, req.body) }, "Profile updated.");
}

module.exports = { getProfile, updateProfile };
