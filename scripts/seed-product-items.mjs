/**
 * Run with: node scripts/seed-product-items.mjs
 * Seeds UnitOfMeasures, a default Manufacturer, a default Supplier,
 * and the 26 car wash products for GW Premium Car Care.
 *
 * Prerequisites: run seed-products.mjs first (ProductGroups + ProductCategories).
 * Safe to re-run — existing records are upserted (pricing is updated on each run).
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

const UNITS_OF_MEASURE = [
  { name: "Liter",  description: "Liquid volume in liters" },
  { name: "Piece",  description: "Individual unit or item" },
  { name: "Can",    description: "Pressurized aerosol can" },
  { name: "Jar",    description: "Jar or tub container" },
];

const DEFAULT_MANUFACTURER = {
  name: "Various / In-House",
  description: "Default placeholder for products with no specific manufacturer assigned",
};

const DEFAULT_SUPPLIER = {
  name: "Various / In-House",
  contactPerson: "Admin",
  contactNumber: "N/A",
  address: null,
};

// Pricing notes:
//   purchaseCost — Philippine wholesale price in PHP
//   markupRate   — stored as a plain number, e.g. 60 = 60%
//   sellingPrice — purchaseCost × (1 + markupRate / 100), rounded to clean peso
const PRODUCTS = [
  // ── Pre-Wash & Snow Foam ─────────────────────────────────────────────────
  {
    name: "Snow Foam Pre-Wash",
    displayName: "Snow Foam Pre-Wash",
    partNo: "CHEM-PW-001",
    description: "Thick foam pre-wash spray that clings to the surface to lift and loosen dirt before contact wash",
    group: "Car Care Chemicals",
    category: "Pre-Wash & Snow Foam",
    uom: "Liter",
    purchaseCost: 220,
    markupRate: 60,
    sellingPrice: 350,
  },
  {
    name: "Citrus Pre-Cleaner",
    displayName: "Citrus Pre-Cleaner",
    partNo: "CHEM-PW-002",
    description: "Citrus-based pre-wash degreaser for heavy road grime, insects, and tar spots",
    group: "Car Care Chemicals",
    category: "Pre-Wash & Snow Foam",
    uom: "Liter",
    purchaseCost: 180,
    markupRate: 60,
    sellingPrice: 290,
  },

  // ── Car Shampoo ──────────────────────────────────────────────────────────
  {
    name: "pH Neutral Car Shampoo",
    displayName: "pH Neutral Car Shampoo",
    partNo: "CHEM-SH-001",
    description: "Gentle pH-balanced shampoo safe for all paint types and coatings",
    group: "Car Care Chemicals",
    category: "Car Shampoo",
    uom: "Liter",
    purchaseCost: 150,
    markupRate: 60,
    sellingPrice: 240,
  },
  {
    name: "High Foam Car Shampoo",
    displayName: "High Foam Car Shampoo",
    partNo: "CHEM-SH-002",
    description: "High-lubricity, high-foam shampoo for foam cannon and hand wash",
    group: "Car Care Chemicals",
    category: "Car Shampoo",
    uom: "Liter",
    purchaseCost: 180,
    markupRate: 60,
    sellingPrice: 290,
  },
  {
    name: "Drying Aid",
    displayName: "Drying Aid / Rinse Aid",
    partNo: "CHEM-SH-003",
    description: "Final-rinse spray that reduces water spotting and aids in quick drying",
    group: "Car Care Chemicals",
    category: "Car Shampoo",
    uom: "Liter",
    purchaseCost: 220,
    markupRate: 60,
    sellingPrice: 350,
  },

  // ── Degreasers & Specialty Cleaners ─────────────────────────────────────
  {
    name: "All-Purpose Cleaner (APC)",
    displayName: "All-Purpose Cleaner",
    partNo: "CHEM-DG-001",
    description: "Concentrated multi-surface degreaser dilutable for interior, exterior, engine bay, and wheel wells",
    group: "Car Care Chemicals",
    category: "Degreaser",
    uom: "Liter",
    purchaseCost: 120,
    markupRate: 60,
    sellingPrice: 190,
  },
  {
    name: "Undercarriage Degreaser",
    displayName: "Undercarriage Degreaser",
    partNo: "CHEM-DG-002",
    description: "Heavy-duty degreaser for undercarriage, chassis, and suspension components",
    group: "Car Care Chemicals",
    category: "Degreaser",
    uom: "Liter",
    purchaseCost: 150,
    markupRate: 60,
    sellingPrice: 240,
  },
  {
    name: "Engine Bay Degreaser",
    displayName: "Engine Bay Degreaser",
    partNo: "CHEM-EC-001",
    description: "Safe engine bay degreaser for cutting through grease, oil, and grime on engine components",
    group: "Car Care Chemicals",
    category: "Engine Cleaner",
    uom: "Liter",
    purchaseCost: 180,
    markupRate: 60,
    sellingPrice: 290,
  },
  {
    name: "Wheel & Rim Cleaner",
    displayName: "Wheel & Rim Cleaner",
    partNo: "CHEM-WC-001",
    description: "Acid or alkaline formula for removing brake dust and road grime from alloy and steel wheels",
    group: "Car Care Chemicals",
    category: "Wheel & Tire Cleaner",
    uom: "Liter",
    purchaseCost: 200,
    markupRate: 60,
    sellingPrice: 320,
  },
  {
    name: "Automotive Glass Cleaner",
    displayName: "Automotive Glass Cleaner",
    partNo: "CHEM-GC-001",
    description: "Ammonia-free streak-free glass cleaner for windshields, windows, and mirrors",
    group: "Car Care Chemicals",
    category: "Glass Cleaner",
    uom: "Liter",
    purchaseCost: 140,
    markupRate: 60,
    sellingPrice: 225,
  },

  // ── Interior & Finishing ─────────────────────────────────────────────────
  {
    name: "Dashboard & Trim Dressing",
    displayName: "Dashboard & Trim Dressing",
    partNo: "INT-DD-001",
    description: "UV-protectant dressing for dashboards, plastic trim, and rubber surfaces with a satin finish",
    group: "Interior Care Products",
    category: "Dashboard & Plastic Dressing",
    uom: "Liter",
    purchaseCost: 180,
    markupRate: 60,
    sellingPrice: 290,
  },
  {
    name: "Plastic Trim Restorer",
    displayName: "Plastic Trim Restorer",
    partNo: "INT-DD-002",
    description: "Restores and revives faded or oxidized exterior and interior plastic trim to like-new appearance",
    group: "Interior Care Products",
    category: "Dashboard & Plastic Dressing",
    uom: "Jar",
    purchaseCost: 320,
    markupRate: 65,
    sellingPrice: 530,
  },
  {
    name: "Interior Multi-Surface Cleaner",
    displayName: "Interior Multi-Surface Cleaner",
    partNo: "INT-IC-001",
    description: "Safe spray cleaner for dashboards, door panels, center console, and plastics",
    group: "Interior Care Products",
    category: "Interior Cleaner",
    uom: "Liter",
    purchaseCost: 140,
    markupRate: 60,
    sellingPrice: 225,
  },
  {
    name: "AC Cabin Sanitizer",
    displayName: "AC Cabin Sanitizer",
    partNo: "CHEM-OD-001",
    description: "Aerosol fogger that sanitizes the AC system and neutralizes odors inside the cabin",
    group: "Car Care Chemicals",
    category: "Odor Eliminator",
    uom: "Can",
    purchaseCost: 250,
    markupRate: 60,
    sellingPrice: 400,
  },
  {
    name: "Car Air Freshener",
    displayName: "Car Air Freshener",
    partNo: "CHEM-OD-002",
    description: "Post-service cabin air freshener applied to leave a pleasant scent after detailing",
    group: "Car Care Chemicals",
    category: "Odor Eliminator",
    uom: "Piece",
    purchaseCost: 80,
    markupRate: 60,
    sellingPrice: 130,
  },
  {
    name: "Tire Dressing",
    displayName: "Tire Dressing",
    partNo: "TW-TD-001",
    description: "Water-based tire dressing for a clean, non-greasy shine and UV protection on rubber",
    group: "Tire & Wheel Products",
    category: "Tire Dressing",
    uom: "Liter",
    purchaseCost: 170,
    markupRate: 60,
    sellingPrice: 275,
  },

  // ── Wax & Protection ─────────────────────────────────────────────────────
  {
    name: "Spray Wax / Quick Detailer",
    displayName: "Spray Wax / Quick Detailer",
    partNo: "COAT-SW-001",
    description: "Fast-acting spray wax that boosts gloss and adds a light protective layer after every wash",
    group: "Accessories & Retail",
    category: "Quick Detailer & Spray Wax",
    uom: "Liter",
    purchaseCost: 300,
    markupRate: 65,
    sellingPrice: 495,
  },
  {
    name: "Carnauba Hand Wax",
    displayName: "Carnauba Hand Wax",
    partNo: "COAT-WX-001",
    description: "Natural carnauba paste wax for deep warm gloss and short-term paint protection applied by hand",
    group: "Surface Coatings",
    category: "Carnauba Wax",
    uom: "Jar",
    purchaseCost: 450,
    markupRate: 70,
    sellingPrice: 765,
  },
  {
    name: "Machine Polish & Wax",
    displayName: "Machine Polish & Wax (Sealant)",
    partNo: "COAT-PS-001",
    description: "Synthetic paint sealant applied by machine polisher for enhanced durability and high gloss",
    group: "Surface Coatings",
    category: "Paint Sealant",
    uom: "Liter",
    purchaseCost: 500,
    markupRate: 70,
    sellingPrice: 850,
  },
  {
    name: "Finishing Polish",
    displayName: "Finishing Polish",
    partNo: "DET-PC-001",
    description: "Fine finishing compound for removing light swirls and enhancing gloss before wax or sealant",
    group: "Detailing Supplies",
    category: "Polishing Compound",
    uom: "Liter",
    purchaseCost: 420,
    markupRate: 70,
    sellingPrice: 715,
  },

  // ── Consumables ──────────────────────────────────────────────────────────
  {
    name: "Microfiber Wash Mitt",
    displayName: "Microfiber Wash Mitt",
    partNo: "DET-BM-001",
    description: "Long-pile microfiber wash mitt for safe swirl-free hand washing",
    group: "Detailing Supplies",
    category: "Brush & Mitt",
    uom: "Piece",
    purchaseCost: 100,
    markupRate: 50,
    sellingPrice: 150,
  },
  {
    name: "Microfiber Drying Towel",
    displayName: "Microfiber Drying Towel",
    partNo: "DET-MF-001",
    description: "Large waffle-weave or plush microfiber towel for scratch-free vehicle drying",
    group: "Detailing Supplies",
    category: "Microfiber Towels",
    uom: "Piece",
    purchaseCost: 130,
    markupRate: 55,
    sellingPrice: 200,
  },
  {
    name: "Microfiber Buffing Cloth",
    displayName: "Microfiber Buffing Cloth",
    partNo: "DET-MF-002",
    description: "Plush microfiber cloth for buffing off wax, sealant, and spray detailer residue",
    group: "Detailing Supplies",
    category: "Microfiber Towels",
    uom: "Piece",
    purchaseCost: 80,
    markupRate: 50,
    sellingPrice: 120,
  },
  {
    name: "Foam Wax Applicator Pad",
    displayName: "Foam Wax Applicator Pad",
    partNo: "DET-AP-001",
    description: "Round foam hand pad for applying carnauba wax and sealants by hand",
    group: "Detailing Supplies",
    category: "Applicator Pads",
    uom: "Piece",
    purchaseCost: 45,
    markupRate: 55,
    sellingPrice: 70,
  },
  {
    name: "Foam Polishing Pad",
    displayName: "Foam Polishing Pad",
    partNo: "DET-BP-001",
    description: "Medium-cut foam pad for orbital or rotary machine polisher during paint correction",
    group: "Detailing Supplies",
    category: "Buffing & Polishing Pads",
    uom: "Piece",
    purchaseCost: 200,
    markupRate: 55,
    sellingPrice: 310,
  },
  {
    name: "Foam Finishing Pad",
    displayName: "Foam Finishing Pad",
    partNo: "DET-BP-002",
    description: "Soft finishing foam pad for final polish pass and sealant application by machine",
    group: "Detailing Supplies",
    category: "Buffing & Polishing Pads",
    uom: "Piece",
    purchaseCost: 200,
    markupRate: 55,
    sellingPrice: 310,
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function upsertUOM(client, name, description, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "UnitOfMeasures" WHERE LOWER("Name") = LOWER($1) LIMIT 1`,
    [name]
  );
  if (existing.rows.length > 0) return { id: existing.rows[0].Id, created: false };
  const res = await client.query(
    `INSERT INTO "UnitOfMeasures" ("Name","Description","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING "Id"`,
    [name, description, 1, now, 1, now]
  );
  return { id: res.rows[0].Id, created: true };
}

async function upsertManufacturer(client, name, description, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "Manufacturers" WHERE LOWER("Name") = LOWER($1) LIMIT 1`,
    [name]
  );
  if (existing.rows.length > 0) return { id: existing.rows[0].Id, created: false };
  const res = await client.query(
    `INSERT INTO "Manufacturers" ("Name","Description","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING "Id"`,
    [name, description, 1, now, 1, now]
  );
  return { id: res.rows[0].Id, created: true };
}

async function upsertSupplier(client, { name, contactPerson, contactNumber, address }, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "Suppliers" WHERE LOWER("Name") = LOWER($1) LIMIT 1`,
    [name]
  );
  if (existing.rows.length > 0) return { id: existing.rows[0].Id, created: false };
  const res = await client.query(
    `INSERT INTO "Suppliers" ("Name","Address","ContactPerson","ContactNumber","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING "Id"`,
    [name, address, contactPerson, contactNumber, 1, now, 1, now]
  );
  return { id: res.rows[0].Id, created: true };
}

async function upsertProduct(client, product, groupMap, categoryMap, uomMap, manufacturerId, supplierId, now) {
  const groupId    = groupMap[product.group];
  const categoryId = categoryMap[product.category];
  const uomId      = uomMap[product.uom];

  if (!groupId)    throw new Error(`ProductGroup not found: "${product.group}"`);
  if (!categoryId) throw new Error(`ProductCategory not found: "${product.category}"`);
  if (!uomId)      throw new Error(`UnitOfMeasure not found: "${product.uom}"`);

  const existing = await client.query(
    `SELECT "Id" FROM "Products" WHERE LOWER("Name") = LOWER($1) LIMIT 1`,
    [product.name]
  );

  if (existing.rows.length > 0) {
    // Update pricing on existing record
    await client.query(
      `UPDATE "Products"
       SET "PurchaseCost"=$1, "MarkupRate"=$2, "SellingPrice"=$3, "UpdatedDateTime"=$4
       WHERE "Id"=$5`,
      [product.purchaseCost, product.markupRate, product.sellingPrice, now, existing.rows[0].Id]
    );
    return { id: existing.rows[0].Id, status: "updated" };
  }

  const res = await client.query(
    `INSERT INTO "Products"
       ("Name","DisplayName","Description","PartNo",
        "ProductGroupId","ProductCategoryId","UnitOfMeasureId","ManufacturerId","SupplierId",
        "PurchaseCost","MarkupRate","SellingPrice","IncentiveSA","IncentiveTech",
        "LowStockThreshold","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
     RETURNING "Id"`,
    [
      product.name, product.displayName, product.description ?? null, product.partNo ?? null,
      groupId, categoryId, uomId, manufacturerId, supplierId,
      product.purchaseCost, product.markupRate, product.sellingPrice, 0, 0,
      5, 1, now, 1, now,
    ]
  );
  return { id: res.rows[0].Id, status: "created" };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const now = new Date();

    // 1. Units of Measure
    console.log("\n[1/4] Creating units of measure...");
    const uomMap = {};
    for (const u of UNITS_OF_MEASURE) {
      const { id, created } = await upsertUOM(client, u.name, u.description, now);
      uomMap[u.name] = id;
      console.log(`  ${created ? "+" : "~"} ${u.name} (id=${id})`);
    }

    // 2. Default Manufacturer
    console.log("\n[2/4] Creating default manufacturer...");
    const { id: manufacturerId, created: mfrCreated } = await upsertManufacturer(
      client, DEFAULT_MANUFACTURER.name, DEFAULT_MANUFACTURER.description, now
    );
    console.log(`  ${mfrCreated ? "+" : "~"} ${DEFAULT_MANUFACTURER.name} (id=${manufacturerId})`);

    // 3. Default Supplier
    console.log("\n[3/4] Creating default supplier...");
    const { id: supplierId, created: supCreated } = await upsertSupplier(
      client, DEFAULT_SUPPLIER, now
    );
    console.log(`  ${supCreated ? "+" : "~"} ${DEFAULT_SUPPLIER.name} (id=${supplierId})`);

    // 4. Load existing ProductGroup + ProductCategory maps
    const groupRows    = await client.query(`SELECT "Id","Name" FROM "ProductGroups"`);
    const categoryRows = await client.query(`SELECT "Id","Name" FROM "ProductCategories"`);
    const groupMap    = Object.fromEntries(groupRows.rows.map(r => [r.Name, r.Id]));
    const categoryMap = Object.fromEntries(categoryRows.rows.map(r => [r.Name, r.Id]));

    // 5. Products
    console.log("\n[4/4] Upserting products with pricing...");
    let created = 0, updated = 0;
    for (const p of PRODUCTS) {
      const { id, status } = await upsertProduct(
        client, p, groupMap, categoryMap, uomMap, manufacturerId, supplierId, now
      );
      const tag = status === "created" ? "+" : "~";
      const pricing = `₱${p.purchaseCost} cost → ${p.markupRate}% markup → ₱${p.sellingPrice} sell`;
      console.log(`  ${tag} [${p.partNo}] ${p.name}  (${pricing})`);
      status === "created" ? created++ : updated++;
    }

    console.log("\nDone!\n");
    console.log(`  Units of Measure — ${UNITS_OF_MEASURE.length} processed`);
    console.log(`  Manufacturer     — ${mfrCreated ? "created" : "already exists"}`);
    console.log(`  Supplier         — ${supCreated ? "created" : "already exists"}`);
    console.log(`  Products         — created: ${created} | pricing updated: ${updated}`);
    console.log("");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
