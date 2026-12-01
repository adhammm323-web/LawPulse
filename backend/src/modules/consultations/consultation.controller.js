"use strict";

const service = require("./consultation.service");
const { ok, created, paginated } = require("../../utils/response");

module.exports = {
  // client
  async listForClient(req, res) {
    const { items, meta } = await service.listForClient(req.user, req.query);
    paginated(res, items, meta);
  },
  async create(req, res) {
    created(res, await service.create(req.user, req.body, req), "Consultation request sent.");
  },
  async cancel(req, res) {
    ok(res, await service.cancel(req.user, req.params.id, req.body, req), "Consultation cancelled.");
  },
  // lawyer
  async listForLawyer(req, res) {
    const { items, meta } = await service.listForLawyer(req.user, req.query);
    paginated(res, items, meta);
  },
  async respond(req, res) {
    const result = await service.respond(req.user, req.params.id, req.body, req);
    ok(res, result, result.status === "ACCEPTED" ? "Request accepted. A case and appointment were created." : "Request declined.");
  },
  async complete(req, res) {
    ok(res, await service.complete(req.user, req.params.id, req), "Consultation marked as completed.");
  },
  // both
  async get(req, res) {
    ok(res, await service.get(req.user, req.params.id));
  },
};
