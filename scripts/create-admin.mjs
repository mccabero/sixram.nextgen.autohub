/**
 * Run with: node scripts/create-admin.mjs
 * Creates a default admin user with full permissions if one does not already exist.
 */

import { pbkdf2Sync, randomBytes } from "node:crypto";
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

const ITERATIONS = parseInt(process.env.PASSWORD_HASHING_ITERATIONS ?? "100000", 10);

function hashSecret(secret) {
  const salt = randomBytes(32);
  const hash = pbkdf2Sync(secret, salt, ITERATIONS, 32, "sha256");
  return { hash: hash.toString("base64"), salt: salt.toString("base64") };
}

// --- Credentials for the new admin user ---
const ADMIN_EMAIL     = "admin@sixram.com";
const ADMIN_PASSWORD  = "Admin@1234";
const ADMIN_PIN       = "111111";
const ADMIN_FIRSTNAME = "Admin";
const ADMIN_LASTNAME  = "User";

// All permission keys required for a full-access admin
const ALL_PERMISSION_KEYS = [
  { key: "auth.can_login",                                        name: "Can Login",                              group: "Auth" },
  { key: "auth.can_delete",                                       name: "Can Delete",                             group: "Auth" },
  { key: "operations.can_void",                                   name: "Can Void",                               group: "Operations" },
  { key: "chatbot.can_use",                                       name: "Can Use Chatbot",                        group: "Chatbot" },
  { key: "administrator.rbac.view",                               name: "RBAC View",                              group: "Administrator" },
  { key: "administrator.rbac.manage",                             name: "RBAC Manage",                            group: "Administrator" },
  { key: "page.dashboard.view",                                   name: "Dashboard View",                         group: "Pages" },
  { key: "page.help_center.view",                                 name: "Help Center View",                       group: "Pages" },
  { key: "page.customers.view",                                   name: "Customers View",                         group: "Pages" },
  { key: "page.vehicles.view",                                    name: "Vehicles View",                          group: "Pages" },
  { key: "page.operations.view",                                  name: "Operations View",                        group: "Pages" },
  { key: "page.operations.inspection.view",                       name: "Inspection View",                        group: "Pages" },
  { key: "page.operations.estimate.view",                         name: "Estimate View",                          group: "Pages" },
  { key: "page.operations.job_order.view",                        name: "Job Order View",                         group: "Pages" },
  { key: "page.operations.jobs_board.view",                       name: "Jobs Board View",                        group: "Pages" },
  { key: "page.operations.invoice.view",                          name: "Invoice View",                           group: "Pages" },
  { key: "page.operations.deposit.view",                          name: "Deposit View",                           group: "Pages" },
  { key: "page.operations.payment.view",                          name: "Payment View",                           group: "Pages" },
  { key: "page.operations.accounts_receivable.view",              name: "Accounts Receivable View",               group: "Pages" },
  { key: "page.operations.quick_sales.view",                      name: "Quick Sales View",                       group: "Pages" },
  { key: "page.operations.expenses.view",                         name: "Expenses View",                          group: "Pages" },
  { key: "page.operations.petty_cash.view",                       name: "Petty Cash View",                        group: "Pages" },
  { key: "page.management.view",                                  name: "Management View",                        group: "Pages" },
  { key: "page.management.packages.view",                         name: "Packages View",                          group: "Pages" },
  { key: "page.management.services.view",                         name: "Services View",                          group: "Pages" },
  { key: "page.management.inventory.view",                        name: "Inventory View",                         group: "Pages" },
  { key: "page.management.products.view",                         name: "Products View",                          group: "Pages" },
  { key: "page.management.suppliers.view",                        name: "Suppliers View",                         group: "Pages" },
  { key: "page.management.manufacturers.view",                    name: "Manufacturers View",                     group: "Pages" },
  { key: "page.configuration.view",                               name: "Configuration View",                     group: "Pages" },
  { key: "page.configuration.service_categories.view",            name: "Service Categories View",                group: "Pages" },
  { key: "page.configuration.service_groups.view",                name: "Service Groups View",                    group: "Pages" },
  { key: "page.configuration.vehicle_makes.view",                 name: "Vehicle Makes View",                     group: "Pages" },
  { key: "page.configuration.vehicle_models.view",                name: "Vehicle Models View",                    group: "Pages" },
  { key: "page.configuration.product_groups.view",                name: "Product Groups View",                    group: "Pages" },
  { key: "page.configuration.product_categories.view",            name: "Product Categories View",                group: "Pages" },
  { key: "page.configuration.parameter_groups.view",              name: "Parameter Groups View",                  group: "Pages" },
  { key: "page.configuration.parameters.view",                    name: "Parameters View",                        group: "Pages" },
  { key: "page.configuration.unit_of_measures.view",              name: "Unit of Measures View",                  group: "Pages" },
  { key: "page.configuration.job_statuses.view",                  name: "Job Statuses View",                      group: "Pages" },
  { key: "page.configuration.inspection_templates.view",          name: "Inspection Templates View",              group: "Pages" },
  { key: "page.reports.view",                                     name: "Reports View",                           group: "Pages" },
  { key: "page.reports.daily_sales.view",                         name: "Daily Sales View",                       group: "Pages" },
  { key: "page.reports.monthly_sales_summary.view",               name: "Monthly Sales Summary View",             group: "Pages" },
  { key: "page.reports.incentives_tech.view",                     name: "Incentives Tech View",                   group: "Pages" },
  { key: "page.reports.incentives_sa.view",                       name: "Incentives SA View",                     group: "Pages" },
  { key: "page.reports.commissions_tech.view",                    name: "Commissions Tech View",                  group: "Pages" },
  { key: "page.reports.commissions_sa.view",                      name: "Commissions SA View",                    group: "Pages" },
  { key: "page.reports.credit_card_payment.view",                 name: "Credit Card Payment View",               group: "Pages" },
  { key: "page.reports.accounts_receivable_daily.view",           name: "AR Daily View",                          group: "Pages" },
  { key: "page.reports.accounts_receivable_monthly.view",         name: "AR Monthly View",                        group: "Pages" },
  { key: "page.reports.petty_cash_voucher.view",                  name: "Petty Cash Voucher View",                group: "Pages" },
  { key: "page.reports.inventory_products.view",                  name: "Inventory Products View",                group: "Pages" },
  { key: "page.reports.inventory_check.view",                     name: "Inventory Check View",                   group: "Pages" },
  { key: "page.administrator.view",                               name: "Administrator View",                     group: "Pages" },
  { key: "page.administrator.company_information.view",           name: "Company Information View",               group: "Pages" },
  { key: "page.administrator.user_accounts.view",                 name: "User Accounts View",                     group: "Pages" },
  { key: "page.administrator.user_roles.view",                    name: "User Roles View",                        group: "Pages" },
  { key: "page.administrator.settings.view",                      name: "Settings View",                          group: "Pages" },
  { key: "page.administrator.legal_pages.view",                   name: "Legal Pages View",                       group: "Pages" },
  { key: "page.administrator.rbac.view",                          name: "RBAC Page View",                         group: "Pages" },
  { key: "page.administrator.camera_events.view",                 name: "Camera Events View",                     group: "Pages" },
  { key: "page.administrator.void_codes.view",                    name: "Void Codes View",                        group: "Pages" },
];

