import { workspace } from "@/server/auth";
import { reportingSnapshot } from "@/server/reports";
import { Shell } from "@/components/shell";
import { SetupCard } from "@/components/ui";
import { ReportCharts } from "@/components/report-charts";
import { selectedCurrency } from "@/lib/currencies";
export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<{
    branch?: string;
    currency?: string;
    months?: string;
  }>;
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
  const months = [3, 6, 12].includes(Number(query.months))
    ? Number(query.months)
    : 6;
  const snapshot = await reportingSnapshot(branch, currency, months);
  return (
    <Shell {...ctx}>
      <ReportCharts data={snapshot} branchId={branch.id} />
    </Shell>
  );
}
