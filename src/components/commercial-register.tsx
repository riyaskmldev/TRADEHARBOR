"use client";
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
import { Plus, RotateCcw, X } from "lucide-react";
import { createCommercial, reversePayment } from "@/server/commercial";
import type { ActionState } from "@/lib/validation";
import type { DocumentRow, Party } from "@/server/data";
import type { ReferenceOption } from "@/server/commercial-data";
import { useCurrencies } from "./currency-provider";
import { DEFAULT_CURRENCY } from "@/lib/currencies";
import { fontSizes } from "@/lib/typography";
import { formatAmount } from "@/lib/format";
import { PageHeading } from "./ui";
import { DocumentRegister } from "./document-register";
type Family = "quote" | "order_reference" | "invoice" | "payment";
type Organization = Party & { role: "client" | "vendor" };
type Props = {
  family: Family;
  title: string;
  description: string;
  rows: DocumentRow[];
  options: Organization[];
  references: ReferenceOption[];
  branchId: string;
  today: string;
  canEdit: boolean;
  initialNew: boolean;
};
function CommercialForm({
  family,
  title,
  options,
  references,
  branchId,
  today,
  onClose,
}: {
  family: Family;
  title: string;
  options: Organization[];
  references: ReferenceOption[];
  branchId: string;
  today: string;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(
    createCommercial,
    {} as ActionState,
  );
  const [role, setRole] = useState<"client" | "vendor">("client");
  const [partyId, setPartyId] = useState("");
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const [invoiceType, setInvoiceType] = useState("commercial");
  const [requestKey] = useState(() => crypto.randomUUID());
  const currencies = useCurrencies();
  useEffect(() => {
    if (state.success) onClose();
  }, [state.success, onClose]);
  const fields = (name: string) => ({
    error: !!state.fieldErrors?.[name],
    helperText: state.fieldErrors?.[name]?.[0],
  });
  const links = (
    name: string,
    label: string,
    source: string,
    required = false,
  ) => (
    <TextField
      key={`${name}-${partyId}-${currency}`}
      name={name}
      label={label}
      select
      required={required}
      defaultValue=""
      {...fields(name)}
    >
      <MenuItem value="">
        {required ? "Select a document" : "Not linked"}
      </MenuItem>
      {references
        .filter(
          (r) =>
            r.family === source &&
            r.partyId === partyId &&
            r.role === role &&
            (!r.currency || r.currency === currency),
        )
        .map((r) => (
          <MenuItem key={r.id} value={r.id}>
            {r.number}
            {r.balance !== null ? ` · Open ${formatAmount(r.balance)}` : ""}
          </MenuItem>
        ))}
    </TextField>
  );
  const hidden: Record<string, string> = {
    rfqId: "",
    quoteId: "",
    orderId: "",
    invoiceId: "",
    invoiceType: "commercial",
    dueDate: "",
    billTo: "",
    deliverTo: "",
    stage: "other",
    receiptNumber: "",
    creditTerms: "",
    leadTime: "",
  };
  const shown =
    family === "quote"
      ? ["rfqId", "creditTerms", "leadTime"]
      : family === "order_reference"
        ? ["quoteId"]
        : family === "invoice"
          ? ["orderId", "invoiceType", "dueDate", "billTo", "deliverTo"]
          : ["orderId", "invoiceId", "stage", "receiptNumber"];
  return (
    <Dialog
      open
      fullWidth
      maxWidth="md"
      onClose={pending ? undefined : onClose}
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
            sx={{
              alignItems: "center",
              justifyContent: "space-between",
              gap: 2,
            }}
          >
            <Typography variant="h6">Add {title.toLowerCase()}</Typography>
            <IconButton
              aria-label="Close form"
              onClick={onClose}
              disabled={pending}
            >
              <X size={20} />
            </IconButton>
          </Stack>
        </DialogTitle>
        <Divider />
        <DialogContent>
          <Stack spacing={3}>
            {state.error && <Alert severity="error">{state.error}</Alert>}
            <input type="hidden" name="branchId" value={branchId} />
            <input type="hidden" name="family" value={family} />
            <input type="hidden" name="requestKey" value={requestKey} />
            {Object.entries(hidden)
              .filter(([name]) => !shown.includes(name))
              .map(([name, value]) => (
                <input type="hidden" key={name} name={name} value={value} />
              ))}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                gap: 2.5,
              }}
            >
              <TextField
                name="role"
                label="Counterparty type"
                select
                value={role}
                onChange={(e) => {
                  setRole(e.target.value as "client" | "vendor");
                  setPartyId("");
                }}
              >
                <MenuItem value="client">
                  Client {family === "payment" ? "receipt" : ""}
                </MenuItem>
                <MenuItem value="vendor">
                  Vendor {family === "payment" ? "payment" : ""}
                </MenuItem>
              </TextField>
              <TextField
                name="partyId"
                label="Organization"
                select
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
                required
                {...fields("partyId")}
              >
                <MenuItem value="" disabled>
                  Select an organization
                </MenuItem>
                {options
                  .filter((p) => p.role === role && p.isActive)
                  .map((p) => (
                    <MenuItem key={p.id} value={p.id}>
                      {p.name} · {p.code}
                    </MenuItem>
                  ))}
              </TextField>
              <TextField
                name="externalNumber"
                label={
                  family === "payment"
                    ? "Bank / external reference"
                    : "External document number"
                }
                {...fields("externalNumber")}
              />
              <TextField
                name="documentDate"
                label="Document date"
                type="date"
                defaultValue={today}
                required
                slotProps={{ inputLabel: { shrink: true } }}
                {...fields("documentDate")}
              />
              <TextField
                name="currency"
                label="Currency"
                select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {currencies.map((c) => (
                  <MenuItem value={c.code} key={c.code}>
                    {c.code} · {c.name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                name="amount"
                label="Document amount"
                required
                slotProps={{ htmlInput: { inputMode: "decimal" } }}
                {...fields("amount")}
              />
              {family === "quote" && (
                <>
                  {links("rfqId", "Originating RFQ", "rfq", true)}
                  <TextField name="creditTerms" label="Credit terms" />
                  <TextField name="leadTime" label="Lead time" />
                </>
              )}
              {family === "order_reference" &&
                links("quoteId", "Related quotation", "quote")}
              {family === "invoice" && (
                <>
                  <TextField
                    name="invoiceType"
                    label="Invoice type"
                    select
                    value={invoiceType}
                    onChange={(e) => setInvoiceType(e.target.value)}
                  >
                    <MenuItem value="commercial">Commercial invoice</MenuItem>
                    <MenuItem value="tax">Tax invoice</MenuItem>
                    <MenuItem value="proforma">Proforma (non-posting)</MenuItem>
                  </TextField>
                  <TextField
                    name="dueDate"
                    label="Due date"
                    type="date"
                    required={invoiceType !== "proforma"}
                    slotProps={{ inputLabel: { shrink: true } }}
                    {...fields("dueDate")}
                  />
                  {links("orderId", "Purchase order", "order_reference")}
                  <TextField
                    name="billTo"
                    label="Invoice to"
                    multiline
                    minRows={2}
                  />
                  <TextField
                    name="deliverTo"
                    label="Deliver to"
                    multiline
                    minRows={2}
                  />
                </>
              )}
              {family === "payment" && (
                <>
                  {links(
                    "orderId",
                    "Purchase order / advance context",
                    "order_reference",
                  )}
                  {links(
                    "invoiceId",
                    "Allocate full payment to invoice",
                    "invoice",
                  )}
                  <TextField
                    name="stage"
                    label="Payment stage"
                    select
                    defaultValue="other"
                  >
                    {["advance", "second", "final", "other"].map((s) => (
                      <MenuItem key={s} value={s}>
                        {s}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField name="receiptNumber" label="Receipt number" />
                </>
              )}
            </Box>
            <TextField name="remarks" label="Remarks" multiline minRows={2} />
            {family === "invoice" && (
              <Alert severity="info">
                Commercial and tax invoices are posted and their recorded amount
                cannot be edited. Record a single obligation; related invoice
                copies must not be posted twice. Proformas do not affect
                balances. This is a document register, not a statutory invoice
                generator.
              </Alert>
            )}
            {family === "payment" && (
              <Alert severity="info">
                Payments are posted immediately. If an invoice is selected, the
                full amount is allocated to it; otherwise the payment remains
                unallocated. Posting records a transaction and does not transfer
                money.
              </Alert>
            )}
            {family === "quote" && (
              <Typography
                sx={{ fontSize: fontSizes.caption, color: "text.secondary" }}
              >
                The quotation is saved as a draft and includes every item from
                the selected RFQ.
              </Typography>
            )}
          </Stack>
        </DialogContent>
        <Divider />
        <DialogActions>
          <Button color="inherit" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={pending || !partyId}
          >
            {pending
              ? "Saving…"
              : family === "payment"
                ? "Post payment"
                : family === "invoice" && invoiceType !== "proforma"
                  ? "Post invoice"
                  : "Save document"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
function ReversalForm({
  row,
  branchId,
  onClose,
}: {
  row: DocumentRow;
  branchId: string;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(
    reversePayment,
    {} as ActionState,
  );
  useEffect(() => {
    if (state.success) onClose();
  }, [state.success, onClose]);
  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      onClose={pending ? undefined : onClose}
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
        <DialogTitle>Reverse payment</DialogTitle>
        <DialogContent>
          <Stack spacing={3}>
            {state.error && <Alert severity="error">{state.error}</Alert>}
            <Typography>
              {row.number}: reversing this payment releases its invoice
              allocations and retains an audit record.
            </Typography>
            <input type="hidden" name="branchId" value={branchId} />
            <input type="hidden" name="id" value={row.id} />
            <TextField
              name="reason"
              label="Reason for reversal"
              required
              multiline
              minRows={3}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            type="submit"
            color="error"
            variant="contained"
            disabled={pending}
          >
            {pending ? "Reversing…" : "Confirm reversal"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
export function CommercialRegister(props: Props) {
  const [open, setOpen] = useState(props.initialNew && props.canEdit);
  const [reverse, setReverse] = useState<DocumentRow | null>(null);
  return (
    <>
      <PageHeading
        eyebrow="DOCUMENT WORKSPACE"
        title={props.title}
        description={props.description}
        action={
          props.canEdit ? (
            <Button
              startIcon={<Plus size={16} />}
              variant="contained"
              onClick={() => setOpen(true)}
            >
              Add {props.title.toLowerCase()}
            </Button>
          ) : undefined
        }
      />
      <Paper variant="outlined" sx={{ overflow: "hidden" }}>
        <Typography sx={{ p: 3, fontSize: fontSizes.section, fontWeight: 700 }}>
          {props.title} register
        </Typography>
        <DocumentRegister
          rows={props.rows}
          branchId={props.branchId}
          actions={
            props.family === "payment" && props.canEdit
              ? (row) =>
                  row.status === "posted" ? (
                    <Button
                      size="small"
                      startIcon={<RotateCcw size={14} />}
                      onClick={() => setReverse(row)}
                    >
                      Reverse
                    </Button>
                  ) : null
              : undefined
          }
        />
      </Paper>
      {open && <CommercialForm {...props} onClose={() => setOpen(false)} />}
      {reverse && (
        <ReversalForm
          row={reverse}
          branchId={props.branchId}
          onClose={() => setReverse(null)}
        />
      )}
    </>
  );
}
