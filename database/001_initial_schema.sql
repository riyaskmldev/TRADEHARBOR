-- JPC Sales Pro: PostgreSQL design baseline, not a production deployment.
-- Run on an empty database using a migration identity. No database is created here.
-- See database/DESIGN.txt for assumptions, service-layer invariants and access rules.
BEGIN;
CREATE SCHEMA sales;
SET LOCAL search_path = sales, public;

CREATE TABLE currencies (
  code varchar(3) PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$'),
  name text NOT NULL,
  decimal_places smallint NOT NULL CHECK (decimal_places BETWEEN 0 AND 4)
);
CREATE TABLE incoterms (
  code varchar(3) PRIMARY KEY,
  name text NOT NULL
);
CREATE TABLE units_of_measure (
  code text PRIMARY KEY,
  name text NOT NULL
);
CREATE TABLE branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (btrim(code) <> ''),
  name text NOT NULL,
  country_code varchar(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  reporting_timezone text NOT NULL,
  base_currency varchar(3) NOT NULL REFERENCES currencies(code),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Authentication is delegated to an identity provider/auth library selected later.
CREATE TABLE app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_subject text NOT NULL UNIQUE,
  email text NOT NULL,
  display_name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX app_users_email_ci ON app_users (lower(email));
CREATE TABLE roles (
  code text PRIMARY KEY,
  name text NOT NULL
);
CREATE TABLE branch_memberships (
  branch_id uuid NOT NULL REFERENCES branches(id),
  user_id uuid NOT NULL REFERENCES app_users(id),
  is_active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (branch_id, user_id)
);
CREATE TABLE branch_user_roles (
  branch_id uuid NOT NULL,
  user_id uuid NOT NULL,
  role_code text NOT NULL REFERENCES roles(code),
  PRIMARY KEY (branch_id, user_id, role_code),
  FOREIGN KEY (branch_id,user_id) REFERENCES branch_memberships(branch_id,user_id)
);
-- People can be selectable buyers/sales staff without owning a login.
CREATE TABLE staff_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES branches(id),
  user_id uuid,
  display_name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (branch_id,id),
  UNIQUE (branch_id,user_id),
  FOREIGN KEY (branch_id,user_id) REFERENCES branch_memberships(branch_id,user_id)
);

-- Global party identity; operational details are branch-scoped.
CREATE TABLE parties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name text NOT NULL CHECK (btrim(legal_name) <> ''),
  country_code varchar(2) CHECK (country_code ~ '^[A-Z]{2}$'),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE branch_parties (
  branch_id uuid NOT NULL REFERENCES branches(id),
  party_id uuid NOT NULL REFERENCES parties(id),
  party_code text NOT NULL,
  tax_registration_number text,
  default_currency varchar(3) REFERENCES currencies(code),
  phone text,
  mobile text,
  email text,
  remarks text,
  is_active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (branch_id,party_id),
  UNIQUE (branch_id,party_code)
);
CREATE TABLE branch_party_roles (
  branch_id uuid NOT NULL,
  party_id uuid NOT NULL,
  party_role text NOT NULL CHECK (party_role IN ('client','vendor')),
  PRIMARY KEY (branch_id,party_id,party_role),
  FOREIGN KEY (branch_id,party_id) REFERENCES branch_parties(branch_id,party_id)
);
CREATE TABLE party_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  party_id uuid NOT NULL,
  name text NOT NULL,
  email text,
  phone text,
  mobile text,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (branch_id,party_id,id),
  FOREIGN KEY (branch_id,party_id) REFERENCES branch_parties(branch_id,party_id)
);
CREATE TABLE party_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  party_id uuid NOT NULL,
  label text NOT NULL,
  address_lines text NOT NULL,
  city text,
  postal_code text,
  country_code varchar(2) CHECK (country_code ~ '^[A-Z]{2}$'),
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (branch_id,party_id,id),
  FOREIGN KEY (branch_id,party_id) REFERENCES branch_parties(branch_id,party_id)
);
CREATE TABLE projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  party_id uuid NOT NULL,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (branch_id,party_id,id),
  FOREIGN KEY (branch_id,party_id) REFERENCES branch_parties(branch_id,party_id)
);

