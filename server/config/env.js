import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

/**
 * Environment configuration.
 *
 * Values come from server/.env (local only, git-ignored) or from the process
 * environment. Validation happens once at startup so a misconfigured process
 * fails immediately with an actionable message instead of failing later at the
 * first query.
 *
 * Security: validation messages name variables and the reason, never the
 * supplied value — a connection string must not leak into logs or stack traces.
 */

const currentDir = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: path.resolve(currentDir, "../.env"), quiet: true });

const MONGO_URI_PATTERN = /^mongodb(\+srv)?:\/\/\S+$/;

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_ORIGIN: z.string().trim().url().default("http://localhost:5173"),
  MONGODB_URI: z
    .string()
    .trim()
    .refine(
      (value) => MONGO_URI_PATTERN.test(value),
      "must be a mongodb:// or mongodb+srv:// connection string",
    ),
});

const parsed = envSchema.safeParse({
  NODE_ENV: process.env.NODE_ENV,
  PORT: process.env.PORT,
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN,
  MONGODB_URI: process.env.MONGODB_URI,
});

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => {
      const name = issue.path.join(".") || "environment";
      return `  - ${name}: ${issue.message}`;
    })
    .join("\n");

  throw new Error(
    `Invalid server environment configuration.\n${details}\n` +
      "Copy server/.env.example to server/.env and provide your own local values.",
  );
}

export const config = Object.freeze({
  nodeEnv: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  clientOrigin: parsed.data.CLIENT_ORIGIN,
  mongoUri: parsed.data.MONGODB_URI,
  isProduction: parsed.data.NODE_ENV === "production",
});

export default config;
