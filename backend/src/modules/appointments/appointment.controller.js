"use strict";

const service = require("./appointment.service");
const { ok, created, paginated, noContent } = require("../../utils/response");

module.exports = {
  async list(req, res) {
    const { items, meta } = await service.list(req.user, req.query);
    paginated(res, items, meta);
  },
  async get(req, res) {
    ok(res, await service.get(req.user, req.params.id));
  },
  async create(req, res) {
    created(res, await service.create(req.user, req.body), "Appointment scheduled.");
  },
  async update(req, res) {
    ok(res, await service.update(req.user, req.params.id, req.body), "Appointment updated.");
  },
  async cancel(req, res) {
    await service.cancel(req.user, req.params.id, req.query.reason);
    noContent(res);
  },
  async schedule(req, res) {
    ok(res, await service.schedule(req.user, req.query));
  },
};
