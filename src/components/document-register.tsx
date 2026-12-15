"use client";
import { fontSizes } from "@/lib/typography";
import Link from "next/link";
import {
  Box,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import type { DocumentRow } from "@/server/data";
import { EmptyState, Status } from "./ui";
import { formatAmount } from "@/lib/format";
export function DocumentRegister({
  rows,
  branchId,
  compact = false,
  actions,
}: {
  rows: DocumentRow[];
  branchId: string;
  compact?: boolean;
  actions?: (row: DocumentRow) => React.ReactNode;
}) {
  const number = (row: DocumentRow) =>
    row.family === "rfq" ? (
      <Link
        href={`/rfqs/${row.id}?branch=${branchId}`}
        style={{ fontWeight: 700, color: "#146b5d" }}
      >
        {row.number}
      </Link>
    ) : (
      <Link
        href={`/documents/${row.id}?branch=${branchId}`}
        style={{ fontWeight: 600, color: "#146b5d" }}
      >
        {row.number}
      </Link>
    );
  if (!rows.length)
    return (
      <EmptyState
        title="No documents yet"
        description="Your branch documents will appear here as your team starts working."
      />
    );
  return (
    <>
      <TableContainer sx={{ display: { xs: "none", md: "block" } }}>
        <Table size="small" aria-label="Document register">
          <TableHead>
            <TableRow>
              <TableCell>Document</TableCell>
              <TableCell>Organization</TableCell>
              <TableCell>Date</TableCell>
              <TableCell>Status</TableCell>
              {!compact && <TableCell align="right">Amount</TableCell>}
              {actions && <TableCell align="right">Actions</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow hover key={row.id}>
                <TableCell sx={{ fontSize: fontSizes.caption }}>
                  {number(row)}
                  <Typography
                    color="text.secondary"
                    sx={{ fontSize: fontSizes.caption, mt: 0.4 }}
                  >
                    {row.role === "client" ? "Client" : "Vendor"} ·{" "}
                    {row.family.replaceAll("_", " ")}
                  </Typography>
                </TableCell>
                <TableCell sx={{ fontSize: fontSizes.caption }}>
                  {row.party}
                </TableCell>
                <TableCell
                  sx={{ fontSize: fontSizes.caption, color: "text.secondary" }}
                >
                  {row.date}
                </TableCell>
                <TableCell>
                  <Status value={row.status} />
                </TableCell>
                {!compact && (
                  <TableCell align="right" sx={{ fontSize: fontSizes.caption }}>
                    {row.amount
                      ? `${row.currency} ${formatAmount(row.amount)}`
                      : "—"}
                  </TableCell>
                )}
                {actions && <TableCell align="right">{actions(row)}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Stack sx={{ display: { xs: "flex", md: "none" }, p: 2 }} spacing={1.5}>
        {rows.map((row) => (
          <Paper key={row.id} variant="outlined" sx={{ p: 2 }}>
            <Stack
              direction="row"
              sx={{ justifyContent: "space-between", gap: 1 }}
            >
              <Box>
                <Typography sx={{ fontSize: fontSizes.caption }}>
                  {number(row)}
                </Typography>
                <Typography sx={{ fontSize: fontSizes.caption, mt: 0.7 }}>
                  {row.party}
                </Typography>
              </Box>
              <Status value={row.status} />
            </Stack>
            <Typography
              color="text.secondary"
              sx={{ fontSize: fontSizes.caption, mt: 1.5 }}
            >
              {row.date} · {row.role === "client" ? "Client" : "Vendor"}
            </Typography>
            {actions && <Box sx={{ mt: 2 }}>{actions(row)}</Box>}
          </Paper>
        ))}
      </Stack>
    </>
  );
}
