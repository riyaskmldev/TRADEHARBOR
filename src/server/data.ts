import "server-only";
import { db } from "./db";
export type Party = {
  id: string;
  name: string;
  code: string;
  country: string;
  currency: string;
  email: string;
  phone: string;
  taxNumber: string;
  contact: string;
  address: string;
  remarks: string;
  isActive: boolean;
};
export async function parties(
  branchId: string,
  role: "client" | "vendor",
  search = "",
): Promise<Party[]> {
  const { rows } = await db().query<Party>(
    `SELECT p.id,p.legal_name AS name,bp.party_code AS code,
    coalesce(p.country_code,'') AS country,coalesce(bp.default_currency,'SAR') AS currency,
    coalesce(bp.email,'') AS email,coalesce(bp.phone,'') AS phone,coalesce(bp.tax_registration_number,'') AS "taxNumber",
    coalesce(bp.remarks,'') AS remarks,bp.is_active AS "isActive",
    coalesce((SELECT name FROM sales.party_contacts c WHERE c.branch_id=bp.branch_id AND c.party_id=p.id ORDER BY id LIMIT 1),'') AS contact,
    coalesce((SELECT address_lines FROM sales.party_addresses a WHERE a.branch_id=bp.branch_id AND a.party_id=p.id ORDER BY id LIMIT 1),'') AS address
    FROM sales.branch_parties bp JOIN sales.parties p ON p.id=bp.party_id
    JOIN sales.branch_party_roles r ON r.branch_id=bp.branch_id AND r.party_id=p.id
    WHERE bp.branch_id=$1 AND r.party_role=$2 AND (p.legal_name ILIKE $3 OR bp.party_code ILIKE $3 OR bp.email ILIKE $3)
    ORDER BY bp.is_active DESC,p.legal_name LIMIT 200`,
    [branchId, role, `%${search.slice(0, 100)}%`],
  );
  return rows;
}
export type DocumentRow = {
  id: string;
  number: string;
  externalNumber: string | null;
  date: string;
  party: string;
  role: string;
  status: string;
  amount: string | null;
  currency: string | null;
  family: string;
};
export async function documents(
  branchId: string,
  family?: string,
): Promise<DocumentRow[]> {
  const { rows } = await db().query<DocumentRow>(
    `SELECT d.id,d.internal_number AS number,d.external_number AS "externalNumber",
    to_char(d.document_date,'YYYY-MM-DD') AS date,p.legal_name AS party,d.party_role AS role,d.family,
    coalesce(r.status,q.status,i.status,pm.status,'recorded') AS status,
    coalesce(q.quoted_amount,i.invoice_amount,pm.payment_amount,o.order_amount)::text AS amount,
    coalesce(q.currency_code,i.currency_code,pm.currency_code,o.currency_code) AS currency
    FROM sales.documents d JOIN sales.parties p ON p.id=d.party_id
    LEFT JOIN sales.rfqs r ON r.id=d.id LEFT JOIN sales.quotations q ON q.id=d.id
    LEFT JOIN sales.invoices i ON i.id=d.id LEFT JOIN sales.payments pm ON pm.id=d.id
    LEFT JOIN sales.order_references o ON o.id=d.id
    WHERE d.branch_id=$1 AND ($2::text IS NULL OR d.family=$2)
    ORDER BY d.document_date DESC,d.created_at DESC,d.id DESC LIMIT 100`,
    [branchId, family ?? null],
  );
  return rows;
}
export async function dashboard(branchId: string) {
  const [counts, balances, recent] = await Promise.all([
    db().query(
      `SELECT (SELECT count(*) FROM sales.rfqs WHERE branch_id=$1 AND status NOT IN ('closed','cancelled')) AS rfqs,
      (SELECT count(*) FROM sales.quotations WHERE branch_id=$1 AND status IN ('draft','issued','received')) AS quotes,
      (SELECT count(*) FROM sales.branch_party_roles r JOIN sales.branch_parties bp USING(branch_id,party_id)
        WHERE r.branch_id=$1 AND r.party_role='client' AND bp.is_active) AS clients,
      (SELECT count(*) FROM sales.branch_party_roles r JOIN sales.branch_parties bp USING(branch_id,party_id)
        WHERE r.branch_id=$1 AND r.party_role='vendor' AND bp.is_active) AS vendors`,
      [branchId],
    ),
    db().query(
      `SELECT currency_code AS currency,party_role AS role,sum(outstanding_amount)::text AS outstanding
      FROM sales.invoice_balances WHERE branch_id=$1 AND outstanding_amount>0 GROUP BY currency_code,party_role`,
      [branchId],
    ),
    documents(branchId),
  ]);
  return {
    counts: counts.rows[0] as {
      rfqs: string;
      quotes: string;
      clients: string;
      vendors: string;
    },
    balances: balances.rows as {
      currency: string;
      role: string;
      outstanding: string;
    }[],
    recent: recent.slice(0, 6),
  };
}
