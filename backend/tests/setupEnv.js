/* Runs before every test file: point the app at the test database and a throw-away upload folder. */
process.env.NODE_ENV = "test";
process.env.UPLOAD_DIR = "uploads-test";
process.env.PAYMENT_PROVIDER = "demo";
process.env.NEW_LAWYER_STATUS = "DRAFT"; // the verification tests expect new lawyers to start as DRAFT
process.env.PAYMENT_WEBHOOK_SECRET = "test-webhook-secret-0123456789abcdefghijklmnop";
if (!process.env.AI_PROVIDER) process.env.AI_PROVIDER = "demo";
