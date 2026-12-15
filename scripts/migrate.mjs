import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("SELECT pg_advisory_lock(48210934)");
  await client.query(`CREATE TABLE IF NOT EXISTS public.tradeharbor_migrations (
    name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
  const files = (await readdir("database"))
    .filter((f) => /^\d+_.+\.sql$/.test(f))
    .sort();
  for (const name of files) {
    const sql = await readFile(`database/${name}`, "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    const { rows } = await client.query(
      "SELECT checksum FROM public.tradeharbor_migrations WHERE name=$1",
      [name],
    );
    if (rows.length) {
      if (rows[0].checksum !== checksum)
        throw new Error(`Applied migration changed: ${name}`);
      console.log(`Already applied: ${name}`);
      continue;
    }
    await client.query("BEGIN");
    try {
      await client.query(sql.replace(/^\s*(BEGIN|COMMIT);\s*$/gm, ""));
      await client.query(
        "INSERT INTO public.tradeharbor_migrations(name,checksum) VALUES($1,$2)",
        [name, checksum],
      );
      await client.query("COMMIT");
      console.log(`Applied: ${name}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }
  if (process.env.APP_DB_PASSWORD) {
    const exists = await client.query(
      "SELECT 1 FROM pg_roles WHERE rolname='tradeharbor_app'",
    );
    const statement = await client.query(
      `SELECT format('${exists.rowCount ? "ALTER" : "CREATE"} ROLE tradeharbor_app LOGIN PASSWORD %L', $1::text) AS sql`,
      [process.env.APP_DB_PASSWORD],
    );
    await client.query(statement.rows[0].sql);
    await client.query(`
      GRANT USAGE ON SCHEMA sales TO tradeharbor_app;
      GRANT SELECT ON ALL TABLES IN SCHEMA sales TO tradeharbor_app;
      GRANT INSERT, UPDATE ON sales.parties, sales.branch_parties, sales.branch_party_roles,
        sales.party_contacts, sales.party_addresses, sales.projects, sales.documents,
        sales.rfqs, sales.rfq_items, sales.document_counters, sales.login_limits TO tradeharbor_app;
      GRANT INSERT, DELETE ON sales.user_sessions TO tradeharbor_app;
      GRANT INSERT ON sales.audit_events TO tradeharbor_app;
      GRANT INSERT, UPDATE ON sales.ai_insight_runs TO tradeharbor_app;
      GRANT INSERT, UPDATE ON sales.quotations,sales.quotation_items,sales.order_references,
        sales.order_sourcing_links,sales.invoices,sales.payments,sales.payment_allocations TO tradeharbor_app;
      GRANT INSERT ON sales.document_revisions TO tradeharbor_app;
      GRANT USAGE ON ALL SEQUENCES IN SCHEMA sales TO tradeharbor_app;
    `);
  }
} finally {
  await client.query("SELECT pg_advisory_unlock(48210934)");
  await client.end();
}
