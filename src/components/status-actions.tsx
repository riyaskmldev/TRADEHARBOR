"use client";
import { useActionState } from "react";
import { Alert, Box, Button, MenuItem, Stack, TextField } from "@mui/material";
import { changeStatus } from "@/server/commercial";
import { nextStatuses } from "@/lib/document-status";
import type { ActionState } from "@/lib/validation";
export function StatusActions({
  id,
  branchId,
  version,
  family,
  role,
  status,
}: {
  id: string;
  branchId: string;
  version: number;
  family: string;
  role: string;
  status: string;
}) {
  const [state, action, pending] = useActionState(
    changeStatus,
    {} as ActionState,
  );
  const options = nextStatuses(family, role, status);
  if (!options.length) return null;
  return (
    <Box component="form" action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="branchId" value={branchId} />
      <input type="hidden" name="version" value={version} />
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
        sx={{ alignItems: { xs: "stretch", sm: "center" } }}
      >
        <TextField
          key={`${id}-${version}`}
          name="status"
          label="Next status"
          select
          defaultValue={options[0]}
          sx={{ minWidth: 180 }}
        >
          {options.map((s) => (
            <MenuItem key={s} value={s}>
              {s}
            </MenuItem>
          ))}
        </TextField>
        <Button type="submit" variant="outlined" disabled={pending}>
          {pending ? "Updating…" : "Update status"}
        </Button>
      </Stack>
      {state.error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {state.error}
        </Alert>
      )}
      {state.success && (
        <Alert severity="success" sx={{ mt: 2 }}>
          {state.success}
        </Alert>
      )}
    </Box>
  );
}
