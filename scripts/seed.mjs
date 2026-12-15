import { randomBytes, scryptSync } from "node:crypto";
import pg from "pg";
const { DATABASE_URL, APP_ADMIN_EMAIL, APP_ADMIN_PASSWORD } = process.env;
if (
  !DATABASE_URL ||
  !APP_ADMIN_EMAIL ||
  !APP_ADMIN_PASSWORD ||
  APP_ADMIN_PASSWORD.length < 16
)
  throw new Error(
    "Set DATABASE_URL, APP_ADMIN_EMAIL and APP_ADMIN_PASSWORD (at least 16 characters)",
  );
const branches = [
  ["YAJ-SA", "YAJ Trading", "SA", "Asia/Riyadh", "SAR"],
  ["JUB-SA", "Jubarah Trading", "SA", "Asia/Riyadh", "SAR"],
  ["JPC-SA", "JPC Saudi Arabia", "SA", "Asia/Riyadh", "SAR"],
  ["JPC-BH", "JPC Bahrain", "BH", "Asia/Bahrain", "BHD"],
  ["AMAS-IN", "AMAS Trading", "IN", "Asia/Kolkata", "INR"],
  ["TECH-UAE", "Techno Solution Trading", "AE", "Asia/Dubai", "AED"],
];
const client = new pg.Client({ connectionString: DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  for (const branch of branches)
    await client.query(
      `INSERT INTO sales.branches(code,name,country_code,reporting_timezone,base_currency)
    VALUES($1,$2,$3,$4,$5) ON CONFLICT(code) DO NOTHING`,
      branch,
    );
  const existing = await client.query(
    "SELECT id FROM sales.app_users WHERE lower(email)=lower($1)",
    [APP_ADMIN_EMAIL],
  );
  if (!existing.rowCount) {
    const user = await client.query(
      `INSERT INTO sales.app_users(auth_subject,email,display_name)
      VALUES($1,$2,'Workspace administrator') RETURNING id`,
      [`local:${APP_ADMIN_EMAIL.toLowerCase()}`, APP_ADMIN_EMAIL],
    );
    const userId = user.rows[0].id;
    const salt = randomBytes(16).toString("hex");
    const hash = `scrypt:${salt}:${scryptSync(APP_ADMIN_PASSWORD, salt, 64).toString("hex")}`;
    await client.query(
      "INSERT INTO sales.user_credentials(user_id,password_hash) VALUES($1,$2)",
      [userId, hash],
    );
    await client.query(
      "INSERT INTO sales.branch_memberships(branch_id,user_id) SELECT id,$1 FROM sales.branches",
      [userId],
    );
    await client.query(
      `INSERT INTO sales.branch_user_roles(branch_id,user_id,role_code)
      SELECT id,$1,'administrator' FROM sales.branches`,
      [userId],
    );
    console.log("Created administrator and six branch memberships.");
  } else
    console.log(
      "Administrator already exists; password and permissions unchanged.",
    );
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
