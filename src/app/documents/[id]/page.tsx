import Link from "@/components/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Box, Button, Paper, Stack, Typography } from "@mui/material";
import { ArrowLeft } from "lucide-react";
import { workspace } from "@/server/auth";
import { db } from "@/server/db";
import { Shell } from "@/components/shell";
import { PageHeading, SetupCard, Status } from "@/components/ui";
import { StatusActions } from "@/components/status-actions";
import { formatAmount } from "@/lib/format";
import { fontSizes } from "@/lib/typography";
export default async function DocumentDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ branch?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  const ctx = await workspace(query.branch);
  const b = ctx.branch;
  if (!b)
    return (
      <Shell {...ctx}>
        <SetupCard />
      </Shell>
    );
  const { rows } = await db().query(
    `SELECT d.id,d.internal_number,d.external_number,d.family,d.party_role,d.version,d.remarks,to_char(d.document_date,'YYYY-MM-DD') AS date,
    p.legal_name,coalesce(q.status,i.status,pm.status,'recorded') AS status,
    coalesce(q.quoted_amount,i.invoice_amount,pm.payment_amount,o.order_amount)::text AS amount,
    coalesce(q.currency_code,i.currency_code,pm.currency_code,o.currency_code) AS currency,
    i.invoice_type,to_char(i.due_date,'YYYY-MM-DD') AS due_date,ib.outstanding_amount::text AS outstanding,
    pb.unallocated_amount::text AS unallocated,pm.reversal_reason,pm.stage,q.credit_terms_text,q.lead_time_text,
    i.bill_to_snapshot,i.deliver_to_snapshot,source.internal_number AS source_number
    FROM sales.documents d JOIN sales.parties p ON p.id=d.party_id LEFT JOIN sales.quotations q ON q.id=d.id
    LEFT JOIN sales.order_references o ON o.id=d.id LEFT JOIN sales.invoices i ON i.id=d.id LEFT JOIN sales.payments pm ON pm.id=d.id
    LEFT JOIN sales.invoice_balances ib ON ib.invoice_id=d.id LEFT JOIN sales.payment_balances pb ON pb.payment_id=d.id
    LEFT JOIN sales.documents source ON source.id=coalesce(q.rfq_id,o.quotation_id,i.order_reference_id,pm.order_reference_id)
    WHERE d.branch_id=$1 AND d.id=$2`,
    [b.id, id],
  );
  const d = rows[0];
  if (!d) notFound();
  const paths: Record<string, string> = {
    quote: "quotes",
    order_reference: "orders",
    invoice: "invoices",
    payment: "payments",
    rfq: "rfqs",
  };
  const values = [
    ["Document date", d.date],
    ["Organization", d.legal_name],
    ["External number", d.external_number],
    ["Amount", d.amount ? `${d.currency} ${formatAmount(d.amount)}` : null],
    ["Related document", d.source_number],
    ["Invoice type", d.invoice_type],
    ["Due date", d.due_date],
    [
      "Outstanding",
      d.outstanding !== null
        ? `${d.currency} ${formatAmount(d.outstanding)}`
        : null,
    ],
    [
      "Unallocated",
      d.unallocated !== null
        ? `${d.currency} ${formatAmount(d.unallocated)}`
        : null,
    ],
    ["Credit terms", d.credit_terms_text],
    ["Lead time", d.lead_time_text],
    ["Payment stage", d.stage],
    ["Reversal reason", d.reversal_reason],
    ["Invoice to", d.bill_to_snapshot?.address],
    ["Deliver to", d.deliver_to_snapshot?.address],
  ].filter(
    ([, value]) => value !== null && value !== undefined && value !== "",
  );
  return (
    <Shell {...ctx}>
      <Button
        component={Link}
        href={`/${paths[d.family]}?branch=${b.id}`}
        startIcon={<ArrowLeft size={16} />}
        sx={{ mb: 3 }}
      >
        Back to register
      </Button>
      <PageHeading
        eyebrow={d.family.replaceAll("_", " ").toUpperCase()}
        title={d.internal_number}
        description={d.legal_name}
        action={<Status value={d.status} />}
      />
      <Paper variant="outlined" sx={{ p: 3 }}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              sm: "1fr 1fr",
              lg: "repeat(3,1fr)",
            },
            gap: 3,
          }}
        >
          {values.map(([label, value]) => (
            <Box key={label}>
              <Typography
                sx={{
                  fontSize: fontSizes.caption,
                  color: "text.secondary",
                  mb: 1,
                }}
              >
                {label}
              </Typography>
              <Typography
                sx={{
                  fontSize: fontSizes.body,
                  fontWeight: 600,
                  overflowWrap: "anywhere",
                  whiteSpace: "pre-wrap",
                }}
              >
                {value}
              </Typography>
            </Box>
          ))}
        </Box>
        {d.remarks && (
          <Box sx={{ mt: 3 }}>
            <Typography
              sx={{ fontSize: fontSizes.caption, color: "text.secondary" }}
            >
              Remarks
            </Typography>
            <Typography sx={{ mt: 1, whiteSpace: "pre-wrap" }}>
              {d.remarks}
            </Typography>
          </Box>
        )}
      </Paper>
      {b.roles.some((r) =>
        ["administrator", "sales", "procurement"].includes(r),
      ) &&
        d.family === "quote" && (
          <Paper variant="outlined" sx={{ p: 3, mt: 3 }}>
            <Stack spacing={2}>
              <Typography variant="h6">Quotation status</Typography>
              <StatusActions
                id={id}
                branchId={b.id}
                version={d.version}
                family={d.family}
                role={d.party_role}
                status={d.status}
              />
            </Stack>
          </Paper>
        )}
    </Shell>
  );
}
