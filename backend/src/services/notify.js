/* In-app notifications. Pass a transaction client so the notification is saved with the change. */
"use strict";

function notify(tx, userId, { type, title, body, link = null }) {
  return tx.notification.create({ data: { userId, type, title, body, link } });
}

async function notifyAdmins(tx, { type, title, body, link = null }) {
  const admins = await tx.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { id: true } });
  if (!admins.length) return;
  await tx.notification.createMany({ data: admins.map((a) => ({ userId: a.id, type, title, body, link })) });
}

module.exports = { notify, notifyAdmins };
