-- Run after 001, 002 and 003 in an isolated test database.
-- Every fixture and helper is rolled back. Concurrent sessions need separate tests.
BEGIN;
SET LOCAL search_path = sales, public;
CREATE TEMP TABLE test_results(label text NOT NULL) ON COMMIT DROP;

CREATE FUNCTION pg_temp.assert_true(label text, value boolean) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',label; END IF;
  INSERT INTO pg_temp.test_results VALUES(label);
  RAISE NOTICE 'PASS: %',label;
END $$;
CREATE FUNCTION pg_temp.expect_failure(label text, statement text, expected_state text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE statement;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE<>expected_state THEN
      RAISE EXCEPTION 'FAIL: %, expected %, got %: %',label,expected_state,SQLSTATE,SQLERRM;
    END IF;
    INSERT INTO pg_temp.test_results VALUES(label);
    RAISE NOTICE 'PASS: %',label;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL: % unexpectedly succeeded',label;
END $$;
CREATE FUNCTION pg_temp.doc(b uuid,p uuid,r text,f text,n text,u uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE result uuid;
BEGIN
  INSERT INTO sales.documents(branch_id,party_id,party_role,family,internal_number,document_date,created_by,updated_by)
  VALUES(b,p,r,f,n,DATE '2026-12-01',u,u) RETURNING id INTO result;
  RETURN result;
END $$;

DO $$
DECLARE
  b uuid:=gen_random_uuid(); b2 uuid:=gen_random_uuid(); u uuid:=gen_random_uuid();
  c uuid:=gen_random_uuid(); v uuid:=gen_random_uuid();
  invoice uuid; receipt1 uuid; receipt2 uuid; proforma uuid; foreign_payment uuid;
  vendor_payment uuid; large_receipt uuid; draft_payment uuid; rfq uuid; quote uuid; draft_invoice uuid;
  line uuid; vendor_line uuid; vendor_rfq uuid; invalid_doc uuid;
BEGIN
  INSERT INTO branches(id,code,name,country_code,reporting_timezone,base_currency)
  VALUES(b,'TEST-A','Test A','SA','Asia/Riyadh','SAR'),
        (b2,'TEST-B','Test B','BH','Asia/Bahrain','BHD');
  INSERT INTO app_users(id,auth_subject,email,display_name)
  VALUES(u,'test-subject','test@example.invalid','Test');
  INSERT INTO branch_memberships(branch_id,user_id) VALUES(b,u),(b2,u);
  INSERT INTO parties(id,legal_name) VALUES(c,'Test client'),(v,'Test vendor');
  INSERT INTO branch_parties(branch_id,party_id,party_code)
  VALUES(b,c,'C'),(b,v,'V'),(b2,c,'C');
  INSERT INTO branch_party_roles(branch_id,party_id,party_role)
  VALUES(b,c,'client'),(b,v,'vendor'),(b2,c,'client');

  invoice:=pg_temp.doc(b,c,'client','invoice','INV-1',u);
  INSERT INTO invoices(id,branch_id,party_id,party_role,invoice_type,currency_code,invoice_amount,due_date,status)
  VALUES(invoice,b,c,'client','tax','USD',1000,DATE '2026-12-02','posted');
  receipt1:=pg_temp.doc(b,c,'client','payment','PAY-1',u);
  INSERT INTO payments(id,branch_id,party_id,party_role,currency_code,payment_amount,idempotency_key,status)
  VALUES(receipt1,b,c,'client','USD',300,gen_random_uuid(),'posted');
  receipt2:=pg_temp.doc(b,c,'client','payment','PAY-2',u);
  INSERT INTO payments(id,branch_id,party_id,party_role,currency_code,payment_amount,idempotency_key,status)
  VALUES(receipt2,b,c,'client','USD',200,gen_random_uuid(),'posted');
  INSERT INTO payment_allocations(branch_id,party_id,party_role,currency_code,payment_id,invoice_id,amount,allocated_by)
  VALUES(b,c,'client','USD',receipt1,invoice,300,u),(b,c,'client','USD',receipt2,invoice,200,u);
  PERFORM pg_temp.assert_true('partial receipts leave 500 USD',
    (SELECT outstanding_amount=500 AND paid_amount=500 FROM invoice_balances WHERE invoice_id=invoice));
  PERFORM pg_temp.assert_true('overdue calculation uses explicit as-of date',
    (SELECT due_date<DATE '2026-12-08' AND outstanding_amount=500 FROM invoice_balances WHERE invoice_id=invoice));
  PERFORM pg_temp.assert_true('allocated receipt has zero unallocated balance',
    (SELECT unallocated_amount=0 FROM payment_balances WHERE payment_id=receipt1));
  PERFORM pg_temp.expect_failure('allocation cannot exceed payment',format(
    'INSERT INTO sales.payment_allocations(branch_id,party_id,party_role,currency_code,payment_id,invoice_id,amount,allocated_by) VALUES(%L,%L,''client'',''USD'',%L,%L,1,%L)',b,c,receipt1,invoice,u),'P0001');
  PERFORM pg_temp.expect_failure('allocation cannot be edited',format(
    'UPDATE sales.payment_allocations SET amount=1 WHERE payment_id=%L',receipt1),'P0001');
  PERFORM pg_temp.expect_failure('allocation cannot be deleted',format(
    'DELETE FROM sales.payment_allocations WHERE payment_id=%L',receipt1),'P0001');
  PERFORM pg_temp.expect_failure('posted invoice amount is immutable',format(
    'UPDATE sales.invoices SET invoice_amount=999 WHERE id=%L',invoice),'P0001');
  PERFORM pg_temp.expect_failure('posted header party/date is immutable',format(
    'UPDATE sales.documents SET document_date=DATE ''2026-12-03'' WHERE id=%L',invoice),'P0001');
  PERFORM pg_temp.expect_failure('posted payment amount is immutable',format(
    'UPDATE sales.payments SET payment_amount=999 WHERE id=%L',receipt1),'P0001');
  PERFORM pg_temp.expect_failure('cannot reverse before voiding allocations',format(
    'UPDATE sales.payments SET status=''reversed'',reversed_at=now(),reversal_reason=''test'' WHERE id=%L',receipt2),'P0001');
  UPDATE payment_allocations SET voided_at=now(),voided_by=u,void_reason='Test reversal' WHERE payment_id=receipt2;
  UPDATE payments SET status='reversed',reversed_at=now(),reversal_reason='Test reversal' WHERE id=receipt2;
  PERFORM pg_temp.assert_true('reversal restores balance to 700 USD',
    (SELECT outstanding_amount=700 FROM invoice_balances WHERE invoice_id=invoice));
  PERFORM pg_temp.expect_failure('reversed payment cannot reopen',format(
    'UPDATE sales.payments SET status=''posted'',reversed_at=NULL,reversal_reason=NULL WHERE id=%L',receipt2),'P0001');

  foreign_payment:=pg_temp.doc(b,c,'client','payment','PAY-AED',u);
  INSERT INTO payments(id,branch_id,party_id,party_role,currency_code,payment_amount,idempotency_key,status)
  VALUES(foreign_payment,b,c,'client','AED',2000,gen_random_uuid(),'posted');
  PERFORM pg_temp.expect_failure('cross-currency allocation fails',format(
    'INSERT INTO sales.payment_allocations(branch_id,party_id,party_role,currency_code,payment_id,invoice_id,amount,allocated_by) VALUES(%L,%L,''client'',''AED'',%L,%L,10,%L)',b,c,foreign_payment,invoice,u),'23503');

  vendor_payment:=pg_temp.doc(b,v,'vendor','payment','PAY-V',u);
  INSERT INTO payments(id,branch_id,party_id,party_role,currency_code,payment_amount,idempotency_key,status,stage)
  VALUES(vendor_payment,b,v,'vendor','USD',2000,gen_random_uuid(),'posted','advance');
  PERFORM pg_temp.assert_true('advance remains unallocated',
    (SELECT unallocated_amount=2000 FROM payment_balances WHERE payment_id=vendor_payment));
  PERFORM pg_temp.expect_failure('cross-party allocation fails',format(
    'INSERT INTO sales.payment_allocations(branch_id,party_id,party_role,currency_code,payment_id,invoice_id,amount,allocated_by) VALUES(%L,%L,''client'',''USD'',%L,%L,10,%L)',b,c,vendor_payment,invoice,u),'23503');
  large_receipt:=pg_temp.doc(b,c,'client','payment','PAY-LARGE',u);
  INSERT INTO payments(id,branch_id,party_id,party_role,currency_code,payment_amount,idempotency_key,status)
  VALUES(large_receipt,b,c,'client','USD',2000,gen_random_uuid(),'posted');
  draft_payment:=pg_temp.doc(b,c,'client','payment','PAY-DRAFT',u);
  PERFORM pg_temp.expect_failure('idempotency key cannot repeat',format(
    'INSERT INTO sales.payments(id,branch_id,party_id,party_role,currency_code,payment_amount,idempotency_key) SELECT %L,%L,%L,''client'',''USD'',20,idempotency_key FROM sales.payments WHERE id=%L',draft_payment,b,c,receipt1),'23505');
  INSERT INTO payments(id,branch_id,party_id,party_role,currency_code,payment_amount,idempotency_key)
  VALUES(draft_payment,b,c,'client','USD',20,gen_random_uuid());
  PERFORM pg_temp.expect_failure('draft payment cannot reverse',format(
    'UPDATE sales.payments SET status=''reversed'',reversed_at=now(),reversal_reason=''test'' WHERE id=%L',draft_payment),'P0001');

  draft_invoice:=pg_temp.doc(b,c,'client','invoice','INV-DRAFT',u);
  INSERT INTO invoices(id,branch_id,party_id,party_role,invoice_type,currency_code,invoice_amount,due_date)
  VALUES(draft_invoice,b,c,'client','tax','USD',100,DATE '2026-12-02');
  PERFORM pg_temp.expect_failure('allocation to draft invoice fails',format(
    'INSERT INTO sales.payment_allocations(branch_id,party_id,party_role,currency_code,payment_id,invoice_id,amount,allocated_by) VALUES(%L,%L,''client'',''AED'',%L,%L,10,%L)',b,c,foreign_payment,draft_invoice,u),'P0001');
  PERFORM pg_temp.expect_failure('USD posting rejects fractional cent',format(
    'UPDATE sales.invoices SET invoice_amount=100.001,status=''posted'' WHERE id=%L',draft_invoice),'P0001');
  proforma:=pg_temp.doc(b,v,'vendor','invoice','PI-1',u);
  INSERT INTO invoices(id,branch_id,party_id,party_role,invoice_type,currency_code,invoice_amount,due_date)
  VALUES(proforma,b,v,'vendor','proforma','USD',100,DATE '2026-12-02');
  PERFORM pg_temp.expect_failure('proforma cannot become posted obligation',format(
    'UPDATE sales.invoices SET status=''posted'' WHERE id=%L',proforma),'23514');
  PERFORM pg_temp.expect_failure('invoice overallocation fails',format(
    'INSERT INTO sales.payment_allocations(branch_id,party_id,party_role,currency_code,payment_id,invoice_id,amount,allocated_by) VALUES(%L,%L,''client'',''USD'',%L,%L,701,%L)',b,c,large_receipt,invoice,u),'P0001');
  PERFORM pg_temp.expect_failure('negative payment rejected',format(
    'UPDATE sales.payments SET payment_amount=-1 WHERE id=%L',draft_payment),'23514');
  PERFORM pg_temp.expect_failure('reversal requires a reason',format(
    'UPDATE sales.payments SET status=''reversed'',reversed_at=now() WHERE id=%L',large_receipt),'23514');

  rfq:=pg_temp.doc(b,c,'client','rfq','RFQ-1',u);
  INSERT INTO rfqs(id,branch_id,party_id,party_role) VALUES(rfq,b,c,'client');
  INSERT INTO rfq_items(branch_id,rfq_id,party_role,line_number,description,uom_code,quantity)
  VALUES(b,rfq,'client',1,'Item','EA',2) RETURNING id INTO line;
  vendor_rfq:=pg_temp.doc(b,v,'vendor','rfq','RFQ-V',u);
  INSERT INTO rfqs(id,branch_id,party_id,party_role) VALUES(vendor_rfq,b,v,'vendor');
  INSERT INTO rfq_items(branch_id,rfq_id,party_role,line_number,description,uom_code,quantity)
  VALUES(b,vendor_rfq,'vendor',1,'Item','EA',2) RETURNING id INTO vendor_line;
  INSERT INTO rfq_sourcing_links(branch_id,client_item_id,vendor_item_id) VALUES(b,line,vendor_line);
  PERFORM pg_temp.assert_true('client to supplier item sourcing preserved',
    EXISTS(SELECT 1 FROM rfq_sourcing_links WHERE client_item_id=line AND vendor_item_id=vendor_line));
  PERFORM pg_temp.expect_failure('reversed sourcing roles fail',format(
    'INSERT INTO sales.rfq_sourcing_links(branch_id,client_item_id,vendor_item_id) VALUES(%L,%L,%L)',b,vendor_line,line),'23503');
  PERFORM pg_temp.expect_failure('duplicate RFQ line number rejected',format(
    'INSERT INTO sales.rfq_items(branch_id,rfq_id,party_role,line_number,description,uom_code,quantity) VALUES(%L,%L,''client'',1,''duplicate'',''EA'',1)',b,rfq),'23505');
  PERFORM pg_temp.expect_failure('negative RFQ quantity rejected',format(
    'INSERT INTO sales.rfq_items(branch_id,rfq_id,party_role,line_number,description,uom_code,quantity) VALUES(%L,%L,''client'',2,''negative'',''EA'',-1)',b,rfq),'23514');
  PERFORM pg_temp.expect_failure('cross-branch item rejected',format(
    'INSERT INTO sales.rfq_items(branch_id,rfq_id,party_role,line_number,description,uom_code,quantity) VALUES(%L,%L,''client'',2,''cross branch'',''EA'',1)',b2,rfq),'23503');

  quote:=pg_temp.doc(b,c,'client','quote','Q-1',u);
  INSERT INTO quotations(id,branch_id,party_id,party_role,rfq_id,currency_code,quoted_amount)
  VALUES(quote,b,c,'client',rfq,'USD',1000);
  PERFORM pg_temp.expect_failure('quote cannot refer to another party RFQ',format(
    'UPDATE sales.quotations SET rfq_id=%L WHERE id=%L',vendor_rfq,quote),'23503');
  PERFORM pg_temp.expect_failure('duplicate internal document number rejected',format(
    'INSERT INTO sales.documents(branch_id,party_id,party_role,family,internal_number,document_date,created_by,updated_by) VALUES(%L,%L,''client'',''rfq'',''RFQ-1'',DATE ''2026-12-01'',%L,%L)',b,c,u,u),'23505');
  PERFORM pg_temp.expect_failure('subtype family mismatch rejected',format(
    'INSERT INTO sales.order_references(id,branch_id,party_id,party_role,currency_code,order_amount) VALUES(%L,%L,%L,''client'',''USD'',100)',rfq,b,c),'23503');
  -- Flush deferred subtype checks, then test an orphan with immediate enforcement.
  SET CONSTRAINTS ALL IMMEDIATE;
  PERFORM pg_temp.expect_failure('header without subtype rejected',format(
    'INSERT INTO sales.documents(branch_id,party_id,party_role,family,internal_number,document_date,created_by,updated_by) VALUES(%L,%L,''client'',''rfq'',''ORPHAN'',DATE ''2026-12-01'',%L,%L)',b,c,u,u),'P0001');
  RAISE NOTICE 'ALL INVARIANT SCENARIOS COMPLETED';
END $$;
SELECT count(*) AS passed_scenarios FROM pg_temp.test_results;
SELECT label AS passed_scenario FROM pg_temp.test_results ORDER BY label;
ROLLBACK;
