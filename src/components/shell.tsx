"use client";
import { fontSizes } from "@/lib/typography";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Avatar,
  Box,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Select,
  Stack,
  Typography,
  Chip,
  Tooltip,
} from "@mui/material";
import {
  Anchor,
  ArrowUpRight,
  BarChart3,
  BrainCircuit,
  Building2,
  ChevronDown,
  FileQuestion,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  Users,
  Wallet,
} from "lucide-react";
import type { Branch, User } from "@/server/auth";
import { signOut } from "@/server/actions";
import { CurrencyProvider } from "./currency-provider";
import type { CurrencyOption } from "@/lib/currencies";
const navigation = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/rfqs", label: "Enquiries & RFQs", icon: FileQuestion },
  { href: "/quotes", label: "Quotations", icon: FileText },
  { href: "/orders", label: "Purchase orders", icon: Package },
  { href: "/invoices", label: "Invoices", icon: Receipt },
  { href: "/payments", label: "Payments", icon: Wallet },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/insights", label: "AI Insights", icon: BrainCircuit },
];
export function Shell({
  user,
  branches,
  branch,
  children,
  currencies,
}: {
  user: User;
  branches: Branch[];
  branch: Branch | null;
  children: React.ReactNode;
  currencies: CurrencyOption[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const accountRole = branch?.roles.includes("administrator")
    ? "Administrator"
    : (branch?.roles[0]?.replaceAll("_", " ") ?? "Workspace member");
  const initials = user.display_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const href = (path: string) =>
    branch ? `${path}?branch=${branch.id}` : path;
  const nav = (items: typeof navigation) => (
    <List disablePadding>
      {items.map((item) => (
        <ListItemButton
          key={item.href}
          component={Link}
          href={href(item.href)}
          onClick={() => setOpen(false)}
          selected={pathname === item.href}
          sx={{
            borderRadius: 2,
            mb: 0.6,
            color: "#b7cbc5",
            px: 2,
            py: 1.1,
            "&.Mui-selected": {
              bgcolor: "#234f45",
              color: "#fff",
              "&:hover": { bgcolor: "#2a5a4f" },
            },
            "&:hover": { bgcolor: "#21453e" },
          }}
        >
          <ListItemIcon sx={{ minWidth: 34, color: "inherit" }}>
            <item.icon size={18} />
          </ListItemIcon>
          <ListItemText
            primary={item.label}
            slotProps={{
              primary: {
                sx: {
                  fontSize: fontSizes.body,
                  fontWeight: pathname === item.href ? 700 : 500,
                },
              },
            }}
          />
          {pathname === item.href && (
            <Box
              sx={{
                width: 5,
                height: 5,
                bgcolor: "#8cc9af",
                borderRadius: "50%",
              }}
            />
          )}
        </ListItemButton>
      ))}
    </List>
  );
  const sidebar = (
    <Stack
      sx={{ minHeight: "100%", p: 2.5, bgcolor: "#163b32", color: "#fff" }}
    >
      <Stack
        direction="row"
        spacing={1.3}
        sx={{ alignItems: "center", px: 1, pt: 1, pb: 4 }}
      >
        <Box
          sx={{
            bgcolor: "#d5ad75",
            color: "#163b32",
            display: "grid",
            placeItems: "center",
            width: 34,
            height: 38,
            borderRadius: 1.5,
          }}
        >
          <Anchor size={22} />
        </Box>
        <Box>
          <Typography
            sx={{
              fontWeight: 700,
              fontSize: fontSizes.title,
              letterSpacing: "-.8px",
            }}
          >
            TradeHarbor<span style={{ color: "#d5ad75" }}>.</span>
          </Typography>
          <Typography
            color="#a6bcb3"
            sx={{ fontSize: fontSizes.caption, letterSpacing: 0.8 }}
          >
            TRADING, CONNECTED
          </Typography>
        </Box>
      </Stack>
      <Typography
        sx={{
          fontSize: fontSizes.caption,
          letterSpacing: 1.8,
          color: "#7b9b8f",
          px: 2,
          mb: 1.5,
        }}
      >
        WORKSPACE
      </Typography>
      {nav(navigation)}
      <Typography
        sx={{
          fontSize: fontSizes.caption,
          letterSpacing: 1.8,
          color: "#7b9b8f",
          px: 2,
          mt: 3,
          mb: 1.5,
        }}
      >
        YOUR NETWORK
      </Typography>
      {nav([
        { href: "/clients", label: "Clients", icon: Users },
        { href: "/vendors", label: "Vendors", icon: Building2 },
      ])}
    </Stack>
  );
  return (
    <CurrencyProvider currencies={currencies}>
      <Box sx={{ display: "flex", minHeight: "100vh" }}>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Box
          component="nav"
          aria-label="Main navigation"
          sx={{
            width: 252,
            flexShrink: 0,
            display: { xs: "none", lg: "block" },
          }}
        >
          <Box
            sx={{
              position: "fixed",
              width: 252,
              height: "100dvh",
              overflowY: "auto",
              bgcolor: "#163b32",
            }}
          >
            {sidebar}
          </Box>
        </Box>
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          slotProps={{ paper: { sx: { width: 270 } } }}
        >
          {sidebar}
        </Drawer>
        <Box sx={{ flex: 1, minWidth: 0, pt: "64px" }}>
          <Stack
            component="header"
            direction="row"
            sx={{
              alignItems: "center",
              justifyContent: "space-between",
              position: "fixed",
              top: 0,
              left: { xs: 0, lg: 252 },
              right: 0,
              zIndex: (theme) => theme.zIndex.appBar,
              height: 64,
              px: { xs: 2, md: 4.5 },
              bgcolor: "#fff",
              borderBottom: "1px solid",
              borderColor: "divider",
              gap: 1,
            }}
          >
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <IconButton
                aria-label="Open navigation"
                onClick={() => setOpen(true)}
                sx={{ display: { lg: "none" } }}
              >
                <Menu size={22} />
              </IconButton>
              <Typography
                sx={{
                  display: { xs: "none", lg: "block" },
                  fontSize: fontSizes.caption,
                  color: "text.secondary",
                }}
              >
                Workspace
              </Typography>
              <Typography
                sx={{ display: { xs: "none", lg: "block" }, color: "#bdc7bf" }}
              >
                /
              </Typography>
              <Typography
                sx={{
                  display: { xs: "none", md: "block" },
                  fontSize: fontSizes.body,
                  fontWeight: 600,
                  maxWidth: 180,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {[
                  ...navigation,
                  { href: "/clients", label: "Clients" },
                  { href: "/vendors", label: "Vendors" },
                ].find((n) => n.href === pathname)?.label ?? "Document details"}
              </Typography>
            </Stack>
            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: "center", minWidth: 0 }}
            >
              {branch && (
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: "center" }}
                >
                  <Box
                    sx={{
                      display: { xs: "none", sm: "flex" },
                      color: "text.secondary",
                    }}
                  >
                    <Building2 size={17} />
                  </Box>
                  <Select
                    aria-label="Select branch"
                    value={branch.id}
                    onChange={(e) =>
                      router.push(`${pathname}?branch=${e.target.value}`)
                    }
                    size="small"
                    IconComponent={ChevronDown}
                    sx={{
                      fontSize: fontSizes.caption,
                      minWidth: { xs: 0, md: 210 },
                      width: { xs: 140, sm: 190, md: 210 },
                      bgcolor: "#fafbf8",
                      "& fieldset": { borderColor: "#e5e9e1" },
                    }}
                  >
                    {branches.map((b) => (
                      <MenuItem key={b.id} value={b.id}>
                        {b.name} · {b.country_code}
                      </MenuItem>
                    ))}
                  </Select>
                </Stack>
              )}
              <Tooltip title={`${user.display_name} · ${accountRole}`}>
                <Stack
                  direction="row"
                  spacing={1}
                  aria-label={`Signed in as ${user.display_name}`}
                  sx={{ alignItems: "center", minWidth: 0, flexShrink: 0 }}
                >
                  <Avatar
                    sx={{
                      width: 34,
                      height: 34,
                      bgcolor: "#e7eee3",
                      color: "#284738",
                      fontSize: fontSizes.caption,
                      fontWeight: 600,
                    }}
                  >
                    {initials}
                  </Avatar>
                  <Box
                    sx={{
                      display: { xs: "none", sm: "block" },
                      maxWidth: { sm: 120, md: 170 },
                    }}
                  >
                    <Typography
                      noWrap
                      sx={{ fontSize: fontSizes.body, fontWeight: 600 }}
                    >
                      {user.display_name}
                    </Typography>
                    <Typography
                      noWrap
                      sx={{
                        fontSize: fontSizes.caption,
                        color: "text.secondary",
                        textTransform: "capitalize",
                      }}
                    >
                      {accountRole}
                    </Typography>
                  </Box>
                </Stack>
              </Tooltip>
              <form action={signOut}>
                <Tooltip title="Log out">
                  <IconButton
                    type="submit"
                    aria-label="Log out"
                    sx={{
                      width: 40,
                      height: 40,
                      color: "text.secondary",
                      border: "1px solid",
                      borderColor: "divider",
                    }}
                  >
                    <LogOut size={18} />
                  </IconButton>
                </Tooltip>
              </form>
            </Stack>
          </Stack>
          <Box
            component="main"
            id="main"
            sx={{
              px: { xs: 2, md: 4.5 },
              py: { xs: 3, md: 4 },
              maxWidth: 1640,
              mx: "auto",
              scrollMarginTop: "80px",
            }}
          >
            {children}
          </Box>
          <Stack
            component="footer"
            direction="row"
            sx={{
              justifyContent: "space-between",
              px: { xs: 2, md: 4.5 },
              py: 3,
              color: "text.secondary",
            }}
          >
            <Typography sx={{ fontSize: fontSizes.caption }}>
              © {new Date().getFullYear()} TradeHarbor
            </Typography>
            <Chip
              icon={<ArrowUpRight size={12} />}
              size="small"
              label="Built for better trading"
              variant="outlined"
              sx={{ fontSize: fontSizes.caption, border: 0 }}
            />
          </Stack>
        </Box>
      </Box>
    </CurrencyProvider>
  );
}
