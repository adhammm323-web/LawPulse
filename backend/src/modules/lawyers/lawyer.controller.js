"use strict";

const lawyerService = require("./lawyer.service");
const { ok, created } = require("../../utils/response");

async function getProfile(req, res) {
  ok(res, { user: await lawyerService.getProfile(req.user.id) });
}

async function createProfile(req, res) {
  created(res, { user: await lawyerService.createProfile(req.user.id, req.body) }, "Profile created.");
}

async function updateProfile(req, res) {
  ok(res, { user: await lawyerService.updateProfile(req.user.id, req.body) }, "Profile updated.");
}

// ---------- public directory ----------
const publicService = require("./lawyer.public.service");
const { paginated } = require("../../utils/response");

async function search(req, res) {
  const { items, meta } = await publicService.search(req.query);
  paginated(res, items, meta);
}

async function getPublic(req, res) {
  ok(res, await publicService.getById(req.params.id));
}

module.exports = { getProfile, createProfile, updateProfile, search, getPublic };
