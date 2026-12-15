import Link from "@/components/link";
import { fontSizes } from "@/lib/typography";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Box, Button, Paper, Stack, Typography } from "@mui/material";
import { ArrowLeft } from "lucide-react";
import { workspace } from "@/server/auth";
import { db } from "@/server/db";
import { Shell } from "@/components/shell";
import { PageHeading, SetupCard, Status } from "@/components/ui";
import { StatusActions } from "@/components/status-actions";
export default async function RfqDetail({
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
    `SELECT d.internal_number,d.external_number,d.version,to_char(d.document_date,'YYYY-MM-DD') AS date,d.remarks,
    p.legal_name,r.status,r.party_role,to_char(r.closing_date,'YYYY-MM-DD') AS closing_date,r.dc_reference,r.incoterm_code
    FROM sales.rfqs r JOIN sales.documents d ON d.id=r.id JOIN sales.parties p ON p.id=r.party_id WHERE r.branch_id=$1 AND r.id=$2`,
    [b.id, id],
  );
  const record = rows[0];
  if (!record) notFound();
  const items = await db().query(
    "SELECT line_number,description,quantity::text,uom_code FROM sales.rfq_items WHERE branch_id=$1 AND rfq_id=$2 ORDER BY line_number",
    [b.id, id],
  );
  return (
    <Shell {...ctx}>
      <Button
        component={Link}
        href={`/rfqs?branch=${b.id}`}
        startIcon={<ArrowLeft size={14} />}
        sx={{ mb: 2 }}
      >
        Back to enquiries
      </Button>
      <PageHeading
        eyebrow={
          record.party_role === "client" ? "CLIENT ENQUIRY" : "VENDOR ENQUIRY"
        }
        title={record.internal_number}
        description={record.legal_name}
        action={<Status value={record.status} />}
      />
      <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4,1fr)" },
            gap: 3,
          }}
        >
          {[
            ["RFQ date", record.date],
            ["Closing date", record.closing_date],
            ["External reference", record.external_number],
            ["DC reference", record.dc_reference],
            ["Incoterm", record.incoterm_code],
          ].map(([label, value]) => (
            <Box key={label}>
              <Typography
                color="text.secondary"
                sx={{ fontSize: fontSizes.caption, mb: 1 }}
              >
                {label}
              </Typography>
              <Typography sx={{ fontSize: fontSizes.body, fontWeight: 600 }}>
                {value || "—"}
              </Typography>
            </Box>
          ))}
        </Box>
      </Paper>
      <Paper variant="outlined" sx={{ p: 3 }}>
        <Typography variant="h6" sx={{ fontSize: fontSizes.section, mb: 2 }}>
          Requested items
        </Typography>
        <Stack spacing={1.5}>
          {items.rows.map((item) => (
            <Box
              key={item.line_number}
              sx={{
                p: 2,
                bgcolor: "#f6f8f3",
                borderRadius: 2,
                display: "flex",
                gap: 2,
                justifyContent: "space-between",
              }}
            >
              <Box>
                <Typography
                  color="text.secondary"
                  sx={{ fontSize: fontSizes.caption }}
                >
                  ITEM {item.line_number}
                </Typography>
                <Typography
                  sx={{
                    fontSize: fontSizes.body,
                    mt: 0.5,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {item.description}
                </Typography>
              </Box>
              <Typography
                sx={{ fontSize: fontSizes.caption, whiteSpace: "nowrap" }}
              >
                {item.quantity.replace(/\.?0+$/, "")} {item.uom_code}
              </Typography>
            </Box>
          ))}
        </Stack>
        {record.remarks && (
          <Box sx={{ mt: 3 }}>
            <Typography
              color="text.secondary"
              sx={{ fontSize: fontSizes.caption, mb: 1 }}
            >
              REMARKS
            </Typography>
            <Typography
              sx={{ fontSize: fontSizes.body, whiteSpace: "pre-wrap" }}
            >
              {record.remarks}
            </Typography>
          </Box>
        )}
      </Paper>
      {b.roles.some((r) =>
        ["administrator", "sales", "procurement"].includes(r),
      ) && (
        <Paper variant="outlined" sx={{ p: 3, mt: 3 }}>
          <StatusActions
            id={id}
            branchId={b.id}
            version={record.version}
            family="rfq"
            role={record.party_role}
            status={record.status}
          />
        </Paper>
      )}
    </Shell>
  );
}
