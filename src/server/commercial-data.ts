import "server-only";
import { db } from "./db";
export type ReferenceOption = {
  id: string;
  number: string;
  family: string;
  partyId: string;
  role: string;
  currency: string | null;
  balance: string | null;
};
export async function commercialReferences(
  branchId: string,
): Promise<ReferenceOption[]> {
  const { rows } = await db().query<ReferenceOption>(
    `SELECT d.id,d.internal_number AS number,d.family,d.party_id AS "partyId",d.party_role AS role,
    coalesce(q.currency_code,o.currency_code,i.currency_code) AS currency,b.outstanding_amount::text AS balance
    FROM sales.documents d LEFT JOIN sales.rfqs r ON r.id=d.id LEFT JOIN sales.quotations q ON q.id=d.id
    LEFT JOIN sales.order_references o ON o.id=d.id LEFT JOIN sales.invoices i ON i.id=d.id
    LEFT JOIN sales.invoice_balances b ON b.invoice_id=i.id
    WHERE d.branch_id=$1 AND ((d.family='rfq' AND r.status NOT IN ('closed','cancelled'))
      OR (d.family='quote' AND q.status NOT IN ('cancelled','rejected','expired')) OR d.family='order_reference'
      OR (d.family='invoice' AND i.status='posted' AND b.outstanding_amount>0))
    ORDER BY d.document_date DESC,d.created_at DESC LIMIT 1000`,
    [branchId],
  );
  return rows;
}
