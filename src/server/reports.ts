import "server-only";
import { transaction } from "./db";
import type { Branch } from "./auth";
export type ReportSnapshot = {
  branchName: string;
  currency: string;
  asOf: string;
  months: number;
  trend: { month: string; invoiced: string; received: string; paid: string }[];
  aging: { bucket: string; amount: string; invoices: number }[];
  pipeline: { name: string; count: number }[];
  totals: {
    receivable: string;
    payable: string;
    overdue: string;
    unallocated: string;
  };
};
export async function reportingSnapshot(
  branch: Branch,
  currency: string,
  months = 6,
): Promise<ReportSnapshot> {
  const asOf = new Intl.DateTimeFormat("sv-SE", {
    timeZone: branch.reporting_timezone,
  }).format(new Date());
  return transaction(async (client) => {
    await client.query(
      "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
    );
    const params = [branch.id, currency, asOf, months];
    const trend = await client.query(
      `WITH periods AS (
      SELECT generate_series(date_trunc('month',$3::date)-(($4::int-1)*interval '1 month'),date_trunc('month',$3::date),interval '1 month') AS month
    ), inv AS (
      SELECT date_trunc('month',d.document_date) AS month,sum(i.invoice_amount) AS amount
      FROM sales.invoices i JOIN sales.documents d ON d.id=i.id
      WHERE i.branch_id=$1 AND i.currency_code=$2 AND i.party_role='client' AND i.status='posted' AND d.document_date<=$3::date GROUP BY 1
    ), cash AS (
      SELECT date_trunc('month',d.document_date) AS month,
      sum(p.payment_amount) FILTER(WHERE p.party_role='client') AS received,
      sum(p.payment_amount) FILTER(WHERE p.party_role='vendor') AS paid
      FROM sales.payments p JOIN sales.documents d ON d.id=p.id
      WHERE p.branch_id=$1 AND p.currency_code=$2 AND p.status='posted' AND d.document_date<=$3::date GROUP BY 1
    ) SELECT to_char(periods.month,'YYYY-MM') AS month,coalesce(inv.amount,0)::text AS invoiced,
      coalesce(cash.received,0)::text AS received,coalesce(cash.paid,0)::text AS paid
      FROM periods LEFT JOIN inv USING(month) LEFT JOIN cash USING(month) ORDER BY periods.month`,
      params,
    );
    const aging = await client.query(
      `WITH buckets AS (
      SELECT CASE WHEN due_date>=$3::date THEN 'Current' WHEN $3::date-due_date<=30 THEN '1–30 days'
        WHEN $3::date-due_date<=60 THEN '31–60 days' WHEN $3::date-due_date<=90 THEN '61–90 days' ELSE '90+ days' END AS bucket,
        outstanding_amount FROM sales.invoice_balances WHERE branch_id=$1 AND currency_code=$2 AND party_role='client' AND outstanding_amount>0
    ) SELECT bucket,sum(outstanding_amount)::text AS amount,count(*)::int AS invoices FROM buckets GROUP BY bucket`,
      params.slice(0, 3),
    );
    const pipeline = await client.query(
      `SELECT 'Client RFQs' AS name,count(*)::int AS count FROM sales.rfqs WHERE branch_id=$1 AND party_role='client' AND status NOT IN ('closed','cancelled')
      UNION ALL SELECT 'Vendor RFQs',count(*)::int FROM sales.rfqs WHERE branch_id=$1 AND party_role='vendor' AND status NOT IN ('closed','cancelled')
      UNION ALL SELECT 'Active quotes',count(*)::int FROM sales.quotations WHERE branch_id=$1 AND status IN ('draft','issued','received')
      UNION ALL SELECT 'Accepted quotes',count(*)::int FROM sales.quotations WHERE branch_id=$1 AND status='accepted'`,
      [branch.id],
    );
    const totals = await client.query(
      `SELECT
      coalesce((SELECT sum(outstanding_amount) FROM sales.invoice_balances WHERE branch_id=$1 AND currency_code=$2 AND party_role='client'),0)::text AS receivable,
      coalesce((SELECT sum(outstanding_amount) FROM sales.invoice_balances WHERE branch_id=$1 AND currency_code=$2 AND party_role='vendor'),0)::text AS payable,
      coalesce((SELECT sum(outstanding_amount) FROM sales.invoice_balances WHERE branch_id=$1 AND currency_code=$2 AND party_role='client' AND due_date<$3::date),0)::text AS overdue,
      coalesce((SELECT sum(unallocated_amount) FROM sales.payment_balances WHERE branch_id=$1 AND currency_code=$2 AND party_role='client'),0)::text AS unallocated`,
      params.slice(0, 3),
    );
    const order = [
      "Current",
      "1–30 days",
      "31–60 days",
      "61–90 days",
      "90+ days",
    ];
    return {
      branchName: branch.name,
      currency,
      asOf,
      months,
      trend: trend.rows,
      aging: order.map(
        (bucket) =>
          aging.rows.find((r) => r.bucket === bucket) ?? {
            bucket,
            amount: "0",
            invoices: 0,
          },
      ),
      pipeline: pipeline.rows,
      totals: totals.rows[0],
    };
  });
}
