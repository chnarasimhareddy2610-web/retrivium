import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * `npm run check` — dependency-free project self-check.
 *
 * 1. Verifies the required Phase 1 files exist.
 * 2. Parses every server JavaScript file with `node --check` (syntax only, no
 *    execution, so no database or environment access is needed).
 * 3. Confirms .env.example documents the variables the server reads, by name.
 */

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const REQUIRED_FILES = [
  "package.json",
  ".env.example",
  "app.js",
  "server.js",
  "config/env.js",
  "config/db.js",
  "middleware/errorHandler.js",
  "middleware/notFound.js",
  "routes/healthRoutes.js",
  "controllers/healthController.js",
  "utils/ApiError.js",
  "models/User.js",
  "models/RefreshSession.js",
  "controllers/authController.js",
  "routes/authRoutes.js",
  "middleware/requireAuth.js",
  "middleware/requireRole.js",
  "middleware/validate.js",
  "middleware/verifyOrigin.js",
  "validators/authValidators.js",
  "utils/tokens.js",
  "utils/cookies.js",
  "utils/roles.js",
  "scripts/createStaff.js",
];

const REQUIRED_ENV_NAMES = [
  "PORT",
  "NODE_ENV",
  "CLIENT_ORIGIN",
  "MONGODB_URI",
  "JWT_ACCESS_SECRET",
  "ACCESS_TOKEN_TTL",
  "REFRESH_TOKEN_TTL",
  "BCRYPT_ROUNDS",
  "COOKIE_SAME_SITE",
];

const SKIPPED_DIRECTORIES = new Set(["node_modules", ".git", "dist", "coverage"]);

const failures = [];

function collectJavaScriptFiles(directory, files = []) {
  for (const entry of readdirSync(directory)) {
    if (SKIPPED_DIRECTORIES.has(entry)) continue;
    const fullPath = path.join(directory, entry);
    if (statSync(fullPath).isDirectory()) {
      collectJavaScriptFiles(fullPath, files);
    } else if (entry.endsWith(".js")) {
      files.push(fullPath);
    }
  }
  return files;
}

for (const relativePath of REQUIRED_FILES) {
  if (!existsSync(path.join(serverRoot, relativePath))) {
    failures.push(`missing required file: ${relativePath}`);
  }
}

const jsFiles = collectJavaScriptFiles(serverRoot);
for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) {
    failures.push(
      `syntax error in ${path.relative(serverRoot, file)}: ${
        (result.stderr || result.stdout || "").trim().split("\n")[0]
      }`,
    );
  }
}

const envExamplePath = path.join(serverRoot, ".env.example");
if (existsSync(envExamplePath)) {
  const declared = new Set(
    readFileSync(envExamplePath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z0-9_]+)=/)?.[1])
      .filter(Boolean),
  );
  for (const name of REQUIRED_ENV_NAMES) {
    if (!declared.has(name)) failures.push(`.env.example is missing ${name}`);
  }
}

if (failures.length > 0) {
  console.error(`check failed (${failures.length} issue${failures.length === 1 ? "" : "s"}):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.info(`check passed: ${jsFiles.length} JavaScript files parsed, required files and env names present`);
