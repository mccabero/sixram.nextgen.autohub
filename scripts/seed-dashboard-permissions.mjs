/**
 * Run with: node scripts/seed-dashboard-permissions.mjs
 * Inserts the two dashboard-specific permissions that gate financial data
 * and date-range filtering on the dashboard page.
 * Safe to re-run — existing records are skipped by key.
 */

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const envPath = resolve(__dirname, "../.env");
try {
  const lines = readFileSync(envPath, "utf8").split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
} catch {
  console.error("Could not read .env file. Make sure it exists.");
  process.exit(1);
}

const require = createRequire(import.meta.url);
const { Client } = require("pg");

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("DATABASE_URL is not set in .env");
  process.exit(1);
}

const PERMISSIONS = [
  {
    key: "page.dashboard.financial_data.view",
    name: "Dashboard Financial Data View",
    group: "Page Access",
  },
  {
    key: "dashboard.can_filter",
    name: "Dashboard Filter Access",
    group: "Page Access",
  },
];

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    for (const perm of PERMISSIONS) {
      const existing = await client.query(
        `SELECT "Id" FROM "Permissions" WHERE LOWER("Key") = LOWER($1) LIMIT 1`,
        [perm.key]
      );

      if (existing.rows.length > 0) {
        console.log(`~ Already exists: '${perm.key}' — skipped`);
        continue;
      }

      // Use the first user in the system as the creator/updater
      const userRow = await client.query(`SELECT "Id" FROM "Users" ORDER BY "Id" ASC LIMIT 1`);
      const actorId = userRow.rows[0]?.Id ?? 1;

      await client.query(
        `INSERT INTO "Permissions" ("Key", "Name", "Group", "CreatedById", "CreatedDateTime", "UpdatedById", "UpdatedDateTime")
         VALUES ($1, $2, $3, $4, NOW(), $4, NOW())`,
        [perm.key, perm.name, perm.group, actorId]
      );
      console.log(`+ Inserted: '${perm.key}'`);
    }

    console.log("\nDone. Assign these permissions to roles in Administrators → RBAC.");
  } finally {
    await client.end();
  }
}

main().catch(err => {
  console.error("Script failed:", err);
  process.exit(1);
});
