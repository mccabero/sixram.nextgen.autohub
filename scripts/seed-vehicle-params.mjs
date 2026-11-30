/**
 * Run with: node scripts/seed-vehicle-params.mjs
 * Creates ParameterGroups and Parameters for vehicle form dropdowns:
 *   - Vehicle Transmission Type  (VEHICLE_TRANSMISSION)
 *   - Vehicle Engine Type        (VEHICLE_ENGINE_TYPE)
 *   - Vehicle Engine Size        (VEHICLE_ENGINE_SIZE)
 *   - Vehicle Odometer           (VEHICLE_ODOMETER)
 *   - Customer Registration Type (VEHICLE_REGISTRATION_TYPE)
 *
 * Safe to re-run — existing groups/parameters are skipped.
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
// Parameter group definitions
// ---------------------------------------------------------------------------

const GROUPS = [
  {
    name: "Vehicle Transmission Type",
    code: "VEHICLE_TRANSMISSION",
    params: [
      { name: "Automatic",        code: "AT",    sort: 1 },
      { name: "Manual",           code: "MT",    sort: 2 },
      { name: "CVT",              code: "CVT",   sort: 3 },
      { name: "DCT",              code: "DCT",   sort: 4 },
      { name: "AMT",              code: "AMT",   sort: 5 },
    ],
  },
  {
    name: "Vehicle Engine Type",
    code: "VEHICLE_ENGINE_TYPE",
    params: [
      { name: "Gasoline",         code: "GAS",   sort: 1 },
      { name: "Diesel",           code: "DSL",   sort: 2 },
      { name: "Hybrid",           code: "HYB",   sort: 3 },
      { name: "Electric",         code: "EV",    sort: 4 },
      { name: "LPG",              code: "LPG",   sort: 5 },
    ],
  },
  {
    name: "Vehicle Engine Size",
    code: "VEHICLE_ENGINE_SIZE",
    params: [
      { name: "1.0L",   code: "1000CC", sort:  1 },
      { name: "1.2L",   code: "1200CC", sort:  2 },
      { name: "1.3L",   code: "1300CC", sort:  3 },
      { name: "1.5L",   code: "1500CC", sort:  4 },
      { name: "1.6L",   code: "1600CC", sort:  5 },
      { name: "1.8L",   code: "1800CC", sort:  6 },
      { name: "2.0L",   code: "2000CC", sort:  7 },
      { name: "2.4L",   code: "2400CC", sort:  8 },
      { name: "2.5L",   code: "2500CC", sort:  9 },
      { name: "2.8L",   code: "2800CC", sort: 10 },
      { name: "3.0L",   code: "3000CC", sort: 11 },
      { name: "3.5L",   code: "3500CC", sort: 12 },
      { name: "4.0L",   code: "4000CC", sort: 13 },
    ],
  },
  {
    name: "Vehicle Odometer",
    code: "VEHICLE_ODOMETER",
    params: [
      { name: "Kilometers", code: "KM", sort: 1 },
      { name: "Miles",      code: "MI", sort: 2 },
    ],
  },
  {
    name: "Customer Registration Type",
    code: "VEHICLE_REGISTRATION_TYPE",
    replaceAll: true,
    params: [
      { name: "Walk-in",       code: "WALKIN",      sort:  1 },
      { name: "Appointment",   code: "APPOINTMENT",  sort:  2 },
      { name: "Referral",      code: "REFERRAL",     sort:  3 },
      { name: "Facebook",      code: "FACEBOOK",     sort:  4 },
      { name: "Instagram",     code: "INSTAGRAM",    sort:  5 },
      { name: "TikTok",        code: "TIKTOK",       sort:  6 },
      { name: "Phone Call",    code: "PHONE",        sort:  7 },
      { name: "Website",       code: "WEBSITE",      sort:  8 },
      { name: "Flyer",         code: "FLYER",        sort:  9 },
      { name: "Other",         code: "OTHER",        sort: 10 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function upsertParameterGroup(client, name, code, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "ParameterGroups" WHERE "Code" = $1 LIMIT 1`,
    [code]
  );
  if (existing.rows.length > 0) {
    return { id: existing.rows[0].Id, created: false };
  }
  const ins = await client.query(
    `INSERT INTO "ParameterGroups"
       ("Name","Code","Description","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING "Id"`,
    [name, code, null, 1, now, 1, now]
  );
  return { id: ins.rows[0].Id, created: true };
}

async function upsertParameter(client, groupId, name, code, sort, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "Parameters" WHERE "ParameterGroupId" = $1 AND "Code" = $2 LIMIT 1`,
    [groupId, code]
  );
  if (existing.rows.length > 0) return { created: false };
  await client.query(
    `INSERT INTO "Parameters"
       ("ParameterGroupId","Name","Code","Description","SortOrder","NumericData",
        "OtherData","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [groupId, name, code, null, sort, 0, null, 1, now, 1, now]
  );
  return { created: true };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const now = new Date();
    let groupsCreated = 0, groupsSkipped = 0;
    let paramsCreated = 0, paramsSkipped = 0;

    for (const group of GROUPS) {
      const { id: groupId, created: groupCreated } = await upsertParameterGroup(client, group.name, group.code, now);

      if (groupCreated) {
        console.log(`\n  + Group: ${group.name} [${group.code}]`);
        groupsCreated++;
      } else {
        console.log(`\n  ~ Group: ${group.name} [${group.code}] — already exists`);
        groupsSkipped++;
      }

      if (group.replaceAll) {
        // 1. Insert new params first so we have valid IDs
        for (const p of group.params) {
          const existing = await client.query(
            `SELECT "Id" FROM "Parameters" WHERE "ParameterGroupId" = $1 AND "Code" = $2 LIMIT 1`,
            [groupId, p.code]
          );
          if (existing.rows.length === 0) {
            await client.query(
              `INSERT INTO "Parameters"
                 ("ParameterGroupId","Name","Code","Description","SortOrder","NumericData",
                  "OtherData","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
              [groupId, p.name, p.code, null, p.sort, 0, null, 1, now, 1, now]
            );
          }
        }

        // 2. Find the first new param ID to use as default for existing vehicles
        const firstNew = await client.query(
          `SELECT "Id" FROM "Parameters" WHERE "ParameterGroupId" = $1 AND "Code" = $2 LIMIT 1`,
          [groupId, group.params[0].code]
        );
        const defaultId = firstNew.rows[0]?.Id;

        // 3. Point existing vehicles away from old params
        if (defaultId) {
          const oldCodes = ["INDV","CORP","GOVT","SOLE","PART"];
          await client.query(
            `UPDATE "Vehicles" SET "CustomerRegistrationTypeParameterId" = $1
             WHERE "CustomerRegistrationTypeParameterId" IN (
               SELECT "Id" FROM "Parameters" WHERE "ParameterGroupId" = $2 AND "Code" = ANY($3)
             )`,
            [defaultId, groupId, oldCodes]
          );
        }

        // 4. Delete old params
        const del = await client.query(
          `DELETE FROM "Parameters" WHERE "ParameterGroupId" = $1 AND "Code" = ANY($2)`,
          [groupId, ["INDV","CORP","GOVT","SOLE","PART"]]
        );
        if (del.rowCount > 0) console.log(`      ✗ Removed ${del.rowCount} old parameter(s)`);

        // Report newly created params
        for (const p of group.params) {
          console.log(`      + ${p.name} [${p.code}]`);
          paramsCreated++;
        }
      } else {
      for (const p of group.params) {
        const { created } = await upsertParameter(client, groupId, p.name, p.code, p.sort, now);
        if (created) {
          console.log(`      + ${p.name} [${p.code}]`);
          paramsCreated++;
        } else {
          console.log(`      ~ ${p.name} [${p.code}] — skipped`);
          paramsSkipped++;
        }
      }
      }
    }

    console.log("\nDone!");
    console.log(`  Groups     — created: ${groupsCreated} | skipped: ${groupsSkipped}`);
    console.log(`  Parameters — created: ${paramsCreated} | skipped: ${paramsSkipped}`);
    console.log("");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
