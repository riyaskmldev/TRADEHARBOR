import { workspace } from "@/server/auth";
import { db } from "@/server/db";
import { Shell } from "@/components/shell";
import { SetupCard } from "@/components/ui";
import { InsightsPanel } from "@/components/insights-panel";
import { selectedCurrency } from "@/lib/currencies";
export default async function Insights({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; currency?: string }>;
}) {
  const query = await searchParams;
  const ctx = await workspace(query.branch);
  const branch = ctx.branch;
  if (!branch)
    return (
      <Shell {...ctx}>
        <SetupCard />
      </Shell>
    );
  const currency = selectedCurrency(query.currency, ctx.currencies);
  const model = process.env.OLLAMA_MODEL ?? "llama3.2:3b";
  let available = false;
  try {
    const response = await fetch(
      `${process.env.OLLAMA_URL ?? "http://localhost:11434"}/api/tags`,
      { cache: "no-store", signal: AbortSignal.timeout(2000) },
    );
    const data = await response.json();
    available =
      Array.isArray(data.models) &&
      data.models.some((m: { name: string }) => m.name === model);
  } catch {
    /* Render the useful offline state. */
  }
  const { rows } = await db().query(
    `SELECT analysis,to_char(created_at AT TIME ZONE $3,'YYYY-MM-DD HH24:MI') AS "createdAt",model
    FROM sales.ai_insight_runs WHERE branch_id=$1 AND currency_code=$2 AND status='completed' ORDER BY created_at DESC LIMIT 1`,
    [branch.id, currency, branch.reporting_timezone],
  );
  return (
    <Shell {...ctx}>
      <InsightsPanel
        key={`${branch.id}-${currency}`}
        branchId={branch.id}
        currency={currency}
        model={model}
        available={available}
        previous={rows[0] ?? null}
        canGenerate={branch.roles.some((r) =>
          [
            "administrator",
            "manager",
            "finance",
            "sales",
            "procurement",
          ].includes(r),
        )}
      />
    </Shell>
  );
}
