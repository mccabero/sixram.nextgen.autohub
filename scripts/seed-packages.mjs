/**
 * Run with: node scripts/seed-packages.mjs
 * Populates the 8 GW Signature Car Wash packages (5 sizes each = 40 records)
 * and links their constituent services via PackageService.
 *
 * Prerequisites: run seed-services.mjs first so all constituent services exist.
 * Safe to re-run — existing packages are skipped by code.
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
// GW Signature Package data — 8 types × 5 sizes = 40 packages
// Service base codes get a size suffix appended (e.g. SGW → SGW-SM).
// ATBR is the exception — it has no size variant and is always ₱0.
// ---------------------------------------------------------------------------

const SIZE_SUFFIXES = ["SM", "MD", "LG", "XL", "XXL"];
const SIZE_LABELS   = ["Small", "Medium", "Large", "XL", "XXL"];

const GW_PACKAGES = [
  {
    code:     "GWE",
    name:     "GW Essential",
    summary:  "Signature Wash + Hand Wax bundle for a clean, protected finish.",
    services: ["SGW", "HWX"],
    prices:   [470, 510, 530, 570, 650],
  },
  {
    code:     "GWPC",
    name:     "GW Power Clean",
    summary:  "Signature Wash + Engine Wash for a thorough engine bay and exterior clean.",
    services: ["SGW", "ENW"],
    prices:   [450, 520, 580, 650, 750],
  },
  {
    code:     "GWG",
    name:     "GW Gloss",
    summary:  "Signature Wash + Machine Wax for deep gloss and long-lasting shine. Includes complimentary Asphalt, Tree Sap & Bird Droppings Removal.",
    services: ["SGW", "MWX", "ATBR"],
    prices:   [650, 720, 780, 850, 950],
  },
  {
    code:     "GWUC",
    name:     "GW Undercare",
    summary:  "Signature Wash + Undercarriage Wash for complete top-to-bottom exterior care.",
    services: ["SGW", "UDW"],
    prices:   [820, 890, 930, 1000, 1100],
  },
  {
    code:     "GWFR",
    name:     "GW Fresh Reset",
    summary:  "Signature Wash + Air Cabin Reset for a fresh-smelling, sanitized interior.",
    services: ["SGW", "ACR"],
    prices:   [450, 500, 530, 600, 630],
  },
  {
    code:     "GWCO",
    name:     "GW Complete",
    summary:  "Signature Wash + Engine Wash + Undercarriage Wash for a comprehensive full-vehicle clean.",
    services: ["SGW", "ENW", "UDW"],
    prices:   [1050, 1150, 1250, 1350, 1450],
  },
  {
    code:     "GWSP",
    name:     "GW Shine & Power",
    summary:  "Signature Wash + Engine Wash + Machine Wax + complimentary ATBR for a powerful clean with lasting shine.",
    services: ["SGW", "ENW", "MWX", "ATBR"],
    prices:   [900, 1000, 1100, 1200, 1300],
  },
  {
    code:     "GWUL",
    name:     "GW Ultimate",
    summary:  "The complete GW package: Signature Wash, Engine Wash, Undercarriage Wash, Machine Wax, Air Cabin Reset, and complimentary ATBR removal.",
    services: ["SGW", "ENW", "UDW", "MWX", "ACR", "ATBR"],
    prices:   [1900, 2100, 2250, 2400, 2600],
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function resolveServiceCode(base, sizeSuffix) {
  return base === "ATBR" ? base : `${base}-${sizeSuffix}`;
}

// Absorbs the bundle discount into the last paid service(s), working backwards.
// ATBR and any ₱0 service are always kept at ₱0.
function allocateRates(services, packagePrice) {
  const paidSvcs = services.filter(s => s.standardRate > 0);
  const sumPaid  = paidSvcs.reduce((acc, s) => acc + s.standardRate, 0);
  let discount   = sumPaid - packagePrice;
  const allocated = new Map(services.map(s => [s.code, s.standardRate]));
  for (let i = paidSvcs.length - 1; i >= 0 && discount > 0; i--) {
    const svc       = paidSvcs[i];
    const reduction = Math.min(allocated.get(svc.code), discount);
    allocated.set(svc.code, allocated.get(svc.code) - reduction);
    discount -= reduction;
  }
  return services.map(s => ({ ...s, allocatedRate: allocated.get(s.code) }));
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

  const res = await client.query(
    `INSERT INTO "Packages"
       ("Name","Code","IncentiveSA","IncentiveTech",
        "Summary","SubTotal","VAT12","TotalAmount",
        "CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING "Id"`,
    [
      pkg.name, pkg.code, 0, 0,
      pkg.summary, pkg.price, 0, pkg.price,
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

    console.log("\n[1/1] Creating GW car wash packages...\n");

    for (const def of GW_PACKAGES) {
      for (let si = 0; si < SIZE_SUFFIXES.length; si++) {
        const suffix    = SIZE_SUFFIXES[si];
        const sizeLabel = SIZE_LABELS[si];
        const price     = def.prices[si];
        const pkgCode   = `${def.code}-${suffix}`;
        const pkgName   = `${def.name} - ${sizeLabel}`;

        // Resolve per-size service codes and fetch from DB
        const svcRecords = [];
        let missingAny = false;
        for (const base of def.services) {
          const code = resolveServiceCode(base, suffix);
          const svc  = await getServiceIdByCode(client, code);
          if (!svc) {
            console.warn(`    WARN: Service '${code}' not found — skipping ${pkgCode}`);
            warnings++;
            missingAny = true;
            break;
          }
          svcRecords.push({ code, id: svc.Id, standardRate: Number(svc.StandardRate) });
        }
        if (missingAny) continue;

        const { id: packageId, created: wasCreated } = await upsertPackage(
          client, { name: pkgName, code: pkgCode, price, summary: def.summary }, now
        );

        if (!wasCreated) {
          console.log(`  ~ [${pkgCode}] ${pkgName} — already exists, skipped`);
          skipped++;
          continue;
        }

        const allocated = allocateRates(svcRecords, price);
        console.log(`  + [${pkgCode}] ${pkgName} — ₱${price.toLocaleString()}`);
        for (const svc of allocated) {
          await insertPackageService(client, packageId, svc.id, svc.allocatedRate, now);
          console.log(`      → linked ${svc.code} @ ₱${svc.allocatedRate.toLocaleString()}`);
        }
        created++;
      }
    }

    console.log("\nDone!\n");
    console.log("  GW Packages — created:", created, "| skipped:", skipped);
    if (warnings > 0) console.log("  Warnings:", warnings, "(missing services — run seed-services.mjs first)");
    console.log("");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
