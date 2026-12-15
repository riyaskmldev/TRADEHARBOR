"use client";
import { fontSizes } from "@/lib/typography";
import { Box, Stack, Typography } from "@mui/material";
import { insightSchema } from "@/lib/insight";
export function InsightResult({ analysis }: { analysis: string }) {
  let parsed;
  try {
    parsed = insightSchema.safeParse(JSON.parse(analysis));
  } catch {
    /* Previous plain-text analyses remain readable. */
  }
  if (!parsed?.success)
    return (
      <Typography
        sx={{
          fontSize: fontSizes.body,
          lineHeight: 1.95,
          whiteSpace: "pre-wrap",
        }}
      >
        {analysis}
      </Typography>
    );
  const data = parsed.data;
  return (
    <Stack spacing={3}>
      <Box>
        <Typography
          sx={{
            fontSize: fontSizes.caption,
            letterSpacing: 1.4,
            fontWeight: 700,
            color: "primary.main",
            mb: 1,
          }}
        >
          SNAPSHOT
        </Typography>
        <Typography sx={{ fontSize: fontSizes.body, lineHeight: 1.9 }}>
          {data.snapshot}
        </Typography>
      </Box>
      {[
        { title: "Attention needed", values: data.attention },
        { title: "Recommended follow-ups", values: data.followups },
      ].map((section) => (
        <Box key={section.title}>
          <Typography
            sx={{ fontSize: fontSizes.body, fontWeight: 700, mb: 1.5 }}
          >
            {section.title}
          </Typography>
          <Stack spacing={1.5}>
            {section.values.length ? (
              section.values.map((value, index) => (
                <Stack
                  direction="row"
                  spacing={1.5}
                  key={index}
                  sx={{ alignItems: "flex-start" }}
                >
                  <Box
                    sx={{
                      minWidth: 23,
                      height: 23,
                      display: "grid",
                      placeItems: "center",
                      borderRadius: 1,
                      bgcolor: "#edf2e8",
                      fontSize: fontSizes.caption,
                      color: "primary.main",
                      mt: 0.2,
                    }}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </Box>
                  <Typography
                    sx={{ fontSize: fontSizes.caption, lineHeight: 1.9 }}
                  >
                    {value}
                  </Typography>
                </Stack>
              ))
            ) : (
              <Typography
                sx={{ fontSize: fontSizes.caption, color: "text.secondary" }}
              >
                No specific items identified.
              </Typography>
            )}
          </Stack>
        </Box>
      ))}
      <Box sx={{ p: 2, bgcolor: "#f8f4eb", borderRadius: 2 }}>
        <Typography
          sx={{ fontSize: fontSizes.caption, fontWeight: 700, mb: 0.7 }}
        >
          Data limitations
        </Typography>
        <Typography
          sx={{
            fontSize: fontSizes.caption,
            lineHeight: 1.8,
            color: "text.secondary",
          }}
        >
          {data.limitations}
        </Typography>
      </Box>
    </Stack>
  );
}
