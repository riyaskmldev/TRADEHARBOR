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
  TextField,
  Typography,
} from "@mui/material";
import { Plus, Trash2, X } from "lucide-react";
import type { DocumentRow, Party } from "@/server/data";
import type { ActionState } from "@/lib/validation";
import { createRfq } from "@/server/actions";
import { DocumentRegister } from "./document-register";
import { PageHeading } from "./ui";
type Option = Party & { role: "client" | "vendor" };
function RfqForm({
  branchId,
  options,
  today,
  onClose,
}: {
  branchId: string;
  options: Option[];
  today: string;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(createRfq, {} as ActionState);
  const [role, setRole] = useState<"client" | "vendor">("client");
  const [items, setItems] = useState([
    { key: 0, description: "", quantity: "1", uom: "EA" },
  ]);
  useEffect(() => {
    if (state.success) onClose();
  }, [state.success, onClose]);
  const patch = (
    key: number,
    field: "description" | "quantity" | "uom",
    value: string,
  ) =>
    setItems((old) =>
      old.map((item) =>
        item.key === key ? { ...item, [field]: value } : item,
      ),
    );
  const error = (name: string) => ({
    error: !!state.fieldErrors?.[name],
    helperText: state.fieldErrors?.[name]?.[0],
  });
  return (
    <Dialog
      open
      fullWidth
      onClose={pending ? undefined : onClose}
      maxWidth="md"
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
            sx={{ alignItems: "center", justifyContent: "space-between" }}
          >
            <Box>
              <Typography
                color="secondary.main"
                sx={{
                  fontSize: fontSizes.caption,
                  fontWeight: 700,
                  letterSpacing: 1.4,
                }}
              >
                START AN OPPORTUNITY
              </Typography>
              <Typography variant="h6">New enquiry / RFQ</Typography>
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
            {state.error && (
              <Alert severity="error">
                {state.error} {state.fieldErrors?.items?.join(" ")}
              </Alert>
            )}
            <input type="hidden" name="branchId" value={branchId} />
            <input
              type="hidden"
              name="items"
              value={JSON.stringify(
                items.map(({ description, quantity, uom }) => ({
                  description,
                  quantity,
                  uom,
                })),
              )}
            />
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                gap: 2,
              }}
            >
              <TextField
                label="Enquiry direction"
                select
                name="role"
                value={role}
                onChange={(e) => setRole(e.target.value as "client" | "vendor")}
              >
                <MenuItem value="client">From a client</MenuItem>
                <MenuItem value="vendor">To a vendor</MenuItem>
              </TextField>
              <TextField
                key={role}
                select
                label={role === "client" ? "Client" : "Vendor"}
                name="partyId"
                defaultValue=""
                required
                {...error("partyId")}
              >
                <MenuItem value="" disabled>
                  Select an organization
                </MenuItem>
                {options
                  .filter((p) => p.role === role && p.isActive)
                  .map((p) => (
                    <MenuItem value={p.id} key={p.id}>
                      {p.name} · {p.code}
                    </MenuItem>
                  ))}
              </TextField>
              <TextField
                label="External RFQ number"
                name="externalNumber"
                {...error("externalNumber")}
              />
              <TextField
                label="DC reference"
                name="reference"
                {...error("reference")}
              />
              <TextField
                label="RFQ date"
                name="documentDate"
                type="date"
                defaultValue={today}
                required
                slotProps={{ inputLabel: { shrink: true } }}
                {...error("documentDate")}
              />
              <TextField
                label="Closing date"
                name="closingDate"
                type="date"
                slotProps={{ inputLabel: { shrink: true } }}
                {...error("closingDate")}
              />
              <TextField
                label="Incoterm"
                name="incoterm"
                select
                defaultValue="EXW"
              >
                {["EXW", "FCA", "DDP"].map((t) => (
                  <MenuItem key={t} value={t}>
                    {t}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
            <Divider />
            <Stack
              direction="row"
              sx={{ justifyContent: "space-between", alignItems: "center" }}
            >
              <Typography sx={{ fontWeight: 700, fontSize: fontSizes.body }}>
                Requested items
              </Typography>
              <Typography
                color="text.secondary"
                sx={{ fontSize: fontSizes.caption }}
              >
                {items.length} line item{items.length === 1 ? "" : "s"}
              </Typography>
            </Stack>
            {items.map((item, index) => (
              <Paper
                variant="outlined"
                key={item.key}
                sx={{ p: 2, bgcolor: "#fafbf8" }}
              >
                <Stack
                  direction="row"
                  sx={{
                    justifyContent: "space-between",
                    alignItems: "center",
                    mb: 1.5,
                  }}
                >
                  <Typography
                    color="text.secondary"
                    sx={{ fontSize: fontSizes.caption, fontWeight: 700 }}
                  >
                    ITEM {String(index + 1).padStart(2, "0")}
                  </Typography>
                  <IconButton
                    aria-label={`Remove item ${index + 1}`}
                    size="small"
                    disabled={items.length === 1 || pending}
                    onClick={() =>
                      setItems((old) =>
                        old.filter((row) => row.key !== item.key),
                      )
                    }
                  >
                    <Trash2 size={15} />
                  </IconButton>
                </Stack>
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: {
                      xs: "1fr",
                      sm: "minmax(0,1fr) 110px 100px",
                    },
                    gap: 2,
                  }}
                >
                  <TextField
                    label="Description"
                    value={item.description}
                    onChange={(e) =>
                      patch(item.key, "description", e.target.value)
                    }
                    required
                  />
                  <TextField
                    label="Quantity"
                    value={item.quantity}
                    onChange={(e) =>
                      patch(item.key, "quantity", e.target.value)
                    }
                    required
                    slotProps={{ htmlInput: { inputMode: "decimal" } }}
                  />
                  <TextField
                    label="Unit"
                    select
                    value={item.uom}
                    onChange={(e) => patch(item.key, "uom", e.target.value)}
                  >
                    {["EA", "SET", "KG", "M"].map((unit) => (
                      <MenuItem value={unit} key={unit}>
                        {unit}
                      </MenuItem>
                    ))}
                  </TextField>
                </Box>
              </Paper>
            ))}
            <Button
              variant="outlined"
              startIcon={<Plus size={16} />}
              onClick={() =>
                setItems((old) => [
                  ...old,
                  {
                    key: Math.max(...old.map((i) => i.key)) + 1,
                    description: "",
                    quantity: "1",
                    uom: "EA",
                  },
                ])
              }
              disabled={items.length >= 100 || pending}
              sx={{ alignSelf: "flex-start" }}
            >
              Add line item
            </Button>
            <TextField
              label="Remarks"
              name="remarks"
              multiline
              minRows={2}
              {...error("remarks")}
            />
            <Typography
              color="text.secondary"
              sx={{ fontSize: fontSizes.caption }}
            >
              A branch RFQ number is assigned automatically. This enquiry will
              be saved as a draft.
            </Typography>
          </Stack>
        </DialogContent>
        <Divider />
        <DialogActions sx={{ p: 2.5 }}>
          <Button onClick={onClose} color="inherit" disabled={pending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={
              pending || !options.some((p) => p.role === role && p.isActive)
            }
          >
            {pending ? "Saving…" : "Create enquiry"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
export function RfqRegister({
  rows,
  options,
  branchId,
  today,
  canEdit,
  initialNew,
}: {
  rows: DocumentRow[];
  options: Option[];
  branchId: string;
  today: string;
  canEdit: boolean;
  initialNew: boolean;
}) {
  const [open, setOpen] = useState(initialNew && canEdit);
  return (
    <>
      <PageHeading
        eyebrow="FROM ENQUIRY TO OPPORTUNITY"
        title="Good business starts with a question."
        description="Manage incoming client requests and outgoing vendor enquiries."
        action={
          canEdit ? (
            <Button
              variant="contained"
              startIcon={<Plus size={16} />}
              onClick={() => setOpen(true)}
            >
              New enquiry
            </Button>
          ) : undefined
        }
      />
      {!options.length && (
        <Alert severity="info" sx={{ mb: 3 }}>
          Add a client or vendor to your network before creating an enquiry.
        </Alert>
      )}
      <Paper variant="outlined" sx={{ overflow: "hidden" }}>
        <Stack
          direction="row"
          sx={{ justifyContent: "space-between", alignItems: "center", p: 2.5 }}
        >
          <Typography sx={{ fontSize: fontSizes.section, fontWeight: 700 }}>
            Enquiry register
          </Typography>
          <Typography
            color="text.secondary"
            sx={{ fontSize: fontSizes.caption }}
          >
            Latest {rows.length} · current branch
          </Typography>
        </Stack>
        <Divider />
        <DocumentRegister rows={rows} branchId={branchId} />
      </Paper>
      {open && (
        <RfqForm
          branchId={branchId}
          options={options}
          today={today}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