async function upsertPermission(client, perm, now) {
  const existing = await client.query(
    `SELECT "Id" FROM "Permissions" WHERE "Key" = $1 LIMIT 1`,
    [perm.key]
  );
  if (existing.rows.length > 0) {
    return existing.rows[0].Id;
  }
  const ins = await client.query(
    `INSERT INTO "Permissions" ("Key","Name","Group","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING "Id"`,
    [perm.key, perm.name, perm.group, 1, now, 1, now]
  );
  return ins.rows[0].Id;
}

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const now = new Date();

    // 1. Ensure Admin Role exists
    let roleRes = await client.query(`SELECT "Id" FROM "Roles" WHERE "Name" = 'Admin' LIMIT 1`);
    let roleId;
    if (roleRes.rows.length === 0) {
      const ins = await client.query(
        `INSERT INTO "Roles" ("Name","Description","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING "Id"`,
        ["Admin", "System administrator", 1, now, 1, now]
      );
      roleId = ins.rows[0].Id;
      console.log(`Created Role 'Admin' with Id=${roleId}`);
    } else {
      roleId = roleRes.rows[0].Id;
      console.log(`Found existing Role 'Admin' with Id=${roleId}`);
    }

    // 2. Upsert all permissions and assign to Admin role
    console.log("Assigning permissions to Admin role...");
    for (const perm of ALL_PERMISSION_KEYS) {
      const permId = await upsertPermission(client, perm, now);

      const rpRes = await client.query(
        `SELECT "Id" FROM "RolePermissions" WHERE "RoleId"=$1 AND "PermissionId"=$2 LIMIT 1`,
        [roleId, permId]
      );
      if (rpRes.rows.length === 0) {
        await client.query(
          `INSERT INTO "RolePermissions" ("RoleId","PermissionId","Allowed","CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [roleId, permId, true, 1, now, 1, now]
        );
      } else {
        await client.query(
          `UPDATE "RolePermissions" SET "Allowed"=true WHERE "RoleId"=$1 AND "PermissionId"=$2`,
          [roleId, permId]
        );
      }
    }
    console.log(`${ALL_PERMISSION_KEYS.length} permissions assigned.`);

    // 3. Create or reset admin user
    const userRes = await client.query(
      `SELECT "Id" FROM "Users" WHERE "Email" = $1 LIMIT 1`,
      [ADMIN_EMAIL]
    );

    if (userRes.rows.length > 0) {
      const userId = userRes.rows[0].Id;
      console.log(`User '${ADMIN_EMAIL}' already exists (Id=${userId}). Resetting password and PIN...`);
      const pw = hashSecret(ADMIN_PASSWORD);
      const pin = hashSecret(ADMIN_PIN);
      await client.query(
        `UPDATE "Users" SET "PasswordHash"=$1,"Salt"=$2,"PinHash"=$3,"PinSalt"=$4,"RoleId"=$5,"IsActive"=true,"UpdatedDateTime"=$6 WHERE "Email"=$7`,
        [pw.hash, pw.salt, pin.hash, pin.salt, roleId, now, ADMIN_EMAIL]
      );
      console.log("Password and PIN reset successfully.");
    } else {
      const pw = hashSecret(ADMIN_PASSWORD);
      const pin = hashSecret(ADMIN_PIN);
      const minDate = new Date(Date.UTC(1753, 0, 1));

      const ins = await client.query(
        `INSERT INTO "Users"
           ("Email","PasswordHash","Salt","PinHash","PinSalt","RoleId","Gender",
            "Firstname","LastName","IsActive","Birthday",
            "CreatedById","CreatedDateTime","UpdatedById","UpdatedDateTime")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         RETURNING "Id"`,
        [
          ADMIN_EMAIL, pw.hash, pw.salt, pin.hash, pin.salt,
          roleId, 1,
          ADMIN_FIRSTNAME, ADMIN_LASTNAME, true, minDate,
          1, now, 1, now,
        ]
      );
      const userId = ins.rows[0].Id;
      await client.query(
        `UPDATE "Users" SET "CreatedById"=$1,"UpdatedById"=$1 WHERE "Id"=$1`,
        [userId]
      );
      console.log(`Created admin user '${ADMIN_EMAIL}' with Id=${userId}`);
    }

    console.log("\n--- Login credentials ---");
    console.log(`  Email   : ${ADMIN_EMAIL}`);
    console.log(`  Password: ${ADMIN_PASSWORD}`);
    console.log(`  PIN     : ${ADMIN_PIN}`);
    console.log("-------------------------\n");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
