#!/usr/bin/env node
import process from "node:process";
import readline from "node:readline/promises";
import bcrypt from "bcryptjs";
import { config } from "../config/env.js";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import User from "../models/User.js";
import { ROLES, normalizeRole } from "../utils/roles.js";

/**
 * Local staff provisioning CLI.
 *
 * There is no public endpoint that can create a security/admin account: an
 * operator with database credentials runs this script instead.
 *
 *   cd server
 *   node scripts/createStaff.js --email staff@university.edu --role security --name "Desk Officer"
 *   npm run staff:create            # interactive prompts
 *
 * Values may also come from STAFF_EMAIL, STAFF_PASSWORD, STAFF_ROLE,
 * STAFF_FULL_NAME. Passwords are read from env/args or prompted without echo,
 * hashed with bcrypt and never printed or logged.
 */

const STAFF_ROLES = ["security", "admin"];

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (!current.startsWith("--")) continue;
    const key = current.slice(2);
    if (key === "update" || key === "help") {
      args[key] = true;
      continue;
    }
    args[key] = argv[index + 1];
    index += 1;
  }
  return args;
}

function printHelp() {
  console.log(`Provision a Security or Admin account (never available via the API).

Usage:
  node scripts/createStaff.js [options]

Options:
  --email <email>        Account email (or STAFF_EMAIL)
  --password <password>  Password, minimum 8 characters (or STAFF_PASSWORD)
  --role <role>          security | admin (or STAFF_ROLE)
  --name <full name>     Display name (or STAFF_FULL_NAME)
  --student-id <id>      Optional
  --department <name>    Optional
  --year <year>          Optional, e.g. "3rd Year"
  --phone <phone>        Optional
  --update               Reset an existing account's password and role
  --help                 Show this help

The password is hashed with bcrypt and is never written to logs.`);
}

async function askHiddenPassword(question) {
  if (!process.stdin.isTTY) {
    throw new Error(
      "No terminal available for a password prompt. Pass --password or set STAFF_PASSWORD.",
    );
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  // Suppress echo of typed characters.
  rl._writeToOutput = () => {};
  process.stdout.write(question);
  const answer = await rl.question("");
  process.stdout.write("\n");
  rl.close();
  return answer;
}

async function prompt(question) {
  if (!process.stdin.isTTY) return "";
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return answer;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    return;
  }

  const email = String(args.email ?? process.env.STAFF_EMAIL ?? (await prompt("Email: ")))
    .trim()
    .toLowerCase();
  const fullName = String(
    args.name ?? process.env.STAFF_FULL_NAME ?? (await prompt("Full name: ")),
  ).trim();
  const role = normalizeRole(args.role ?? process.env.STAFF_ROLE ?? (await prompt("Role (security|admin): ")));
  const password = String(
    args.password ?? process.env.STAFF_PASSWORD ?? (await askHiddenPassword("Password: ")),
  );

  if (!email) throw new Error("An email is required.");
  if (!fullName || fullName.length < 2) throw new Error("A full name of at least 2 characters is required.");

  if (!role || !STAFF_ROLES.includes(role) || !ROLES.includes(role)) {
    throw new Error(`Role must be one of: ${STAFF_ROLES.join(", ")}.`);
  }

  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Password must be 8-72 bytes long.");
  }

  await connectDatabase();

  const existing = await User.findByEmail(email);

  if (existing && !args.update) {
    throw new Error(
      `An account already exists for ${email}. Re-run with --update to reset its password and role.`,
    );
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
  const profile = {
    studentId: args["student-id"] ?? null,
    department: args.department ?? null,
    year: args.year ?? null,
    phone: args.phone ?? null,
  };
  const definedProfile = Object.fromEntries(
    Object.entries(profile).filter(([, value]) => typeof value === "string" && value.length > 0),
  );

  if (existing) {
    await User.updateOne(
      { _id: existing._id },
      { $set: { passwordHash, role, fullName, ...definedProfile } },
    );
    console.log(`Updated ${role} account: ${email} (password reset, existing sessions untouched)`);
  } else {
    await User.create({ email, passwordHash, fullName, role, ...definedProfile });
    console.log(`Created ${role} account: ${email}`);
  }

  console.log("Password was hashed with bcrypt and is not shown or logged.");
}

main()
  .catch((error) => {
    console.error(`Staff provisioning failed: ${error?.message ?? error}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase().catch(() => {});
  });
