-- Expand the catalog without rewriting existing transaction currencies.
BEGIN;
INSERT INTO sales.currencies(code,name,decimal_places) VALUES
 ('KWD','Kuwaiti Dinar',3),('OMR','Omani Rial',3),('QAR','Qatari Riyal',2),
 ('EUR','Euro',2),('GBP','Pound Sterling',2)
ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name,decimal_places=EXCLUDED.decimal_places;
ALTER TABLE sales.branch_parties ALTER COLUMN default_currency SET DEFAULT 'SAR';
ALTER TABLE sales.branches ALTER COLUMN base_currency SET DEFAULT 'SAR';
COMMIT;
