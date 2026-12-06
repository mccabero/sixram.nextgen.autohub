/**
 * Run with: node scripts/seed-products.mjs
 * Populates ProductGroups and ProductCategories for a car care business.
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

const PRODUCT_GROUPS = [
  {
    name: "Car Care Chemicals",
    description: "Cleaning agents, shampoos, degreasers, and chemical solutions used in services",
  },
  {
    name: "Surface Coatings",
    description: "Ceramic, graphene, wax, and sealant products applied to protect paint and glass",
  },
  {
    name: "Paint Protection Film",
    description: "PPF rolls and pre-cut kits for body panels, headlights, and hoods",
  },
  {
    name: "Window Film",
    description: "Tint films for UV and heat rejection and privacy",
  },
  {
    name: "Detailing Supplies",
    description: "Consumable materials used during detailing — pads, cloths, clay, and compounds",
  },
  {
    name: "Interior Care Products",
    description: "Cleaners, conditioners, and protectants for cabin surfaces",
  },
  {
    name: "Tire & Wheel Products",
    description: "Dressings, sealants, and cleaners specific to rubber and alloy",
  },
  {
    name: "Tools & Equipment",
    description: "Physical tools and machines used in service delivery",
  },
  {
    name: "Accessories & Retail",
    description: "Retail items sold to customers — fresheners, quick detailers, and care kits",
  },
];

const PRODUCT_CATEGORIES = [
  // ── Car Care Chemicals ───────────────────────────────────────────────────
  {
    name: "Pre-Wash & Snow Foam",
    description: "Foam cannons and pre-wash sprays that loosen dirt before contact wash",
  },
  {
    name: "Car Shampoo",
    description: "pH-neutral and high-foam shampoos for hand and machine wash",
  },
  {
    name: "Degreaser",
    description: "Heavy-duty degreasers for engine bay, undercarriage, and wheel wells",
  },
  {
    name: "Glass Cleaner",
    description: "Ammonia-free glass and mirror cleaning solutions",
  },
  {
    name: "Wheel & Tire Cleaner",
    description: "Acid or alkaline cleaners for brake dust, grime, and rubber",
  },
  {
    name: "Engine Cleaner",
    description: "Degreasers and protectants designed for engine bay use",
  },
  {
    name: "Interior Cleaner",
    description: "Multi-surface sprays and foam cleaners for dashboards, seats, and plastics",
  },
  {
    name: "Odor Eliminator",
    description: "Enzymatic or ozone-based treatments for odor neutralization",
  },

  // ── Surface Coatings ─────────────────────────────────────────────────────
  {
    name: "Ceramic Coating",
    description: "Professional-grade nano-ceramic coatings (9H and similar ratings)",
  },
  {
    name: "Graphene Coating",
    description: "Graphene-infused coatings offering enhanced durability and hydrophobicity",
  },
  {
    name: "Paint Sealant",
    description: "Synthetic polymer sealants — longer lasting than wax, easier than ceramic",
  },
  {
    name: "Carnauba Wax",
    description: "Natural carnauba-based wax for gloss enhancement and short-term protection",
  },
  {
    name: "Glass Coating",
    description: "Ceramic or hydrophobic coatings formulated specifically for windshields",
  },
  {
    name: "Fabric & Leather Coating",
    description: "Nano-coating for textile, suede, and leather protection",
  },

  // ── Paint Protection Film ────────────────────────────────────────────────
  {
    name: "PPF Film Roll",
    description: "Bulk TPU/TPH paint protection film in rolls for custom cutting",
  },
  {
    name: "PPF Pre-Cut Kit",
    description: "Pre-cut PPF patterns for specific vehicle models and panels",
  },
  {
    name: "Headlight Protection Film",
    description: "Clear film specifically for headlight and taillight lenses",
  },

  // ── Window Film ──────────────────────────────────────────────────────────
  {
    name: "Window Tint Film",
    description: "Solar, ceramic, and carbon tint films for passenger windows",
  },

  // ── Detailing Supplies ───────────────────────────────────────────────────
  {
    name: "Polishing Compound",
    description: "Cutting and finishing compounds for paint correction",
  },
  {
    name: "Buffing & Polishing Pads",
    description: "Foam, wool, and microfiber pads for orbital and rotary machines",
  },
  {
    name: "Microfiber Towels",
    description: "General-purpose and specialized microfiber cloths for drying, buffing, and detailing",
  },
  {
    name: "Applicator Pads",
    description: "Hand applicator foam pads for coatings, wax, and sealants",
  },
  {
    name: "Clay Bar & Lubricant",
    description: "Paint decontamination clay bars and associated lubricant sprays",
  },
  {
    name: "Sandpaper & Wet & Dry Paper",
    description: "Various grits for paint correction and surface preparation",
  },
  {
    name: "Masking & Protective Tape",
    description: "Automotive masking tape, plastic sheeting, and trim protection",
  },

  // ── Interior Care ────────────────────────────────────────────────────────
  {
    name: "Leather Cleaner & Conditioner",
    description: "pH-balanced leather care products that clean and restore suppleness",
  },
  {
    name: "Dashboard & Plastic Dressing",
    description: "UV-protectant dressings for dashboards, trim, and plastics",
  },
  {
    name: "Carpet & Fabric Cleaner",
    description: "Extractors and foaming cleaners for carpets and upholstery",
  },

  // ── Tire & Wheel ─────────────────────────────────────────────────────────
  {
    name: "Tire Dressing",
    description: "Water- or solvent-based dressings for tire shine and protection",
  },
  {
    name: "Wheel Sealant",
    description: "Protective coatings for alloy, chrome, and painted wheels",
  },

  // ── Tools & Equipment ────────────────────────────────────────────────────
  {
    name: "Orbital Polisher",
    description: "Dual-action and rotary polishing machines",
  },
  {
    name: "Foam Cannon & Sprayer",
    description: "Foam lances, foam cannons, and trigger sprayers",
  },
  {
    name: "Brush & Mitt",
    description: "Wash mitts, wheel brushes, detailing brushes, and interior brushes",
  },
  {
    name: "Air Blower & Dryer",
    description: "Automotive air dryers and blowers for drying and paint preparation",
  },

  // ── Accessories & Retail ─────────────────────────────────────────────────
  {
    name: "Quick Detailer & Spray Wax",
    description: "Retail-ready spray detailers for customer aftercare",
  },
  {
    name: "Car Care Gift Kit",
    description: "Bundled retail kits (shampoo, wax, cloth) for retail and gift sales",
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function upsertProductGroup(client, name, description, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "ProductGroups" WHERE LOWER("Name") = LOWER($1) LIMIT 1`,
    [name]
  );
  if (existing.rows.length > 0) return { id: existing.rows[0].Id, created: false };
  const res = await client.query(
    `INSERT INTO "ProductGroups" ("Name","Description","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING "Id"`,
    [name, description, 1, now, 1, now]
  );
  return { id: res.rows[0].Id, created: true };
}

async function upsertProductCategory(client, name, description, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "ProductCategories" WHERE LOWER("Name") = LOWER($1) LIMIT 1`,
    [name]
  );
  if (existing.rows.length > 0) return { id: existing.rows[0].Id, created: false };
  const res = await client.query(
    `INSERT INTO "ProductCategories" ("Name","Description","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING "Id"`,
    [name, description, 1, now, 1, now]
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

    // 1. Product Groups
    console.log("\n[1/2] Creating product groups...");
    let groupsCreated = 0, groupsSkipped = 0;
    for (const g of PRODUCT_GROUPS) {
      const { id, created } = await upsertProductGroup(client, g.name, g.description, now);
      console.log(`  ${created ? "+" : "~"} ${g.name} (id=${id})`);
      created ? groupsCreated++ : groupsSkipped++;
    }

    // 2. Product Categories
    console.log("\n[2/2] Creating product categories...");
    let catsCreated = 0, catsSkipped = 0;
    for (const c of PRODUCT_CATEGORIES) {
      const { id, created } = await upsertProductCategory(client, c.name, c.description, now);
      console.log(`  ${created ? "+" : "~"} ${c.name} (id=${id})`);
      created ? catsCreated++ : catsSkipped++;
    }

    console.log("\nDone!\n");
    console.log(
      `  Product Groups     — created: ${groupsCreated} | skipped: ${groupsSkipped}`
    );
    console.log(
      `  Product Categories — created: ${catsCreated} | skipped: ${catsSkipped}`
    );
    console.log("");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
