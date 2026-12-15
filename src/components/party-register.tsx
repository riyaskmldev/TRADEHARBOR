"use client";
import { fontSizes } from "@/lib/typography";
import { useActionState, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { Building2, Pencil, Plus, Search, X } from "lucide-react";
import { saveParty, toggleParty } from "@/server/actions";
import type { Party } from "@/server/data";
import type { ActionState } from "@/lib/validation";
import { EmptyState, PageHeading, Status } from "./ui";
import { useCurrencies } from "./currency-provider";

function PartyForm({
  party,
  branchId,
  role,
  currency,
  onClose,
}: {
  party?: Party;
  branchId: string;
  role: "client" | "vendor";
  currency: string;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(saveParty, {} as ActionState);
  const currencies = useCurrencies();
  useEffect(() => {
    if (state.success) onClose();
  }, [state.success, onClose]);
  const error = (name: string) => ({
    error: !!state.fieldErrors?.[name],
    helperText: state.fieldErrors?.[name]?.[0],
  });
  const label = role === "client" ? "client" : "vendor";
  return (
    <Dialog
      open
      onClose={pending ? undefined : onClose}
      fullWidth
      maxWidth="sm"
    >
      <Box
        component="form"
        action={action}
        sx={{
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          maxHeight: "calc(100dvh - 32px)",
        }}
      >
        <DialogTitle component="div">
          <Stack
            direction="row"
            sx={{ justifyContent: "space-between", alignItems: "center" }}
          >
            <Box>
              <Typography
                color="secondary.main"
                sx={{
                  fontSize: fontSizes.caption,
                  fontWeight: 700,
                  letterSpacing: 1,
                }}
              >
                YOUR NETWORK
              </Typography>
              <Typography variant="h6">
                {party ? "Edit" : "Add"} {label}
              </Typography>
            </Box>
            <IconButton
              aria-label="Close form"
              onClick={onClose}
              disabled={pending}
            >
              <X size={19} />
            </IconButton>
          </Stack>
        </DialogTitle>
        <Divider />
        <DialogContent>
          <Stack spacing={2.5}>
            {state.error && <Alert severity="error">{state.error}</Alert>}
            <input type="hidden" name="branchId" value={branchId} />
            <input type="hidden" name="id" value={party?.id ?? ""} />
            <input type="hidden" name="role" value={role} />
            <TextField
              name="name"
              label="Organization name"
              defaultValue={party?.name ?? ""}
              required
              autoFocus
              {...error("name")}
            />
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                gap: 2,
              }}
            >
              <TextField
                name="code"
                label="Reference code"
                defaultValue={party?.code ?? ""}
                required
                {...error("code")}
              />
              <TextField
                name="country"
                label="Country code"
                placeholder="SA, BH, AE, IN…"
                defaultValue={party?.country ?? "SA"}
                required
                {...error("country")}
              />
              <TextField
                name="currency"
                label="Default currency"
                select
                defaultValue={party?.currency ?? currency}
              >
                {currencies.map((c) => (
                  <MenuItem value={c.code} key={c.code} title={c.name}>
                    {c.code}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                name="taxNumber"
                label="Tax registration number"
                defaultValue={party?.taxNumber ?? ""}
                {...error("taxNumber")}
              />
            </Box>
            <Typography
              color="text.secondary"
              sx={{ fontSize: fontSizes.caption, fontWeight: 700 }}
            >
              PRIMARY CONTACT
            </Typography>
            <TextField
              name="contact"
              label="Contact / buyer name"
              defaultValue={party?.contact ?? ""}
              {...error("contact")}
            />
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                gap: 2,
              }}
            >
              <TextField
                name="email"
                label="Email"
                type="email"
                defaultValue={party?.email ?? ""}
                {...error("email")}
              />
              <TextField
                name="phone"
                label="Phone"
                defaultValue={party?.phone ?? ""}
                {...error("phone")}
              />
            </Box>
            <TextField
              name="address"
              label="Primary address"
              multiline
              minRows={2}
              defaultValue={party?.address ?? ""}
              {...error("address")}
            />
            <TextField
              name="remarks"
              label="Remarks"
              multiline
              minRows={2}
              defaultValue={party?.remarks ?? ""}
              {...error("remarks")}
            />
          </Stack>
        </DialogContent>
        <Divider />
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} disabled={pending} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={pending}>
            {pending ? "Saving…" : `Save ${label}`}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
export function PartyRegister({
  rows,
  branchId,
  role,
  currency,
  canEdit,
  initialNew = false,
  search = "",
}: {
  rows: Party[];
  branchId: string;
  role: "client" | "vendor";
  currency: string;
  canEdit: boolean;
  initialNew?: boolean;
  search?: string;
}) {
  const [editor, setEditor] = useState<Party | "new" | null>(
    initialNew && canEdit ? "new" : null,
  );
  const [toggleState, toggleAction, toggling] = useActionState(
    toggleParty,
    {} as ActionState,
  );
  const name = role === "client" ? "Client" : "Vendor";
  const path = role === "client" ? "/clients" : "/vendors";
  const add = (
    <Button
      variant="contained"
      startIcon={<Plus size={16} />}
      onClick={() => setEditor("new")}
    >
      Add {name.toLowerCase()}
    </Button>
  );
  const controls = (p: Party) => (
    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
      {canEdit && (
        <>
          <IconButton
            size="small"
            aria-label={`Edit ${p.name}`}
            onClick={() => setEditor(p)}
          >
            <Pencil size={15} />
          </IconButton>
          <form action={toggleAction}>
            <input type="hidden" name="branchId" value={branchId} />
            <input type="hidden" name="id" value={p.id} />
            <input
              type="hidden"
              name="active"
              value={p.isActive ? "false" : "true"}
            />
            <Button
              type="submit"
              disabled={toggling}
              size="small"
              color="inherit"
              sx={{ fontSize: fontSizes.caption, minWidth: 0, p: 1 }}
            >
              {p.isActive ? "Deactivate" : "Activate"}
            </Button>
          </form>
        </>
      )}
    </Stack>
  );
  return (
    <>
      <PageHeading
        eyebrow="YOUR NETWORK"
        title={
          role === "client"
            ? "Relationships that move you forward."
            : "Better sourcing starts here."
        }
        description={
          role === "client"
            ? "Manage your clients and the people behind every opportunity."
            : "Keep your vendor partners and sourcing details within reach."
        }
        action={canEdit ? add : undefined}
      />
      {toggleState.error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {toggleState.error}
        </Alert>
      )}
      {toggleState.success && (
        <Alert severity="success" sx={{ mb: 2 }}>
          {toggleState.success}
        </Alert>
      )}
      <Paper variant="outlined" sx={{ overflow: "hidden" }}>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          sx={{
            alignItems: { xs: "stretch", sm: "center" },
            justifyContent: "space-between",
            gap: 2,
            p: 2.5,
          }}
        >
          <Box>
            <Typography sx={{ fontSize: fontSizes.section, fontWeight: 700 }}>
              {name} directory
            </Typography>
            <Typography
              color="text.secondary"
              sx={{ fontSize: fontSizes.caption, mt: 0.5 }}
            >
              {rows.length} {name.toLowerCase()}
              {rows.length === 1 ? "" : "s"} shown · current branch
            </Typography>
          </Box>
          <Box component="form" action={path} sx={{ display: "flex", gap: 1 }}>
            <input type="hidden" name="branch" value={branchId} />
            <TextField
              name="q"
              label="Search name, code or email"
              defaultValue={search}
              sx={{ minWidth: { sm: 240 } }}
            />
            <IconButton type="submit" aria-label="Search directory">
              <Search size={18} />
            </IconButton>
          </Box>
        </Stack>
        <Divider />
        {!rows.length ? (
          <EmptyState
            title={
              search
                ? "No matching organizations"
                : `Your ${name.toLowerCase()} network starts here`
            }
            description={
              search
                ? "Try another name, reference code or email address."
                : `Add your first ${name.toLowerCase()} to start connecting enquiries and opportunities.`
            }
            action={canEdit && !search ? add : undefined}
          />
        ) : (
          <>
            <TableContainer sx={{ display: { xs: "none", md: "block" } }}>
              <Table aria-label={`${name} directory`}>
                <TableHead>
                  <TableRow>
                    <TableCell>Organization</TableCell>
                    <TableCell>Contact</TableCell>
                    <TableCell>Currency</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Manage</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((p) => (
                    <TableRow key={p.id} hover>
                      <TableCell>
                        <Stack
                          direction="row"
                          spacing={1.5}
                          sx={{ alignItems: "center" }}
                        >
                          <Box
                            sx={{
                              p: 1.2,
                              bgcolor: "#f0f4ed",
                              borderRadius: 2,
                              display: "flex",
                              color: "#66846b",
                            }}
                          >
                            <Building2 size={18} />
                          </Box>
                          <Box>
                            <Typography
                              sx={{ fontSize: fontSizes.body, fontWeight: 600 }}
                            >
                              {p.name}
                            </Typography>
                            <Typography
                              color="text.secondary"
                              sx={{ fontSize: fontSizes.caption, mt: 0.5 }}
                            >
                              {p.code} · {p.country}
                            </Typography>
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography sx={{ fontSize: fontSizes.caption }}>
                          {p.contact || "—"}
                        </Typography>
                        <Typography
                          color="text.secondary"
                          sx={{ fontSize: fontSizes.caption, mt: 0.5 }}
                        >
                          {p.email || p.phone || "No contact details"}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ fontSize: fontSizes.caption }}>
                        {p.currency}
                      </TableCell>
                      <TableCell>
                        <Status value={p.isActive ? "active" : "inactive"} />
                      </TableCell>
                      <TableCell>{controls(p)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <Stack
              spacing={1.5}
              sx={{ p: 2, display: { xs: "flex", md: "none" } }}
            >
              {rows.map((p) => (
                <Paper key={p.id} variant="outlined" sx={{ p: 2 }}>
                  <Stack
                    direction="row"
                    sx={{ justifyContent: "space-between" }}
                  >
                    <Box>
                      <Typography
                        sx={{ fontSize: fontSizes.body, fontWeight: 600 }}
                      >
                        {p.name}
                      </Typography>
                      <Typography
                        color="text.secondary"
                        sx={{ fontSize: fontSizes.caption, mt: 0.5 }}
                      >
                        {p.code} · {p.currency}
                      </Typography>
                    </Box>
                    <Status value={p.isActive ? "active" : "inactive"} />
                  </Stack>
                  <Typography sx={{ fontSize: fontSizes.caption, mt: 2 }}>
                    {p.contact || p.email || "No contact details"}
                  </Typography>
                  <Box sx={{ mt: 1 }}>{controls(p)}</Box>
                </Paper>
              ))}
            </Stack>
          </>
        )}
        {rows.length >= 200 && (
          <Typography
            color="text.secondary"
            sx={{ fontSize: fontSizes.caption, p: 2 }}
          >
            Showing the first 200 matches. Refine your search to find a specific
            organization.
          </Typography>
        )}
      </Paper>
      {editor && (
        <PartyForm
          party={editor === "new" ? undefined : editor}
          branchId={branchId}
          role={role}
          currency={currency}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}
