/* Demo data for local development and tests.
     npm run seed
   WARNING: deletes every row first. Refuses to run with NODE_ENV=production.
   All people below are fictional. Passwords are test values from .env. */
"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });
const bcrypt = require("bcrypt");
const { PrismaClient, Prisma } = require("@prisma/client");

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed a production database.");
  process.exit(1);
}
if (process.argv.includes("--test") && process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

const prisma = new PrismaClient();
const ROUNDS = Number(process.env.BCRYPT_ROUNDS) || 12;
const PASSWORDS = {
  CLIENT: process.env.SEED_DEMO_PASSWORD_CLIENT || "client123",
  LAWYER: process.env.SEED_DEMO_PASSWORD_LAWYER || "lawyer123",
  ADMIN: process.env.SEED_DEMO_PASSWORD_ADMIN || "admin123",
};

// ---------- date helpers (relative to now, so the demo always looks current) ----------
const DAY = 86400000;
function at(days, hour = 10, minute = 0) {
  const d = new Date(Date.now() + days * DAY);
  d.setHours(hour, minute, 0, 0);
  return d;
}
const plusMinutes = (d, m) => new Date(d.getTime() + m * 60000);
const time = (hhmm) => new Date(`1970-01-01T${hhmm}:00.000Z`);
const money = (n) => new Prisma.Decimal(n);

// Child tables first so foreign keys never block the reset.
const RESET_ORDER = [
  "auditLog", "aiDocumentAnalysis", "aiSearchHistory", "webhookEvent", "escrowTransaction", "payout",
  "complaintResponse", "complaint", "payment", "message", "conversation", "document", "review",
  "appointment", "caseUpdate", "case", "consultation", "lawyerAvailability", "verificationDocument",
  "lawyerSpecialization", "specialization", "notification", "refreshToken", "faq", "contactMessage",
  "legalResource", "clientProfile", "lawyerProfile", "user",
];

async function reset() {
  for (const model of RESET_ORDER) await prisma[model].deleteMany();
}

async function main() {
  console.log("Resetting tables...");
  await reset();

  const hashes = {};
  for (const [role, pw] of Object.entries(PASSWORDS)) hashes[role] = await bcrypt.hash(pw, ROUNDS);

  // ---------- specializations ----------
  const specs = [
    ["Corporate & Commercial", "corporate-commercial"],
    ["Dispute Resolution", "dispute-resolution"],
    ["Banking & Finance", "banking-finance"],
    ["Employment Law", "employment-law"],
    ["Intellectual Property", "intellectual-property"],
    ["M&A", "m-and-a"],
    ["Criminal Law", "criminal-law"],
    ["Family Law", "family-law"],
  ];
  const specId = {};
  for (const [name, slug] of specs) {
    const s = await prisma.specialization.create({ data: { name, slug } });
    specId[slug] = s.id;
  }

  // ---------- users ----------
  const admin = await prisma.user.create({
    data: {
      email: process.env.SEED_ADMIN_EMAIL || "admin@lawpulse.test",
      fullName: "Nadia Kamal",
      phone: "+20 100 000 0001",
      passwordHash: hashes.ADMIN,
      role: "ADMIN",
      createdAt: at(-30),
    },
  });

  async function client(email, fullName, daysAgo, extra = {}) {
    return prisma.user.create({
      data: {
        email, fullName, phone: "+20 101 000 " + String(1000 + daysAgo).slice(-4), passwordHash: hashes.CLIENT,
        role: "CLIENT", createdAt: at(-daysAgo), ...extra,
        clientProfile: { create: { city: "Cairo" } },
      },
    });
  }
  const ahmed = await client("client@lawpulse.test", "Ahmed Hassan", 6);
  const mariam = await client("mariam@lawpulse.test", "Mariam Ali", 5);
  await client("youssef@lawpulse.test", "Youssef Adel", 4, { status: "SUSPENDED", suspendReason: "Repeated no-shows" });
  const sara = await client("sara.m@lawpulse.test", "Sara Mahmoud", 3);

  async function lawyer(email, { fullName, ...p }, status, daysAgo, slugs) {
    const user = await prisma.user.create({
      data: {
        email, fullName, phone: "+20 102 000 " + String(2000 + daysAgo).slice(-4), passwordHash: hashes.LAWYER,
        role: "LAWYER", createdAt: at(-daysAgo),
        lawyerProfile: {
          create: {
            ...p,
            verificationStatus: status,
            submittedAt: status === "DRAFT" ? null : at(-daysAgo, 12),
            reviewedById: ["APPROVED", "REJECTED"].includes(status) ? admin.id : null,
            reviewedAt: ["APPROVED", "REJECTED"].includes(status) ? at(-daysAgo + 1) : null,
            specializations: { create: slugs.map((s) => ({ specializationId: specId[s] })) },
          },
        },
      },
    });
    if (status === "APPROVED") {
      await prisma.lawyerAvailability.createMany({
        data: [
          [0, "10:00", "16:00"], [1, "09:00", "15:00"], [2, "11:00", "17:00"], [3, "10:00", "16:00"], [4, "09:00", "14:00"],
        ].map(([weekday, s, e]) => ({ lawyerId: user.id, weekday, startTime: time(s), endTime: time(e) })),
      });
    }
    return user;
  }

  const mona = await lawyer("lawyer@lawpulse.test", {
    fullName: "Mona Adel", barEmail: "mona@bar.example", age: 34, title: "Senior Associate",
    bio: "Commercial lawyer helping businesses with contracts, supplier disputes and company matters.",
    yearsExperience: 10, consultationFee: money(750), responseTime: "Within 24 hours",
  }, "APPROVED", 20, ["corporate-commercial", "dispute-resolution"]);

  const approvedExtra = [
    ["youssef.kamel@lawpulse.test", "Youssef Kamel", "Managing Partner", 52, 25, ["corporate-commercial", "m-and-a"], "Advises on company structuring, mergers and long-term commercial strategy.", 1500],
    ["laila.mansour@lawpulse.test", "Laila Mansour", "Employment Lawyer", 39, 14, ["employment-law"], "Supports employers and employees with contracts, disputes and labour-law compliance.", 600],
    ["hany.saleh@lawpulse.test", "Hany Saleh", "Senior Litigator", 47, 20, ["dispute-resolution", "criminal-law"], "Represents clients before courts from case preparation to final judgment.", 1000],
    ["rania.fouad@lawpulse.test", "Rania Fouad", "IP Counsel", 36, 11, ["intellectual-property"], "Protects trademarks, copyrights and brand assets.", 800],
    ["tamer.sobhy@lawpulse.test", "Tamer Sobhy", "Banking & Finance Lawyer", 44, 18, ["banking-finance"], "Advises on lending, financing structures and financial regulation.", 1200],
    ["dina.helmy@lawpulse.test", "Dina Helmy", "Family Lawyer", 41, 15, ["family-law"], "Guides clients through marriage contracts, custody and inheritance matters.", 500],
  ];
  const approved = [mona];
  for (const [email, fullName, title, age, years, slugs, bio, fee] of approvedExtra) {
    approved.push(await lawyer(email, {
      fullName, title, age, yearsExperience: years, bio, consultationFee: money(fee),
      barEmail: email.replace("@lawpulse.test", "@bar.example"), responseTime: "Within 24 hours",
    }, "APPROVED", 30, slugs));
  }

  await lawyer("omar@lawpulse.test", { fullName: "Omar Nabil", barEmail: "omar@bar.example", age: 41 }, "PENDING", 0, ["corporate-commercial"]);
  await lawyer("sara@lawpulse.test", { fullName: "Sara Youssef", barEmail: "sara@bar.example", age: 29 }, "PENDING", 1, ["employment-law"]);
  await lawyer("khaled@lawpulse.test", { fullName: "Khaled Fawzy", barEmail: "khaled@bar.example", age: 37 }, "PENDING", 2, ["criminal-law"]);
  await lawyer("karim@lawpulse.test", {
    fullName: "Karim Mostafa", barEmail: "karim@bar.example", age: 38, rejectionReason: "Bar card number could not be verified.",
  }, "REJECTED", 12, ["dispute-resolution"]);
  await lawyer("new.lawyer@lawpulse.test", { fullName: "Nour Samir", barEmail: "nour@bar.example", age: 27 }, "DRAFT", 0, []);

  // ---------- consultations, cases, appointments (mostly for Mona) ----------
  const c1 = await prisma.consultation.create({ data: {
    clientId: ahmed.id, lawyerId: mona.id, issueType: "CRIMINAL", subject: "Criminal complaint by former partner", requestedStart: at(3, 10, 30),
    description: "Need advice on a criminal complaint filed against me by a former partner.", createdAt: at(-1),
  } });
  await prisma.consultation.create({ data: {
    clientId: sara.id, lawyerId: mona.id, issueType: "BUSINESS", subject: "Unpaid bonuses from former employer", requestedStart: at(2, 12),
    description: "Employment dispute follow-up with my former employer about unpaid bonuses.", createdAt: at(-1),
  } });
  await prisma.consultation.create({ data: {
    clientId: mariam.id, lawyerId: mona.id, issueType: "BUSINESS", subject: "Incorporating a technology startup", requestedStart: at(5, 11),
    description: "Company incorporation consultation for a new technology startup.", createdAt: at(0, 8),
  } });

  // accepted -> case in progress
  const c4 = await prisma.consultation.create({ data: {
    clientId: ahmed.id, lawyerId: mona.id, issueType: "CONTRACT_REVIEW", subject: "Terminating a supply agreement", requestedStart: at(-4, 10),
    description: "Supplier failed to deliver on time; want to terminate the supply agreement.",
    status: "ACCEPTED", respondedAt: at(-5), createdAt: at(-6),
  } });
  const case1 = await prisma.case.create({ data: {
    consultationId: c4.id, clientId: ahmed.id, lawyerId: mona.id, title: "Contract dispute",
    status: "IN_PROGRESS", nextAction: "Client meeting", dueDate: at(1), createdAt: at(-5),
  } });
  await prisma.caseUpdate.createMany({ data: [
    { caseId: case1.id, authorId: mona.id, note: "Reviewed the supply agreement; clause 7.2 allows termination for late delivery.", createdAt: at(-3) },
    { caseId: case1.id, authorId: mona.id, note: "Drafted the legal notice to the supplier.", createdAt: at(-1) },
  ] });

  // completed -> closed case + review
  const c5 = await prisma.consultation.create({ data: {
    clientId: mariam.id, lawyerId: mona.id, issueType: "CONTRACT_REVIEW", subject: "Lease agreement review", requestedStart: at(-12, 13),
    description: "Review of a lease agreement before signing it with the landlord.",
    status: "COMPLETED", respondedAt: at(-13), completedAt: at(-12, 14), createdAt: at(-14),
  } });
  await prisma.case.create({ data: {
    consultationId: c5.id, clientId: mariam.id, lawyerId: mona.id, title: "Lease agreement",
    status: "CLOSED", nextAction: "Closed", closedAt: at(-10), createdAt: at(-13),
  } });
  const c6 = await prisma.consultation.create({ data: {
    clientId: ahmed.id, lawyerId: mona.id, issueType: "BUSINESS", subject: "Registering a sole proprietorship", requestedStart: at(-20, 11),
    description: "Questions about registering a sole proprietorship and the tax card.",
    status: "COMPLETED", respondedAt: at(-21), completedAt: at(-20, 12), createdAt: at(-22),
  } });
  await prisma.consultation.create({ data: {
    clientId: sara.id, lawyerId: approved[2].id, issueType: "FAMILY", subject: "Custody arrangement advice", requestedStart: at(-2, 10),
    description: "Wanted advice about a custody arrangement but resolved it privately.",
    status: "CANCELLED", cancelReason: "Resolved without a lawyer.", cancelledAt: at(-3), createdAt: at(-4),
  } });

  await prisma.appointment.createMany({ data: [
    { clientId: ahmed.id, lawyerId: mona.id, caseId: case1.id, consultationId: c4.id, label: "Contract dispute update", startsAt: at(0, 15), endsAt: plusMinutes(at(0, 15), 45) },
    { clientId: ahmed.id, lawyerId: mona.id, caseId: case1.id, label: "Contract dispute - client meeting", startsAt: at(1, 10), endsAt: plusMinutes(at(1, 10), 60) },
    { clientId: mariam.id, lawyerId: mona.id, consultationId: c5.id, label: "Lease review", startsAt: at(-12, 13), endsAt: plusMinutes(at(-12, 13), 60), status: "COMPLETED" },
  ] });

  // ---------- reviews (only for COMPLETED consultations) + rating cache ----------
  await prisma.review.create({ data: { consultationId: c5.id, clientId: mariam.id, lawyerId: mona.id, rating: 5, comment: "Clear explanations and very good follow-up before signing.", createdAt: at(-9) } });
  await prisma.review.create({ data: { consultationId: c6.id, clientId: ahmed.id, lawyerId: mona.id, rating: 4, comment: "Helpful advice and organised communication.", createdAt: at(-18) } });
  const agg = await prisma.review.aggregate({ where: { lawyerId: mona.id, status: "PUBLISHED" }, _avg: { rating: true }, _count: true });
  await prisma.lawyerProfile.update({ where: { userId: mona.id }, data: { ratingAvg: money(agg._avg.rating.toFixed(2)), ratingCount: agg._count } });

  // ---------- payments + escrow ledger (provider "demo": local test data, not real money) ----------
  async function payment(ref, clientId, lawyerId, consultationId, amount, ledger) {
    const p = await prisma.payment.create({ data: {
      ref, clientId, lawyerId, consultationId, amount: money(amount), provider: "demo",
      providerPaymentId: "demo_" + ref, idempotencyKey: "seed-" + ref, status: "SUCCEEDED", succeededAt: at(-7),
    } });
    for (const type of ledger) {
      await prisma.escrowTransaction.create({ data: {
        lawyerId, paymentId: p.id, type, amount: money(amount),
        createdById: type === "HOLD" ? null : admin.id, note: "Seed data",
      } });
    }
    return p;
  }
  await payment("LP-PAY-1001", mariam.id, mona.id, c5.id, 750, ["HOLD", "RELEASE"]);
  await payment("LP-PAY-1002", ahmed.id, mona.id, c6.id, 750, ["HOLD", "RELEASE"]);
  const heldPayment = await payment("LP-PAY-1003", ahmed.id, mona.id, c4.id, 750, ["HOLD"]);

  // ---------- complaints ----------
  const complaints = [
    [sara.id, "App crash on upload", "PLATFORM_ISSUE", "The page closed while I was uploading a PDF document.", "RESOLVED", "TECH", -9],
    [ahmed.id, "Consultation scheduling issue", "CONSULTATION", "The consultation time changed without any notice to me.", "IN_REVIEW", "SUPPORT", -3],
    [mariam.id, "Question about held payment", "PAYMENT_ESCROW", "I would like to know when the held amount for my case is released.", "OPEN", null, -2],
  ];
  for (const [userId, subject, category, details, status, handlerTeam, days] of complaints) {
    const c = await prisma.complaint.create({ data: {
      userId, subject, category, details, status, handlerTeam, createdAt: at(days),
      resolvedAt: status === "RESOLVED" ? at(days + 2) : null,
      relatedPaymentId: category === "PAYMENT_ESCROW" ? heldPayment.id : null,
    } });
    await prisma.complaint.update({ where: { id: c.id }, data: { ref: "#LP-CMP-" + (1000 + c.id) } });
  }

  // ---------- notifications ----------
  await prisma.notification.createMany({ data: [
    { userId: ahmed.id, type: "CONSULTATION", title: "Consultation accepted", body: "Mona Adel accepted your contract review request.", link: "#dashboard", createdAt: at(-5) },
    { userId: mona.id, type: "CONSULTATION", title: "New consultation request", body: "Mariam Ali requested a business consultation.", link: "#lawyer-dashboard", createdAt: at(0, 8) },
    { userId: mona.id, type: "REVIEW", title: "New review", body: "Mariam Ali rated you 5 stars.", link: "#lawyer-rating", readAt: at(-8), createdAt: at(-9) },
  ] });

  // ---------- FAQ (same content as the current static page) ----------
  const faqs = [
    ["How can I book a lawyer?", "Open Find Lawyer, choose a lawyer and submit a consultation request with your preferred date and basic case details."],
    ["How does escrow work?", "Payment is held securely while the legal service is in progress and becomes available for release after the service reaches the required completion stage."],
    ["Can I follow my request status?", "Yes. The Client Dashboard shows active requests, appointment information and recent activity."],
    ["Where do I communicate with my lawyer?", "Use the Chat page to keep case-related messages together with the relevant lawyer."],
    ["Can I share documents?", "The dashboard includes a document area for files connected to your legal request."],
    ["What should I include in a complaint?", "Add a clear subject, the relevant service or request, and enough detail for the support team to understand the issue."],
  ];
  await prisma.faq.createMany({ data: faqs.map(([question, answer], i) => ({ question, answer, sortOrder: i + 1, createdById: admin.id })) });

  // ---------- legal resources (list only; texts are not stored yet) ----------
  await prisma.legalResource.createMany({ data: [
    { name: "Egyptian Civil Code", kind: "LAW" },
    { name: "Labour Law No. 12/2003", kind: "LAW" },
    { name: "Court of Cassation Rulings", kind: "RULINGS" },
    { name: "Commercial Code", kind: "LAW", enabled: false },
  ] });

  await prisma.contactMessage.create({ data: {
    fullName: "Visitor Example", email: "visitor@example.com", message: "Do you offer consultations in English?",
  } });

  await prisma.auditLog.create({ data: {
    actorId: admin.id, action: "lawyer.approve", entityType: "LawyerProfile", entityId: String(mona.id),
    before: { verificationStatus: "PENDING" }, after: { verificationStatus: "APPROVED" }, createdAt: at(-19),
  } });

  const counts = await Promise.all(["user", "lawyerProfile", "consultation", "case", "payment", "escrowTransaction"].map((m) => prisma[m].count()));
  console.log("Seeded: users=%d lawyers=%d consultations=%d cases=%d payments=%d ledger=%d", ...counts);
  console.log("Demo logins: client@lawpulse.test, lawyer@lawpulse.test, admin@lawpulse.test (passwords in .env)");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
