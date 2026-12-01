/* Audit log for admin actions. Call INSIDE the same transaction as the change,
   so an action and its audit row are saved together or not at all. */
"use strict";

/**
 * @param {object} tx Prisma transaction client
 * @param {object} req Express request (actor, ip, request id)
 * @param {{action: string, entityType: string, entityId: number|string, before?: object, after?: object}} entry
 */
function audit(tx, req, { action, entityType, entityId, before = null, after = null }) {
  return tx.auditLog.create({
    data: {
      actorId: req.user?.id ?? null,
      action,
      entityType,
      entityId: String(entityId),
      before,
      after,
      ip: req.ip?.slice(0, 45) || null,
      requestId: req.id || null,
    },
  });
}

module.exports = { audit };
