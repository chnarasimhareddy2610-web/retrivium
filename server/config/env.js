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
const TOKEN_TTL_PATTERN = /^\d+[smhd]$/;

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
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, "must be at least 32 characters (use a random string, not a word)"),
  ACCESS_TOKEN_TTL: z
    .string()
    .trim()
    .regex(TOKEN_TTL_PATTERN, "must be a duration such as 900s, 15m, 12h or 7d")
    .default("15m"),
  REFRESH_TOKEN_TTL: z
    .string()
    .trim()
    .regex(TOKEN_TTL_PATTERN, "must be a duration such as 900s, 15m, 12h or 7d")
    .default("7d"),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
});

const parsed = envSchema.safeParse({
  NODE_ENV: process.env.NODE_ENV,
  PORT: process.env.PORT,
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN,
  MONGODB_URI: process.env.MONGODB_URI,
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
  ACCESS_TOKEN_TTL: process.env.ACCESS_TOKEN_TTL,
  REFRESH_TOKEN_TTL: process.env.REFRESH_TOKEN_TTL,
  BCRYPT_ROUNDS: process.env.BCRYPT_ROUNDS,
  COOKIE_SAME_SITE: process.env.COOKIE_SAME_SITE,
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

// `none` is only meaningful (and only accepted by browsers) together with
// `secure`, which is enabled in production - a cross-site deployment needs
// both. Local development stays on `lax` over http.
if (parsed.data.COOKIE_SAME_SITE === "none" && parsed.data.NODE_ENV !== "production") {
  throw new Error(
    "Invalid server environment configuration.\n" +
      "  - COOKIE_SAME_SITE: \"none\" requires NODE_ENV=production (Secure cookies need HTTPS).\n" +
      "    Use \"lax\" for local development.",
  );
}

export const config = Object.freeze({
  nodeEnv: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  clientOrigin: parsed.data.CLIENT_ORIGIN,
  mongoUri: parsed.data.MONGODB_URI,
  isProduction: parsed.data.NODE_ENV === "production",
  jwtAccessSecret: parsed.data.JWT_ACCESS_SECRET,
  accessTokenTtl: parsed.data.ACCESS_TOKEN_TTL,
  refreshTokenTtl: parsed.data.REFRESH_TOKEN_TTL,
  bcryptRounds: parsed.data.BCRYPT_ROUNDS,
  cookieSameSite: parsed.data.COOKIE_SAME_SITE,
});

export default config;
