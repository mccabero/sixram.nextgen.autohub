/**
 * Run with: node scripts/seed-signatures.mjs
 * Populates GW Signature Packages (8 packages × 5 sizes = 40 Package records),
 * each linked to their constituent Singles services via PackageService.
 *
 * Prerequisites: run seed-services.mjs first so all Singles services exist.
 *
 * Safe to re-run — existing packages are skipped by code.
 *
 * Notes:
 * - All prices are VAT-inclusive (SubTotal = price / 1.12)
 * - sizedServices: looked up as {BASE_CODE}-{SIZE_SUFFIX} at their StandardRate
 * - freeServices:  looked up by exact code, inserted at Rate = 0 (complimentary)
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
// Size definitions
// ---------------------------------------------------------------------------

const SIZES = [
  { suffix: "SM",  label: "Small" },
  { suffix: "MD",  label: "Medium" },
  { suffix: "LG",  label: "Large" },
  { suffix: "XL",  label: "Extra Large" },
  { suffix: "XXL", label: "XXtra Large" },
];

// ---------------------------------------------------------------------------
// Signature package definitions
// sizedServices: base codes — resolved as {code}-{suffix} per size
// freeServices:  exact codes — inserted at ₱0 (complimentary add-ons)
// prices: array aligned with SIZES order [SM, MD, LG, XL, XXL]
// ---------------------------------------------------------------------------

const SIGNATURES = [
  {
    baseName:      "01 GW Essential",
    baseCode:      "GWE",
    summaryBase:   "Signature Wash + Hand Wax.",
    sizedServices: ["SGW", "HWX"],
    freeServices:  [],
    prices:        [470, 510, 530, 570, 650],
  },
  {
    baseName:      "02 GW Power Clean",
    baseCode:      "GWPC",
    summaryBase:   "Signature Wash + Engine Wash.",
    sizedServices: ["SGW", "ENW"],
    freeServices:  [],
    prices:        [450, 520, 580, 650, 750],
  },
  {
    baseName:      "03 GW Gloss",
    baseCode:      "GWG",
    summaryBase:   "Signature Wash + Machine Wax. FREE: Asphalt, Tree Sap & Bird Droppings Removal.",
    sizedServices: ["SGW", "MWX"],
    freeServices:  ["ATBR"],
    prices:        [650, 720, 780, 850, 950],
  },
  {
    baseName:      "04 GW Undercare",
    baseCode:      "GWUC",
    summaryBase:   "Signature Wash + Under Wash.",
    sizedServices: ["SGW", "UDW"],
    freeServices:  [],
    prices:        [820, 890, 930, 1000, 1100],
  },
  {
    baseName:      "05 GW Fresh Reset",
    baseCode:      "GWFR",
    summaryBase:   "Signature Wash + Air Cabin Reset.",
    sizedServices: ["SGW", "ACR"],
    freeServices:  [],
    prices:        [450, 500, 530, 600, 630],
  },
  {
    baseName:      "06 GW Complete",
    baseCode:      "GWC",
    summaryBase:   "Signature Wash + Engine Wash + Under Wash.",
    sizedServices: ["SGW", "ENW", "UDW"],
    freeServices:  [],
    prices:        [1050, 1150, 1250, 1350, 1450],
  },
  {
    baseName:      "07 GW Shine & Power",
    baseCode:      "GWSP",
    summaryBase:   "Signature Wash + Machine Wax + Engine Wash. FREE: Asphalt, Tree Sap & Bird Droppings Removal.",
    sizedServices: ["SGW", "MWX", "ENW"],
    freeServices:  ["ATBR"],
    prices:        [900, 1000, 1100, 1200, 1300],
  },
  {
    baseName:      "08 GW Ultimate",
    baseCode:      "GWUL",
    summaryBase:   "Signature Wash + Under Wash + Engine Wash + Air Cabin Reset + Machine Wax. FREE: Asphalt, Tree Sap & Bird Droppings Removal.",
    sizedServices: ["SGW", "UDW", "ENW", "ACR", "MWX"],
    freeServices:  ["ATBR"],
    prices:        [1900, 2100, 2250, 2400, 2600],
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function calcPricing(totalVatInclusive) {
  const subTotal    = Math.round((totalVatInclusive / 1.12) * 100) / 100;
  const vat12       = Math.round((totalVatInclusive - subTotal) * 100) / 100;
  return { subTotal, vat12, totalAmount: totalVatInclusive };
}

async function getServiceByCode(client, code) {
  const res = await client.query(
    `SELECT "Id", "StandardRate" FROM "Services" WHERE UPPER("Code") = UPPER($1) LIMIT 1`,
    [code]
  );
  return res.rows[0] ?? null;
}

async function upsertPackage(client, name, code, summary, pricing, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "Packages" WHERE UPPER("Code") = UPPER($1) LIMIT 1`,
    [code]
  );
  if (existing.rows.length > 0) return { id: existing.rows[0].Id, created: false };

  const { subTotal, vat12, totalAmount } = pricing;
  const res = await client.query(
    `INSERT INTO "Packages"
       ("Name","Code","NextServiceReminderDays","IncentiveSA","IncentiveTech",
        "IsHideAmount","IsHideService","IsHidePartsAndMaterials","IsDisplayCode",
        "Summary","SubTotal","VAT12","TotalAmount",
        "CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
     RETURNING "Id"`,
    [
      name, code, 0, 0, 0,
      false, false, false, true,
      summary, subTotal, vat12, totalAmount,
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

    console.log("\n[1/1] Creating signature packages...\n");

    for (const sig of SIGNATURES) {
      for (let i = 0; i < SIZES.length; i++) {
        const { suffix, label } = SIZES[i];
        const price   = sig.prices[i];
        const name    = `${sig.baseName} - ${label}`;
        const code    = `${sig.baseCode}-${suffix}`;
        const summary = `${sig.summaryBase} (${label} vehicle, VAT-inclusive)`;
        const pricing = calcPricing(price);

        const { id: packageId, created: wasCreated } = await upsertPackage(client, name, code, summary, pricing, now);

        if (!wasCreated) {
          console.log(`  ~ [${code}] ${name} — already exists, skipped`);
          skipped++;
          continue;
        }

        console.log(`  + [${code}] ${name} — ₱${price.toLocaleString()}`);

        // Sized services at their standard rate
        for (const baseCode of sig.sizedServices) {
          const svcCode = `${baseCode}-${suffix}`;
          const svc = await getServiceByCode(client, svcCode);
          if (!svc) {
            console.warn(`    WARN: Service '${svcCode}' not found — run seed-services.mjs first`);
            warnings++;
            continue;
          }
          await insertPackageService(client, packageId, svc.Id, svc.StandardRate, now);
          console.log(`      → ${svcCode} @ ₱${Number(svc.StandardRate).toLocaleString()}`);
        }

        // Free services at ₱0
        for (const freeCode of sig.freeServices) {
          const svc = await getServiceByCode(client, freeCode);
          if (!svc) {
            console.warn(`    WARN: Free service '${freeCode}' not found — run seed-services.mjs first`);
            warnings++;
            continue;
          }
          await insertPackageService(client, packageId, svc.Id, 0, now);
          console.log(`      → ${freeCode} @ ₱0 (complimentary)`);
        }

        created++;
      }
    }

    console.log("\nDone!\n");
    console.log("  Packages — created:", created, "| skipped:", skipped);
    if (warnings > 0) {
      console.log("  Warnings:", warnings, "(missing services — run seed-services.mjs first)");
    }
    console.log("");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
