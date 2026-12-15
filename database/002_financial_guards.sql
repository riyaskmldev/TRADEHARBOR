-- Supplements the design baseline with allocation and posted-record guards.
-- Service transactions must use READ COMMITTED, lock payment then invoice,
-- and retry deadlock/serialization errors. See DESIGN.txt for remaining rules.
BEGIN;
SET LOCAL search_path = sales, public;

CREATE FUNCTION guard_allocation() RETURNS trigger
LANGUAGE plpgsql SET search_path = sales, pg_temp AS $$
DECLARE
  p payments%ROWTYPE;
  i invoices%ROWTYPE;
  payment_used numeric;
  invoice_used numeric;
  scale smallint;
BEGIN
  IF TG_OP='DELETE' THEN
    RAISE EXCEPTION 'Void allocations with actor/time/reason; do not delete';
  END IF;
  IF TG_OP='UPDATE' THEN
    IF OLD.voided_at IS NOT NULL OR NEW.voided_at IS NULL THEN
      RAISE EXCEPTION 'Only active-to-void allocation updates are allowed';
    END IF;
    IF (to_jsonb(NEW)-ARRAY['voided_at','voided_by','void_reason']) IS DISTINCT FROM
       (to_jsonb(OLD)-ARRAY['voided_at','voided_by','void_reason']) THEN
      RAISE EXCEPTION 'Allocation values are immutable; void then replace';
    END IF;
  ELSIF NEW.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'New allocations must be active';
  END IF;
  -- Shared parent locks serialize sums for allocations touching either parent.
  SELECT * INTO STRICT p FROM payments
    WHERE branch_id=NEW.branch_id AND id=NEW.payment_id FOR UPDATE;
  SELECT * INTO STRICT i FROM invoices
    WHERE branch_id=NEW.branch_id AND id=NEW.invoice_id FOR UPDATE;
  IF TG_OP='UPDATE' THEN RETURN NEW; END IF;
  IF p.status<>'posted' OR i.status<>'posted' OR i.invoice_type='proforma' THEN
    RAISE EXCEPTION 'Allocate only posted payments to posted non-proforma invoices';
  END IF;
  SELECT decimal_places INTO STRICT scale FROM currencies WHERE code=NEW.currency_code;
  IF NEW.amount<>round(NEW.amount,scale) THEN
    RAISE EXCEPTION 'Allocation exceeds currency decimal precision';
  END IF;
  SELECT coalesce(sum(amount),0) INTO payment_used FROM payment_allocations
    WHERE branch_id=NEW.branch_id AND payment_id=NEW.payment_id AND voided_at IS NULL;
  SELECT coalesce(sum(a.amount),0) INTO invoice_used FROM payment_allocations a
    JOIN payments paid ON paid.branch_id=a.branch_id AND paid.id=a.payment_id
    WHERE a.branch_id=NEW.branch_id AND a.invoice_id=NEW.invoice_id
      AND a.voided_at IS NULL AND paid.status='posted';
  IF payment_used+NEW.amount>p.payment_amount THEN
    RAISE EXCEPTION 'Allocation exceeds available payment';
  END IF;
  IF invoice_used+NEW.amount>i.invoice_amount THEN
    RAISE EXCEPTION 'Allocation exceeds invoice outstanding amount';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER allocation_guard BEFORE INSERT OR UPDATE OR DELETE
  ON payment_allocations FOR EACH ROW EXECUTE FUNCTION guard_allocation();

CREATE FUNCTION guard_invoice() RETURNS trigger
LANGUAGE plpgsql SET search_path = sales, pg_temp AS $$
DECLARE scale smallint;
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD.status<>'draft' THEN RAISE EXCEPTION 'Non-draft invoices cannot be deleted'; END IF;
    RETURN OLD;
  END IF;
  IF TG_OP='UPDATE' AND OLD.status<>'draft' THEN
    RAISE EXCEPTION 'Non-draft invoices are immutable; correction workflow required';
  END IF;
  IF NEW.status='posted' THEN
    SELECT decimal_places INTO STRICT scale FROM currencies WHERE code=NEW.currency_code;
    IF NEW.invoice_amount<>round(NEW.invoice_amount,scale) THEN
      RAISE EXCEPTION 'Invoice exceeds currency decimal precision';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER invoice_guard BEFORE INSERT OR UPDATE OR DELETE
  ON invoices FOR EACH ROW EXECUTE FUNCTION guard_invoice();

