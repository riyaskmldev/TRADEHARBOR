"use client";
import { fontSizes } from "@/lib/typography";
import {
  Box,
  Button,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import type { ReportSnapshot } from "@/server/reports";
import { formatAmount } from "@/lib/format";
import { EmptyState, PageHeading } from "./ui";
import { useCurrencies } from "./currency-provider";
const colors = { green: "#217d66", gold: "#c69d5a", blue: "#678bba" };
function downloadCsv(data: ReportSnapshot) {
  const rows = [
    ["TradeHarbor report", data.branchName],
    ["As of", data.asOf],
    ["Currency", data.currency],
    [],
    ["Summary", "Amount"],
    ...Object.entries(data.totals),
    [],
    ["Month", "Client invoices", "Client receipts", "Vendor payments"],
    ...data.trend.map((r) => [r.month, r.invoiced, r.received, r.paid]),
    [],
    ["Receivables aging", "Outstanding", "Invoice count"],
    ...data.aging.map((r) => [r.bucket, r.amount, String(r.invoices)]),
    [],
    ["Branch-wide pipeline", "Count"],
    ...data.pipeline.map((r) => [r.name, String(r.count)]),
  ];
  const csv = rows
    .map((row) =>
      row
        .map(
          (value) =>
            `"${String(value)
              .replace(/^[=+@-]/, "'$&")
              .replaceAll('"', '""')}"`,
        )
        .join(","),
    )
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `tradeharbor-${data.currency}-${data.asOf}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
export function ReportCharts({
  data,
  branchId,
}: {
  data: ReportSnapshot;
  branchId: string;
}) {
  const router = useRouter();
  const currencies = useCurrencies();
  const pathname = usePathname();
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const trend = data.trend.map((r) => ({
    ...r,
    invoiced: Number(r.invoiced),
    received: Number(r.received),
    paid: Number(r.paid),
  }));
  const aging = data.aging.map((r) => ({ ...r, amount: Number(r.amount) }));
  const hasFinancials = trend.some((r) => r.invoiced || r.received || r.paid);
  const select = (currency: string, months: number) =>
    router.push(
      `${pathname}?branch=${branchId}&currency=${currency}&months=${months}`,
    );
  const tooltip = {
    contentStyle: {
      borderRadius: 12,
      border: "1px solid #e0e8df",
      fontSize: fontSizes.caption,
    },
    cursor: { stroke: "#b7c8bb", strokeDasharray: "4 4" },
  };
  return (
    <>
      <PageHeading
        eyebrow="MAKE YOUR NEXT MOVE INFORMED"
        title="A clearer picture of your business."
        description="Interactive reporting, grounded in your branch records."
        action={
          <Button
            variant="outlined"
            startIcon={<Download size={15} />}
            onClick={() => downloadCsv(data)}
          >
            Export report
          </Button>
        }
      />
      <Stack
        direction={{ xs: "column", sm: "row" }}
        sx={{
          gap: 2,
          justifyContent: "space-between",
          alignItems: { xs: "stretch", sm: "center" },
          mb: 3,
        }}
      >
        <Typography
          sx={{ fontSize: fontSizes.caption, color: "text.secondary" }}
        >
          As of {data.asOf} · {data.branchName} · Finance in {data.currency}
        </Typography>
        <Stack direction="row" sx={{ gap: 1.5 }}>
          <TextField
            select
            label="Currency"
            value={data.currency}
            onChange={(e) => select(e.target.value, data.months)}
            sx={{ minWidth: 110 }}
          >
            {currencies.map((c) => (
              <MenuItem key={c.code} value={c.code} title={c.name}>
                {c.code}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Activity period"
            value={data.months}
            onChange={(e) => select(data.currency, Number(e.target.value))}
            sx={{ minWidth: 150 }}
          >
            {[3, 6, 12].map((m) => (
              <MenuItem key={m} value={m}>
                Last {m} months
              </MenuItem>
            ))}
          </TextField>
        </Stack>
      </Stack>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr 1fr", lg: "repeat(4,1fr)" },
          gap: 2,
          mb: 3,
        }}
      >
        {[
          { key: "receivable", title: "Client receivables" },
          { key: "payable", title: "Vendor payables" },
          { key: "overdue", title: "Overdue receivables" },
          { key: "unallocated", title: "Unallocated receipts" },
        ].map((metric) => (
          <Paper
            key={metric.key}
            variant="outlined"
            sx={{ p: { xs: 2, md: 2.5 } }}
          >
            <Typography
              sx={{ fontSize: fontSizes.caption, color: "text.secondary" }}
            >
              {metric.title}
            </Typography>
            <Typography
              sx={{
                fontSize: { xs: fontSizes.title, md: fontSizes.pageCompact },
                fontWeight: 700,
                mt: 1.5,
                overflowWrap: "anywhere",
                color: metric.key === "overdue" ? "#b47542" : "text.primary",
              }}
            >
              {formatAmount(
                data.totals[metric.key as keyof typeof data.totals],
              )}
            </Typography>
            <Typography
              sx={{
                fontSize: fontSizes.caption,
                color: "text.secondary",
                mt: 0.5,
              }}
            >
              {data.currency} · current outstanding
            </Typography>
          </Paper>
        ))}
      </Box>
      <Paper
        variant="outlined"
        sx={{ p: { xs: 2, md: 3 }, mb: 3, minWidth: 0 }}
      >
        <Typography sx={{ fontSize: fontSizes.section, fontWeight: 700 }}>
          Invoices & cash movement
        </Typography>
        <Typography
          sx={{
            fontSize: fontSizes.caption,
            color: "text.secondary",
            mt: 0.5,
            mb: 3,
          }}
        >
          Monthly posted client invoices, client receipts and vendor payments ·{" "}
          {data.currency}
        </Typography>
        {hasFinancials ? (
          <Box
            role="img"
            aria-label={`Monthly invoice and cash movement in ${data.currency}`}
            sx={{ height: 290, minWidth: 0 }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={trend}
                accessibilityLayer
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="cashFill" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={colors.green}
                      stopOpacity={0.18}
                    />
                    <stop
                      offset="100%"
                      stopColor={colors.green}
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 5"
                  vertical={false}
                  stroke="#e8ede7"
                />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: fontSizes.caption, fill: "#70816f" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: fontSizes.caption, fill: "#70816f" }}
                  axisLine={false}
                  tickLine={false}
                  width={55}
                />
                <Tooltip {...tooltip} />
                <Legend
                  wrapperStyle={{ fontSize: fontSizes.caption, paddingTop: 16 }}
                />
                <Area
                  type="monotone"
                  dataKey="invoiced"
                  name="Client invoices"
                  stroke={colors.blue}
                  fill="transparent"
                  strokeWidth={2}
                  isAnimationActive={!reduced}
                />
                <Area
                  type="monotone"
                  dataKey="received"
                  name="Client receipts"
                  stroke={colors.green}
                  fill="url(#cashFill)"
                  strokeWidth={2.5}
                  isAnimationActive={!reduced}
                />
                <Area
                  type="monotone"
                  dataKey="paid"
                  name="Vendor payments"
                  stroke={colors.gold}
                  fill="transparent"
                  strokeWidth={2}
                  isAnimationActive={!reduced}
                />
              </AreaChart>
            </ResponsiveContainer>
          </Box>
        ) : (
          <EmptyState
            title={`No posted financial activity in ${data.currency}`}
            description="Monthly trends will appear as invoices and payments are posted. No sample amounts are included."
          />
        )}
      </Paper>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" },
          gap: 3,
        }}
      >
        <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, minWidth: 0 }}>
          <Typography sx={{ fontSize: fontSizes.section, fontWeight: 700 }}>
            Receivables aging
          </Typography>
          <Typography
            sx={{
              fontSize: fontSizes.caption,
              color: "text.secondary",
              mt: 0.5,
              mb: 3,
            }}
          >
            Outstanding client invoices by days overdue · {data.currency}
          </Typography>
          {aging.some((r) => r.amount) ? (
            <Box sx={{ height: 260, minWidth: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={aging} accessibilityLayer>
                  <CartesianGrid
                    strokeDasharray="3 5"
                    vertical={false}
                    stroke="#e8ede7"
                  />
                  <XAxis
                    dataKey="bucket"
                    tick={{ fontSize: fontSizes.caption }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: fontSizes.caption }}
                    axisLine={false}
                    tickLine={false}
                    width={55}
                  />
                  <Tooltip {...tooltip} />
                  <Bar
                    dataKey="amount"
                    name={`Outstanding ${data.currency}`}
                    fill={colors.gold}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                    isAnimationActive={!reduced}
                  />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          ) : (
            <EmptyState
              title="No open receivables"
              description="Aging will show outstanding posted client invoices in the selected currency."
            />
          )}
        </Paper>
        <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, minWidth: 0 }}>
          <Typography sx={{ fontSize: fontSizes.section, fontWeight: 700 }}>
            Branch activity pipeline
          </Typography>
          <Typography
            sx={{
              fontSize: fontSizes.caption,
              color: "text.secondary",
              mt: 0.5,
              mb: 3,
            }}
          >
            Current open enquiries and quote states · all currencies, all dates
          </Typography>
          {data.pipeline.some((r) => r.count) ? (
            <Box sx={{ height: 260, minWidth: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.pipeline}
                  layout="vertical"
                  accessibilityLayer
                  margin={{ left: 12, right: 25 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 5"
                    horizontal={false}
                    stroke="#e8ede7"
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: fontSizes.caption }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    dataKey="name"
                    type="category"
                    tick={{ fontSize: fontSizes.caption }}
                    axisLine={false}
                    tickLine={false}
                    width={110}
                  />
                  <Tooltip {...tooltip} />
                  <Bar
                    dataKey="count"
                    name="Records"
                    fill={colors.green}
                    radius={[0, 6, 6, 0]}
                    maxBarSize={22}
                    isAnimationActive={!reduced}
                  />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          ) : (
            <EmptyState
              title="Your pipeline is ready to grow"
              description="Create enquiries and record quotations to see your branch activity here."
            />
          )}
        </Paper>
      </Box>
      <Paper variant="outlined" sx={{ mt: 3, p: 2.5 }}>
        <Box component="details">
          <Typography
            component="summary"
            sx={{
              fontSize: fontSizes.caption,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            View exact report data
          </Typography>
          <Box
            component="pre"
            sx={{
              fontSize: fontSizes.caption,
              overflow: "auto",
              mt: 2,
              whiteSpace: "pre-wrap",
            }}
          >
            {[
              "Monthly activity (" + data.currency + ")",
              ...data.trend.map(
                (r) =>
                  `${r.month}: invoices ${formatAmount(r.invoiced)} | receipts ${formatAmount(r.received)} | vendor payments ${formatAmount(r.paid)}`,
              ),
              "",
              "Receivables aging",
              ...data.aging.map(
                (r) =>
                  `${r.bucket}: ${formatAmount(r.amount)} (${r.invoices} invoices)`,
              ),
              "",
              "Branch pipeline",
              ...data.pipeline.map((r) => `${r.name}: ${r.count}`),
            ].join("\n")}
          </Box>
        </Box>
      </Paper>
      <Typography
        sx={{ fontSize: fontSizes.caption, color: "text.secondary", mt: 2 }}
      >
        Current balances are not restricted by the activity-period filter.
        Charts visualize decimal values approximately; exact amounts are
        available above and in the export. Invoice totals are not a profit or
        revenue calculation.
      </Typography>
    </>
  );
}
