"use client";
import { fontSizes } from "@/lib/typography";
import { useActionState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { Anchor, ArrowRight, Check } from "lucide-react";
import { signIn } from "@/server/actions";
import type { ActionState } from "@/lib/validation";
export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, {} as ActionState);
  return (
    <Box
      sx={{
        minHeight: "100dvh",
        display: "grid",
        gridTemplateColumns: { xs: "1fr", md: "1.05fr 1fr" },
      }}
    >
      <Stack
        sx={{
          justifyContent: "space-between",
          bgcolor: "#163b32",
          color: "#fff",
          p: { xs: 4, md: 7 },
          minHeight: { xs: 300, md: "100dvh" },
          position: "relative",
          overflow: "hidden",
        }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
          <Anchor size={27} color="#d5ad75" />
          <Typography
            sx={{
              fontSize: fontSizes.dialog,
              fontWeight: 700,
              letterSpacing: "-1px",
            }}
          >
            TradeHarbor.
          </Typography>
        </Stack>
        <Box sx={{ py: { xs: 5, md: 9 }, position: "relative", zIndex: 1 }}>
          <Chip
            label="YOUR TRADING WORKSPACE"
            sx={{
              bgcolor: "#2b5042",
              color: "#c7d8c7",
              fontSize: fontSizes.caption,
              letterSpacing: 1.4,
              mb: 3,
            }}
          />
          <Typography
            sx={{
              fontSize: { xs: fontSizes.display, md: fontSizes.hero },
              lineHeight: 1.12,
              fontWeight: 700,
              letterSpacing: "-2px",
              maxWidth: 480,
            }}
          >
            Every enquiry.
            <br />
            Every connection.
            <br />
            <span style={{ color: "#d5ad75" }}>One clear view.</span>
          </Typography>
          <Typography
            sx={{
              fontSize: fontSizes.body,
              lineHeight: 1.9,
              color: "#b2c7bc",
              mt: 3,
              maxWidth: 380,
            }}
          >
            Bring your branches, customers and supply chain together. From the
            first enquiry to the final payment.
          </Typography>
          <Stack spacing={1.5} sx={{ mt: 4 }}>
            {[
              "A workspace for every branch",
              "Connected client and vendor relationships",
              "A clear trail from RFQ to settlement",
            ].map((text) => (
              <Stack direction="row" spacing={1.2} key={text}>
                <Check size={17} color="#d5ad75" />
                <Typography
                  color="#d2dfd6"
                  sx={{ fontSize: fontSizes.caption }}
                >
                  {text}
                </Typography>
              </Stack>
            ))}
          </Stack>
        </Box>
        <Typography color="#8ba89a" sx={{ fontSize: fontSizes.caption }}>
          Built for the way trading teams work.
        </Typography>
        <Box
          sx={{
            position: "absolute",
            width: 450,
            height: 450,
            border: "1px solid #36554a",
            borderRadius: "50%",
            right: -260,
            bottom: -140,
          }}
        />
      </Stack>
      <Stack
        sx={{
          alignItems: "center",
          justifyContent: "center",
          p: { xs: 3, md: 6 },
          bgcolor: "#f6f7f3",
        }}
      >
        <Paper
          variant="outlined"
          sx={{ p: { xs: 3, sm: 5 }, width: "100%", maxWidth: 450 }}
        >
          <Typography
            color="secondary.main"
            sx={{
              fontSize: fontSizes.caption,
              letterSpacing: 1.7,
              fontWeight: 700,
            }}
          >
            WELCOME ABOARD
          </Typography>
          <Typography
            variant="h4"
            sx={{ fontSize: fontSizes.pageCompact, mt: 1.5 }}
          >
            Sign in to your workspace
          </Typography>
          <Typography
            color="text.secondary"
            sx={{ fontSize: fontSizes.body, mt: 1, mb: 3.5 }}
          >
            Your team, your branches, your next opportunity.
          </Typography>
          <form action={action}>
            <Stack spacing={2.5}>
              {state.error && <Alert severity="error">{state.error}</Alert>}
              <TextField
                label="Email address"
                name="email"
                type="email"
                autoComplete="username"
                required
                autoFocus
              />
              <TextField
                label="Password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
              <Button
                variant="contained"
                type="submit"
                disabled={pending}
                endIcon={<ArrowRight size={17} />}
              >
                {pending ? "Signing in…" : "Sign in"}
              </Button>
            </Stack>
          </form>
          <Typography
            color="text.secondary"
            sx={{ fontSize: fontSizes.caption, textAlign: "center", mt: 3 }}
          >
            Need access? Contact your workspace administrator.
          </Typography>
        </Paper>
        <Typography
          color="text.secondary"
          sx={{ fontSize: fontSizes.caption, mt: 3 }}
        >
          TradeHarbor · Trading, connected.
        </Typography>
      </Stack>
    </Box>
  );
}
