/**
 * Clears all data from: Customers, Vehicles, Inspections, Estimates (Availments),
 * Packages, Services, ServiceCategories, ServiceGroups — plus their child tables.
 *
 * Usage:
 *   node scripts/cleanup-data.mjs            # dry run — shows row counts only
 *   node scripts/cleanup-data.mjs --confirm  # actually deletes
 */

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load .env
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
  console.error("Could not read .env file.");
  process.exit(1);
}

const require = createRequire(import.meta.url);
const { Client } = require("pg");

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("DATABASE_URL is not set in .env");
  process.exit(1);
}

const isDryRun = !process.argv.includes("--confirm");

// ---------------------------------------------------------------------------
// Deletion plan — order matters (children before parents)
// ---------------------------------------------------------------------------

// Each entry: [table, description]
const STEPS = [
  // ── Children of Inspections ──────────────────────────────────────────────
  ["InspectionTechnicians",  "Inspection technician assignments"],

  // ── Children of Estimates (Availments) ──────────────────────────────────
  ["EstimateTechnicians",    "Availment technician assignments"],
  ["EstimateServices",       "Availment service lines"],
  ["EstimateProducts",       "Availment product lines"],
  ["EstimatePackages",       "Availment package links"],

  // ── Inspections and Estimates ────────────────────────────────────────────
  ["Inspections",            "Inspections"],
  ["Estimates",              "Availments"],

  // ── Children of Packages ─────────────────────────────────────────────────
  ["PackageServices",        "Package service lines"],
  ["PackageProducts",        "Package product lines"],

  // ── Catalog data ─────────────────────────────────────────────────────────
  ["Packages",               "Packages"],
  ["Services",               "Services"],
  ["ServiceCategories",      "Service categories"],
  ["ServiceGroups",          "Service groups"],

  // ── Core entities ────────────────────────────────────────────────────────
  ["Vehicles",               "Vehicles"],
  ["Customers",              "Customers"],
];

// Tables NOT being cleaned but that may reference our targets — checked upfront.
const FK_RISK_CHECKS = [
  { table: "JobOrders",       label: "Job Orders",   note: "references Customers, Vehicles, ServiceGroups" },
  { table: "JobOrderServices", label: "Job Order Services", note: "references Services" },
  { table: "JobOrderPackages", label: "Job Order Packages", note: "references Packages" },
  { table: "InvoicePackages",  label: "Invoice Packages",  note: "references Packages" },
  { table: "Invoices",         label: "Invoices",    note: "references Customers" },
  { table: "Deposits",         label: "Deposits",    note: "references Customers" },
  { table: "Memberships",      label: "Memberships", note: "references Customers" },
  { table: "Payments",         label: "Payments",    note: "references Customers" },
  { table: "QuickSales",       label: "Quick Sales", note: "references Customers" },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function pad(str, len) {
  return String(str).padEnd(len);
}

async function countRows(client, table) {
  const res = await client.query(`SELECT COUNT(*) AS n FROM "${table}"`);
  return parseInt(res.rows[0].n, 10);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const client = new Client({ connectionString: DATABASE_URL });
await client.connect();

try {
  console.log("\n=== Autohub Data Cleanup ===\n");

  if (isDryRun) {
    console.log("Mode: DRY RUN (no data will be deleted)\n");
    console.log("Re-run with --confirm to actually delete.\n");
  } else {
    console.log("Mode: ⚠️  LIVE DELETE — this cannot be undone!\n");
  }

  // ── 1. FK-risk pre-check ─────────────────────────────────────────────────
  console.log("── Checking tables NOT being cleaned (FK risk) ──────────────");
  let hasRisk = false;
  for (const { table, label, note } of FK_RISK_CHECKS) {
    const n = await countRows(client, table);
    const marker = n > 0 ? "⚠️ " : "✓  ";
    console.log(`  ${marker}${pad(label, 24)} ${pad(n + " rows", 12)} (${note})`);
    if (n > 0) hasRisk = true;
  }

  if (hasRisk && !isDryRun) {
    console.log("\n⚠️  WARNING: Some tables above have rows that reference data\n"
      + "   you are about to delete. The script will fail with a FK\n"
      + "   constraint error if those rows exist when the parent is deleted.\n"
      + "   Resolve those dependencies first, or extend this script.\n");
  }

  // ── 2. Row counts before deletion ────────────────────────────────────────
  console.log("\n── Rows to be deleted ───────────────────────────────────────");
  let total = 0;
  const counts = [];
  for (const [table, desc] of STEPS) {
    const n = await countRows(client, table);
    counts.push(n);
    total += n;
    console.log(`  ${pad(desc, 36)} ${n.toLocaleString()} rows  [${table}]`);
  }

  console.log(`\n  Total: ${total.toLocaleString()} rows across ${STEPS.length} tables\n`);

  if (isDryRun) {
    console.log("Dry run complete. No data was changed.\n");
    console.log("To delete, run:  node scripts/cleanup-data.mjs --confirm\n");
    process.exit(0);
  }

  if (total === 0) {
    console.log("Nothing to delete — all tables are already empty.\n");
    process.exit(0);
  }

  // ── 3. Execute within a transaction ──────────────────────────────────────
  console.log("── Deleting ─────────────────────────────────────────────────");
  await client.query("BEGIN");

  try {
    for (let i = 0; i < STEPS.length; i++) {
      const [table, desc] = STEPS[i];
      if (counts[i] === 0) {
        console.log(`  SKIP   ${desc} (empty)`);
        continue;
      }
      await client.query(`DELETE FROM "${table}"`);
      console.log(`  DONE   ${desc} — ${counts[i].toLocaleString()} rows deleted`);
    }

    await client.query("COMMIT");
    console.log(`\n✅ Cleanup complete. ${total.toLocaleString()} rows deleted.\n`);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("\n❌ Error — transaction rolled back. No data was changed.");
    console.error("   " + err.message + "\n");
    process.exit(1);
  }
} finally {
  await client.end();
}
