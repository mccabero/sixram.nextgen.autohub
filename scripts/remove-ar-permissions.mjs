/**
 * Run with: node scripts/remove-ar-permissions.mjs
 * Removes the Accounts Receivable permission and all role assignments for it.
 * Safe to re-run — does nothing if the permission no longer exists.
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

const AR_PERMISSION_KEY = "page.operations.accounts_receivable.view";

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const existing = await client.query(
      `SELECT "Id" FROM "Permissions" WHERE LOWER("Key") = LOWER($1) LIMIT 1`,
      [AR_PERMISSION_KEY]
    );

    if (existing.rows.length === 0) {
      console.log(`~ Permission '${AR_PERMISSION_KEY}' not found — nothing to remove.`);
      return;
    }

    const permissionId = existing.rows[0].Id;

    const roleAssignments = await client.query(
      `SELECT COUNT(*) AS count FROM "RolePermissions" WHERE "PermissionId" = $1`,
      [permissionId]
    );
    const count = Number(roleAssignments.rows[0].count);

    await client.query(
      `DELETE FROM "RolePermissions" WHERE "PermissionId" = $1`,
      [permissionId]
    );
    console.log(`  - Removed ${count} role assignment(s) for '${AR_PERMISSION_KEY}'`);

    await client.query(
      `DELETE FROM "Permissions" WHERE "Id" = $1`,
      [permissionId]
    );
    console.log(`  - Removed permission '${AR_PERMISSION_KEY}' (id=${permissionId})`);

    console.log("\nDone.");
  } finally {
    await client.end();
  }
}

main().catch(err => {
  console.error("Script failed:", err);
  process.exit(1);
});
