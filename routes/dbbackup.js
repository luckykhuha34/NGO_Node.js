const express = require("express");
const path = require("path");
const fs = require("fs");
const mongoose = require("mongoose");
const archiver = require("archiver");
const bcrypt = require("bcryptjs");

const router = express.Router();
const loggerFunction = require("../utils/loggerFunction");

// Uploads directory path
const UPLOADS_DIR = path.join(__dirname, "../uploads");
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// bcrypt hash of the backup security string (plaintext key is never stored in code)
const BACKUP_SECURITY_KEY_HASH =
  "$2y$10$zmHtJSdPu4GIbCkf2HbPG.T.32LtM7rkPz9RHBM9QCbbbtr.5iQsW";

// Helper: security string validation (compares key against bcrypt hash)
function validateSecurityString(providedKey) {
  if (!providedKey || typeof providedKey !== "string") {
    return false;
  }

  return bcrypt.compareSync(providedKey.trim(), BACKUP_SECURITY_KEY_HASH);
}

// Helper: extract the provided key from query/header
function getProvidedKey(req) {
  return (
    req.query.secret ||
    req.query.key ||
    req.query.token ||
    req.query.securityString ||
    req.headers["x-backup-key"] ||
    req.headers["x-security-key"]
  );
}

/**
 * ============================
 * EXPORT DATABASE (JSON BACKUP)
 * ============================
 * GET /api/dbbackup/export
 *
 * Query Parameter: ?secret=YOUR_SECURITY_STRING (or ?key=, ?token=)
 * OR Header: x-backup-key / x-security-key
 */
router.get("/export", async (req, res) => {
  const route = "GET /dbbackup/export";
  try {
    const providedKey = getProvidedKey(req);

    if (!validateSecurityString(providedKey)) {
      loggerFunction(
        "warn",
        `${route} - Unauthorized attempt: Invalid or missing security string from IP: ${req.ip || req.connection?.remoteAddress}`
      );
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid or missing security string",
      });
    }

    loggerFunction("info", `${route} - DB export started`);

    const collections = await mongoose.connection.db.collections();

    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="db-backup-${Date.now()}.zip"`
    );

    const archive = archiver("zip", { zlib: { level: 9 } });

    archive.on("error", (err) => {
      loggerFunction("error", `${route} - Archiver error: ${err.message}`);
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          message: "DB export archiving failed",
          error: err.message,
        });
      }
    });

    archive.pipe(res);

    for (const collection of collections) {
      const name = collection.collectionName;

      loggerFunction("info", `${route} - Exporting collection: ${name}`);

      const docs = [];
      const cursor = collection.find({});

      await cursor.forEach((doc) => {
        docs.push(doc);
      });

      archive.append(JSON.stringify(docs, null, 2), { name: `${name}.json` });
    }

    await archive.finalize();

    loggerFunction("info", `${route} - DB export completed successfully`);
  } catch (error) {
    loggerFunction("error", `${route} - Error: ${error.message}`);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "DB export failed",
        error: error.message,
      });
    }
  }
});

/**
 * ============================
 * EXPORT UPLOADS FOLDER (ZIP BACKUP)
 * ============================
 * GET /api/dbbackup/uploads
 *
 * Query Parameter: ?secret=YOUR_SECURITY_STRING (or ?key=, ?token=)
 * OR Header: x-backup-key / x-security-key
 */
router.get("/uploads", async (req, res) => {
  const route = "GET /dbbackup/uploads";
  try {
    const providedKey = getProvidedKey(req);

    if (!validateSecurityString(providedKey)) {
      loggerFunction(
        "warn",
        `${route} - Unauthorized attempt: Invalid or missing security string from IP: ${req.ip || req.connection?.remoteAddress}`
      );
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid or missing security string",
      });
    }

    loggerFunction("info", `${route} - Uploads backup export started`);

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const zipFileName = `uploads-backup-${timestamp}.zip`;

    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${zipFileName}"`
    );

    const archive = archiver("zip", { zlib: { level: 9 } });

    archive.on("error", (err) => {
      loggerFunction("error", `${route} - Archiver error: ${err.message}`);
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          message: "Uploads backup archiving failed",
          error: err.message,
        });
      }
    });

    archive.on("warning", (err) => {
      if (err.code === "ENOENT") {
        loggerFunction("warn", `${route} - Archiver warning: ${err.message}`);
      } else {
        loggerFunction("error", `${route} - Archiver warning/error: ${err.message}`);
      }
    });

    archive.pipe(res);

    // Stream entire uploads directory preserving folder hierarchy
    archive.directory(UPLOADS_DIR, "uploads");

    await archive.finalize();

    loggerFunction("info", `${route} - Uploads backup export completed successfully`);
  } catch (error) {
    loggerFunction("error", `${route} - Error: ${error.message}`);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "Uploads backup export failed",
        error: error.message,
      });
    }
  }
});

module.exports = router;
