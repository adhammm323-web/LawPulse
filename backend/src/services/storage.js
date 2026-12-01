/* Private file storage on local disk (outside public/, never served statically).
   Files are named by a random key we generate; the user's file name is only stored as metadata,
   so it can never be used for path traversal. Swap this module for S3 etc. later. */
"use strict";

const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const env = require("../config/environment");
const ApiError = require("../utils/ApiError");

// Allowed types, identified by their first bytes ("magic numbers"), not by the client's claims.
const TYPES = {
  pdf: { mime: "application/pdf", ext: ".pdf", test: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  png: { mime: "image/png", ext: ".png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  jpg: { mime: "image/jpeg", ext: ".jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  docx: {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ext: ".docx",
    // DOCX is a ZIP that contains "word/" entries.
    test: (b) => b.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) && b.includes(Buffer.from("word/")),
  },
};

const DOCUMENT_TYPES = ["pdf", "png", "jpg", "docx"];
const VERIFICATION_TYPES = ["pdf", "png", "jpg"];

/** Strips directories and control characters from a client-supplied file name. */
function safeOriginalName(name) {
  const base = path.basename(String(name || "file").replace(/\\/g, "/"));
  const clean = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_").trim();
  return (clean || "file").slice(0, 200);
}

/** Validates the uploaded buffer and returns its detected type. Throws 422 if not allowed. */
function detectType(file, allowed) {
  if (!file || !file.buffer?.length) {
    throw ApiError.validation([{ field: "file", message: "Choose a file to upload." }]);
  }
  const match = allowed.find((key) => TYPES[key].test(file.buffer));
  if (!match) {
    throw ApiError.validation([
      { field: "file", message: `File type not allowed or content does not match. Allowed: ${allowed.join(", ").toUpperCase()}.` },
    ]);
  }
  return TYPES[match];
}

function resolveKey(storageKey) {
  const full = path.resolve(env.uploadDir, storageKey);
  if (!full.startsWith(path.resolve(env.uploadDir) + path.sep)) throw new Error("Invalid storage key");
  return full;
}

/** Saves a validated upload. Returns the metadata columns for the DB row. */
async function save(file, allowed, folder) {
  const type = detectType(file, allowed);
  const storageKey = `${folder}/${crypto.randomBytes(16).toString("hex")}${type.ext}`;
  const full = resolveKey(storageKey);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, file.buffer, { flag: "wx" }); // never overwrite
  return {
    storageKey,
    originalName: safeOriginalName(file.originalname),
    mimeType: type.mime,
    sizeBytes: file.size,
    sha256: crypto.createHash("sha256").update(file.buffer).digest("hex"),
  };
}

/** Removes a stored file; a missing file is not an error. */
async function remove(storageKey) {
  try {
    await fs.unlink(resolveKey(storageKey));
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
}

/** Sends a stored file as a download (never rendered inline by the browser). */
function send(res, { storageKey, originalName, mimeType }) {
  return new Promise((resolve, reject) => {
    res.download(resolveKey(storageKey), originalName, { headers: { "Content-Type": mimeType }, dotfiles: "deny" }, (err) => {
      if (!err) return resolve();
      if (err.code === "ENOENT" && !res.headersSent) return reject(ApiError.notFound("File not found."));
      return reject(err);
    });
  });
}

module.exports = { save, remove, send, detectType, safeOriginalName, DOCUMENT_TYPES, VERIFICATION_TYPES, resolveKey };