-- Shared identity allows real foreign keys for comments/files/revisions/audit.
-- Exactly one matching subtype is created in the same transaction;
-- 002_financial_guards.sql enforces subtype existence at transaction end.
CREATE TABLE documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES branches(id),
  family text NOT NULL CHECK (family IN ('rfq','quote','order_reference','invoice','payment')),
  party_id uuid NOT NULL,
  party_role text NOT NULL CHECK (party_role IN ('client','vendor')),
  internal_number text NOT NULL CHECK (btrim(internal_number) <> ''),
  external_number text,
  document_date date NOT NULL,
  remarks text,
  party_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(party_snapshot)='object'),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by uuid NOT NULL,
  updated_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (branch_id,id),
  UNIQUE (branch_id,id,family),
  UNIQUE (branch_id,id,party_id,party_role),
  UNIQUE (branch_id,family,internal_number),
  FOREIGN KEY (branch_id,party_id,party_role)
    REFERENCES branch_party_roles(branch_id,party_id,party_role),
  FOREIGN KEY (branch_id,created_by) REFERENCES branch_memberships(branch_id,user_id),
  FOREIGN KEY (branch_id,updated_by) REFERENCES branch_memberships(branch_id,user_id)
);
CREATE TABLE rfqs (
  id uuid PRIMARY KEY,
  branch_id uuid NOT NULL,
  family text NOT NULL DEFAULT 'rfq' CHECK (family='rfq'),
  party_id uuid NOT NULL,
  party_role text NOT NULL CHECK (party_role IN ('client','vendor')),
  contact_id uuid,
  project_id uuid,
  closing_date date,
  dc_reference text,
  incoterm_code varchar(3) REFERENCES incoterms(code),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','open','issued','responded','closed','cancelled')),
  UNIQUE (branch_id,id),
  UNIQUE (branch_id,id,party_id,party_role),
  UNIQUE (branch_id,id,party_role),
  FOREIGN KEY (branch_id,id,family) REFERENCES documents(branch_id,id,family),
  FOREIGN KEY (branch_id,id,party_id,party_role) REFERENCES documents(branch_id,id,party_id,party_role),
  FOREIGN KEY (branch_id,party_id,contact_id) REFERENCES party_contacts(branch_id,party_id,id),
  FOREIGN KEY (branch_id,party_id,project_id) REFERENCES projects(branch_id,party_id,id)
);
CREATE TABLE rfq_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  rfq_id uuid NOT NULL,
  party_role text NOT NULL CHECK (party_role IN ('client','vendor')),
  line_number integer NOT NULL CHECK (line_number>0),
  item_reference text,
  description text NOT NULL,
  uom_code text NOT NULL REFERENCES units_of_measure(code),
  quantity numeric(20,6) NOT NULL CHECK (quantity>0),
  remarks text,
  UNIQUE (branch_id,id),
  UNIQUE (branch_id,id,party_role),
  UNIQUE (branch_id,rfq_id,id),
  UNIQUE (branch_id,rfq_id,line_number),
  FOREIGN KEY (branch_id,rfq_id,party_role) REFERENCES rfqs(branch_id,id,party_role)
);
CREATE TABLE rfq_sourcing_links (
  branch_id uuid NOT NULL,
  client_item_id uuid NOT NULL,
  client_role text NOT NULL DEFAULT 'client' CHECK (client_role='client'),
  vendor_item_id uuid NOT NULL,
  vendor_role text NOT NULL DEFAULT 'vendor' CHECK (vendor_role='vendor'),
  PRIMARY KEY (branch_id,client_item_id,vendor_item_id),
  FOREIGN KEY (branch_id,client_item_id,client_role) REFERENCES rfq_items(branch_id,id,party_role),
  FOREIGN KEY (branch_id,vendor_item_id,vendor_role) REFERENCES rfq_items(branch_id,id,party_role)
);
CREATE TABLE rfq_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  rfq_id uuid NOT NULL,
  rfq_item_id uuid,
  buyer_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned','in_progress','completed','cancelled')),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  FOREIGN KEY (branch_id,rfq_id) REFERENCES rfqs(branch_id,id),
  FOREIGN KEY (branch_id,rfq_id,rfq_item_id) REFERENCES rfq_items(branch_id,rfq_id,id),
  FOREIGN KEY (branch_id,buyer_id) REFERENCES staff_members(branch_id,id),
  CHECK (completed_at IS NULL OR completed_at>=assigned_at)
);
CREATE UNIQUE INDEX one_active_header_assignment ON rfq_assignments(branch_id,rfq_id,buyer_id)
  WHERE rfq_item_id IS NULL AND status IN ('assigned','in_progress');
