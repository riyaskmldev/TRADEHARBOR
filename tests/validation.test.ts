import { test } from "node:test";
import assert from "node:assert/strict";
import { partySchema, rfqSchema } from "../src/lib/validation";
import { formatAmount } from "../src/lib/format";
import { composeInsight } from "../src/lib/insight";
import { selectedCurrency } from "../src/lib/currencies";
const uuid = "a54e6df5-b590-47a5-b2b9-f6304fb2cfc1";
test("Currency selection defaults to SAR and accepts catalog additions", () => {
  const catalog = [
    "SAR",
    "AED",
    "BHD",
    "KWD",
    "OMR",
    "QAR",
    "INR",
    "USD",
    "EUR",
    "GBP",
  ].map((code) => ({ code, name: code, decimalPlaces: 2 }));
  assert.equal(selectedCurrency(undefined, catalog), "SAR");
  assert.equal(selectedCurrency("XXX", catalog), "SAR");
  for (const code of ["KWD", "OMR", "QAR", "INR", "USD"])
    assert.equal(selectedCurrency(code, catalog), code);
  assert.equal(
    selectedCurrency("JPY", [
      ...catalog,
      { code: "JPY", name: "Japanese Yen", decimalPlaces: 0 },
    ]),
    "JPY",
  );
});
test("Exact amount display never rounds through JavaScript Number", () => {
  assert.equal(
    formatAmount("9999999999999999.1234"),
    "9,999,999,999,999,999.1234",
  );
  assert.equal(formatAmount("20.0000"), "20");
  assert.equal(formatAmount("0.0010"), "0.001");
});
test("AI factual panels preserve actual pipeline counts and exact financial values", () => {
  const result = composeInsight(
    {
      branchName: "Test",
      currency: "BHD",
      asOf: "2026-12-08",
      months: 6,
      trend: [{ month: "2026-12", invoiced: "0", received: "0", paid: "0" }],
      aging: [],
      pipeline: [{ name: "Client RFQs", count: 1 }],
      totals: {
        receivable: "9999999999999999.123",
        payable: "0",
        overdue: "0.001",
        unallocated: "0",
      },
    },
    ["Verify the source documents."],
  );
  assert.match(result.snapshot, /9,999,999,999,999,999\.123/);
  assert.ok(result.attention.some((text) => text.includes("Client RFQs: 1")));
  assert.ok(result.attention.some((text) => text.includes("0.001")));
});
const rfq = {
  branchId: uuid,
  partyId: uuid,
  role: "client",
  externalNumber: "",
  documentDate: "2026-12-08",
  closingDate: "2026-12-09",
  reference: "",
  incoterm: "EXW",
  remarks: "",
  items: [{ description: "Pump", quantity: "0.000001", uom: "EA" }],
};
test("RFQ preserves decimal quantities as strings", () => {
  const value = rfqSchema.parse(rfq);
  assert.equal(value.items[0].quantity, "0.000001");
});
test("RFQ rejects zero, negative, scientific and over-precision quantities", () => {
  for (const quantity of ["0", "0.000000", "-1", "1e3", "1.0000001"])
    assert.equal(
      rfqSchema.safeParse({ ...rfq, items: [{ ...rfq.items[0], quantity }] })
        .success,
      false,
      quantity,
    );
});
test("RFQ rejects invalid date order and an empty item set", () => {
  assert.equal(
    rfqSchema.safeParse({ ...rfq, closingDate: "2026-12-07" }).success,
    false,
  );
  assert.equal(rfqSchema.safeParse({ ...rfq, items: [] }).success, false);
});
test("RFQ requires an authorized-context-shaped UUID and known UOM", () => {
  assert.equal(
    rfqSchema.safeParse({ ...rfq, branchId: "other" }).success,
    false,
  );
  assert.equal(
    rfqSchema.safeParse({ ...rfq, items: [{ ...rfq.items[0], uom: "OTHER" }] })
      .success,
    false,
  );
});
test("Party accepts optional contact information and trims names", () => {
  const v = partySchema.parse({
    branchId: uuid,
    id: "",
    role: "client",
    name: "  Atlas  ",
    code: "ATL-01",
    country: "AE",
    currency: "AED",
    email: "",
    phone: "",
    taxNumber: "",
    contact: "",
    address: "",
    remarks: "",
  });
  assert.equal(v.name, "Atlas");
});
