/* Multipart upload of ONE file in the field "file".
   Kept in memory (max UPLOAD_MAX_MB) so its content can be checked before anything is written. */
"use strict";

const multer = require("multer");
const env = require("../config/environment");

const uploadSingle = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.UPLOAD_MAX_MB * 1024 * 1024, files: 1, fields: 10, fieldSize: 10 * 1024 },
}).single("file");

module.exports = { uploadSingle };
