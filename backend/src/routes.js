/* Mounts every module under /api/v1. Add new modules here, one line each. */
"use strict";

const router = require("express").Router();
const verification = require("./modules/verification/verification.routes");
const reviews = require("./modules/reviews/review.routes");
const complaints = require("./modules/complaints/complaint.routes");
const faqs = require("./modules/faqs/faq.routes");
const contact = require("./modules/contact/contact.routes");
const payments = require("./modules/payments/payment.routes");
const ai = require("./modules/ai/ai.routes");

router.use("/health", require("./modules/health/health.routes"));
router.use("/auth", require("./modules/auth/auth.routes"));
router.use("/specializations", require("./modules/specializations/specialization.routes"));
router.use("/clients", require("./modules/clients/client.routes"));
router.use("/lawyers", require("./modules/lawyers/lawyer.routes"));
router.use("/verification", verification.lawyerRouter);
router.use("/documents", require("./modules/documents/document.routes"));
router.use("/cases", require("./modules/cases/case.routes"));
router.use("/appointments", require("./modules/appointments/appointment.routes"));
router.use("/reviews", reviews.publicRouter);
router.use("/complaints", complaints.userRouter);
router.use("/notifications", require("./modules/notifications/notification.routes"));
router.use("/faqs", faqs.publicRouter);
router.use("/contact", contact.publicRouter);
router.use("/payments", payments.paymentRouter);
router.use("/escrow", payments.escrowRouter);
router.use("/ai", ai.aiRouter);
router.use("/conversations", require("./modules/chat/chat.routes"));

// ---------- admin ----------
router.use("/admin/verifications", verification.adminRouter);
router.use("/admin/reviews", reviews.adminRouter);
router.use("/admin/complaints", complaints.adminRouter);
router.use("/admin/faqs", faqs.adminRouter);
router.use("/admin/contact-messages", contact.adminRouter);
router.use("/admin/payments", payments.adminRouter);
router.use("/admin/ai", ai.adminRouter);
router.use("/admin/legal-resources", ai.resourceRouter);
router.use("/admin/audit-logs", require("./modules/audit/audit.routes"));
router.use("/admin/specializations", require("./modules/specializations/specialization.admin.routes"));
// Last: dashboard + users (its router answers 403 to non-admins for any other /admin path).
router.use("/admin", require("./modules/admin/admin.routes"));

module.exports = router;