CREATE FUNCTION guard_payment() RETURNS trigger
LANGUAGE plpgsql SET search_path = sales, pg_temp AS $$
DECLARE scale smallint;
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD.status<>'draft' THEN RAISE EXCEPTION 'Non-draft payments cannot be deleted'; END IF;
    RETURN OLD;
  END IF;
  IF TG_OP='INSERT' AND NEW.status='reversed' THEN
    RAISE EXCEPTION 'A new payment cannot start reversed';
  END IF;
  IF TG_OP='UPDATE' AND OLD.status='draft' AND NEW.status='reversed' THEN
    RAISE EXCEPTION 'Only posted payments can be reversed';
  END IF;
  IF TG_OP='UPDATE' AND OLD.status='reversed' THEN
    RAISE EXCEPTION 'Reversed payments are immutable';
  END IF;
  IF TG_OP='UPDATE' AND OLD.status='posted' THEN
    IF NEW.status<>'reversed' OR
       (to_jsonb(NEW)-ARRAY['status','reversed_at','reversal_reason']) IS DISTINCT FROM
       (to_jsonb(OLD)-ARRAY['status','reversed_at','reversal_reason']) THEN
      RAISE EXCEPTION 'Posted payments may only be reversed';
    END IF;
    IF EXISTS (SELECT 1 FROM payment_allocations
               WHERE branch_id=OLD.branch_id AND payment_id=OLD.id AND voided_at IS NULL) THEN
      RAISE EXCEPTION 'Void active allocations before reversing payment';
    END IF;
  END IF;
  IF NEW.status='posted' THEN
    SELECT decimal_places INTO STRICT scale FROM currencies WHERE code=NEW.currency_code;
    IF NEW.payment_amount<>round(NEW.payment_amount,scale) THEN
      RAISE EXCEPTION 'Payment exceeds currency decimal precision';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER payment_guard BEFORE INSERT OR UPDATE OR DELETE
  ON payments FOR EACH ROW EXECUTE FUNCTION guard_payment();

CREATE FUNCTION guard_final_header() RETURNS trigger
LANGUAGE plpgsql SET search_path = sales, pg_temp AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM invoices WHERE id=OLD.id AND status<>'draft') OR
     EXISTS (SELECT 1 FROM payments WHERE id=OLD.id AND status<>'draft') THEN
    RAISE EXCEPTION 'Final financial document headers are immutable';
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER final_header_guard BEFORE UPDATE OR DELETE
  ON documents FOR EACH ROW EXECUTE FUNCTION guard_final_header();

-- Deferred validation lets a service insert header+subtype in one transaction.
CREATE FUNCTION ensure_document_subtype() RETURNS trigger
LANGUAGE plpgsql SET search_path = sales, pg_temp AS $$
DECLARE document_id uuid; f text; valid boolean;
BEGIN
  IF TG_OP='UPDATE' AND OLD.id IS DISTINCT FROM NEW.id THEN
    RAISE EXCEPTION 'Document identity is immutable';
  END IF;
  IF TG_OP='DELETE' THEN document_id:=OLD.id; ELSE document_id:=NEW.id; END IF;
  SELECT family INTO f FROM documents WHERE id=document_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  valid:=CASE f
    WHEN 'rfq' THEN EXISTS(SELECT 1 FROM rfqs WHERE id=document_id)
    WHEN 'quote' THEN EXISTS(SELECT 1 FROM quotations WHERE id=document_id)
    WHEN 'order_reference' THEN EXISTS(SELECT 1 FROM order_references WHERE id=document_id)
    WHEN 'invoice' THEN EXISTS(SELECT 1 FROM invoices WHERE id=document_id)
    WHEN 'payment' THEN EXISTS(SELECT 1 FROM payments WHERE id=document_id)
    ELSE false END;
  IF NOT valid THEN RAISE EXCEPTION 'Document requires matching subtype: %',f; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER document_subtype_guard AFTER INSERT OR UPDATE ON documents
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ensure_document_subtype();
CREATE CONSTRAINT TRIGGER rfq_subtype_guard AFTER DELETE OR UPDATE ON rfqs
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ensure_document_subtype();
CREATE CONSTRAINT TRIGGER quote_subtype_guard AFTER DELETE OR UPDATE ON quotations
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ensure_document_subtype();
CREATE CONSTRAINT TRIGGER order_subtype_guard AFTER DELETE OR UPDATE ON order_references
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ensure_document_subtype();
CREATE CONSTRAINT TRIGGER invoice_subtype_guard AFTER DELETE OR UPDATE ON invoices
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ensure_document_subtype();
CREATE CONSTRAINT TRIGGER payment_subtype_guard AFTER DELETE OR UPDATE ON payments
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ensure_document_subtype();
COMMIT;
