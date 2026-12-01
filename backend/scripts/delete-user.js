/* Permanently deletes a CLIENT or LAWYER account and everything that only exists because of it
   (consultations, cases, appointments, chats, reviews, documents and their files, complaints, ...).

   Usage (from backend/):
     npm run user:delete -- someone@example.com          -> dry run: only shows what would be deleted
     npm run user:delete -- someone@example.com --yes    -> really deletes (cannot be undone)

   Safety:
   - Refuses admins.
   - Refuses accounts that have payments, escrow or payouts: money records must be kept.
     Suspend those accounts from the admin "Clients" / "Lawyers" pages instead.
   - Everything runs in ONE transaction: either all of it is deleted or nothing is.
   - Uses DATABASE_URL from backend/.env (the development database). */
"use strict";

process.env.NODE_ENV = process.env.NODE_ENV || "development";
const prisma = require("../src/config/database");
const storage = require("../src/services/storage");

const email = (process.argv[2] || "").trim().toLowerCase();
const confirmed = process.argv.includes("--yes");

async function plan(tx, user) {
  const id = user.id;
  const consultations = await tx.consultation.findMany({ where: { OR: [{ clientId: id }, { lawyerId: id }] }, select: { id: true } });
  const cIds = consultations.map((c) => c.id);
  const cases = await tx.case.findMany({ where: { OR: [{ clientId: id }, { lawyerId: id }, { consultationId: { in: cIds } }] }, select: { id: true } });
  const kIds = cases.map((k) => k.id);
  const documents = await tx.document.findMany({
    where: { OR: [{ ownerId: id }, { consultationId: { in: cIds } }, { caseId: { in: kIds } }] },
    select: { id: true, storageKey: true },
  });
  const verificationDocs = await tx.verificationDocument.findMany({ where: { lawyerId: id }, select: { storageKey: true } });
  const conversations = await tx.conversation.findMany({ where: { OR: [{ clientId: id }, { lawyerId: id }, { consultationId: { in: cIds } }] }, select: { id: true } });
  const vIds = conversations.map((v) => v.id);
  const money =
    (await tx.payment.count({ where: { OR: [{ clientId: id }, { lawyerId: id }, { consultationId: { in: cIds } }] } })) +
    (await tx.escrowTransaction.count({ where: { OR: [{ lawyerId: id }, { createdById: id }] } })) +
    (await tx.payout.count({ where: { lawyerId: id } }));

  return {
    cIds, kIds, vIds, documents, verificationDocs, money,
    counts: {
      consultations: cIds.length,
      cases: kIds.length,
      caseUpdates: await tx.caseUpdate.count({ where: { OR: [{ caseId: { in: kIds } }, { authorId: id }] } }),
      appointments: await tx.appointment.count({ where: { OR: [{ clientId: id }, { lawyerId: id }, { consultationId: { in: cIds } }, { caseId: { in: kIds } }] } }),
      reviews: await tx.review.count({ where: { OR: [{ clientId: id }, { lawyerId: id }, { consultationId: { in: cIds } }] } }),
      conversations: vIds.length,
      messages: await tx.message.count({ where: { OR: [{ conversationId: { in: vIds } }, { senderId: id }] } }),
      documents: documents.length,
      verificationDocuments: verificationDocs.length,
      complaints: await tx.complaint.count({ where: { userId: id } }),
      notifications: await tx.notification.count({ where: { userId: id } }),
      auditRows: await tx.auditLog.count({ where: { OR: [{ actorId: id }, { entityType: "Consultation", entityId: { in: cIds.map(String) } }] } }),
    },
  };
}

async function main() {
  if (!email) {
    console.log("Usage: npm run user:delete -- someone@example.com [--yes]");
    process.exit(1);
  }
  const user = await prisma.user.findUnique({ where: { email }, include: { lawyerProfile: { select: { photoKey: true } } } });
  if (!user) {
    console.log(`No account with the email ${email}.`);
    process.exit(1);
  }
  if (user.role === "ADMIN") {
    console.log("Admins cannot be deleted with this script.");
    process.exit(1);
  }

  const p = await plan(prisma, user);
  console.log(`Account: #${user.id} ${user.fullName} <${user.email}> (${user.role}, ${user.status})`);
  console.log("Will delete:", p.counts);
  if (p.money) {
    console.log(`Refused: this account has ${p.money} payment/escrow/payout record(s). Money records must be kept - suspend the account from the admin pages instead.`);
    process.exit(1);
  }
  if (!confirmed) {
    console.log("\nDry run only - nothing was deleted. Add --yes to delete permanently.");
    return;
  }

  const files = await prisma.$transaction(async (tx) => {
    const q = await plan(tx, user); // re-read inside the transaction
    const id = user.id;
    const dIds = q.documents.map((d) => d.id);
    await tx.message.deleteMany({ where: { OR: [{ conversationId: { in: q.vIds } }, { senderId: id }] } });
    await tx.conversation.deleteMany({ where: { id: { in: q.vIds } } });
    await tx.document.deleteMany({ where: { id: { in: dIds } } });
    await tx.review.deleteMany({ where: { OR: [{ clientId: id }, { lawyerId: id }, { consultationId: { in: q.cIds } }] } });
    await tx.appointment.deleteMany({ where: { OR: [{ clientId: id }, { lawyerId: id }, { consultationId: { in: q.cIds } }, { caseId: { in: q.kIds } }] } });
    await tx.caseUpdate.deleteMany({ where: { OR: [{ caseId: { in: q.kIds } }, { authorId: id }] } });
    await tx.case.deleteMany({ where: { id: { in: q.kIds } } });
    await tx.consultation.deleteMany({ where: { id: { in: q.cIds } } });
    await tx.complaint.deleteMany({ where: { userId: id } }); // responses cascade
    await tx.auditLog.deleteMany({ where: { OR: [{ actorId: id }, { entityType: "Consultation", entityId: { in: q.cIds.map(String) } }] } });
    // Profile, refresh tokens, notifications, availability, specializations, verification documents
    // and AI history are removed by ON DELETE CASCADE.
    await tx.user.delete({ where: { id } });
    return [...q.documents.map((d) => d.storageKey), ...q.verificationDocs.map((d) => d.storageKey), user.lawyerProfile?.photoKey].filter(Boolean);
  });

  // Files last: only after the database change is committed.
  for (const key of files) await storage.remove(key).catch((err) => console.warn("Could not remove file", key, err.message));
  console.log(`\nDeleted ${user.email} and ${files.length} stored file(s).`);
}

main()
  .catch((err) => {
    console.error("Failed - nothing was deleted:", err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
