/**
 * Run with: node scripts/seed-services.mjs
 * Populates ServiceGroups, ServiceCategories, and Services for GW Premium Car Care.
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

const SERVICE_GROUPS = [
  { name: "Detailing",   description: "Exterior and interior detailing services" },
  { name: "Protection",  description: "Vehicle protection services including coating, tint, and PPF" },
  { name: "Car Wash",    description: "Car wash, waxing, and interior care services" },
];

const SERVICE_CATEGORIES = [
  { name: "Exterior Detailing",      description: "Exterior cleaning and detailing services" },
  { name: "Interior Detailing",      description: "Interior cleaning and detailing services" },
  { name: "Specialty Services",      description: "Specialty detailing add-ons" },
  { name: "Undercoating",            description: "Underbody rust and noise protection" },
  { name: "Ceramic Coating",         description: "Long-term paint protection ceramic coatings" },
  { name: "Window Tint",             description: "Nano ceramic window tinting" },
  { name: "Paint Protection Film",   description: "PPF clear bra film installation" },
  { name: "Car Wash",                description: "Vehicle washing services" },
  { name: "Waxing",                  description: "Hand and machine waxing services" },
  { name: "Interior Care",           description: "Interior care and air system services" },
];

// group + category are matched by name to look up their IDs
const SERVICES = [
  // ── EXTERIOR DETAILING ──────────────────────────────────────────────────
  { name: "Premium Exterior Detailing - Small",  code: "PED-SM",  group: "Detailing", category: "Exterior Detailing", rate: 4500 },
  { name: "Premium Exterior Detailing - Medium", code: "PED-MD",  group: "Detailing", category: "Exterior Detailing", rate: 5000 },
  { name: "Premium Exterior Detailing - Large",  code: "PED-LG",  group: "Detailing", category: "Exterior Detailing", rate: 5500 },

  // ── INTERIOR DETAILING ──────────────────────────────────────────────────
  { name: "Quick Interior Detailing - Small",    code: "QID-SM",  group: "Detailing", category: "Interior Detailing", rate: 4500 },
  { name: "Quick Interior Detailing - Medium",   code: "QID-MD",  group: "Detailing", category: "Interior Detailing", rate: 5500 },
  { name: "Quick Interior Detailing - Large",    code: "QID-LG",  group: "Detailing", category: "Interior Detailing", rate: 6500 },

  { name: "Basic Interior Detailing - Small",    code: "BID-SM",  group: "Detailing", category: "Interior Detailing", rate: 7500 },
  { name: "Basic Interior Detailing - Medium",   code: "BID-MD",  group: "Detailing", category: "Interior Detailing", rate: 8500 },
  { name: "Basic Interior Detailing - Large",    code: "BID-LG",  group: "Detailing", category: "Interior Detailing", rate: 9500 },

  { name: "Elite Interior Detailing - Small",    code: "EID-SM",  group: "Detailing", category: "Interior Detailing", rate: 11500 },
  { name: "Elite Interior Detailing - Medium",   code: "EID-MD",  group: "Detailing", category: "Interior Detailing", rate: 12500 },
  { name: "Elite Interior Detailing - Large",    code: "EID-LG",  group: "Detailing", category: "Interior Detailing", rate: 13500 },

  // ── SPECIALTY SERVICES ──────────────────────────────────────────────────
  { name: "Headlight Restoration - Each",        code: "HLR-EA",  group: "Detailing", category: "Specialty Services", rate: 1500 },
  { name: "Headlight Restoration - Pair",        code: "HLR-PR",  group: "Detailing", category: "Specialty Services", rate: 2000 },
  { name: "Acid Rain Removal",                   code: "ARR",     group: "Detailing", category: "Specialty Services", rate: 2500 },
  { name: "Glass Detailing",                     code: "GDT",     group: "Detailing", category: "Specialty Services", rate: 3500 },

  // ── UNDERCOATING ────────────────────────────────────────────────────────
  { name: "Wurth Undercoating - Small",          code: "WUC-SM",  group: "Protection", category: "Undercoating", rate: 14500 },
  { name: "Wurth Undercoating - Medium",         code: "WUC-MD",  group: "Protection", category: "Undercoating", rate: 15500 },
  { name: "Wurth Undercoating - Large",          code: "WUC-LG",  group: "Protection", category: "Undercoating", rate: 16500 },
  { name: "Wurth Undercoating - XL",             code: "WUC-XL",  group: "Protection", category: "Undercoating", rate: 17500 },

  // ── CERAMIC COATING ─────────────────────────────────────────────────────
  { name: "Arapex Graphene Ceramic Coating - Small",  code: "ACC-SM",  group: "Protection", category: "Ceramic Coating", rate: 22500 },
  { name: "Arapex Graphene Ceramic Coating - Medium", code: "ACC-MD",  group: "Protection", category: "Ceramic Coating", rate: 25500 },
  { name: "Arapex Graphene Ceramic Coating - Large",  code: "ACC-LG",  group: "Protection", category: "Ceramic Coating", rate: 28500 },
  { name: "Arapex Graphene Ceramic Coating - XL",     code: "ACC-XL",  group: "Protection", category: "Ceramic Coating", rate: 30500 },

  // ── WINDOW TINT ─────────────────────────────────────────────────────────
  { name: "Arapex Nano Ceramic Tint - Small",    code: "ANT-SM",  group: "Protection", category: "Window Tint", rate: 13800 },
  { name: "Arapex Nano Ceramic Tint - Medium",   code: "ANT-MD",  group: "Protection", category: "Window Tint", rate: 15800 },
  { name: "Arapex Nano Ceramic Tint - Large",    code: "ANT-LG",  group: "Protection", category: "Window Tint", rate: 17800 },
  { name: "Arapex Nano Ceramic Tint - XL",       code: "ANT-XL",  group: "Protection", category: "Window Tint", rate: 19800 },

  // ── PAINT PROTECTION FILM ───────────────────────────────────────────────
  { name: "Arapex PPF 8.5 mil - Small",          code: "PPF-SM",  group: "Protection", category: "Paint Protection Film", rate: 125000 },
  { name: "Arapex PPF 8.5 mil - Medium",         code: "PPF-MD",  group: "Protection", category: "Paint Protection Film", rate: 135000 },
  { name: "Arapex PPF 8.5 mil - Large",          code: "PPF-LG",  group: "Protection", category: "Paint Protection Film", rate: 145000 },
  { name: "Arapex PPF 8.5 mil - XL",             code: "PPF-XL",  group: "Protection", category: "Paint Protection Film", rate: 155000 },
  { name: "Arapex PPF 8.5 mil - XXL",            code: "PPF-XXL", group: "Protection", category: "Paint Protection Film", rate: 165000 },

  // ── CAR WASH — Express Wash ──────────────────────────────────────────────
  { name: "Express Wash - Small",   code: "EXW-SM",  group: "Car Wash", category: "Car Wash", rate: 150 },
  { name: "Express Wash - Medium",  code: "EXW-MD",  group: "Car Wash", category: "Car Wash", rate: 170 },
  { name: "Express Wash - Large",   code: "EXW-LG",  group: "Car Wash", category: "Car Wash", rate: 200 },
  { name: "Express Wash - XL",      code: "EXW-XL",  group: "Car Wash", category: "Car Wash", rate: 220 },
  { name: "Express Wash - XXL",     code: "EXW-XXL", group: "Car Wash", category: "Car Wash", rate: 250 },

  // ── CAR WASH — Signature Wash ────────────────────────────────────────────
  { name: "Signature Wash - Small",  code: "SGW-SM",  group: "Car Wash", category: "Car Wash", rate: 220 },
  { name: "Signature Wash - Medium", code: "SGW-MD",  group: "Car Wash", category: "Car Wash", rate: 260 },
  { name: "Signature Wash - Large",  code: "SGW-LG",  group: "Car Wash", category: "Car Wash", rate: 280 },
  { name: "Signature Wash - XL",     code: "SGW-XL",  group: "Car Wash", category: "Car Wash", rate: 320 },
  { name: "Signature Wash - XXL",    code: "SGW-XXL", group: "Car Wash", category: "Car Wash", rate: 350 },

  // ── CAR WASH — Under Wash ────────────────────────────────────────────────
  { name: "Under Wash - Small",   code: "UDW-SM",  group: "Car Wash", category: "Car Wash", rate: 750 },
  { name: "Under Wash - Medium",  code: "UDW-MD",  group: "Car Wash", category: "Car Wash", rate: 800 },
  { name: "Under Wash - Large",   code: "UDW-LG",  group: "Car Wash", category: "Car Wash", rate: 850 },
  { name: "Under Wash - XL",      code: "UDW-XL",  group: "Car Wash", category: "Car Wash", rate: 900 },
  { name: "Under Wash - XXL",     code: "UDW-XXL", group: "Car Wash", category: "Car Wash", rate: 950 },

  // ── CAR WASH — Engine Wash ───────────────────────────────────────────────
  { name: "Engine Wash - Small",   code: "ENW-SM",  group: "Car Wash", category: "Car Wash", rate: 300 },
  { name: "Engine Wash - Medium",  code: "ENW-MD",  group: "Car Wash", category: "Car Wash", rate: 350 },
  { name: "Engine Wash - Large",   code: "ENW-LG",  group: "Car Wash", category: "Car Wash", rate: 400 },
  { name: "Engine Wash - XL",      code: "ENW-XL",  group: "Car Wash", category: "Car Wash", rate: 450 },
  { name: "Engine Wash - XXL",     code: "ENW-XXL", group: "Car Wash", category: "Car Wash", rate: 500 },

  // ── INTERIOR CARE — Air Cabin Reset (flat rate all sizes) ────────────────
  { name: "Air Cabin Reset - Small",   code: "ACR-SM",  group: "Car Wash", category: "Interior Care", rate: 300 },
  { name: "Air Cabin Reset - Medium",  code: "ACR-MD",  group: "Car Wash", category: "Interior Care", rate: 300 },
  { name: "Air Cabin Reset - Large",   code: "ACR-LG",  group: "Car Wash", category: "Interior Care", rate: 300 },
  { name: "Air Cabin Reset - XL",      code: "ACR-XL",  group: "Car Wash", category: "Interior Care", rate: 300 },
  { name: "Air Cabin Reset - XXL",     code: "ACR-XXL", group: "Car Wash", category: "Interior Care", rate: 300 },

  // ── WAXING — Hand Wax ───────────────────────────────────────────────────
  { name: "Hand Wax - Small",   code: "HWX-SM",  group: "Car Wash", category: "Waxing", rate: 350 },
  { name: "Hand Wax - Medium",  code: "HWX-MD",  group: "Car Wash", category: "Waxing", rate: 400 },
  { name: "Hand Wax - Large",   code: "HWX-LG",  group: "Car Wash", category: "Waxing", rate: 450 },
  { name: "Hand Wax - XL",      code: "HWX-XL",  group: "Car Wash", category: "Waxing", rate: 500 },
  { name: "Hand Wax - XXL",     code: "HWX-XXL", group: "Car Wash", category: "Waxing", rate: 550 },

  // ── WAXING — Machine Wax ────────────────────────────────────────────────
  { name: "Machine Wax - Small",   code: "MWX-SM",  group: "Car Wash", category: "Waxing", rate: 600 },
  { name: "Machine Wax - Medium",  code: "MWX-MD",  group: "Car Wash", category: "Waxing", rate: 650 },
  { name: "Machine Wax - Large",   code: "MWX-LG",  group: "Car Wash", category: "Waxing", rate: 700 },
  { name: "Machine Wax - XL",      code: "MWX-XL",  group: "Car Wash", category: "Waxing", rate: 750 },
  { name: "Machine Wax - XXL",     code: "MWX-XXL", group: "Car Wash", category: "Waxing", rate: 800 },

  // ── COMPLIMENTARY — Asphalt/Tree Sap/Bird Droppings Removal (₱0 add-on) ─
  { name: "Asphalt, Tree Sap & Bird Droppings Removal", code: "ATBR", group: "Car Wash", category: "Car Wash", rate: 0 },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function upsertServiceGroup(client, name, description, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "ServiceGroups" WHERE LOWER("Name") = LOWER($1) LIMIT 1`,
    [name]
  );
  if (existing.rows.length > 0) return { id: existing.rows[0].Id, created: false };
  const res = await client.query(
    `INSERT INTO "ServiceGroups" ("Name","Description","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING "Id"`,
    [name, description, 1, now, 1, now]
  );
  return { id: res.rows[0].Id, created: true };
}

async function upsertServiceCategory(client, name, description, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "ServiceCategories" WHERE LOWER("Name") = LOWER($1) LIMIT 1`,
    [name]
  );
  if (existing.rows.length > 0) return { id: existing.rows[0].Id, created: false };
  const res = await client.query(
    `INSERT INTO "ServiceCategories" ("Name","Description","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING "Id"`,
    [name, description, 1, now, 1, now]
  );
  return { id: res.rows[0].Id, created: true };
}

async function upsertService(client, name, code, groupId, categoryId, rate, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "Services" WHERE LOWER("Name") = LOWER($1) LIMIT 1`,
    [name]
  );
  if (existing.rows.length > 0) return 'skipped';
  await client.query(
    `INSERT INTO "Services"
       ("Name","Code","ServiceGroupId","ServiceCategoryId","StandardRate","StandardHours",
        "IsReplacement","IsAllowRateOverride","IsMechanicRequired",
        "DisplayStandardHours","DisplayStandardRate","DisplayNotes",
        "CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
    [name, code, groupId, categoryId, rate, 0, false, true, false, false, true, false, 1, now, 1, now]
  );
  return 'created';
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const now = new Date();

    // 1. Service Groups
    console.log("\n[1/3] Creating service groups...");
    const groupMap = {};
    for (const g of SERVICE_GROUPS) {
      const { id, created } = await upsertServiceGroup(client, g.name, g.description, now);
      groupMap[g.name] = id;
      console.log(`  ${created ? '+' : '~'} ${g.name} (id=${id})`);
    }

    // 2. Service Categories
    console.log("\n[2/3] Creating service categories...");
    const categoryMap = {};
    for (const c of SERVICE_CATEGORIES) {
      const { id, created } = await upsertServiceCategory(client, c.name, c.description, now);
      categoryMap[c.name] = id;
      console.log(`  ${created ? '+' : '~'} ${c.name} (id=${id})`);
    }

    // 3. Services
    console.log("\n[3/3] Creating services...");
    let created = 0, skipped = 0;
    for (const svc of SERVICES) {
      const groupId    = groupMap[svc.group];
      const categoryId = categoryMap[svc.category];
      if (!groupId || !categoryId) {
        console.warn(`  WARN: Missing group/category for '${svc.name}' — skipping`);
        continue;
      }
      const result = await upsertService(client, svc.name, svc.code, groupId, categoryId, svc.rate, now);
      if (result === 'created') {
        console.log(`  + [${svc.code}] ${svc.name} — ₱${svc.rate.toLocaleString()}`);
        created++;
      } else {
        skipped++;
      }
    }

    console.log("\nDone!\n");
    console.log("  Service Groups     —", SERVICE_GROUPS.length, "processed");
    console.log("  Service Categories —", SERVICE_CATEGORIES.length, "processed");
    console.log("  Services           — created:", created, "| skipped:", skipped);
    console.log("");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
