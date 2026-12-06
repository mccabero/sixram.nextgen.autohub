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
  { name: "Car Wash", description: "Car wash, waxing, and interior care services" },
];

const SERVICE_CATEGORIES = [
  { name: "Car Wash",      description: "Vehicle washing services" },
  { name: "Waxing",        description: "Hand and machine waxing services" },
  { name: "Interior Care", description: "Interior care and air system services" },
];

// group + category are matched by name to look up their IDs
const SERVICES = [
  // ── Express Wash ─────────────────────────────────────────────────────────
  { name: "Express Wash - Small",   code: "EXW-SM",  group: "Car Wash", category: "Car Wash", rate: 150,  description: "Quick daily maintenance wash with exterior cleaning and interior vacuuming to keep your vehicle clean, fresh, and presentable." },
  { name: "Express Wash - Medium",  code: "EXW-MD",  group: "Car Wash", category: "Car Wash", rate: 170,  description: "Quick daily maintenance wash with exterior cleaning and interior vacuuming to keep your vehicle clean, fresh, and presentable." },
  { name: "Express Wash - Large",   code: "EXW-LG",  group: "Car Wash", category: "Car Wash", rate: 200,  description: "Quick daily maintenance wash with exterior cleaning and interior vacuuming to keep your vehicle clean, fresh, and presentable." },
  { name: "Express Wash - XL",      code: "EXW-XL",  group: "Car Wash", category: "Car Wash", rate: 220,  description: "Quick daily maintenance wash with exterior cleaning and interior vacuuming to keep your vehicle clean, fresh, and presentable." },
  { name: "Express Wash - XXL",     code: "EXW-XXL", group: "Car Wash", category: "Car Wash", rate: 250,  description: "Quick daily maintenance wash with exterior cleaning and interior vacuuming to keep your vehicle clean, fresh, and presentable." },

  // ── CAR WASH — Signature Wash ────────────────────────────────────────────
  { name: "Signature Wash - Small",  code: "SGW-SM",  group: "Car Wash", category: "Car Wash", rate: 220, description: "Premium wash with thorough exterior cleaning, interior vacuuming, tire and plastic trim dressing, and finishing spray wax for enhanced gloss and shine." },
  { name: "Signature Wash - Medium", code: "SGW-MD",  group: "Car Wash", category: "Car Wash", rate: 260, description: "Premium wash with thorough exterior cleaning, interior vacuuming, tire and plastic trim dressing, and finishing spray wax for enhanced gloss and shine." },
  { name: "Signature Wash - Large",  code: "SGW-LG",  group: "Car Wash", category: "Car Wash", rate: 280, description: "Premium wash with thorough exterior cleaning, interior vacuuming, tire and plastic trim dressing, and finishing spray wax for enhanced gloss and shine." },
  { name: "Signature Wash - XL",     code: "SGW-XL",  group: "Car Wash", category: "Car Wash", rate: 320, description: "Premium wash with thorough exterior cleaning, interior vacuuming, tire and plastic trim dressing, and finishing spray wax for enhanced gloss and shine." },
  { name: "Signature Wash - XXL",    code: "SGW-XXL", group: "Car Wash", category: "Car Wash", rate: 350, description: "Premium wash with thorough exterior cleaning, interior vacuuming, tire and plastic trim dressing, and finishing spray wax for enhanced gloss and shine." },

  // ── CAR WASH — Under Wash ────────────────────────────────────────────────
  { name: "Under Wash - Small",   code: "UDW-SM",  group: "Car Wash", category: "Car Wash", rate: 750,  description: "High-pressure wash to remove dirt, mud, and road grime underneath." },
  { name: "Under Wash - Medium",  code: "UDW-MD",  group: "Car Wash", category: "Car Wash", rate: 800,  description: "High-pressure wash to remove dirt, mud, and road grime underneath." },
  { name: "Under Wash - Large",   code: "UDW-LG",  group: "Car Wash", category: "Car Wash", rate: 850,  description: "High-pressure wash to remove dirt, mud, and road grime underneath." },
  { name: "Under Wash - XL",      code: "UDW-XL",  group: "Car Wash", category: "Car Wash", rate: 900,  description: "High-pressure wash to remove dirt, mud, and road grime underneath." },
  { name: "Under Wash - XXL",     code: "UDW-XXL", group: "Car Wash", category: "Car Wash", rate: 950,  description: "High-pressure wash to remove dirt, mud, and road grime underneath." },

  // ── CAR WASH — Engine Wash ───────────────────────────────────────────────
  { name: "Engine Wash - Small",   code: "ENW-SM",  group: "Car Wash", category: "Car Wash", rate: 300,  description: "Safe degreasing and cleaning of the engine bay." },
  { name: "Engine Wash - Medium",  code: "ENW-MD",  group: "Car Wash", category: "Car Wash", rate: 350,  description: "Safe degreasing and cleaning of the engine bay." },
  { name: "Engine Wash - Large",   code: "ENW-LG",  group: "Car Wash", category: "Car Wash", rate: 400,  description: "Safe degreasing and cleaning of the engine bay." },
  { name: "Engine Wash - XL",      code: "ENW-XL",  group: "Car Wash", category: "Car Wash", rate: 450,  description: "Safe degreasing and cleaning of the engine bay." },
  { name: "Engine Wash - XXL",     code: "ENW-XXL", group: "Car Wash", category: "Car Wash", rate: 500,  description: "Safe degreasing and cleaning of the engine bay." },

  // ── INTERIOR CARE — Air Cabin Reset (flat rate all sizes) ────────────────
  { name: "Air Cabin Reset - Small",   code: "ACR-SM",  group: "Car Wash", category: "Interior Care", rate: 300, description: "AC sanitizing treatment that helps reduce unwanted odors and microbial contamination for a fresher cabin environment." },
  { name: "Air Cabin Reset - Medium",  code: "ACR-MD",  group: "Car Wash", category: "Interior Care", rate: 300, description: "AC sanitizing treatment that helps reduce unwanted odors and microbial contamination for a fresher cabin environment." },
  { name: "Air Cabin Reset - Large",   code: "ACR-LG",  group: "Car Wash", category: "Interior Care", rate: 300, description: "AC sanitizing treatment that helps reduce unwanted odors and microbial contamination for a fresher cabin environment." },
  { name: "Air Cabin Reset - XL",      code: "ACR-XL",  group: "Car Wash", category: "Interior Care", rate: 300, description: "AC sanitizing treatment that helps reduce unwanted odors and microbial contamination for a fresher cabin environment." },
  { name: "Air Cabin Reset - XXL",     code: "ACR-XXL", group: "Car Wash", category: "Interior Care", rate: 300, description: "AC sanitizing treatment that helps reduce unwanted odors and microbial contamination for a fresher cabin environment." },

  // ── WAXING — Hand Wax ───────────────────────────────────────────────────
  { name: "Hand Wax - Small",   code: "HWX-SM",  group: "Car Wash", category: "Waxing", rate: 350,  description: "Hand-applied wax for protection and natural shine." },
  { name: "Hand Wax - Medium",  code: "HWX-MD",  group: "Car Wash", category: "Waxing", rate: 400,  description: "Hand-applied wax for protection and natural shine." },
  { name: "Hand Wax - Large",   code: "HWX-LG",  group: "Car Wash", category: "Waxing", rate: 450,  description: "Hand-applied wax for protection and natural shine." },
  { name: "Hand Wax - XL",      code: "HWX-XL",  group: "Car Wash", category: "Waxing", rate: 500,  description: "Hand-applied wax for protection and natural shine." },
  { name: "Hand Wax - XXL",     code: "HWX-XXL", group: "Car Wash", category: "Waxing", rate: 550,  description: "Hand-applied wax for protection and natural shine." },

  // ── WAXING — Machine Wax ────────────────────────────────────────────────
  { name: "Machine Wax - Small",   code: "MWX-SM",  group: "Car Wash", category: "Waxing", rate: 600,  description: "Machine-applied wax and deeper gloss, durability and long-lasting protection." },
  { name: "Machine Wax - Medium",  code: "MWX-MD",  group: "Car Wash", category: "Waxing", rate: 650,  description: "Machine-applied wax and deeper gloss, durability and long-lasting protection." },
  { name: "Machine Wax - Large",   code: "MWX-LG",  group: "Car Wash", category: "Waxing", rate: 700,  description: "Machine-applied wax and deeper gloss, durability and long-lasting protection." },
  { name: "Machine Wax - XL",      code: "MWX-XL",  group: "Car Wash", category: "Waxing", rate: 750,  description: "Machine-applied wax and deeper gloss, durability and long-lasting protection." },
  { name: "Machine Wax - XXL",     code: "MWX-XXL", group: "Car Wash", category: "Waxing", rate: 800,  description: "Machine-applied wax and deeper gloss, durability and long-lasting protection." },

  // ── CAR WASH — Express Wash (Motorcycle) ───────────────────────────────────
  { name: "Express Wash - Moto S", code: "EXW-MO-S", group: "Car Wash", category: "Car Wash", rate: 150, description: "Quick daily maintenance wash with exterior cleaning and interior vacuuming to keep your vehicle clean, fresh, and presentable." },
  { name: "Express Wash - Moto L", code: "EXW-MO-L", group: "Car Wash", category: "Car Wash", rate: 180, description: "Quick daily maintenance wash with exterior cleaning and interior vacuuming to keep your vehicle clean, fresh, and presentable." },

  // ── WAXING — Hand Wax (Motorcycle) ─────────────────────────────────────────
  { name: "Hand Wax - Moto", code: "HWX-MO", group: "Car Wash", category: "Waxing", rate: 250, description: "Hand-applied wax for protection and natural shine." },

  // ── WAXING — Machine Wax (Motorcycle) ──────────────────────────────────────
  { name: "Machine Wax - Moto", code: "MWX-MO", group: "Car Wash", category: "Waxing", rate: 300, description: "Machine-applied wax and deeper gloss, durability and long-lasting protection." },

  // ── COMPLIMENTARY — Asphalt/Tree Sap/Bird Droppings Removal (₱0 add-on) ─
  { name: "Asphalt, Tree Sap & Bird Droppings Removal", code: "ATBR", group: "Car Wash", category: "Car Wash", rate: 0, description: "Complimentary removal of asphalt, tree sap, and bird droppings." },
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

async function upsertService(client, name, code, groupId, categoryId, rate, description, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "Services" WHERE LOWER("Name") = LOWER($1) LIMIT 1`,
    [name]
  );
  if (existing.rows.length > 0) {
    if (description !== undefined) {
      await client.query(
        `UPDATE "Services" SET "Description" = $1, "UpdatedDateTime" = $2 WHERE "Id" = $3`,
        [description ?? null, now, existing.rows[0].Id]
      );
      return 'updated';
    }
    return 'skipped';
  }
  await client.query(
    `INSERT INTO "Services"
       ("Name","Code","Description","ServiceGroupId","ServiceCategoryId","StandardRate","StandardHours",
        "CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [name, code, description ?? null, groupId, categoryId, rate, 0, 1, now, 1, now]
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
    let created = 0, updated = 0, skipped = 0;
    for (const svc of SERVICES) {
      const groupId    = groupMap[svc.group];
      const categoryId = categoryMap[svc.category];
      if (!groupId || !categoryId) {
        console.warn(`  WARN: Missing group/category for '${svc.name}' — skipping`);
        continue;
      }
      const result = await upsertService(client, svc.name, svc.code, groupId, categoryId, svc.rate, svc.description, now);
      if (result === 'created') {
        console.log(`  + [${svc.code}] ${svc.name} — ₱${svc.rate.toLocaleString()}`);
        created++;
      } else if (result === 'updated') {
        console.log(`  ~ [${svc.code}] ${svc.name} — description updated`);
        updated++;
      } else {
        skipped++;
      }
    }

    console.log("\nDone!\n");
    console.log("  Service Groups     —", SERVICE_GROUPS.length, "processed");
    console.log("  Service Categories —", SERVICE_CATEGORIES.length, "processed");
    console.log("  Services           — created:", created, "| updated:", updated, "| skipped:", skipped);
    console.log("");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
