"use server";
import { createHash } from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { authorizedBranch } from "./auth";
import { transaction } from "./db";
import { currencyCatalog } from "./currencies";
import { commercialSchema, validMoneyPrecision } from "@/lib/commercial";
import type { ActionState } from "@/lib/validation";
import { nextStatuses } from "@/lib/document-status";
export async function changeStatus(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const parsed = z
    .object({
      branchId: z.uuid(),
      id: z.uuid(),
      version: z.coerce.number().int().positive(),
      status: z.string().min(1),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Invalid status change." };
  const v = parsed.data;
  const { user } = await authorizedBranch(v.branchId, [
    "administrator",
    "sales",
    "procurement",
  ]);
  try {
    await transaction(async (client) => {
      const result = await client.query(
        `SELECT d.*,coalesce(r.status,q.status) AS status FROM sales.documents d LEFT JOIN sales.rfqs r ON r.id=d.id
      LEFT JOIN sales.quotations q ON q.id=d.id WHERE d.branch_id=$1 AND d.id=$2 FOR UPDATE OF d`,
        [v.branchId, v.id],
      );
      const d = result.rows[0];
      if (
        !d ||
        d.version !== v.version ||
        !nextStatuses(d.family, d.party_role, d.status).includes(v.status)
      )
        throw new Error("Stale status");
      await client.query(
        `INSERT INTO sales.document_revisions(branch_id,document_id,version,snapshot,reason,created_by)
      VALUES($1,$2,$3,$4,$5,$6)`,
        [
          v.branchId,
          v.id,
          d.version,
          JSON.stringify(d),
          `Status ${d.status} → ${v.status}`,
          user.id,
        ],
      );
      const table = d.family === "rfq" ? "rfqs" : "quotations";
      await client.query(
        `UPDATE sales.${table} SET status=$1 WHERE branch_id=$2 AND id=$3`,
        [v.status, v.branchId, v.id],
      );
      await client.query(
        "UPDATE sales.documents SET version=version+1,updated_by=$1,updated_at=now() WHERE branch_id=$2 AND id=$3",
        [user.id, v.branchId, v.id],
      );
      await client.query(
        `INSERT INTO sales.audit_events(branch_id,document_id,actor_id,action,details) VALUES($1,$2,$3,'document.status_changed',jsonb_build_object('from',$4::text,'to',$5::text))`,
        [v.branchId, v.id, user.id, d.status, v.status],
      );
    });
  } catch {
    return {
      error:
        "Status changed or this transition is no longer available. Refresh before retrying.",
    };
  }
  revalidatePath("/", "layout");
  return { success: "Status updated." };
}
export async function createCommercial(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const parsed = commercialSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return {
      error: "Please check the highlighted fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  const v = parsed.data;
  const finance = ["invoice", "payment"].includes(v.family);
  const { user, branch } = await authorizedBranch(
    v.branchId,
    finance
      ? ["administrator", "finance"]
      : ["administrator", "sales", "procurement"],
  );
  const currency = (await currencyCatalog()).find((c) => c.code === v.currency);
  if (!currency || !validMoneyPrecision(v.amount, currency.decimalPlaces))
    return {
      error: `Use a supported currency and no more than ${currency?.decimalPlaces ?? 0} decimal places.`,
      fieldErrors: { amount: ["Check currency precision."] },
    };
  const digest = createHash("sha256").update(JSON.stringify(v)).digest("hex");
  let number = "";
  try {
    await transaction(async (client) => {
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
        [`${v.branchId}:${v.requestKey}`],
      );
      const prior = await client.query(
        "SELECT internal_number,request_digest FROM sales.documents WHERE branch_id=$1 AND request_key=$2",
        [v.branchId, v.requestKey],
      );
      if (prior.rowCount) {
        if (prior.rows[0].request_digest !== digest)
          throw new Error("Request changed");
        number = prior.rows[0].internal_number;
        return;
      }
      const party = await client.query(
        `SELECT p.legal_name,bp.tax_registration_number FROM sales.branch_parties bp
      JOIN sales.parties p ON p.id=bp.party_id JOIN sales.branch_party_roles r USING(branch_id,party_id)
      WHERE bp.branch_id=$1 AND bp.party_id=$2 AND r.party_role=$3 AND bp.is_active AND p.is_active FOR SHARE OF bp,p`,
        [v.branchId, v.partyId, v.role],
      );
      if (!party.rowCount) throw new Error("Organization unavailable");
      if (v.rfqId) {
        const r = await client.query(
          "SELECT 1 FROM sales.rfqs WHERE branch_id=$1 AND id=$2 AND party_id=$3 AND party_role=$4 AND status NOT IN ('cancelled','closed')",
          [v.branchId, v.rfqId, v.partyId, v.role],
        );
        if (!r.rowCount) throw new Error("RFQ unavailable");
      }
      if (v.quoteId) {
        const r = await client.query(
          "SELECT 1 FROM sales.quotations WHERE branch_id=$1 AND id=$2 AND party_id=$3 AND party_role=$4 AND currency_code=$5 AND status NOT IN ('cancelled','rejected','expired')",
          [v.branchId, v.quoteId, v.partyId, v.role, v.currency],
        );
        if (!r.rowCount) throw new Error("Quotation unavailable");
      }
      const count = await client.query(
        `INSERT INTO sales.document_counters(branch_id,family,year,last_value) VALUES($1,$2,$3,1)
      ON CONFLICT(branch_id,family,year) DO UPDATE SET last_value=sales.document_counters.last_value+1 RETURNING last_value`,
        [v.branchId, v.family, Number(v.documentDate.slice(0, 4))],
      );
      const prefix = {
        quote: "QUO",
        order_reference: "PO",
        invoice: "INV",
        payment: "PAY",
      }[v.family];
      number = `${branch.code}-${prefix}-${v.documentDate.slice(0, 4)}-${String(count.rows[0].last_value).padStart(5, "0")}`;
      const doc = await client.query(
        `INSERT INTO sales.documents(branch_id,family,party_id,party_role,internal_number,external_number,document_date,remarks,party_snapshot,created_by,updated_by,request_key,request_digest)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$11,$12) RETURNING id`,
        [
          v.branchId,
          v.family,
          v.partyId,
          v.role,
          number,
          v.externalNumber || null,
          v.documentDate,
          v.remarks || null,
          JSON.stringify(party.rows[0]),
          user.id,
          v.requestKey,
          digest,
        ],
      );
      const id = doc.rows[0].id;
      if (v.family === "quote") {
        await client.query(
          `INSERT INTO sales.quotations(id,branch_id,party_id,party_role,rfq_id,currency_code,quoted_amount,credit_terms_text,lead_time_text)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            id,
            v.branchId,
            v.partyId,
            v.role,
            v.rfqId,
            v.currency,
            v.amount,
            v.creditTerms || null,
            v.leadTime || null,
          ],
        );
        await client.query(
          `INSERT INTO sales.quotation_items(branch_id,quotation_id,rfq_id,rfq_item_id,line_number)
        SELECT branch_id,$1,rfq_id,id,line_number FROM sales.rfq_items WHERE branch_id=$2 AND rfq_id=$3`,
          [id, v.branchId, v.rfqId],
        );
      } else if (v.family === "order_reference") {
        await client.query(
          `INSERT INTO sales.order_references(id,branch_id,party_id,party_role,quotation_id,currency_code,order_amount) VALUES($1,$2,$3,$4,$5,$6,$7)`,
          [
            id,
            v.branchId,
            v.partyId,
            v.role,
            v.quoteId || null,
            v.currency,
            v.amount,
          ],
        );
      } else if (v.family === "invoice") {
        await client.query(
          `INSERT INTO sales.invoices(id,branch_id,party_id,party_role,invoice_type,order_reference_id,currency_code,invoice_amount,due_date,bill_to_snapshot,deliver_to_snapshot,status)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            id,
            v.branchId,
            v.partyId,
            v.role,
            v.invoiceType,
            v.orderId || null,
            v.currency,
            v.amount,
            v.dueDate || null,
            JSON.stringify({ address: v.billTo }),
            JSON.stringify({ address: v.deliverTo }),
            v.invoiceType === "proforma" ? "draft" : "posted",
          ],
        );
      } else {
        await client.query(
          `INSERT INTO sales.payments(id,branch_id,party_id,party_role,currency_code,payment_amount,order_reference_id,stage,receipt_number,idempotency_key,status)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'posted')`,
          [
            id,
            v.branchId,
            v.partyId,
            v.role,
            v.currency,
            v.amount,
            v.orderId || null,
            v.stage,
            v.receiptNumber || null,
            v.requestKey,
          ],
        );
        if (v.invoiceId)
          await client.query(
            `INSERT INTO sales.payment_allocations(branch_id,party_id,party_role,currency_code,payment_id,invoice_id,amount,allocated_by)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
            [
              v.branchId,
              v.partyId,
              v.role,
              v.currency,
              id,
              v.invoiceId,
              v.amount,
              user.id,
            ],
          );
      }
      await client.query(
        `INSERT INTO sales.audit_events(branch_id,document_id,actor_id,action,details) VALUES($1,$2,$3,$4,jsonb_build_object('number',$5::text))`,
        [v.branchId, id, user.id, `${v.family}.created`, number],
      );
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("exceeds") || message.includes("Allocate only"))
      return { error: message };
    if ((error as { code?: string }).code === "23503")
      return {
        error:
          "The linked document must match this branch, organization and currency.",
      };
    return {
      error:
        "The document could not be saved. Check its references and try again.",
    };
  }
  revalidatePath("/", "layout");
  return { success: `${number} saved.` };
}
export async function reversePayment(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const parsed = z
    .object({
      branchId: z.uuid(),
      id: z.uuid(),
      reason: z.string().trim().min(5).max(1000),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return { error: "Enter a reversal reason of at least 5 characters." };
  const v = parsed.data;
  const { user } = await authorizedBranch(v.branchId, [
    "administrator",
    "finance",
  ]);
  try {
    await transaction(async (client) => {
      const p = await client.query(
        "SELECT status FROM sales.payments WHERE branch_id=$1 AND id=$2 FOR UPDATE",
        [v.branchId, v.id],
      );
      if (p.rows[0]?.status !== "posted")
        throw new Error("Only posted payments can be reversed");
      await client.query(
        `SELECT i.id FROM sales.invoices i WHERE i.branch_id=$1 AND i.id IN
      (SELECT invoice_id FROM sales.payment_allocations WHERE branch_id=$1 AND payment_id=$2 AND voided_at IS NULL) ORDER BY i.id FOR UPDATE`,
        [v.branchId, v.id],
      );
      await client.query(
        "UPDATE sales.payment_allocations SET voided_at=now(),voided_by=$1,void_reason=$2 WHERE branch_id=$3 AND payment_id=$4 AND voided_at IS NULL",
        [user.id, v.reason, v.branchId, v.id],
      );
      await client.query(
        "UPDATE sales.payments SET status='reversed',reversed_at=now(),reversal_reason=$1 WHERE branch_id=$2 AND id=$3",
        [v.reason, v.branchId, v.id],
      );
      await client.query(
        "INSERT INTO sales.audit_events(branch_id,document_id,actor_id,action,reason) VALUES($1,$2,$3,'payment.reversed',$4)",
        [v.branchId, v.id, user.id, v.reason],
      );
    });
  } catch {
    return {
      error:
        "Payment could not be reversed. It may have already been reversed.",
    };
  }
  revalidatePath("/", "layout");
  return { success: "Payment reversed and allocations released." };
}