CREATE UNIQUE INDEX one_active_item_assignment ON rfq_assignments(branch_id,rfq_item_id,buyer_id)
  WHERE rfq_item_id IS NOT NULL AND status IN ('assigned','in_progress');

CREATE TABLE quotations (
  id uuid PRIMARY KEY,
  branch_id uuid NOT NULL,
  family text NOT NULL DEFAULT 'quote' CHECK (family='quote'),
  party_id uuid NOT NULL,
  party_role text NOT NULL CHECK (party_role IN ('client','vendor')),
  rfq_id uuid NOT NULL,
  contact_id uuid,
  buyer_id uuid,
  salesman_id uuid,
  currency_code varchar(3) NOT NULL REFERENCES currencies(code),
  quoted_amount numeric(20,4) NOT NULL CHECK (quoted_amount>=0),
  total_requested_items integer CHECK (total_requested_items>=0),
  quoted_item_count integer CHECK (quoted_item_count>=0),
  lead_time_text text,
  credit_terms_text text,
  de_reference text,
  incoterm_code varchar(3) REFERENCES incoterms(code),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','received','accepted','rejected','expired','cancelled')),
  UNIQUE (branch_id,id),
  UNIQUE (branch_id,id,rfq_id),
  UNIQUE (branch_id,id,party_role),
  UNIQUE (branch_id,id,party_id,party_role),
  FOREIGN KEY (branch_id,id,family) REFERENCES documents(branch_id,id,family),
  FOREIGN KEY (branch_id,id,party_id,party_role) REFERENCES documents(branch_id,id,party_id,party_role),
  FOREIGN KEY (branch_id,rfq_id,party_id,party_role) REFERENCES rfqs(branch_id,id,party_id,party_role),
  FOREIGN KEY (branch_id,party_id,contact_id) REFERENCES party_contacts(branch_id,party_id,id),
  FOREIGN KEY (branch_id,buyer_id) REFERENCES staff_members(branch_id,id),
  FOREIGN KEY (branch_id,salesman_id) REFERENCES staff_members(branch_id,id),
  CHECK (quoted_item_count IS NULL OR total_requested_items IS NULL OR quoted_item_count<=total_requested_items)
);
-- Mapping rows, not a speculative tax/pricing engine.
CREATE TABLE quotation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  quotation_id uuid NOT NULL,
  rfq_id uuid NOT NULL,
  rfq_item_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number>0),
  UNIQUE (branch_id,id),
  UNIQUE (branch_id,quotation_id,id),
  UNIQUE (branch_id,quotation_id,line_number),
  UNIQUE (branch_id,quotation_id,rfq_item_id),
  FOREIGN KEY (branch_id,quotation_id,rfq_id) REFERENCES quotations(branch_id,id,rfq_id),
  FOREIGN KEY (branch_id,rfq_id,rfq_item_id) REFERENCES rfq_items(branch_id,rfq_id,id)
);
CREATE TABLE quotation_sourcing (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  client_quote_id uuid NOT NULL,
  client_role text NOT NULL DEFAULT 'client' CHECK (client_role='client'),
  client_quote_item_id uuid NOT NULL,
  vendor_id uuid NOT NULL,
  vendor_role text NOT NULL DEFAULT 'vendor' CHECK (vendor_role='vendor'),
  vendor_quote_id uuid,
  buyer_id uuid NOT NULL,
  FOREIGN KEY (branch_id,client_quote_id,client_role) REFERENCES quotations(branch_id,id,party_role),
  FOREIGN KEY (branch_id,client_quote_id,client_quote_item_id) REFERENCES quotation_items(branch_id,quotation_id,id),
  FOREIGN KEY (branch_id,vendor_id,vendor_role) REFERENCES branch_party_roles(branch_id,party_id,party_role),
  FOREIGN KEY (branch_id,vendor_quote_id,vendor_id,vendor_role) REFERENCES quotations(branch_id,id,party_id,party_role),
  FOREIGN KEY (branch_id,buyer_id) REFERENCES staff_members(branch_id,id)
);

