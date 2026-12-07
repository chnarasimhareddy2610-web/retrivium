import mongoose from "mongoose";
import { config } from "./env.js";

/**
 * Reusable MongoDB connection.
 *
 * - The URI is supplied by configuration only and is never logged.
 * - Connection events are logged without credentials (Mongoose never prints
 *   the URI itself; errors are reduced to their message).
 * - No models or collections are created here.
 */

const READY_STATE_LABELS = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

let listenersRegistered = false;

function registerConnectionListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on("error", (error) => {
    console.error("[db] MongoDB connection error:", error?.message ?? "unknown error");
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("[db] MongoDB disconnected");
  });

  mongoose.connection.on("reconnected", () => {
    console.info("[db] MongoDB reconnected");
  });
}

/**
 * Connect to MongoDB. Throws when the connection cannot be established so the
 * caller can decide whether to start the HTTP server.
 *
 * @param {string} [uri] connection string (defaults to MONGODB_URI)
 * @returns {Promise<import("mongoose").Connection>}
 */
export async function connectDatabase(uri = config.mongoUri) {
  registerConnectionListeners();

  mongoose.set("strictQuery", true);

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
    connectTimeoutMS: 10_000,
    socketTimeoutMS: 45_000,
    maxPoolSize: 10,
    autoIndex: !config.isProduction,
  });

  console.info(
    `[db] MongoDB connected${mongoose.connection.name ? ` (database: ${mongoose.connection.name})` : ""}`,
  );

  return mongoose.connection;
}

/**
 * Human-readable connection state used by the health endpoint and shutdown.
 * @returns {"disconnected"|"connected"|"connecting"|"disconnecting"}
 */
export function getDatabaseState() {
  return READY_STATE_LABELS[mongoose.connection.readyState] ?? "unknown";
}

/** True when MongoDB is ready to serve queries. */
export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

/** Close the connection if it is open. Safe to call more than once. */
export async function disconnectDatabase() {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.connection.close(false);
  console.info("[db] MongoDB connection closed");
}

export default { connectDatabase, disconnectDatabase, getDatabaseState, isDatabaseConnected };
