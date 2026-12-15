"use client";
import { Alert, Box, Button, Stack, Typography } from "@mui/material";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <Stack
      sx={{
        alignItems: "center",
        justifyContent: "center",
        minHeight: "70vh",
        p: 4,
      }}
    >
      <Box sx={{ maxWidth: 480 }}>
        <Typography variant="h5" sx={{ mb: 2 }}>
          We couldn’t load this workspace
        </Typography>
        <Alert severity="error">
          Check that PostgreSQL is running and the database migrations have been
          applied.
        </Alert>
        <Button onClick={reset} variant="contained" sx={{ mt: 3 }}>
          Try again
        </Button>
      </Box>
    </Stack>
  );
}