-- External PO register only; no approval, shipment, inventory or fulfilment model.
CREATE TABLE order_references (
  id uuid PRIMARY KEY,
  branch_id uuid NOT NULL,
  family text NOT NULL DEFAULT 'order_reference' CHECK (family='order_reference'),
  party_id uuid NOT NULL,
  party_role text NOT NULL CHECK (party_role IN ('client','vendor')),
  quotation_id uuid,
  currency_code varchar(3) NOT NULL REFERENCES currencies(code),
  order_amount numeric(20,4) NOT NULL CHECK (order_amount>=0),
  UNIQUE (branch_id,id),
  UNIQUE (branch_id,id,party_role),
  UNIQUE (branch_id,id,party_id,party_role,currency_code),
  FOREIGN KEY (branch_id,id,family) REFERENCES documents(branch_id,id,family),
  FOREIGN KEY (branch_id,id,party_id,party_role) REFERENCES documents(branch_id,id,party_id,party_role),
  FOREIGN KEY (branch_id,quotation_id,party_id,party_role) REFERENCES quotations(branch_id,id,party_id,party_role)
);
CREATE TABLE order_sourcing_links (
  branch_id uuid NOT NULL,
  client_order_id uuid NOT NULL,
  client_role text NOT NULL DEFAULT 'client' CHECK (client_role='client'),
  vendor_order_id uuid NOT NULL,
  vendor_role text NOT NULL DEFAULT 'vendor' CHECK (vendor_role='vendor'),
  PRIMARY KEY (branch_id,client_order_id,vendor_order_id),
  FOREIGN KEY (branch_id,client_order_id,client_role) REFERENCES order_references(branch_id,id,party_role),
  FOREIGN KEY (branch_id,vendor_order_id,vendor_role) REFERENCES order_references(branch_id,id,party_role)
);
CREATE TABLE invoices (
  id uuid PRIMARY KEY,
  branch_id uuid NOT NULL,
  family text NOT NULL DEFAULT 'invoice' CHECK (family='invoice'),
  party_id uuid NOT NULL,
  party_role text NOT NULL CHECK (party_role IN ('client','vendor')),
  invoice_type text NOT NULL CHECK (invoice_type IN ('proforma','commercial','tax')),
  order_reference_id uuid,
  currency_code varchar(3) NOT NULL REFERENCES currencies(code),
  invoice_amount numeric(20,4) NOT NULL CHECK (invoice_amount>0),
  due_date date,
  contact_id uuid,
  buyer_id uuid,
  salesman_id uuid,
  bill_to_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(bill_to_snapshot)='object'),
  deliver_to_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(deliver_to_snapshot)='object'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','posted','cancelled')),
  UNIQUE (branch_id,id),
  UNIQUE (branch_id,id,party_id,party_role,currency_code),
  FOREIGN KEY (branch_id,id,family) REFERENCES documents(branch_id,id,family),
  FOREIGN KEY (branch_id,id,party_id,party_role) REFERENCES documents(branch_id,id,party_id,party_role),
  FOREIGN KEY (branch_id,order_reference_id,party_id,party_role,currency_code)
    REFERENCES order_references(branch_id,id,party_id,party_role,currency_code),
  FOREIGN KEY (branch_id,party_id,contact_id) REFERENCES party_contacts(branch_id,party_id,id),
  FOREIGN KEY (branch_id,buyer_id) REFERENCES staff_members(branch_id,id),
  FOREIGN KEY (branch_id,salesman_id) REFERENCES staff_members(branch_id,id),
  CHECK (status<>'posted' OR (invoice_type<>'proforma' AND due_date IS NOT NULL))
);
-- Non-posting references between document types, not additional obligations.
CREATE TABLE invoice_related_documents (
  branch_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  related_invoice_id uuid NOT NULL,
  relationship text NOT NULL CHECK (relationship IN ('replaces','based_on')),
  PRIMARY KEY (branch_id,invoice_id,related_invoice_id),
  FOREIGN KEY (branch_id,invoice_id) REFERENCES invoices(branch_id,id),
  FOREIGN KEY (branch_id,related_invoice_id) REFERENCES invoices(branch_id,id),
  CHECK (invoice_id<>related_invoice_id)
);
CREATE TABLE payments (
  id uuid PRIMARY KEY,
  branch_id uuid NOT NULL,
  family text NOT NULL DEFAULT 'payment' CHECK (family='payment'),
  party_id uuid NOT NULL,
  party_role text NOT NULL CHECK (party_role IN ('client','vendor')),
  currency_code varchar(3) NOT NULL REFERENCES currencies(code),
  payment_amount numeric(20,4) NOT NULL CHECK (payment_amount>0),
  order_reference_id uuid,
  stage text NOT NULL DEFAULT 'other' CHECK (stage IN ('advance','second','final','other')),
  receipt_number text,
  method text,
  bank_reference text,
  idempotency_key uuid NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','posted','reversed')),
  reversal_reason text,
  reversed_at timestamptz,
  UNIQUE (branch_id,id),
  UNIQUE (branch_id,idempotency_key),
  UNIQUE (branch_id,id,party_id,party_role,currency_code),
  FOREIGN KEY (branch_id,id,family) REFERENCES documents(branch_id,id,family),
  FOREIGN KEY (branch_id,id,party_id,party_role) REFERENCES documents(branch_id,id,party_id,party_role),
  FOREIGN KEY (branch_id,order_reference_id,party_id,party_role,currency_code)
    REFERENCES order_references(branch_id,id,party_id,party_role,currency_code),
  CHECK ((status='reversed' AND reversed_at IS NOT NULL AND reversal_reason IS NOT NULL AND length(btrim(reversal_reason))>0)
    OR (status<>'reversed' AND reversed_at IS NULL AND reversal_reason IS NULL))
);
CREATE TABLE payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  party_id uuid NOT NULL,
  party_role text NOT NULL CHECK (party_role IN ('client','vendor')),
  currency_code varchar(3) NOT NULL,
  payment_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  amount numeric(20,4) NOT NULL CHECK (amount>0),
  allocated_by uuid NOT NULL,
  allocated_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by uuid,
  void_reason text,
  FOREIGN KEY (branch_id,payment_id,party_id,party_role,currency_code)
    REFERENCES payments(branch_id,id,party_id,party_role,currency_code),
  FOREIGN KEY (branch_id,invoice_id,party_id,party_role,currency_code)
    REFERENCES invoices(branch_id,id,party_id,party_role,currency_code),
  FOREIGN KEY (branch_id,allocated_by) REFERENCES branch_memberships(branch_id,user_id),
  FOREIGN KEY (branch_id,voided_by) REFERENCES branch_memberships(branch_id,user_id),
  CHECK ((voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL)
    OR (voided_at IS NOT NULL AND voided_by IS NOT NULL AND void_reason IS NOT NULL AND length(btrim(void_reason))>0))
);
CREATE UNIQUE INDEX one_active_allocation ON payment_allocations(branch_id,payment_id,invoice_id) WHERE voided_at IS NULL;

