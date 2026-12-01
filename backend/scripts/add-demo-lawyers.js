/* Adds more demo lawyers (fictional people) and more practice areas to the DEVELOPMENT database,
   and gives every approved lawyer without a photo an illustrated portrait.
   Safe to run again: existing emails / practice areas are skipped, nothing is deleted.

   Usage (from backend/, MySQL running):
     npm run lawyers:demo                      add lawyers + practice areas + missing photos
     npm run lawyers:demo -- --replace-photos  also redraw photos that already exist

   Every demo lawyer logs in with the SEED_DEMO_PASSWORD_LAWYER password (default lawyer123). */
"use strict";

process.env.NODE_ENV = process.env.NODE_ENV || "development";
const bcrypt = require("bcrypt");
const prisma = require("../src/config/database");
const storage = require("../src/services/storage");
const { drawAvatar } = require("./lib/avatar");

const PASSWORD = process.env.SEED_DEMO_PASSWORD_LAWYER || "lawyer123";
const replacePhotos = process.argv.includes("--replace-photos");

const NEW_SPECIALIZATIONS = [
  ["Real Estate Law", "real-estate"],
  ["Tax Law", "tax-law"],
  ["Administrative Law", "administrative-law"],
  ["Immigration & Nationality", "immigration-nationality"],
  ["Arbitration", "arbitration"],
  ["Technology & Data Privacy", "technology-data-privacy"],
  ["Medical Malpractice", "medical-malpractice"],
  ["Insurance Law", "insurance-law"],
  ["Construction Law", "construction-law"],
  ["Maritime & Transport", "maritime-transport"],
];

// [email, name, gender, title, age, years, fee, location, specialization slugs, bio]
const LAWYERS = [
  ["ahmed.hafez@lawpulse.test", "Ahmed Hafez", "m", "Managing Partner", 55, 28, 1800, "Cairo, Egypt", ["corporate-commercial", "arbitration"], "Leads complex commercial matters and international arbitration for regional companies."],
  ["amr.ehab@lawpulse.test", "Amr Ehab", "m", "Dispute Resolution", 46, 19, 1100, "Cairo, Egypt", ["dispute-resolution", "arbitration"], "Handles commercial litigation and settlement negotiations from first notice to judgment."],
  ["amr.hafez@lawpulse.test", "Amr Hafez", "m", "Head of Procedures", 43, 17, 900, "Giza, Egypt", ["administrative-law", "dispute-resolution"], "Guides clients through court procedures, filings and government authorities."],
  ["salma.fathy@lawpulse.test", "Salma Fathy", "f", "Real Estate Counsel", 38, 12, 850, "New Cairo, Egypt", ["real-estate", "construction-law"], "Reviews property purchases, leases and off-plan contracts before you sign."],
  ["mostafa.ragab@lawpulse.test", "Mostafa Ragab", "m", "Tax Partner", 50, 24, 1500, "Cairo, Egypt", ["tax-law", "corporate-commercial"], "Advises companies and individuals on tax planning, audits and disputes with the Tax Authority."],
  ["heba.lotfy@lawpulse.test", "Heba Lotfy", "f", "Family Law Specialist", 40, 15, 650, "Alexandria, Egypt", ["family-law"], "Supports clients in divorce, custody, alimony and inheritance with care and discretion."],
  ["karim.zaki@lawpulse.test", "Karim Zaki", "m", "Criminal Defense Lawyer", 45, 20, 1200, "Cairo, Egypt", ["criminal-law"], "Defends clients in criminal investigations and trials, including economic crimes."],
  ["nada.soliman@lawpulse.test", "Nada Soliman", "f", "Technology & Privacy Counsel", 34, 9, 950, "Smart Village, Giza", ["technology-data-privacy", "intellectual-property"], "Helps startups with data protection, software licensing and online terms."],
  ["sherif.mahmoud@lawpulse.test", "Sherif Mahmoud", "m", "Construction Lawyer", 52, 25, 1400, "Cairo, Egypt", ["construction-law", "arbitration"], "Advises contractors and developers on FIDIC contracts, delays and claims."],
  ["yasmin.adel@lawpulse.test", "Yasmin Adel", "f", "Immigration Lawyer", 36, 10, 700, "Cairo, Egypt", ["immigration-nationality", "administrative-law"], "Handles residency permits, nationality files and work visas for families and companies."],
  ["hossam.eldin@lawpulse.test", "Hossam Eldin", "m", "Maritime Counsel", 57, 30, 1600, "Port Said, Egypt", ["maritime-transport", "insurance-law"], "Represents shipowners and cargo interests in shipping and transport disputes."],
  ["mai.ibrahim@lawpulse.test", "Mai Ibrahim", "f", "Medical Law Attorney", 39, 13, 800, "Mansoura, Egypt", ["medical-malpractice", "insurance-law"], "Represents patients and hospitals in medical negligence and insurance claims."],
  ["tarek.nour@lawpulse.test", "Tarek Nour", "m", "Employment Counsel", 42, 16, 750, "Alexandria, Egypt", ["employment-law"], "Drafts employment contracts and represents workers and employers before labour courts."],
  ["reem.kamal@lawpulse.test", "Reem Kamal", "f", "Banking Lawyer", 37, 11, 1000, "Cairo, Egypt", ["banking-finance", "tax-law"], "Advises on loans, guarantees and financial compliance for SMEs."],
  ["walid.saad@lawpulse.test", "Walid Saad", "m", "IP & Brands Lawyer", 48, 21, 1100, "Cairo, Egypt", ["intellectual-property"], "Registers and defends trademarks, patents and copyrights in Egypt and the region."],
];

