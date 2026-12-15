import { workspace } from "@/server/auth";
import { documents, parties } from "@/server/data";
import { Shell } from "@/components/shell";
import { SetupCard } from "@/components/ui";
import { RfqRegister } from "@/components/rfq-register";
export default async function Rfqs({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; new?: string }>;
}) {
  const query = await searchParams;
  const ctx = await workspace(query.branch);
  const b = ctx.branch;
  if (!b)
    return (
      <Shell {...ctx}>
        <SetupCard />
      </Shell>
    );
  const [rows, clients, vendors] = await Promise.all([
    documents(b.id, "rfq"),
    parties(b.id, "client"),
    parties(b.id, "vendor"),
  ]);
  const options = [
    ...clients.map((p) => ({ ...p, role: "client" as const })),
    ...vendors.map((p) => ({ ...p, role: "vendor" as const })),
  ];
  return (
    <Shell {...ctx}>
      <RfqRegister
        key={b.id}
        rows={rows}
        options={options}
        branchId={b.id}
        today={new Intl.DateTimeFormat("sv-SE", {
          timeZone: b.reporting_timezone,
        }).format(new Date())}
        canEdit={b.roles.some((r) =>
          ["administrator", "sales", "procurement"].includes(r),
        )}
        initialNew={query.new === "1"}
      />
    </Shell>
  );
}
