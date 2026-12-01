"use strict";

const service = require("./document.service");
const storage = require("../../services/storage");
const { ok, created, paginated, noContent } = require("../../utils/response");

async function upload(req, res) {
  created(res, await service.upload(req.user, req.file, req.body), "Document uploaded.");
}

async function get(req, res) {
  ok(res, await service.get(req.params.id, req.user));
}

async function download(req, res) {
  await storage.send(res, await service.getFile(req.params.id, req.user));
}

async function remove(req, res) {
  await service.remove(req.params.id, req.user);
  noContent(res);
}

async function listForClient(req, res) {
  const { items, meta } = await service.listForClient(req.user, req.query);
  paginated(res, items, meta);
}

module.exports = { upload, get, download, remove, listForClient };
