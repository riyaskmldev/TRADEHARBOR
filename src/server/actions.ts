"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  authenticate,
  authorizedBranch,
  hashToken,
  sessionCookie,
} from "./auth";
import { db, transaction } from "./db";
import { supportsCurrency } from "./currencies";
import { partySchema, rfqSchema, type ActionState } from "@/lib/validation";

export async function signIn(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  let valid = false;
  try {
    valid = await authenticate(email, password);
  } catch {
    return {
      error:
        "Unable to connect to your workspace. Check that the database is running.",
    };
  }
  if (!valid)
    return {
      error: "Sign-in failed. Check your details or try again in 15 minutes.",
    };
  redirect("/");
}
export async function signOut() {
  const jar = await cookies();
  const token = jar.get(sessionCookie)?.value;
  try {
    if (token)
      await db().query("DELETE FROM sales.user_sessions WHERE token_hash=$1", [
        hashToken(token),
      ]);
  } catch {
    console.warn(
      "Session revocation unavailable; removing local session cookie.",
    );
  }
  jar.delete(sessionCookie);
  redirect("/login");
}
function validationError(error: z.ZodError): ActionState {
  return {
    error: "Please check the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>,
  };
}
function writeError(error: unknown): ActionState {
  if ((error as { code?: string }).code === "23505")
    return {
      error: "This reference code is already in use in the selected branch.",
    };
  if (error instanceof Error && error.message === "Shared identity")
    return {
      error:
        "This organization is shared across branches. Its name and country require an administrator master-data change.",
    };
  console.error("TradeHarbor mutation failed", {
    code: (error as { code?: string }).code,
  });
  return { error: "The record could not be saved. Refresh and try again." };
}
export async function saveParty(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const parsed = partySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return validationError(parsed.error);
  const v = parsed.data;
  if (!(await supportsCurrency(v.currency)))
    return {
      error: "Select a supported currency.",
      fieldErrors: { currency: ["Currency is not in the catalog."] },
    };
  const { user } = await authorizedBranch(v.branchId, [
    "administrator",
    "sales",
    "procurement",
  ]);
  try {
    await transaction(async (client) => {
      let id = v.id;
      if (id) {
        const current = await client.query(
          `SELECT p.legal_name,p.country_code FROM sales.branch_parties bp
          JOIN sales.parties p ON p.id=bp.party_id JOIN sales.branch_party_roles r USING(branch_id,party_id)
          WHERE bp.branch_id=$1 AND bp.party_id=$2 AND r.party_role=$3 FOR UPDATE OF bp,p`,
          [v.branchId, id, v.role],
        );
        if (!current.rowCount) throw new Error("Record unavailable");
        const shared = await client.query(
          "SELECT count(*)::int AS count FROM sales.branch_parties WHERE party_id=$1",
          [id],
        );
        if (
          shared.rows[0].count > 1 &&
          (current.rows[0].legal_name !== v.name ||
            current.rows[0].country_code !== v.country)
        )
          throw new Error("Shared identity");
        await client.query(
          "UPDATE sales.parties SET legal_name=$1,country_code=$2 WHERE id=$3",
          [v.name, v.country, id],
        );
        await client.query(
          `UPDATE sales.branch_parties SET party_code=$1,default_currency=$2,email=$3,phone=$4,tax_registration_number=$5,remarks=$6
          WHERE branch_id=$7 AND party_id=$8`,
          [
            v.code,
            v.currency,
            v.email || null,
            v.phone || null,
            v.taxNumber || null,
            v.remarks || null,
            v.branchId,
            id,
          ],
        );
      } else {
        const inserted = await client.query(
          "INSERT INTO sales.parties(legal_name,country_code) VALUES($1,$2) RETURNING id",
          [v.name, v.country],
        );
        id = inserted.rows[0].id;
        await client.query(
          `INSERT INTO sales.branch_parties(branch_id,party_id,party_code,default_currency,email,phone,tax_registration_number,remarks)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            v.branchId,
            id,
            v.code,
            v.currency,
            v.email || null,
            v.phone || null,
            v.taxNumber || null,
            v.remarks || null,
          ],
        );
        await client.query(
          "INSERT INTO sales.branch_party_roles(branch_id,party_id,party_role) VALUES($1,$2,$3)",
          [v.branchId, id, v.role],
        );
      }
      const contacts = await client.query(
        "SELECT id FROM sales.party_contacts WHERE branch_id=$1 AND party_id=$2 ORDER BY id LIMIT 1",
        [v.branchId, id],
      );
      if (contacts.rowCount)
        await client.query(
          "UPDATE sales.party_contacts SET name=$1 WHERE branch_id=$2 AND id=$3",
          [v.contact, v.branchId, contacts.rows[0].id],
        );
      else if (v.contact)
        await client.query(
          "INSERT INTO sales.party_contacts(branch_id,party_id,name) VALUES($1,$2,$3)",
          [v.branchId, id, v.contact],
        );
      const addresses = await client.query(
        "SELECT id FROM sales.party_addresses WHERE branch_id=$1 AND party_id=$2 ORDER BY id LIMIT 1",
        [v.branchId, id],
      );
      if (addresses.rowCount)
        await client.query(
          "UPDATE sales.party_addresses SET address_lines=$1,country_code=$2 WHERE branch_id=$3 AND id=$4",
          [v.address, v.country, v.branchId, addresses.rows[0].id],
        );
      else if (v.address)
        await client.query(
          "INSERT INTO sales.party_addresses(branch_id,party_id,label,address_lines,country_code) VALUES($1,$2,'Primary',$3,$4)",
          [v.branchId, id, v.address, v.country],
        );
      await client.query(
        `INSERT INTO sales.audit_events(branch_id,actor_id,action,details)
        VALUES($1,$2,$3,jsonb_build_object('party_id',$4::text,'role',$5::text))`,
        [
          v.branchId,
          user.id,
          v.id ? "party.updated" : "party.created",
          id,
          v.role,
        ],
      );
    });
  } catch (error) {
    return writeError(error);
  }
  revalidatePath("/clients");
  revalidatePath("/vendors");
  revalidatePath("/");
  return {
    success: `${v.role === "client" ? "Client" : "Vendor"} saved successfully.`,
  };
}
export async function toggleParty(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const parsed = z
    .object({
      branchId: z.uuid(),
      id: z.uuid(),
      active: z.enum(["true", "false"]),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Invalid record." };
  const { branchId, id, active } = parsed.data;
  const { user } = await authorizedBranch(branchId, [
    "administrator",
    "sales",
    "procurement",
  ]);
  try {
    await transaction(async (client) => {
      const result = await client.query(
        "UPDATE sales.branch_parties SET is_active=$1 WHERE branch_id=$2 AND party_id=$3 RETURNING party_id",
        [active === "true", branchId, id],
      );
      if (!result.rowCount) throw new Error("Record unavailable");
      await client.query(
        `INSERT INTO sales.audit_events(branch_id,actor_id,action,details)
      VALUES($1,$2,$3,jsonb_build_object('party_id',$4::text))`,
        [
          branchId,
          user.id,
          active === "true" ? "party.activated" : "party.deactivated",
          id,
        ],
      );
    });
  } catch (error) {
    return writeError(error);
  }
  revalidatePath("/clients");
  revalidatePath("/vendors");
  revalidatePath("/");
  return { success: "Status updated." };
}
export async function createRfq(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  let rawItems: unknown;
  try {
    rawItems = JSON.parse(String(form.get("items") ?? "[]"));
  } catch {
    return { error: "Invalid item data." };
  }
  const parsed = rfqSchema.safeParse({
    ...Object.fromEntries(form),
    items: rawItems,
  });
  if (!parsed.success) return validationError(parsed.error);
  const v = parsed.data;
  const { user, branch } = await authorizedBranch(v.branchId, [
    "administrator",
    "sales",
    "procurement",
  ]);
  let number = "";
  try {
    await transaction(async (client) => {
      const validParty = await client.query(
        `SELECT p.legal_name,bp.tax_registration_number FROM sales.branch_parties bp
      JOIN sales.parties p ON p.id=bp.party_id JOIN sales.branch_party_roles r USING(branch_id,party_id)
      WHERE bp.branch_id=$1 AND bp.party_id=$2 AND r.party_role=$3 AND bp.is_active AND p.is_active FOR SHARE OF bp,p`,
        [v.branchId, v.partyId, v.role],
      );
      if (!validParty.rowCount) throw new Error("Party unavailable");
      const year = Number(v.documentDate.slice(0, 4));
      const counter = await client.query(
        `INSERT INTO sales.document_counters(branch_id,family,year,last_value) VALUES($1,'rfq',$2,1)
      ON CONFLICT(branch_id,family,year) DO UPDATE SET last_value=sales.document_counters.last_value+1 RETURNING last_value`,
        [v.branchId, year],
      );
      number = `${branch.code}-RFQ-${year}-${String(counter.rows[0].last_value).padStart(5, "0")}`;
      const doc = await client.query(
        `INSERT INTO sales.documents(branch_id,family,party_id,party_role,internal_number,external_number,document_date,remarks,party_snapshot,created_by,updated_by)
      VALUES($1,'rfq',$2,$3,$4,$5,$6,$7,$8,$9,$9) RETURNING id`,
        [
          v.branchId,
          v.partyId,
          v.role,
          number,
          v.externalNumber || null,
          v.documentDate,
          v.remarks || null,
          JSON.stringify(validParty.rows[0]),
          user.id,
        ],
      );
      const id = doc.rows[0].id;
      await client.query(
        `INSERT INTO sales.rfqs(id,branch_id,party_id,party_role,closing_date,dc_reference,incoterm_code)
      VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [
          id,
          v.branchId,
          v.partyId,
          v.role,
          v.closingDate || null,
          v.reference || null,
          v.incoterm,
        ],
      );
      for (const [index, item] of v.items.entries())
        await client.query(
          `INSERT INTO sales.rfq_items(branch_id,rfq_id,party_role,line_number,description,uom_code,quantity)
      VALUES($1,$2,$3,$4,$5,$6,$7)`,
          [
            v.branchId,
            id,
            v.role,
            index + 1,
            item.description,
            item.uom,
            item.quantity,
          ],
        );
      await client.query(
        "INSERT INTO sales.audit_events(branch_id,document_id,actor_id,action) VALUES($1,$2,$3,'rfq.created')",
        [v.branchId, id, user.id],
      );
    });
  } catch (error) {
    return writeError(error);
  }
  revalidatePath("/rfqs");
  revalidatePath("/");
  return { success: `${number} created as a draft.` };
}
