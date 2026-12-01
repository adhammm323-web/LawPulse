"use strict";

const service = require("./verification.service");
const storage = require("../../services/storage");
const { ok, created, paginated } = require("../../utils/response");

// ---------- lawyer ----------
async function getStatus(req, res) {
  ok(res, await service.getStatus(req.user.id));
}

async function uploadDocument(req, res) {
  created(res, await service.uploadDocument(req.user.id, req.file, req.body), "Document uploaded.");
}

async function submit(req, res) {
  ok(res, await service.submit(req.user.id), "Submitted for review. An admin will check your documents.");
}

// ---------- admin ----------
async function list(req, res) {
  const { items, meta } = await service.list(req.query);
  paginated(res, items, meta);
}

async function detail(req, res) {
  ok(res, await service.detail(req.params.id));
}

async function downloadDocument(req, res) {
  const doc = await service.getDocumentFile(req.params.id, req.params.docId);
  await storage.send(res, doc);
}

async function approve(req, res) {
  ok(res, await service.decide(req, req.params.id, "APPROVED"), "Lawyer approved.");
}

async function reject(req, res) {
  ok(res, await service.decide(req, req.params.id, "REJECTED", req.body.reason), "Lawyer rejected.");
}

module.exports = { getStatus, uploadDocument, submit, list, detail, downloadDocument, approve, reject };
