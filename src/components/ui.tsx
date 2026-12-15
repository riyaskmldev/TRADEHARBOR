"use client";
import { fontSizes } from "@/lib/typography";
import { Box, Chip, Paper, Stack, Typography, Button } from "@mui/material";
import { ArrowRight, FolderOpen } from "lucide-react";
import Link from "next/link";
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      sx={{
        justifyContent: "space-between",
        alignItems: { xs: "stretch", sm: "center" },
        gap: 2,
        mb: 3.5,
      }}
    >
      <Box>
        <Typography
          color="secondary.main"
          sx={{
            fontSize: fontSizes.caption,
            letterSpacing: 1.7,
            fontWeight: 700,
            mb: 0.7,
          }}
        >
          {eyebrow}
        </Typography>
        <Typography
          variant="h4"
          sx={{ fontSize: { xs: fontSizes.pageCompact, md: fontSizes.page } }}
        >
          {title}
        </Typography>
        <Typography
          color="text.secondary"
          sx={{ fontSize: fontSizes.body, mt: 1 }}
        >
          {description}
        </Typography>
      </Box>
      {action}
    </Stack>
  );
}
export function Status({ value }: { value: string }) {
  const positive = [
    "posted",
    "accepted",
    "open",
    "active",
    "paid",
    "responded",
  ].includes(value);
  return (
    <Chip
      size="small"
      label={value.replaceAll("_", " ")}
      sx={{
        textTransform: "capitalize",
        bgcolor: positive
          ? "#e6f3eb"
          : value === "cancelled" || value === "reversed"
            ? "#fbeceb"
            : "#f0f2ed",
        color: positive
          ? "#28724d"
          : value === "cancelled" || value === "reversed"
            ? "#a74b44"
            : "#697b65",
      }}
    />
  );
}
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Stack sx={{ alignItems: "center", textAlign: "center", py: 7, px: 3 }}>
      <Box
        sx={{
          display: "grid",
          placeItems: "center",
          width: 52,
          height: 52,
          bgcolor: "#f0f5ef",
          color: "#70917b",
          borderRadius: 3,
          mb: 2,
        }}
      >
        <FolderOpen size={25} />
      </Box>
      <Typography sx={{ fontSize: fontSizes.section, fontWeight: 700 }}>
        {title}
      </Typography>
      <Typography
        color="text.secondary"
        sx={{ fontSize: fontSizes.caption, maxWidth: 360, mt: 1, mb: 2.5 }}
      >
        {description}
      </Typography>
      {action}
    </Stack>
  );
}
export function SetupCard() {
  return (
    <Paper variant="outlined" sx={{ p: 4 }}>
      <Typography variant="h6">Your workspace needs a branch</Typography>
      <Typography color="text.secondary" sx={{ mt: 1 }}>
        Ask your administrator to assign you an active branch.
      </Typography>
    </Paper>
  );
}
export function TextLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Button
      component={Link}
      href={href}
      size="small"
      endIcon={<ArrowRight size={14} />}
      sx={{ fontSize: fontSizes.caption }}
    >
      {children}
    </Button>
  );
}
