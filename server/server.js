import http from "node:http";
import app from "./app.js";
import { config } from "./config/env.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { ensureIndexes } from "./config/indexes.js";

/**
 * Process entry point: connect to MongoDB, then start HTTP. Both the server and
 * the database connection are closed together on shutdown signals.
 */

const SHUTDOWN_TIMEOUT_MS = 10_000;

const server = http.createServer(app);
let shuttingDown = false;

async function shutdown(reason, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.info(`[api] shutting down (${reason})`);

  // Never hang forever: force the process out if draining stalls.
  const forceExit = setTimeout(() => {
    console.error("[api] shutdown timed out, forcing exit");
    process.exit(exitCode || 1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  try {
    await new Promise((resolve) => {
      server.close((error) => {
        if (error) console.error("[api] error while closing HTTP server:", error.message);
        resolve();
      });
    });
    await disconnectDatabase();
  } catch (error) {
    console.error("[api] error during shutdown:", error?.message ?? error);
    exitCode = exitCode || 1;
  } finally {
    clearTimeout(forceExit);
  }

  process.exit(exitCode);
}

async function start() {
  try {
    await connectDatabase();
  } catch (error) {
    console.error("[api] startup aborted: could not connect to MongoDB:", error?.message ?? error);
    console.error("[api] check MONGODB_URI in server/.env and that your Atlas IP allowlist includes this machine");
    process.exit(1);
  }

  // The unique indexes are the only guard against duplicate emails, reference
  // tags, active claims, handover records and refresh-token hashes. If one is
  // missing, refuse to serve requests instead of accepting corrupt writes.
  try {
    await ensureIndexes();
  } catch (error) {
    console.error("[api] startup aborted:", error?.message ?? error);
    console.error(
      "[api] refusing to accept requests without the indexes that protect data integrity",
    );
    await disconnectDatabase().catch(() => {});
    process.exit(1);
  }

  server.on("error", (error) => {
    console.error("[api] HTTP server error:", error?.message ?? error);
    shutdown("server error", 1);
  });

  server.listen(config.port, () => {
    console.info(
      `[api] listening on http://localhost:${config.port} (${config.nodeEnv}, CORS: ${config.clientOrigin})`,
    );
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error("[api] unhandled promise rejection:", reason?.message ?? reason);
  shutdown("unhandled rejection", 1);
});

process.on("uncaughtException", (error) => {
  console.error("[api] uncaught exception:", error?.stack ?? error);
  shutdown("uncaught exception", 1);
});

start();
