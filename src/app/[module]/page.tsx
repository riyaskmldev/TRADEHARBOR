import { notFound } from "next/navigation";
import { workspace } from "@/server/auth";
import { documents, parties } from "@/server/data";
import { Shell } from "@/components/shell";
import { PartyRegister } from "@/components/party-register";
import { SetupCard } from "@/components/ui";
import { DEFAULT_CURRENCY } from "@/lib/currencies";
import { CommercialRegister } from "@/components/commercial-register";
import { commercialReferences } from "@/server/commercial-data";
const registers: Record<
  string,
  {
    family: "quote" | "order_reference" | "invoice" | "payment";
    title: string;
    description: string;
  }
> = {
  quotes: {
    family: "quote",
    title: "Quotations",
    description:
      "Keep incoming vendor quotes and outgoing client proposals in view.",
  },
  orders: {
    family: "order_reference",
    title: "Purchase orders",
    description: "Track client and supplier purchase order references.",
  },
  invoices: {
    family: "invoice",
    title: "Invoices",
    description: "Your branch invoice register, organized by counterparty.",
  },
  payments: {
    family: "payment",
    title: "Payments",
    description: "A clear record of client receipts and vendor payments.",
  },
};
export default async function ModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ module: string }>;
  searchParams: Promise<{ branch?: string; new?: string; q?: string }>;
}) {
  const { module } = await params;
  const query = await searchParams;
  if (!["clients", "vendors", ...Object.keys(registers)].includes(module))
    notFound();
  const ctx = await workspace(query.branch);
  const b = ctx.branch;
  if (!b)
    return (
      <Shell {...ctx}>
        <SetupCard />
      </Shell>
    );
  if (module === "clients" || module === "vendors") {
    const role = module === "clients" ? "client" : "vendor";
    const rows = await parties(b.id, role, query.q);
    return (
      <Shell {...ctx}>
        <PartyRegister
          key={`${b.id}-${role}`}
          rows={rows}
          branchId={b.id}
          role={role}
          currency={DEFAULT_CURRENCY}
          canEdit={b.roles.some((r) =>
            ["administrator", "sales", "procurement"].includes(r),
          )}
          initialNew={query.new === "1"}
          search={query.q}
        />
      </Shell>
    );
  }
  const config = registers[module];
  const [rows, clients, vendors, references] = await Promise.all([
    documents(b.id, config.family),
    parties(b.id, "client"),
    parties(b.id, "vendor"),
    commercialReferences(b.id),
  ]);
  const options = [
    ...clients.map((p) => ({ ...p, role: "client" as const })),
    ...vendors.map((p) => ({ ...p, role: "vendor" as const })),
  ];
  const allowed = ["invoice", "payment"].includes(config.family)
    ? ["administrator", "finance"]
    : ["administrator", "sales", "procurement"];
  return (
    <Shell {...ctx}>
      <CommercialRegister
        key={`${b.id}-${config.family}`}
        {...config}
        rows={rows}
        options={options}
        references={references}
        branchId={b.id}
        today={new Intl.DateTimeFormat("sv-SE", {
          timeZone: b.reporting_timezone,
        }).format(new Date())}
        canEdit={b.roles.some((r) => allowed.includes(r))}
        initialNew={query.new === "1"}
      />
    </Shell>
  );
}
