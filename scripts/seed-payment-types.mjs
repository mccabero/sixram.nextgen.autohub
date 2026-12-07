/**
 * Run with: node scripts/seed-payment-types.mjs
 * Populates the PAYMENT TYPE parameter group with accepted payment types.
 * Safe to re-run — existing records are skipped by name.
 */

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load .env manually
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

// ---------------------------------------------------------------------------
// Reference data
// ---------------------------------------------------------------------------

const PAYMENT_TYPE_GROUP = {
  name: "PAYMENT TYPE",
  code: "PAYMENT_TYPE",
  description: "Accepted payment methods",
};

const PAYMENT_TYPES = [
  { name: "Cash",        code: "CASH",        sortOrder: 1, description: "Cash payment" },
  { name: "GCash",       code: "GCASH",       sortOrder: 2, description: "GCash mobile payment" },
  { name: "Credit Card", code: "CREDIT_CARD", sortOrder: 3, description: "Credit card payment" },
  { name: "Debit",       code: "DEBIT",       sortOrder: 4, description: "Debit card payment" },
  { name: "MariBank",    code: "MARIBANK",    sortOrder: 5, description: "MariBank digital payment" },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function upsertParameterGroup(client, name, code, description, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "ParameterGroups" WHERE LOWER("Name") = LOWER($1) LIMIT 1`,
    [name]
  );
  if (existing.rows.length > 0) return { id: existing.rows[0].Id, created: false };
  const res = await client.query(
    `INSERT INTO "ParameterGroups" ("Name","Code","Description","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING "Id"`,
    [name, code, description, 1, now, 1, now]
  );
  return { id: res.rows[0].Id, created: true };
}

async function upsertParameter(client, groupId, name, code, sortOrder, description, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "Parameters" WHERE "ParameterGroupId" = $1 AND LOWER("Name") = LOWER($2) LIMIT 1`,
    [groupId, name]
  );
  if (existing.rows.length > 0) return { id: existing.rows[0].Id, created: false };
  const res = await client.query(
    `INSERT INTO "Parameters" ("ParameterGroupId","Name","Code","Description","SortOrder","NumericData","OtherData","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING "Id"`,
    [groupId, name, code, description, sortOrder, 0, null, 1, now, 1, now]
  );
  return { id: res.rows[0].Id, created: true };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const now = new Date();

    // 1. Parameter Group
    console.log("\n[1/2] Creating parameter group...");
    const { id: groupId, created: groupCreated } = await upsertParameterGroup(
      client,
      PAYMENT_TYPE_GROUP.name,
      PAYMENT_TYPE_GROUP.code,
      PAYMENT_TYPE_GROUP.description,
      now
    );
    console.log(`  ${groupCreated ? '+' : '~'} ${PAYMENT_TYPE_GROUP.name} (id=${groupId})`);

    // 2. Payment Type Parameters
    console.log("\n[2/2] Creating payment types...");
    let created = 0, skipped = 0;
    for (const pt of PAYMENT_TYPES) {
      const { created: wasCreated } = await upsertParameter(
        client, groupId, pt.name, pt.code, pt.sortOrder, pt.description, now
      );
      if (wasCreated) {
        console.log(`  + [${pt.code}] ${pt.name}`);
        created++;
      } else {
        console.log(`  ~ [${pt.code}] ${pt.name} (already exists)`);
        skipped++;
      }
    }

    console.log(`\nDone. Created: ${created}, Skipped: ${skipped}`);
  } finally {
    await client.end();
  }
}

main().catch(err => {
  console.error("Seed failed:", err);
  process.exit(1);
});
