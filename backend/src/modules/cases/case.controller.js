"use strict";

const service = require("./case.service");
const { ok, created, paginated } = require("../../utils/response");

module.exports = {
  async listForLawyer(req, res) {
    const { items, meta } = await service.listForLawyer(req.user, req.query);
    paginated(res, items, meta); // meta also carries { counts } per status for the dashboard cards
  },
  async listForClient(req, res) {
    const { items, meta } = await service.listForClient(req.user, req.query);
    paginated(res, items, meta);
  },
  async detail(req, res) {
    ok(res, await service.detail(req.user, req.params.id));
  },
  async changeStatus(req, res) {
    ok(res, await service.changeStatus(req.user, req.params.id, req.body), "Case status updated.");
  },
  async addUpdate(req, res) {
    created(res, await service.addUpdate(req.user, req.params.id, req.body), "Case update saved.");
  },
};
