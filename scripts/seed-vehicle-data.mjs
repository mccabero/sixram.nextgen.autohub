/**
 * Run with: node scripts/seed-vehicle-data.mjs
 * Populates VehicleMakes and VehicleModels with all major brands available in the Philippines.
 * Safe to re-run — existing records are skipped (upsert by name).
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
// Reference data — Parameter Groups, Body Types, Regions, Classifications
// ---------------------------------------------------------------------------

const PARAM_GROUPS = [
  { name: "Vehicle Region",         code: "VEHICLE_REGION" },
  { name: "Vehicle Body Type",      code: "VEHICLE_BODY_TYPE" },
  { name: "Vehicle Classification", code: "VEHICLE_CLASSIFICATION" },
];

const REGIONS = [
  { name: "Japan",        code: "JPN", sort: 1 },
  { name: "South Korea",  code: "KOR", sort: 2 },
  { name: "United States",code: "USA", sort: 3 },
  { name: "Europe",       code: "EUR", sort: 4 },
  { name: "China",        code: "CHN", sort: 5 },
  { name: "Other",        code: "OTH", sort: 6 },
];

const BODY_TYPES = [
  { name: "Sedan",        code: "SEDAN",  sort: 1 },
  { name: "Hatchback",    code: "HATCH",  sort: 2 },
  { name: "SUV",          code: "SUV",    sort: 3 },
  { name: "Crossover",    code: "CROSS",  sort: 4 },
  { name: "Pickup Truck", code: "PICKUP", sort: 5 },
  { name: "MPV",          code: "MPV",    sort: 6 },
  { name: "Van",          code: "VAN",    sort: 7 },
  { name: "Coupe",        code: "COUPE",  sort: 8 },
  { name: "Wagon",        code: "WAGON",  sort: 9 },
  { name: "Convertible",  code: "CONV",   sort: 10 },
];

const CLASSIFICATIONS = [
  { name: "Passenger Car",             code: "PASSENGER", sort: 1 },
  { name: "Light Commercial Vehicle",  code: "LCV",       sort: 2 },
  { name: "Commercial Vehicle",        code: "CV",        sort: 3 },
  { name: "Luxury",                    code: "LUXURY",    sort: 4 },
  { name: "Sports",                    code: "SPORTS",    sort: 5 },
  { name: "Electric Vehicle",          code: "EV",        sort: 6 },
];

// ---------------------------------------------------------------------------
// Vehicle data — all major brands sold in the Philippines
// region: matches REGIONS code  |  body: matches BODY_TYPES code
// classification: matches CLASSIFICATIONS code
// ---------------------------------------------------------------------------

const VEHICLE_DATA = [
  // ── TOYOTA ─────────────────────────────────────────────────────────────
  { make: "Toyota", region: "JPN", models: [
    { name: "Wigo",             body: "HATCH",  classification: "PASSENGER" },
    { name: "Yaris",            body: "HATCH",  classification: "PASSENGER" },
    { name: "Vios",             body: "SEDAN",  classification: "PASSENGER" },
    { name: "Corolla Altis",    body: "SEDAN",  classification: "PASSENGER" },
    { name: "Camry",            body: "SEDAN",  classification: "PASSENGER" },
    { name: "86",               body: "COUPE",  classification: "SPORTS"    },
    { name: "GR86",             body: "COUPE",  classification: "SPORTS"    },
    { name: "GR Yaris",         body: "HATCH",  classification: "SPORTS"    },
    { name: "Raize",            body: "CROSS",  classification: "PASSENGER" },
    { name: "Rush",             body: "CROSS",  classification: "PASSENGER" },
    { name: "Corolla Cross",    body: "CROSS",  classification: "PASSENGER" },
    { name: "C-HR",             body: "CROSS",  classification: "PASSENGER" },
    { name: "Avanza",           body: "MPV",    classification: "PASSENGER" },
    { name: "Veloz",            body: "MPV",    classification: "PASSENGER" },
    { name: "Innova",           body: "MPV",    classification: "PASSENGER" },
    { name: "Innova Zenix",     body: "MPV",    classification: "PASSENGER" },
    { name: "Fortuner",         body: "SUV",    classification: "PASSENGER" },
    { name: "Land Cruiser Prado",body:"SUV",    classification: "LUXURY"    },
    { name: "Land Cruiser",     body: "SUV",    classification: "LUXURY"    },
    { name: "Hilux",            body: "PICKUP", classification: "LCV"       },
    { name: "Hi-Ace",           body: "VAN",    classification: "LCV"       },
    { name: "bZ4X",             body: "SUV",    classification: "EV"        },
  ]},

  // ── HONDA ──────────────────────────────────────────────────────────────
  { make: "Honda", region: "JPN", models: [
    { name: "Brio",             body: "HATCH",  classification: "PASSENGER" },
    { name: "Jazz",             body: "HATCH",  classification: "PASSENGER" },
    { name: "City Hatchback",   body: "HATCH",  classification: "PASSENGER" },
    { name: "City",             body: "SEDAN",  classification: "PASSENGER" },
    { name: "Civic",            body: "SEDAN",  classification: "PASSENGER" },
    { name: "Accord",           body: "SEDAN",  classification: "PASSENGER" },
    { name: "BR-V",             body: "CROSS",  classification: "PASSENGER" },
    { name: "HR-V",             body: "CROSS",  classification: "PASSENGER" },
    { name: "WR-V",             body: "CROSS",  classification: "PASSENGER" },
    { name: "CR-V",             body: "SUV",    classification: "PASSENGER" },
    { name: "Pilot",            body: "SUV",    classification: "PASSENGER" },
    { name: "Odyssey",          body: "MPV",    classification: "PASSENGER" },
    { name: "N-Box",            body: "MPV",    classification: "PASSENGER" },
    { name: "e:N1",             body: "SUV",    classification: "EV"        },
    { name: "Mobilio",          body: "MPV",    classification: "PASSENGER" },
  ]},

  // ── MITSUBISHI ─────────────────────────────────────────────────────────
  { make: "Mitsubishi", region: "JPN", models: [
    { name: "Mirage",           body: "HATCH",  classification: "PASSENGER" },
    { name: "Mirage G4",        body: "SEDAN",  classification: "PASSENGER" },
    { name: "Galant",           body: "SEDAN",  classification: "PASSENGER" },
    { name: "Eclipse Cross",    body: "CROSS",  classification: "PASSENGER" },
    { name: "Xpander Cross",    body: "CROSS",  classification: "PASSENGER" },
    { name: "Outlander",        body: "SUV",    classification: "PASSENGER" },
    { name: "Montero Sport",    body: "SUV",    classification: "PASSENGER" },
    { name: "Pajero",           body: "SUV",    classification: "PASSENGER" },
    { name: "Xpander",          body: "MPV",    classification: "PASSENGER" },
    { name: "Strada",           body: "PICKUP", classification: "LCV"       },
    { name: "L300",             body: "VAN",    classification: "LCV"       },
    { name: "Fuzion",           body: "SEDAN",  classification: "PASSENGER" },
  ]},

  // ── NISSAN ─────────────────────────────────────────────────────────────
  { make: "Nissan", region: "JPN", models: [
    { name: "Almera",           body: "SEDAN",  classification: "PASSENGER" },
    { name: "Juke",             body: "CROSS",  classification: "PASSENGER" },
    { name: "Magnite",          body: "CROSS",  classification: "PASSENGER" },
    { name: "X-Trail",          body: "SUV",    classification: "PASSENGER" },
    { name: "Terra",            body: "SUV",    classification: "PASSENGER" },
    { name: "Patrol",           body: "SUV",    classification: "LUXURY"    },
    { name: "GT-R",             body: "COUPE",  classification: "SPORTS"    },
    { name: "370Z",             body: "COUPE",  classification: "SPORTS"    },
    { name: "Navara",           body: "PICKUP", classification: "LCV"       },
    { name: "NV350 Urvan",      body: "VAN",    classification: "LCV"       },
    { name: "Leaf",             body: "HATCH",  classification: "EV"        },
  ]},

  // ── SUZUKI ─────────────────────────────────────────────────────────────
  { make: "Suzuki", region: "JPN", models: [
    { name: "S-Presso",         body: "HATCH",  classification: "PASSENGER" },
    { name: "Celerio",          body: "HATCH",  classification: "PASSENGER" },
    { name: "Swift",            body: "HATCH",  classification: "PASSENGER" },
    { name: "Dzire",            body: "SEDAN",  classification: "PASSENGER" },
    { name: "Fronx",            body: "CROSS",  classification: "PASSENGER" },
    { name: "XL7",              body: "CROSS",  classification: "PASSENGER" },
    { name: "Grand Vitara",     body: "SUV",    classification: "PASSENGER" },
    { name: "Jimny",            body: "SUV",    classification: "PASSENGER" },
    { name: "Vitara",           body: "SUV",    classification: "PASSENGER" },
    { name: "Ertiga",           body: "MPV",    classification: "PASSENGER" },
    { name: "APV",              body: "VAN",    classification: "LCV"       },
  ]},

  // ── SUBARU ─────────────────────────────────────────────────────────────
  { make: "Subaru", region: "JPN", models: [
    { name: "Impreza",          body: "SEDAN",  classification: "PASSENGER" },
    { name: "WRX",              body: "SEDAN",  classification: "SPORTS"    },
    { name: "BRZ",              body: "COUPE",  classification: "SPORTS"    },
    { name: "XV",               body: "CROSS",  classification: "PASSENGER" },
    { name: "Crosstrek",        body: "CROSS",  classification: "PASSENGER" },
    { name: "Forester",         body: "SUV",    classification: "PASSENGER" },
    { name: "Outback",          body: "WAGON",  classification: "PASSENGER" },
    { name: "Levorg",           body: "WAGON",  classification: "PASSENGER" },
    { name: "Legacy",           body: "SEDAN",  classification: "PASSENGER" },
  ]},

  // ── ISUZU ──────────────────────────────────────────────────────────────
  { make: "Isuzu", region: "JPN", models: [
    { name: "D-Max",            body: "PICKUP", classification: "LCV"       },
    { name: "mu-X",             body: "SUV",    classification: "PASSENGER" },
    { name: "Traviz",           body: "VAN",    classification: "LCV"       },
    { name: "Crosswind",        body: "SUV",    classification: "PASSENGER" },
    { name: "Sportivo",         body: "SUV",    classification: "PASSENGER" },
  ]},

  // ── MAZDA ──────────────────────────────────────────────────────────────
  { make: "Mazda", region: "JPN", models: [
    { name: "Mazda2 Hatchback", body: "HATCH",  classification: "PASSENGER" },
    { name: "Mazda2 Sedan",     body: "SEDAN",  classification: "PASSENGER" },
    { name: "Mazda3 Hatchback", body: "HATCH",  classification: "PASSENGER" },
    { name: "Mazda3 Sedan",     body: "SEDAN",  classification: "PASSENGER" },
    { name: "Mazda6",           body: "SEDAN",  classification: "PASSENGER" },
    { name: "CX-3",             body: "CROSS",  classification: "PASSENGER" },
    { name: "CX-30",            body: "CROSS",  classification: "PASSENGER" },
    { name: "CX-5",             body: "SUV",    classification: "PASSENGER" },
    { name: "CX-8",             body: "SUV",    classification: "PASSENGER" },
    { name: "CX-9",             body: "SUV",    classification: "PASSENGER" },
    { name: "BT-50",            body: "PICKUP", classification: "LCV"       },
    { name: "MX-5",             body: "CONV",   classification: "SPORTS"    },
  ]},

  // ── DAIHATSU ───────────────────────────────────────────────────────────
  { make: "Daihatsu", region: "JPN", models: [
    { name: "Gran Max",         body: "VAN",    classification: "LCV"       },
    { name: "Sigra",            body: "MPV",    classification: "PASSENGER" },
    { name: "Rocky",            body: "CROSS",  classification: "PASSENGER" },
    { name: "Terios",           body: "SUV",    classification: "PASSENGER" },
  ]},

  // ── LEXUS ──────────────────────────────────────────────────────────────
  { make: "Lexus", region: "JPN", models: [
    { name: "IS",               body: "SEDAN",  classification: "LUXURY"    },
    { name: "ES",               body: "SEDAN",  classification: "LUXURY"    },
    { name: "LS",               body: "SEDAN",  classification: "LUXURY"    },
    { name: "RC",               body: "COUPE",  classification: "LUXURY"    },
    { name: "LC",               body: "COUPE",  classification: "LUXURY"    },
    { name: "UX",               body: "CROSS",  classification: "LUXURY"    },
    { name: "NX",               body: "CROSS",  classification: "LUXURY"    },
    { name: "RX",               body: "SUV",    classification: "LUXURY"    },
    { name: "GX",               body: "SUV",    classification: "LUXURY"    },
    { name: "LX",               body: "SUV",    classification: "LUXURY"    },
    { name: "RZ",               body: "SUV",    classification: "EV"        },
  ]},

  // ── HYUNDAI ────────────────────────────────────────────────────────────
  { make: "Hyundai", region: "KOR", models: [
    { name: "Reina",            body: "SEDAN",  classification: "PASSENGER" },
    { name: "Accent",           body: "SEDAN",  classification: "PASSENGER" },
    { name: "Elantra",          body: "SEDAN",  classification: "PASSENGER" },
    { name: "Ioniq",            body: "HATCH",  classification: "PASSENGER" },
    { name: "i10",              body: "HATCH",  classification: "PASSENGER" },
    { name: "Ioniq 5",          body: "CROSS",  classification: "EV"        },
    { name: "Ioniq 6",          body: "SEDAN",  classification: "EV"        },
    { name: "Creta",            body: "CROSS",  classification: "PASSENGER" },
    { name: "Kona",             body: "CROSS",  classification: "PASSENGER" },
    { name: "Tucson",           body: "SUV",    classification: "PASSENGER" },
    { name: "Santa Fe",         body: "SUV",    classification: "PASSENGER" },
    { name: "Palisade",         body: "SUV",    classification: "PASSENGER" },
    { name: "Staria",           body: "MPV",    classification: "PASSENGER" },
    { name: "Stargazer",        body: "MPV",    classification: "PASSENGER" },
    { name: "H350",             body: "VAN",    classification: "LCV"       },
  ]},

  // ── KIA ────────────────────────────────────────────────────────────────
  { make: "Kia", region: "KOR", models: [
    { name: "Picanto",          body: "HATCH",  classification: "PASSENGER" },
    { name: "Niro",             body: "CROSS",  classification: "PASSENGER" },
    { name: "Stonic",           body: "CROSS",  classification: "PASSENGER" },
    { name: "Seltos",           body: "SUV",    classification: "PASSENGER" },
    { name: "Sportage",         body: "SUV",    classification: "PASSENGER" },
    { name: "Sorento",          body: "SUV",    classification: "PASSENGER" },
    { name: "Telluride",        body: "SUV",    classification: "PASSENGER" },
    { name: "Carnival",         body: "MPV",    classification: "PASSENGER" },
    { name: "Carens",           body: "MPV",    classification: "PASSENGER" },
    { name: "Stinger",          body: "SEDAN",  classification: "SPORTS"    },
    { name: "EV6",              body: "CROSS",  classification: "EV"        },
    { name: "EV9",              body: "SUV",    classification: "EV"        },
  ]},

  // ── FORD ───────────────────────────────────────────────────────────────
  { make: "Ford", region: "USA", models: [
    { name: "EcoSport",         body: "CROSS",  classification: "PASSENGER" },
    { name: "Territory",        body: "CROSS",  classification: "PASSENGER" },
    { name: "Bronco Sport",     body: "CROSS",  classification: "PASSENGER" },
    { name: "Bronco",           body: "SUV",    classification: "PASSENGER" },
    { name: "Explorer",         body: "SUV",    classification: "PASSENGER" },
    { name: "Everest",          body: "SUV",    classification: "PASSENGER" },
    { name: "Expedition",       body: "SUV",    classification: "PASSENGER" },
    { name: "Mustang",          body: "COUPE",  classification: "SPORTS"    },
    { name: "Mustang Mach-E",   body: "SUV",    classification: "EV"        },
    { name: "Ranger",           body: "PICKUP", classification: "LCV"       },
    { name: "Ranger Raptor",    body: "PICKUP", classification: "LCV"       },
    { name: "F-150",            body: "PICKUP", classification: "LCV"       },
  ]},

  // ── CHEVROLET ──────────────────────────────────────────────────────────
  { make: "Chevrolet", region: "USA", models: [
    { name: "Spark",            body: "HATCH",  classification: "PASSENGER" },
    { name: "Trax",             body: "CROSS",  classification: "PASSENGER" },
    { name: "Captiva",          body: "CROSS",  classification: "PASSENGER" },
    { name: "Trailblazer",      body: "SUV",    classification: "PASSENGER" },
    { name: "Traverse",         body: "SUV",    classification: "PASSENGER" },
    { name: "Tahoe",            body: "SUV",    classification: "PASSENGER" },
    { name: "Suburban",         body: "SUV",    classification: "PASSENGER" },
    { name: "Colorado",         body: "PICKUP", classification: "LCV"       },
    { name: "Silverado",        body: "PICKUP", classification: "LCV"       },
  ]},

  // ── JEEP ───────────────────────────────────────────────────────────────
  { make: "Jeep", region: "USA", models: [
    { name: "Renegade",         body: "CROSS",  classification: "PASSENGER" },
    { name: "Compass",          body: "CROSS",  classification: "PASSENGER" },
    { name: "Wrangler",         body: "SUV",    classification: "PASSENGER" },
    { name: "Gladiator",        body: "PICKUP", classification: "PASSENGER" },
    { name: "Cherokee",         body: "SUV",    classification: "PASSENGER" },
    { name: "Grand Cherokee",   body: "SUV",    classification: "PASSENGER" },
    { name: "Commander",        body: "SUV",    classification: "PASSENGER" },
    { name: "Wagoneer",         body: "SUV",    classification: "PASSENGER" },
  ]},

  // ── RAM ────────────────────────────────────────────────────────────────
  { make: "RAM", region: "USA", models: [
    { name: "RAM 1500",         body: "PICKUP", classification: "LCV"       },
    { name: "RAM 2500",         body: "PICKUP", classification: "LCV"       },
  ]},

  // ── DODGE ──────────────────────────────────────────────────────────────
  { make: "Dodge", region: "USA", models: [
    { name: "Challenger",       body: "COUPE",  classification: "SPORTS"    },
    { name: "Charger",          body: "SEDAN",  classification: "SPORTS"    },
    { name: "Durango",          body: "SUV",    classification: "PASSENGER" },
  ]},

  // ── BMW ────────────────────────────────────────────────────────────────
  { make: "BMW", region: "EUR", models: [
    { name: "1 Series",         body: "HATCH",  classification: "LUXURY"    },
    { name: "2 Series Coupe",   body: "COUPE",  classification: "LUXURY"    },
    { name: "2 Series Gran Coupe",body:"SEDAN", classification: "LUXURY"    },
    { name: "3 Series",         body: "SEDAN",  classification: "LUXURY"    },
    { name: "4 Series Coupe",   body: "COUPE",  classification: "LUXURY"    },
    { name: "4 Series Convertible",body:"CONV", classification: "LUXURY"    },
    { name: "5 Series",         body: "SEDAN",  classification: "LUXURY"    },
    { name: "7 Series",         body: "SEDAN",  classification: "LUXURY"    },
    { name: "8 Series",         body: "COUPE",  classification: "LUXURY"    },
    { name: "X1",               body: "CROSS",  classification: "LUXURY"    },
    { name: "X2",               body: "CROSS",  classification: "LUXURY"    },
    { name: "X3",               body: "SUV",    classification: "LUXURY"    },
    { name: "X4",               body: "SUV",    classification: "LUXURY"    },
    { name: "X5",               body: "SUV",    classification: "LUXURY"    },
    { name: "X6",               body: "SUV",    classification: "LUXURY"    },
    { name: "X7",               body: "SUV",    classification: "LUXURY"    },
    { name: "M3",               body: "SEDAN",  classification: "SPORTS"    },
    { name: "M4",               body: "COUPE",  classification: "SPORTS"    },
    { name: "M5",               body: "SEDAN",  classification: "SPORTS"    },
    { name: "i4",               body: "SEDAN",  classification: "EV"        },
    { name: "i7",               body: "SEDAN",  classification: "EV"        },
    { name: "iX",               body: "SUV",    classification: "EV"        },
    { name: "iX3",              body: "SUV",    classification: "EV"        },
  ]},

  // ── MERCEDES-BENZ ──────────────────────────────────────────────────────
  { make: "Mercedes-Benz", region: "EUR", models: [
    { name: "A-Class",          body: "HATCH",  classification: "LUXURY"    },
    { name: "C-Class",          body: "SEDAN",  classification: "LUXURY"    },
    { name: "E-Class",          body: "SEDAN",  classification: "LUXURY"    },
    { name: "S-Class",          body: "SEDAN",  classification: "LUXURY"    },
    { name: "CLA",              body: "SEDAN",  classification: "LUXURY"    },
    { name: "CLS",              body: "SEDAN",  classification: "LUXURY"    },
    { name: "GLA",              body: "CROSS",  classification: "LUXURY"    },
    { name: "GLB",              body: "CROSS",  classification: "LUXURY"    },
    { name: "GLC",              body: "SUV",    classification: "LUXURY"    },
    { name: "GLE",              body: "SUV",    classification: "LUXURY"    },
    { name: "GLS",              body: "SUV",    classification: "LUXURY"    },
    { name: "G-Class",          body: "SUV",    classification: "LUXURY"    },
    { name: "AMG GT",           body: "COUPE",  classification: "SPORTS"    },
    { name: "EQA",              body: "CROSS",  classification: "EV"        },
    { name: "EQB",              body: "CROSS",  classification: "EV"        },
    { name: "EQC",              body: "SUV",    classification: "EV"        },
    { name: "EQS",              body: "SEDAN",  classification: "EV"        },
    { name: "EQE",              body: "SEDAN",  classification: "EV"        },
    { name: "V-Class",          body: "MPV",    classification: "LUXURY"    },
    { name: "Vito",             body: "VAN",    classification: "LCV"       },
    { name: "Sprinter",         body: "VAN",    classification: "LCV"       },
  ]},

  // ── VOLKSWAGEN ─────────────────────────────────────────────────────────
  { make: "Volkswagen", region: "EUR", models: [
    { name: "Polo",             body: "HATCH",  classification: "PASSENGER" },
    { name: "Golf",             body: "HATCH",  classification: "PASSENGER" },
    { name: "Golf GTI",         body: "HATCH",  classification: "SPORTS"    },
    { name: "Passat",           body: "SEDAN",  classification: "PASSENGER" },
    { name: "T-Cross",          body: "CROSS",  classification: "PASSENGER" },
    { name: "T-Roc",            body: "CROSS",  classification: "PASSENGER" },
    { name: "Santana",          body: "CROSS",  classification: "PASSENGER" },
    { name: "Tiguan",           body: "SUV",    classification: "PASSENGER" },
    { name: "Touareg",          body: "SUV",    classification: "LUXURY"    },
    { name: "ID.3",             body: "HATCH",  classification: "EV"        },
    { name: "ID.4",             body: "SUV",    classification: "EV"        },
    { name: "ID.6",             body: "SUV",    classification: "EV"        },
  ]},

  // ── AUDI ───────────────────────────────────────────────────────────────
  { make: "Audi", region: "EUR", models: [
    { name: "A1",               body: "HATCH",  classification: "LUXURY"    },
    { name: "A3",               body: "HATCH",  classification: "LUXURY"    },
    { name: "A3 Sedan",         body: "SEDAN",  classification: "LUXURY"    },
    { name: "A4",               body: "SEDAN",  classification: "LUXURY"    },
    { name: "A5",               body: "COUPE",  classification: "LUXURY"    },
    { name: "A6",               body: "SEDAN",  classification: "LUXURY"    },
    { name: "A7",               body: "SEDAN",  classification: "LUXURY"    },
    { name: "A8",               body: "SEDAN",  classification: "LUXURY"    },
    { name: "Q2",               body: "CROSS",  classification: "LUXURY"    },
    { name: "Q3",               body: "CROSS",  classification: "LUXURY"    },
    { name: "Q4 e-tron",        body: "CROSS",  classification: "EV"        },
    { name: "Q5",               body: "SUV",    classification: "LUXURY"    },
    { name: "Q7",               body: "SUV",    classification: "LUXURY"    },
    { name: "Q8",               body: "SUV",    classification: "LUXURY"    },
    { name: "TT",               body: "COUPE",  classification: "SPORTS"    },
    { name: "R8",               body: "COUPE",  classification: "SPORTS"    },
    { name: "e-tron",           body: "SUV",    classification: "EV"        },
    { name: "e-tron GT",        body: "SEDAN",  classification: "EV"        },
  ]},

  // ── VOLVO ──────────────────────────────────────────────────────────────
  { make: "Volvo", region: "EUR", models: [
    { name: "S60",              body: "SEDAN",  classification: "LUXURY"    },
    { name: "S90",              body: "SEDAN",  classification: "LUXURY"    },
    { name: "V60",              body: "WAGON",  classification: "LUXURY"    },
    { name: "V90",              body: "WAGON",  classification: "LUXURY"    },
    { name: "XC40",             body: "CROSS",  classification: "LUXURY"    },
    { name: "XC60",             body: "SUV",    classification: "LUXURY"    },
    { name: "XC90",             body: "SUV",    classification: "LUXURY"    },
    { name: "C40",              body: "CROSS",  classification: "EV"        },
    { name: "EX30",             body: "CROSS",  classification: "EV"        },
    { name: "EX90",             body: "SUV",    classification: "EV"        },
  ]},

  // ── LAND ROVER ─────────────────────────────────────────────────────────
  { make: "Land Rover", region: "EUR", models: [
    { name: "Range Rover Evoque",    body: "CROSS", classification: "LUXURY" },
    { name: "Range Rover Velar",     body: "SUV",   classification: "LUXURY" },
    { name: "Range Rover Sport",     body: "SUV",   classification: "LUXURY" },
    { name: "Range Rover",           body: "SUV",   classification: "LUXURY" },
    { name: "Discovery Sport",       body: "SUV",   classification: "LUXURY" },
    { name: "Discovery",             body: "SUV",   classification: "LUXURY" },
    { name: "Defender 90",           body: "SUV",   classification: "LUXURY" },
    { name: "Defender 110",          body: "SUV",   classification: "LUXURY" },
    { name: "Defender 130",          body: "SUV",   classification: "LUXURY" },
  ]},

  // ── JAGUAR ─────────────────────────────────────────────────────────────
  { make: "Jaguar", region: "EUR", models: [
    { name: "XE",               body: "SEDAN",  classification: "LUXURY"    },
    { name: "XF",               body: "SEDAN",  classification: "LUXURY"    },
    { name: "XJ",               body: "SEDAN",  classification: "LUXURY"    },
    { name: "F-Type",           body: "COUPE",  classification: "SPORTS"    },
    { name: "E-Pace",           body: "CROSS",  classification: "LUXURY"    },
    { name: "F-Pace",           body: "SUV",    classification: "LUXURY"    },
    { name: "I-Pace",           body: "SUV",    classification: "EV"        },
  ]},

  // ── PORSCHE ────────────────────────────────────────────────────────────
  { make: "Porsche", region: "EUR", models: [
    { name: "718 Cayman",       body: "COUPE",  classification: "SPORTS"    },
    { name: "718 Boxster",      body: "CONV",   classification: "SPORTS"    },
    { name: "911",              body: "COUPE",  classification: "SPORTS"    },
    { name: "Panamera",         body: "SEDAN",  classification: "LUXURY"    },
    { name: "Macan",            body: "CROSS",  classification: "LUXURY"    },
    { name: "Cayenne",          body: "SUV",    classification: "LUXURY"    },
    { name: "Taycan",           body: "SEDAN",  classification: "EV"        },
    { name: "Taycan Cross Turismo", body:"WAGON",classification: "EV"       },
  ]},

  // ── MINI ───────────────────────────────────────────────────────────────
  { make: "MINI", region: "EUR", models: [
    { name: "Cooper",           body: "HATCH",  classification: "PASSENGER" },
    { name: "Cooper S",         body: "HATCH",  classification: "PASSENGER" },
    { name: "Cooper SE",        body: "HATCH",  classification: "EV"        },
    { name: "Clubman",          body: "WAGON",  classification: "PASSENGER" },
    { name: "Countryman",       body: "CROSS",  classification: "PASSENGER" },
    { name: "Convertible",      body: "CONV",   classification: "PASSENGER" },
    { name: "Paceman",          body: "COUPE",  classification: "PASSENGER" },
  ]},

  // ── ALFA ROMEO ─────────────────────────────────────────────────────────
  { make: "Alfa Romeo", region: "EUR", models: [
    { name: "Giulia",           body: "SEDAN",  classification: "LUXURY"    },
    { name: "Stelvio",          body: "SUV",    classification: "LUXURY"    },
    { name: "Tonale",           body: "CROSS",  classification: "LUXURY"    },
  ]},

  // ── MASERATI ───────────────────────────────────────────────────────────
  { make: "Maserati", region: "EUR", models: [
    { name: "Ghibli",           body: "SEDAN",  classification: "LUXURY"    },
    { name: "Quattroporte",     body: "SEDAN",  classification: "LUXURY"    },
    { name: "GranTurismo",      body: "COUPE",  classification: "LUXURY"    },
    { name: "GranCabrio",       body: "CONV",   classification: "LUXURY"    },
    { name: "Levante",          body: "SUV",    classification: "LUXURY"    },
    { name: "Grecale",          body: "CROSS",  classification: "LUXURY"    },
  ]},

  // ── PEUGEOT ────────────────────────────────────────────────────────────
  { make: "Peugeot", region: "EUR", models: [
    { name: "208",              body: "HATCH",  classification: "PASSENGER" },
    { name: "308",              body: "HATCH",  classification: "PASSENGER" },
    { name: "2008",             body: "CROSS",  classification: "PASSENGER" },
    { name: "3008",             body: "SUV",    classification: "PASSENGER" },
    { name: "5008",             body: "SUV",    classification: "PASSENGER" },
    { name: "408",              body: "CROSS",  classification: "PASSENGER" },
    { name: "e-208",            body: "HATCH",  classification: "EV"        },
    { name: "e-2008",           body: "CROSS",  classification: "EV"        },
    { name: "e-3008",           body: "SUV",    classification: "EV"        },
    { name: "Traveller",        body: "VAN",    classification: "LCV"       },
  ]},

  // ── MG ─────────────────────────────────────────────────────────────────
  { make: "MG", region: "CHN", models: [
    { name: "MG5",              body: "SEDAN",  classification: "PASSENGER" },
    { name: "MG ZS",            body: "CROSS",  classification: "PASSENGER" },
    { name: "MG ZS EV",         body: "CROSS",  classification: "EV"        },
    { name: "MG HS",            body: "SUV",    classification: "PASSENGER" },
    { name: "MG HS PHEV",       body: "SUV",    classification: "EV"        },
    { name: "MG RX5",           body: "SUV",    classification: "PASSENGER" },
    { name: "MG4",              body: "HATCH",  classification: "EV"        },
    { name: "MG Extender",      body: "PICKUP", classification: "LCV"       },
    { name: "Marvel R",         body: "SUV",    classification: "EV"        },
  ]},

  // ── BYD ────────────────────────────────────────────────────────────────
  { make: "BYD", region: "CHN", models: [
    { name: "Atto 3",           body: "SUV",    classification: "EV"        },
    { name: "Dolphin",          body: "HATCH",  classification: "EV"        },
    { name: "Seal",             body: "SEDAN",  classification: "EV"        },
    { name: "Sea Lion 6",       body: "SUV",    classification: "EV"        },
    { name: "Sealion 7",        body: "SUV",    classification: "EV"        },
    { name: "Han",              body: "SEDAN",  classification: "EV"        },
    { name: "Tang",             body: "SUV",    classification: "EV"        },
  ]},

  // ── CHERY ──────────────────────────────────────────────────────────────
  { make: "Chery", region: "CHN", models: [
    { name: "Arrizo 6 Pro",     body: "SEDAN",  classification: "PASSENGER" },
    { name: "Tiggo 5x",         body: "SUV",    classification: "PASSENGER" },
    { name: "Tiggo 7 Pro",      body: "SUV",    classification: "PASSENGER" },
    { name: "Tiggo 8 Pro",      body: "SUV",    classification: "PASSENGER" },
    { name: "Omoda 5",          body: "CROSS",  classification: "PASSENGER" },
    { name: "Omoda E5",         body: "CROSS",  classification: "EV"        },
  ]},

  // ── GEELY ──────────────────────────────────────────────────────────────
  { make: "Geely", region: "CHN", models: [
    { name: "Coolray",          body: "CROSS",  classification: "PASSENGER" },
    { name: "Azkarra",          body: "SUV",    classification: "PASSENGER" },
    { name: "Okavango",         body: "MPV",    classification: "PASSENGER" },
    { name: "Emgrand",          body: "SEDAN",  classification: "PASSENGER" },
    { name: "Monjaro",          body: "SUV",    classification: "PASSENGER" },
    { name: "EX5",              body: "SUV",    classification: "EV"        },
  ]},

  // ── BAIC ───────────────────────────────────────────────────────────────
  { make: "BAIC", region: "CHN", models: [
    { name: "BJ40",             body: "SUV",    classification: "PASSENGER" },
    { name: "M20",              body: "SEDAN",  classification: "PASSENGER" },
    { name: "MX6",              body: "CROSS",  classification: "PASSENGER" },
    { name: "Q35",              body: "CROSS",  classification: "PASSENGER" },
    { name: "BJ80",             body: "SUV",    classification: "PASSENGER" },
  ]},

  // ── JAC ────────────────────────────────────────────────────────────────
  { make: "JAC", region: "CHN", models: [
    { name: "T8 Pro",           body: "PICKUP", classification: "LCV"       },
    { name: "T9",               body: "PICKUP", classification: "LCV"       },
    { name: "S4",               body: "CROSS",  classification: "PASSENGER" },
    { name: "JS4",              body: "CROSS",  classification: "PASSENGER" },
    { name: "E-JS4",            body: "CROSS",  classification: "EV"        },
    { name: "Hunter",           body: "PICKUP", classification: "LCV"       },
  ]},

  // ── FOTON ──────────────────────────────────────────────────────────────
  { make: "Foton", region: "CHN", models: [
    { name: "Gratour",          body: "VAN",    classification: "LCV"       },
    { name: "Toplander",        body: "PICKUP", classification: "LCV"       },
    { name: "Tunland G7",       body: "PICKUP", classification: "LCV"       },
    { name: "Thunder",          body: "PICKUP", classification: "LCV"       },
    { name: "View Transvan",    body: "VAN",    classification: "LCV"       },
    { name: "Aumark",           body: "VAN",    classification: "CV"        },
  ]},

  // ── GAC AION ───────────────────────────────────────────────────────────
  { make: "GAC Aion", region: "CHN", models: [
    { name: "V Plus",           body: "MPV",    classification: "EV"        },
    { name: "Y Plus",           body: "CROSS",  classification: "EV"        },
    { name: "S Plus",           body: "SEDAN",  classification: "EV"        },
    { name: "ES",               body: "HATCH",  classification: "EV"        },
    { name: "LX Plus",          body: "SUV",    classification: "EV"        },
  ]},
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function upsertParameterGroup(client, name, code, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "ParameterGroups" WHERE "Code" = $1 LIMIT 1`,
    [code]
  );
  if (existing.rows.length > 0) return existing.rows[0].Id;
  const ins = await client.query(
    `INSERT INTO "ParameterGroups"
       ("Name","Code","Description","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING "Id"`,
    [name, code, null, 1, now, 1, now]
  );
  console.log(`  + ParameterGroup: ${name}`);
  return ins.rows[0].Id;
}

async function upsertParameter(client, groupId, name, code, sort, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "Parameters" WHERE "ParameterGroupId" = $1 AND "Code" = $2 LIMIT 1`,
    [groupId, code]
  );
  if (existing.rows.length > 0) return existing.rows[0].Id;
  const ins = await client.query(
    `INSERT INTO "Parameters"
       ("ParameterGroupId","Name","Code","Description","SortOrder","NumericData",
        "OtherData","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING "Id"`,
    [groupId, name, code, null, sort, 0, null, 1, now, 1, now]
  );
  return ins.rows[0].Id;
}

async function upsertVehicleMake(client, name, regionParamId, now) {
  const existing = await client.query(
    `SELECT "Id", "Description" FROM "VehicleMakes" WHERE LOWER("Name") = LOWER($1) LIMIT 1`,
    [name]
  );
  if (existing.rows.length > 0) {
    const { Id, Description } = existing.rows[0];
    if (!Description) {
      await client.query(
        `UPDATE "VehicleMakes" SET "Description"=$1,"UpdatedDateTime"=$2 WHERE "Id"=$3`,
        [name, now, Id]
      );
      return { id: Id, created: false, patched: true };
    }
    return { id: Id, created: false, patched: false };
  }
  const ins = await client.query(
    `INSERT INTO "VehicleMakes"
       ("Name","Description","RegionParameterId","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING "Id"`,
    [name, name, regionParamId, 1, now, 1, now]
  );
  return { id: ins.rows[0].Id, created: true, patched: false };
}

const BODY_SIZE_MAP = {
  HATCH: 'S', SEDAN: 'M', COUPE: 'M', CONV: 'M', CROSS: 'M', WAGON: 'M',
  MPV: 'L', SUV: 'L', PICKUP: 'XL', VAN: 'XXL',
}

async function upsertVehicleModel(client, makeId, makeName, name, bodyParamId, classParamId, bodyCode, now) {
  const sizeCategory = BODY_SIZE_MAP[bodyCode] ?? null
  const existing = await client.query(
    `SELECT "Id", "Description" FROM "VehicleModels"
     WHERE "VehicleMakeId" = $1 AND LOWER("Name") = LOWER($2) LIMIT 1`,
    [makeId, name]
  );
  if (existing.rows.length > 0) {
    const { Id, Description } = existing.rows[0];
    if (!Description) {
      await client.query(
        `UPDATE "VehicleModels" SET "Description"=$1,"SizeCategory"=$2,"UpdatedDateTime"=$3 WHERE "Id"=$4`,
        [`${makeName} ${name}`, sizeCategory, now, Id]
      );
      return 'patched';
    }
    return 'skipped';
  }
  await client.query(
    `INSERT INTO "VehicleModels"
       ("VehicleMakeId","Name","Description","BodyParameterId","ClassificationParameterId",
        "SizeCategory","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [makeId, name, `${makeName} ${name}`, bodyParamId, classParamId, sizeCategory, 1, now, 1, now]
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

    // 1. Parameter Groups
    console.log("\n[1/4] Creating parameter groups...");
    const pgRegionId = await upsertParameterGroup(client, "Vehicle Region",         "VEHICLE_REGION",         now);
    const pgBodyId   = await upsertParameterGroup(client, "Vehicle Body Type",      "VEHICLE_BODY_TYPE",      now);
    const pgClassId  = await upsertParameterGroup(client, "Vehicle Classification", "VEHICLE_CLASSIFICATION", now);
    console.log("  Done.");

    // 2. Region Parameters
    console.log("\n[2/4] Creating parameters...");
    const regionMap = {};
    for (const r of REGIONS) {
      regionMap[r.code] = await upsertParameter(client, pgRegionId, r.name, r.code, r.sort, now);
    }

    const bodyMap = {};
    for (const b of BODY_TYPES) {
      bodyMap[b.code] = await upsertParameter(client, pgBodyId, b.name, b.code, b.sort, now);
    }

    const classMap = {};
    for (const c of CLASSIFICATIONS) {
      classMap[c.code] = await upsertParameter(client, pgClassId, c.name, c.code, c.sort, now);
    }
    console.log("  Done.");

    // 3. Vehicle Makes & Models
    console.log("\n[3/4] Seeding vehicle makes and models...");
    let makesCreated = 0, makesPatched = 0, makesSkipped = 0;
    let modelsCreated = 0, modelsPatched = 0, modelsSkipped = 0;

    for (const entry of VEHICLE_DATA) {
      const regionParamId = regionMap[entry.region];
      if (!regionParamId) {
        console.warn(`  WARN: Unknown region code '${entry.region}' for make '${entry.make}' — skipping`);
        continue;
      }

      const { id: makeId, created: makeCreated, patched: makePatched } = await upsertVehicleMake(client, entry.make, regionParamId, now);
      if (makeCreated) { console.log(`  + Make: ${entry.make}`); makesCreated++; }
      else if (makePatched) { console.log(`  ~ Patched description: ${entry.make}`); makesPatched++; }
      else makesSkipped++;

      for (const model of entry.models) {
        const bodyParamId  = bodyMap[model.body];
        const classParamId = classMap[model.classification];
        if (!bodyParamId || !classParamId) {
          console.warn(`    WARN: Unknown body/class for '${entry.make} ${model.name}' — skipping`);
          continue;
        }

        const result = await upsertVehicleModel(client, makeId, entry.make, model.name, bodyParamId, classParamId, model.body, now);
        if (result === 'created') modelsCreated++;
        else if (result === 'patched') modelsPatched++;
        else modelsSkipped++;
      }
    }

    // 4. Summary
    console.log("\n[4/4] Done!\n");
    console.log("  Vehicle Makes  — created:", makesCreated, "| patched:", makesPatched, "| skipped:", makesSkipped);
    console.log("  Vehicle Models — created:", modelsCreated, "| patched:", modelsPatched, "| skipped:", modelsSkipped);
    console.log("");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
