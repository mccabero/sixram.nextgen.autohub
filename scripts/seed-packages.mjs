/**
 * Run with: node scripts/seed-packages.mjs
 * Populates GW Special Promo Packages (Arapex Armour Package) as proper Package records,
 * each linked to their 4 constituent services via PackageService.
 *
 * Prerequisites: run seed-services.mjs first so all constituent services exist.
 *
 * Safe to re-run — existing packages are skipped by code.
 *
 * NOTE: Undercoating (WUC), Ceramic Coating (ACC), and Window Tint (ANT) only have
 * sizes up to XL. The XXL package links to XL variants for those three services.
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

// ---------------------------------------------------------------------------
// Package data — prices are VAT-inclusive (SubTotal = price / 1.12)
// serviceCodes: [PPF, Undercoating, Tint, Ceramic Coating]
// ---------------------------------------------------------------------------

const PACKAGES = [
  {
    name:    "Arapex Armour Package - Small",
    code:    "AAP-SM",
    price:   125000,
    save:    57050,
    summary: "GW Special Promo Package (Small Vehicle). 4-layer protection system: PPF 8.5mil + Würth Undercoating + Nano Ceramic Tint + Graphene Ceramic Coating (Body, Glass & Rims). Save ₱57,050 vs. individual pricing.",
    serviceCodes: ["PPF-SM", "WUC-SM", "ANT-SM", "ACC-SM"],
  },
  {
    name:    "Arapex Armour Package - Medium",
    code:    "AAP-MD",
    price:   135000,
    save:    63550,
    summary: "GW Special Promo Package (Medium Vehicle). 4-layer protection system: PPF 8.5mil + Würth Undercoating + Nano Ceramic Tint + Graphene Ceramic Coating (Body, Glass & Rims). Save ₱63,550 vs. individual pricing.",
    serviceCodes: ["PPF-MD", "WUC-MD", "ANT-MD", "ACC-MD"],
  },
  {
    name:    "Arapex Armour Package - Large",
    code:    "AAP-LG",
    price:   145000,
    save:    70050,
    summary: "GW Special Promo Package (Large Vehicle). 4-layer protection system: PPF 8.5mil + Würth Undercoating + Nano Ceramic Tint + Graphene Ceramic Coating (Body, Glass & Rims). Save ₱70,050 vs. individual pricing.",
    serviceCodes: ["PPF-LG", "WUC-LG", "ANT-LG", "ACC-LG"],
  },
  {
    name:    "Arapex Armour Package - XL",
    code:    "AAP-XL",
    price:   155000,
    save:    75550,
    summary: "GW Special Promo Package (Extra Large Vehicle). 4-layer protection system: PPF 8.5mil + Würth Undercoating + Nano Ceramic Tint + Graphene Ceramic Coating (Body, Glass & Rims). Save ₱75,550 vs. individual pricing.",
    serviceCodes: ["PPF-XL", "WUC-XL", "ANT-XL", "ACC-XL"],
  },
  {
    name:    "Arapex Armour Package - XXL",
    code:    "AAP-XXL",
    price:   165000,
    save:    76050,
    summary: "GW Special Promo Package (XXtra Large Vehicle). 4-layer protection system: PPF 8.5mil + Würth Undercoating + Nano Ceramic Tint + Graphene Ceramic Coating (Body, Glass & Rims). Save ₱76,050 vs. individual pricing.",
    // WUC/ANT/ACC only go up to XL — using XL services for those three
    serviceCodes: ["PPF-XXL", "WUC-XL", "ANT-XL", "ACC-XL"],
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function calcPricing(totalVatInclusive) {
  const subTotal    = Math.round((totalVatInclusive / 1.12) * 100) / 100;
  const vat12       = Math.round((totalVatInclusive - subTotal) * 100) / 100;
  const totalAmount = totalVatInclusive;
  return { subTotal, vat12, totalAmount };
}

async function getServiceIdByCode(client, code) {
  const res = await client.query(
    `SELECT "Id", "StandardRate" FROM "Services" WHERE UPPER("Code") = UPPER($1) LIMIT 1`,
    [code]
  );
  return res.rows[0] ?? null;
}

async function upsertPackage(client, pkg, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "Packages" WHERE UPPER("Code") = UPPER($1) LIMIT 1`,
    [pkg.code]
  );
  if (existing.rows.length > 0) return { id: existing.rows[0].Id, created: false };

  const { subTotal, vat12, totalAmount } = calcPricing(pkg.price);

  const res = await client.query(
    `INSERT INTO "Packages"
       ("Name","Code","NextServiceReminderDays","IncentiveSA","IncentiveTech",
        "IsHideAmount","IsHideService","IsHidePartsAndMaterials","IsDisplayCode",
        "Summary","SubTotal","VAT12","TotalAmount",
        "CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
     RETURNING "Id"`,
    [
      pkg.name, pkg.code, 0, 0, 0,
      false, false, false, true,
      pkg.summary, subTotal, vat12, totalAmount,
      1, now, 1, now,
    ]
  );
  return { id: res.rows[0].Id, created: true };
}

async function insertPackageService(client, packageId, serviceId, rate, now) {
  const hours  = 1;
  const amount = Math.round(Number(rate) * hours * 100) / 100;
  await client.query(
    `INSERT INTO "PackageServices"
       ("PackageId","ServiceId","Rate","Hours","Amount","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [packageId, serviceId, rate, hours, amount, 1, now, 1, now]
  );
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const now = new Date();
    let created = 0, skipped = 0, warnings = 0;

    console.log("\n[1/1] Creating packages...\n");

    for (const pkg of PACKAGES) {
      const { id: packageId, created: wasCreated } = await upsertPackage(client, pkg, now);

      if (!wasCreated) {
        console.log(`  ~ [${pkg.code}] ${pkg.name} — already exists, skipped`);
        skipped++;
        continue;
      }

      const { subTotal, vat12, totalAmount } = calcPricing(pkg.price);
      console.log(`  + [${pkg.code}] ${pkg.name}`);
      console.log(`      Total: ₱${totalAmount.toLocaleString()}  |  SubTotal: ₱${subTotal.toLocaleString()}  |  VAT: ₱${vat12.toLocaleString()}  |  Save: ₱${pkg.save.toLocaleString()}`);

      // Link constituent services
      for (const code of pkg.serviceCodes) {
        const svc = await getServiceIdByCode(client, code);
        if (!svc) {
          console.warn(`    WARN: Service '${code}' not found — run seed-services.mjs first`);
          warnings++;
          continue;
        }
        await insertPackageService(client, packageId, svc.Id, svc.StandardRate, now);
        console.log(`      → linked ${code} @ ₱${Number(svc.StandardRate).toLocaleString()}`);
      }

      created++;
    }

    console.log("\nDone!\n");
    console.log("  Packages — created:", created, "| skipped:", skipped);
    if (warnings > 0) console.log("  Warnings:", warnings, "(missing constituent services — run seed-services.mjs first)");
    console.log("");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
