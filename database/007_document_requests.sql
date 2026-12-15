BEGIN;
ALTER TABLE sales.documents ADD COLUMN request_key uuid;
ALTER TABLE sales.documents ADD COLUMN request_digest text;
ALTER TABLE sales.documents ADD CONSTRAINT document_request_pair CHECK (
 (request_key IS NULL AND request_digest IS NULL) OR
 (request_key IS NOT NULL AND request_digest IS NOT NULL AND request_digest ~ '^[0-9a-f]{64}$'));
CREATE UNIQUE INDEX document_request_key ON sales.documents(branch_id,request_key) WHERE request_key IS NOT NULL;
COMMIT;