CREATE TABLE document_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  document_id uuid NOT NULL,
  body text NOT NULL CHECK (btrim(body)<>''),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (branch_id,document_id) REFERENCES documents(branch_id,id),
  FOREIGN KEY (branch_id,created_by) REFERENCES branch_memberships(branch_id,user_id)
);
CREATE TABLE document_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  document_id uuid NOT NULL,
  storage_key text NOT NULL UNIQUE,
  original_filename text NOT NULL,
  content_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes>=0),
  sha256 text CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  uploaded_by uuid NOT NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (branch_id,document_id) REFERENCES documents(branch_id,id),
  FOREIGN KEY (branch_id,uploaded_by) REFERENCES branch_memberships(branch_id,user_id)
);
CREATE TABLE document_revisions (
  branch_id uuid NOT NULL,
  document_id uuid NOT NULL,
  version integer NOT NULL CHECK (version>0),
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot)='object'),
  reason text NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (branch_id,document_id,version),
  FOREIGN KEY (branch_id,document_id) REFERENCES documents(branch_id,id),
  FOREIGN KEY (branch_id,created_by) REFERENCES branch_memberships(branch_id,user_id)
);
CREATE TABLE audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  branch_id uuid NOT NULL REFERENCES branches(id),
  document_id uuid,
  actor_id uuid NOT NULL,
  action text NOT NULL,
  reason text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  request_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (branch_id,document_id) REFERENCES documents(branch_id,id),
  FOREIGN KEY (branch_id,actor_id) REFERENCES branch_memberships(branch_id,user_id)
);
CREATE TABLE document_counters (
  branch_id uuid NOT NULL REFERENCES branches(id),
  family text NOT NULL CHECK (family IN ('rfq','quote','order_reference','invoice','payment')),
  year integer NOT NULL CHECK (year BETWEEN 2000 AND 9999),
  last_value bigint NOT NULL CHECK (last_value>0),
  PRIMARY KEY (branch_id,family,year)
);

