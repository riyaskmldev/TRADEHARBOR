"use client";
import { fontSizes } from "@/lib/typography";
import { useActionState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { BrainCircuit, ShieldCheck, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { generateInsight, type InsightState } from "@/server/ai";
import { PageHeading } from "./ui";
import { InsightResult } from "./insight-result";
import { useCurrencies } from "./currency-provider";
export function InsightsPanel({
  branchId,
  currency,
  model,
  available,
  previous,
  canGenerate,
}: {
  branchId: string;
  currency: string;
  model: string;
  available: boolean;
  previous: { analysis: string; createdAt: string; model: string } | null;
  canGenerate: boolean;
}) {
  const [state, action, pending] = useActionState(
    generateInsight,
    {} as InsightState,
  );
  const router = useRouter();
  const currencies = useCurrencies();
  const analysis = state.analysis ?? previous?.analysis;
  return (
    <>
      <PageHeading
        eyebrow="A FRESH PERSPECTIVE, GROUNDED IN YOUR DATA"
        title="Your branch. A little more insight."
        description="Let a local AI analyst turn your reporting snapshot into practical follow-ups."
      />
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", lg: "minmax(0,1fr) 300px" },
          gap: 3,
        }}
      >
        <Paper variant="outlined" sx={{ overflow: "hidden" }}>
          <Stack
            direction="row"
            sx={{
              justifyContent: "space-between",
              alignItems: "center",
              p: 3,
              bgcolor: "#eef3eb",
              gap: 2,
            }}
          >
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <BrainCircuit size={24} color="#24775d" />
              <Box>
                <Typography
                  sx={{ fontSize: fontSizes.section, fontWeight: 700 }}
                >
                  TradeHarbor AI analyst
                </Typography>
                <Typography
                  sx={{
                    fontSize: fontSizes.caption,
                    color: "text.secondary",
                    mt: 0.5,
                  }}
                >
                  Operational analysis · {currency}
                </Typography>
              </Box>
            </Stack>
            <Chip label="Ollama" size="small" variant="outlined" />
          </Stack>
          <Box sx={{ p: { xs: 2.5, md: 3.5 } }}>
            {state.error && (
              <Alert severity="error" sx={{ mb: 3 }}>
                {state.error}
              </Alert>
            )}
            {pending ? (
              <Stack spacing={2} sx={{ alignItems: "center", py: 7 }}>
                <CircularProgress size={30} />
                <Typography sx={{ fontSize: fontSizes.body, fontWeight: 600 }}>
                  Reading your branch snapshot…
                </Typography>
                <Typography
                  sx={{ fontSize: fontSizes.caption, color: "text.secondary" }}
                >
                  Local models may take up to 90 seconds.
                </Typography>
              </Stack>
            ) : analysis ? (
              <>
                <InsightResult analysis={analysis} />
                <Typography
                  sx={{
                    fontSize: fontSizes.caption,
                    color: "text.secondary",
                    mt: 3,
                  }}
                >
                  Generated {state.asOf ?? previous?.createdAt} ·{" "}
                  {state.model ?? previous?.model} · {currency}
                </Typography>
              </>
            ) : (
              <Stack sx={{ alignItems: "center", py: 5, textAlign: "center" }}>
                <Sparkles size={30} color="#b4894e" />
                <Typography
                  sx={{
                    fontSize: fontSizes.subheading,
                    fontWeight: 700,
                    mt: 2,
                  }}
                >
                  See what deserves your attention.
                </Typography>
                <Typography
                  sx={{
                    fontSize: fontSizes.caption,
                    color: "text.secondary",
                    maxWidth: 400,
                    mt: 1,
                    lineHeight: 1.9,
                  }}
                >
                  Get a concise snapshot, suggested follow-ups, and a clear
                  explanation of gaps in your records. Insights use the selected
                  branch and currency only.
                </Typography>
              </Stack>
            )}
            <Box component="form" action={action} sx={{ mt: 3 }}>
              <input type="hidden" name="branchId" value={branchId} />
              <input type="hidden" name="currency" value={currency} />
              <Button
                type="submit"
                variant="contained"
                disabled={pending || !canGenerate || !available}
                startIcon={<Sparkles size={16} />}
              >
                {pending
                  ? "Analyzing…"
                  : analysis
                    ? "Refresh analysis"
                    : "Analyze my branch"}
              </Button>
            </Box>
          </Box>
        </Paper>
        <Stack spacing={2.5}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography
              sx={{ fontSize: fontSizes.body, fontWeight: 700, mb: 2 }}
            >
              Analysis settings
            </Typography>
            <TextField
              select
              label="Finance currency"
              value={currency}
              disabled={pending}
              onChange={(e) =>
                router.push(
                  `/insights?branch=${branchId}&currency=${e.target.value}`,
                )
              }
            >
              {currencies.map((c) => (
                <MenuItem key={c.code} value={c.code} title={c.name}>
                  {c.code}
                </MenuItem>
              ))}
            </TextField>
            <Typography
              sx={{
                fontSize: fontSizes.caption,
                color: "text.secondary",
                mt: 2,
              }}
            >
              Model: {model}
            </Typography>
            <Chip
              label={available ? "Model ready" : "Model not available"}
              color={available ? "success" : "default"}
              size="small"
              sx={{ mt: 1.5 }}
            />
          </Paper>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <ShieldCheck size={22} color="#24775d" />
            <Typography
              sx={{ fontSize: fontSizes.body, fontWeight: 700, mt: 1.5 }}
            >
              Analysis stays in your environment
            </Typography>
            <Typography
              sx={{
                fontSize: fontSizes.caption,
                color: "text.secondary",
                mt: 1,
                lineHeight: 1.9,
              }}
            >
              Only aggregate counts and reporting amounts are sent to your
              configured Ollama service. Contact details, attachments and
              credentials are excluded. AI has no access to change records.
            </Typography>
          </Paper>
          {!available && (
            <Alert severity="info">
              Your administrator needs to start Ollama and download the
              configured model before analysis is available.
            </Alert>
          )}
          {!canGenerate && (
            <Alert severity="info">
              Your role can view saved insights. Ask a branch administrator to
              generate a new analysis.
            </Alert>
          )}
        </Stack>
      </Box>
      <Typography
        sx={{ fontSize: fontSizes.caption, color: "text.secondary", mt: 3 }}
      >
        AI suggestions may be incomplete or incorrect. Review the report figures
        before acting. Saved insights reflect their generation time, not live
        balances.
      </Typography>
    </>
  );
}
