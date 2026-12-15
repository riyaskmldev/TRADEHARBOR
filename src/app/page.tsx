import Link from "@/components/link";
import { fontSizes } from "@/lib/typography";
import { Box, Button, Paper, Stack, Typography } from "@mui/material";
import {
  ArrowRight,
  FileQuestion,
  FileText,
  Plus,
  Users,
  Building2,
} from "lucide-react";
import { workspace } from "@/server/auth";
import { dashboard } from "@/server/data";
import { Shell } from "@/components/shell";
import { PageHeading, SetupCard, TextLink } from "@/components/ui";
import { DocumentRegister } from "@/components/document-register";
import { formatAmount } from "@/lib/format";
export default async function Overview({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string }>;
}) {
  const { branch: branchId } = await searchParams;
  const ctx = await workspace(branchId);
  const b = ctx.branch;
  if (!b)
    return (
      <Shell {...ctx}>
        <SetupCard />
      </Shell>
    );
  const data = await dashboard(b.id);
  const href = (path: string) => `${path}?branch=${b.id}`;
  const stats = [
    {
      label: "Open enquiries",
      value: data.counts.rfqs,
      icon: FileQuestion,
      color: "#e6eee4",
      sub: "RFQs in progress",
      href: "/rfqs",
    },
    {
      label: "Active quotations",
      value: data.counts.quotes,
      icon: FileText,
      color: "#f7ecd9",
      sub: "Drafts and responses",
      href: "/quotes",
    },
    {
      label: "Client relationships",
      value: data.counts.clients,
      icon: Users,
      color: "#e8edf5",
      sub: "Your customer network",
      href: "/clients",
    },
    {
      label: "Vendor partners",
      value: data.counts.vendors,
      icon: Building2,
      color: "#f0eaf2",
      sub: "Your sourcing network",
      href: "/vendors",
    },
  ];
  return (
    <Shell {...ctx}>
      <PageHeading
        eyebrow="YOUR BUSINESS AT A GLANCE"
        title="A clear view of what’s next."
        description={`Here’s what’s happening across ${b.name}.`}
        action={
          <Button
            component={Link}
            href={`${href("/rfqs")}&new=1`}
            variant="contained"
            startIcon={<Plus size={16} />}
          >
            New enquiry
          </Button>
        }
      />
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            sm: "1fr 1fr",
            lg: "repeat(4,1fr)",
          },
          gap: 2,
          mb: 3,
        }}
      >
        {stats.map((s) => (
          <Paper
            key={s.label}
            component={Link}
            href={href(s.href)}
            variant="outlined"
            sx={{
              p: 2.5,
              transition: ".2s",
              "&:hover": {
                borderColor: "#a2bbaa",
                transform: "translateY(-2px)",
              },
            }}
          >
            <Stack
              direction="row"
              sx={{ justifyContent: "space-between", alignItems: "center" }}
            >
              <Typography
                color="text.secondary"
                sx={{ fontSize: fontSizes.caption }}
              >
                {s.label}
              </Typography>
              <Box
                sx={{
                  p: 1,
                  bgcolor: s.color,
                  borderRadius: 2,
                  display: "flex",
                }}
              >
                <s.icon size={18} />
              </Box>
            </Stack>
            <Typography
              sx={{
                fontSize: fontSizes.metric,
                fontWeight: 700,
                letterSpacing: "-1px",
                mt: 1.3,
              }}
            >
              {s.value}
            </Typography>
            <Typography
              color="text.secondary"
              sx={{ fontSize: fontSizes.caption, mt: 0.5 }}
            >
              {s.sub}
            </Typography>
          </Paper>
        ))}
      </Box>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", lg: "minmax(0,1fr) 300px" },
          gap: 3,
        }}
      >
        <Box>
          <Paper variant="outlined" sx={{ overflow: "hidden" }}>
            <Stack
              direction="row"
              sx={{
                justifyContent: "space-between",
                alignItems: "center",
                px: 2.5,
                py: 2,
                borderBottom: "1px solid",
                borderColor: "divider",
              }}
            >
              <Box>
                <Typography
                  sx={{ fontWeight: 700, fontSize: fontSizes.section }}
                >
                  Recent documents
                </Typography>
                <Typography
                  color="text.secondary"
                  sx={{ fontSize: fontSizes.caption, mt: 0.4 }}
                >
                  The latest activity in your branch
                </Typography>
              </Box>
              <TextLink href={href("/rfqs")}>View enquiries</TextLink>
            </Stack>
            <DocumentRegister rows={data.recent} branchId={b.id} compact />
          </Paper>
          <Paper
            variant="outlined"
            sx={{
              mt: 3,
              p: 3,
              display: "flex",
              gap: 3,
              alignItems: "center",
              bgcolor: "#edf2e9",
              flexWrap: "wrap",
            }}
          >
            <Box sx={{ flex: 1, minWidth: 180 }}>
              <Typography
                color="primary.main"
                sx={{
                  fontSize: fontSizes.caption,
                  letterSpacing: 1.2,
                  fontWeight: 700,
                }}
              >
                GOOD RELATIONSHIPS. BETTER BUSINESS.
              </Typography>
              <Typography
                variant="h6"
                sx={{ fontSize: fontSizes.title, mt: 1 }}
              >
                Your next opportunity starts with a connection.
              </Typography>
              <Typography
                color="text.secondary"
                sx={{ fontSize: fontSizes.caption, mt: 1 }}
              >
                Keep your client and vendor details together, ready for the next
                enquiry.
              </Typography>
            </Box>
            <Button
              component={Link}
              href={href("/clients")}
              variant="outlined"
              endIcon={<ArrowRight size={15} />}
            >
              Explore your network
            </Button>
          </Paper>
        </Box>
        <Stack spacing={3}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography sx={{ fontSize: fontSizes.section, fontWeight: 700 }}>
              Quick start
            </Typography>
            <Typography
              color="text.secondary"
              sx={{ fontSize: fontSizes.caption, mt: 0.5, mb: 2 }}
            >
              Make room for your next deal.
            </Typography>
            {[
              {
                label: "Add a client",
                href: "/clients",
                text: "Build your customer network",
                icon: Users,
              },
              {
                label: "Add a vendor",
                href: "/vendors",
                text: "Grow your sourcing options",
                icon: Building2,
              },
              {
                label: "Create an RFQ",
                href: "/rfqs",
                text: "Start a new enquiry",
                icon: FileQuestion,
              },
            ].map((item) => (
              <Stack
                component={Link}
                href={`${href(item.href)}&new=1`}
                direction="row"
                key={item.label}
                spacing={1.5}
                sx={{
                  alignItems: "center",
                  py: 1.6,
                  borderTop: "1px solid",
                  borderColor: "divider",
                  "&:hover": { color: "primary.main" },
                }}
              >
                <Box
                  sx={{
                    display: "flex",
                    p: 1,
                    bgcolor: "#f3f5ef",
                    borderRadius: 1.5,
                  }}
                >
                  <item.icon size={17} />
                </Box>
                <Box sx={{ flex: 1 }}>
                  <Typography
                    sx={{ fontSize: fontSizes.caption, fontWeight: 600 }}
                  >
                    {item.label}
                  </Typography>
                  <Typography
                    color="text.secondary"
                    sx={{ fontSize: fontSizes.caption, mt: 0.4 }}
                  >
                    {item.text}
                  </Typography>
                </Box>
                <ArrowRight size={14} />
              </Stack>
            ))}
          </Paper>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography sx={{ fontWeight: 700, fontSize: fontSizes.section }}>
              Outstanding balances
            </Typography>
            <Typography
              color="text.secondary"
              sx={{ fontSize: fontSizes.caption, mt: 0.6, mb: 2 }}
            >
              From posted invoices · by currency
            </Typography>
            {data.balances.length ? (
              data.balances.map((row) => (
                <Box
                  key={`${row.role}-${row.currency}`}
                  sx={{ py: 1, borderTop: "1px solid", borderColor: "divider" }}
                >
                  <Typography
                    color="text.secondary"
                    sx={{ fontSize: fontSizes.caption }}
                  >
                    {row.role === "client" ? "Receivable" : "Payable"}
                  </Typography>
                  <Typography
                    sx={{ fontSize: fontSizes.title, fontWeight: 700 }}
                  >
                    {row.currency} {formatAmount(row.outstanding)}
                  </Typography>
                </Box>
              ))
            ) : (
              <Typography
                color="text.secondary"
                sx={{ fontSize: fontSizes.caption, py: 2 }}
              >
                No outstanding invoices in this branch.
              </Typography>
            )}
          </Paper>
        </Stack>
      </Box>
    </Shell>
  );
}
