-- Reference data only. Branch legal names/codes remain client decisions.
BEGIN;
SET LOCAL search_path = sales, public;
INSERT INTO currencies(code,name,decimal_places) VALUES
 ('SAR','Saudi Riyal',2),('BHD','Bahraini Dinar',3),
 ('USD','US Dollar',2),('AED','UAE Dirham',2),('INR','Indian Rupee',2);
-- INR is a proposed addition for the India branch; not shown in quote screens.
INSERT INTO incoterms(code,name) VALUES
 ('DDP','Delivered Duty Paid'),('FCA','Free Carrier'),('EXW','Ex Works');
INSERT INTO units_of_measure(code,name) VALUES
 ('EA','Each'),('SET','Set'),('KG','Kilogram'),('M','Metre');
-- UOM values are examples to validate with the client.
INSERT INTO roles(code,name) VALUES
 ('administrator','Administrator'),('sales','Sales'),('procurement','Procurement'),
 ('finance','Finance'),('manager','Branch manager'),('viewer','Read-only viewer');
COMMIT;