CREATE INDEX memberships_by_user ON branch_memberships(user_id,branch_id);
CREATE INDEX parties_by_name ON parties(lower(legal_name));
CREATE INDEX branch_parties_by_party ON branch_parties(party_id,branch_id);
CREATE INDEX contacts_by_party ON party_contacts(branch_id,party_id);
CREATE INDEX documents_register ON documents(branch_id,family,document_date DESC,id DESC);
CREATE INDEX documents_by_party ON documents(branch_id,party_id,family,document_date DESC,id DESC);
CREATE INDEX documents_external_number ON documents(branch_id,external_number);
CREATE INDEX rfq_assignments_by_buyer ON rfq_assignments(branch_id,buyer_id,status);
CREATE INDEX sourcing_by_vendor_item ON rfq_sourcing_links(branch_id,vendor_item_id);
CREATE INDEX quotations_by_rfq ON quotations(branch_id,rfq_id);
CREATE INDEX invoices_by_due_date ON invoices(branch_id,currency_code,due_date) WHERE status='posted';
CREATE INDEX invoices_by_order ON invoices(branch_id,order_reference_id);
CREATE INDEX payments_by_order ON payments(branch_id,order_reference_id);
CREATE INDEX allocations_by_invoice ON payment_allocations(branch_id,invoice_id) WHERE voided_at IS NULL;
CREATE INDEX allocations_by_payment ON payment_allocations(branch_id,payment_id) WHERE voided_at IS NULL;
CREATE INDEX comments_by_document ON document_comments(branch_id,document_id,created_at);
CREATE INDEX attachments_by_document ON document_attachments(branch_id,document_id);
CREATE INDEX audit_by_document ON audit_events(branch_id,document_id,occurred_at DESC);

-- Reporting computes balances instead of maintaining mutable balance columns.
-- Do not expose these owner-executed views directly to an RLS runtime role.
CREATE VIEW invoice_balances AS
SELECT i.branch_id,i.id AS invoice_id,i.party_id,i.party_role,i.currency_code,
       i.invoice_amount,i.due_date,i.status,
       coalesce(a.paid_amount,0::numeric) AS paid_amount,
       i.invoice_amount-coalesce(a.paid_amount,0::numeric) AS outstanding_amount
FROM invoices i
LEFT JOIN (
  SELECT a.branch_id,a.invoice_id,sum(a.amount) AS paid_amount
  FROM payment_allocations a
  JOIN payments p ON p.branch_id=a.branch_id AND p.id=a.payment_id
  WHERE a.voided_at IS NULL AND p.status='posted'
  GROUP BY a.branch_id,a.invoice_id
) a ON a.branch_id=i.branch_id AND a.invoice_id=i.id
WHERE i.status='posted';

CREATE VIEW payment_balances AS
SELECT p.branch_id,p.id AS payment_id,p.party_id,p.party_role,p.currency_code,
       p.payment_amount,coalesce(a.allocated_amount,0::numeric) AS allocated_amount,
       p.payment_amount-coalesce(a.allocated_amount,0::numeric) AS unallocated_amount
FROM payments p
LEFT JOIN (
  SELECT branch_id,payment_id,sum(amount) AS allocated_amount
  FROM payment_allocations WHERE voided_at IS NULL GROUP BY branch_id,payment_id
) a ON a.branch_id=p.branch_id AND a.payment_id=p.id
WHERE p.status='posted';
COMMIT;
