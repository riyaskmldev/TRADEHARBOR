-- Run after all migrations. Fixtures are transactional and rolled back.
BEGIN;
DO $$
DECLARE b uuid:=gen_random_uuid();u uuid:=gen_random_uuid();p uuid:=gen_random_uuid();d uuid;c record;rejected boolean;passed integer:=0;
BEGIN
  IF (SELECT count(*) FROM sales.currencies WHERE code IN ('SAR','AED','BHD','KWD','OMR','QAR','INR','USD'))<>8 THEN
    RAISE EXCEPTION 'Required GCC, INR and USD currencies missing';
  END IF;
  INSERT INTO sales.branches(id,code,name,country_code,reporting_timezone,base_currency)
  VALUES(b,'CURRENCY-TEST-'||b,'Currency test','SA','Asia/Riyadh','SAR');
  INSERT INTO sales.app_users(id,auth_subject,email,display_name) VALUES(u,'currency-test-'||u,u||'@example.invalid','Currency test');
  INSERT INTO sales.branch_memberships(branch_id,user_id) VALUES(b,u);
  INSERT INTO sales.parties(id,legal_name) VALUES(p,'Currency validation fixture');
  INSERT INTO sales.branch_parties(branch_id,party_id,party_code) VALUES(b,p,'TEST');
  IF (SELECT default_currency FROM sales.branch_parties WHERE branch_id=b AND party_id=p)<>'SAR' THEN
    RAISE EXCEPTION 'Default currency must be SAR';
  END IF;
  INSERT INTO sales.branch_party_roles(branch_id,party_id,party_role) VALUES(b,p,'client');
  FOR c IN SELECT code,decimal_places FROM sales.currencies LOOP
    INSERT INTO sales.documents(branch_id,family,party_id,party_role,internal_number,document_date,created_by,updated_by)
    VALUES(b,'invoice',p,'client',c.code,DATE '2026-12-08',u,u) RETURNING id INTO d;
    IF c.code IN ('BHD','KWD','OMR') THEN
      IF c.decimal_places<>3 THEN RAISE EXCEPTION 'Incorrect precision for %',c.code; END IF;
      INSERT INTO sales.invoices(id,branch_id,party_id,party_role,invoice_type,currency_code,invoice_amount,due_date,status)
      VALUES(d,b,p,'client','tax',c.code,100.001,DATE '2026-12-09','posted');
    ELSE
      rejected:=false;
      BEGIN
        INSERT INTO sales.invoices(id,branch_id,party_id,party_role,invoice_type,currency_code,invoice_amount,due_date,status)
        VALUES(d,b,p,'client','tax',c.code,100.001,DATE '2026-12-09','posted');
      EXCEPTION WHEN raise_exception THEN rejected:=true;
      END;
      IF NOT rejected THEN RAISE EXCEPTION 'Excess precision accepted for %',c.code; END IF;
      INSERT INTO sales.invoices(id,branch_id,party_id,party_role,invoice_type,currency_code,invoice_amount,due_date,status)
      VALUES(d,b,p,'client','tax',c.code,100.01,DATE '2026-12-09','posted');
    END IF;
    passed:=passed+1;
  END LOOP;
  RAISE NOTICE 'PASS: % currency posting checks; SAR default and required catalog verified',passed;
END $$;
SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