// Gender of the original seed lawyers (for their drawings).
const FEMALE_NAMES = new Set(["Mona", "Laila", "Rania", "Dina", "Sara", "Nour", "Salma", "Heba", "Nada", "Yasmin", "Mai", "Reem", "Mariam"]);
const genderOf = (fullName) => (FEMALE_NAMES.has(fullName.split(" ")[0]) ? "f" : "m");

// Sun-Thu working hours (Cairo time), like the original demo lawyers.
const HOURS = [[0, "10:00", "16:00"], [1, "09:00", "15:00"], [2, "11:00", "17:00"], [3, "10:00", "16:00"], [4, "09:00", "14:00"]];
const time = (hhmm) => new Date(`1970-01-01T${hhmm}:00.000Z`);

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", status: "ACTIVE" }, select: { id: true } });

  // ---------- practice areas ----------
  let addedSpecs = 0;
  for (const [name, slug] of NEW_SPECIALIZATIONS) {
    const exists = await prisma.specialization.findFirst({ where: { OR: [{ slug }, { name }] } });
    if (!exists) {
      await prisma.specialization.create({ data: { name, slug } });
      addedSpecs++;
    }
  }
  const specId = Object.fromEntries((await prisma.specialization.findMany()).map((s) => [s.slug, s.id]));

  // ---------- lawyers ----------
  const hash = await bcrypt.hash(PASSWORD, 10);
  let addedLawyers = 0;
  for (const [email, fullName, , title, age, years, fee, location, slugs, bio] of LAWYERS) {
    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) continue;
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email, fullName, phone: "+20 10" + String(10000000 + Math.floor(Math.random() * 89999999)), passwordHash: hash, role: "LAWYER",
          lawyerProfile: {
            create: {
              barEmail: email.replace("@lawpulse.test", "@bar.example"), age, title, bio, yearsExperience: years, location,
              consultationFee: fee, consultationMode: "BOTH", responseTime: "Within 24 hours",
              verificationStatus: "APPROVED", submittedAt: now, reviewedAt: now, reviewedById: admin?.id ?? null,
              specializations: { create: slugs.filter((s) => specId[s]).map((s) => ({ specializationId: specId[s] })) },
            },
          },
        },
      });
      await tx.lawyerAvailability.createMany({ data: HOURS.map(([weekday, s, e]) => ({ lawyerId: user.id, weekday, startTime: time(s), endTime: time(e) })) });
    });
    addedLawyers++;
  }

  // ---------- photos for approved lawyers ----------
  const genderByEmail = Object.fromEntries(LAWYERS.map((l) => [l[0], l[2]]));
  const lawyers = await prisma.lawyerProfile.findMany({
    where: { verificationStatus: "APPROVED", user: { status: { not: "DELETED" } }, ...(!replacePhotos && { photoKey: null }) },
    select: { userId: true, photoKey: true, user: { select: { fullName: true, email: true } } },
  });
  for (const l of lawyers) {
    const png = drawAvatar(l.userId * 7 + 3, genderByEmail[l.user.email] || genderOf(l.user.fullName), 360);
    const stored = await storage.save({ buffer: png, originalname: "portrait.png", size: png.length }, ["png"], "photos");
    await prisma.lawyerProfile.update({ where: { userId: l.userId }, data: { photoKey: stored.storageKey } });
    if (l.photoKey) await storage.remove(l.photoKey).catch(() => {});
  }

  const approvedCount = await prisma.lawyerProfile.count({ where: { verificationStatus: "APPROVED", user: { status: "ACTIVE" } } });
  console.log(`Practice areas added: ${addedSpecs}. Lawyers added: ${addedLawyers}. Photos drawn: ${lawyers.length}.`);
  console.log(`Approved, active lawyers now: ${approvedCount}. New lawyers log in with the demo lawyer password.`);
}

main()
  .catch((err) => {
    console.error("Failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
