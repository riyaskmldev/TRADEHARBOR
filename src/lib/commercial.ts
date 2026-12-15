import { z } from "zod";
import { currencyCodeSchema } from "./currencies";
const reference = z.union([z.uuid(), z.literal("")]);
export const commercialSchema = z
  .object({
    branchId: z.uuid(),
    requestKey: z.uuid(),
    family: z.enum(["quote", "order_reference", "invoice", "payment"]),
    partyId: z.uuid(),
    role: z.enum(["client", "vendor"]),
    currency: currencyCodeSchema,
    amount: z
      .string()
      .regex(
        /^\d{1,16}(\.\d{1,4})?$/,
        "Enter a positive amount with at most 4 decimals",
      )
      .refine((v) => /[1-9]/.test(v), "Amount must be greater than zero"),
    documentDate: z.iso.date(),
    externalNumber: z.string().trim().max(100),
    remarks: z.string().trim().max(2000),
    rfqId: reference,
    quoteId: reference,
    orderId: reference,
    invoiceId: reference,
    invoiceType: z.enum(["commercial", "tax", "proforma"]),
    dueDate: z.union([z.iso.date(), z.literal("")]),
    billTo: z.string().trim().max(1000),
    deliverTo: z.string().trim().max(1000),
    stage: z.enum(["advance", "second", "final", "other"]),
    receiptNumber: z.string().trim().max(100),
    creditTerms: z.string().trim().max(200),
    leadTime: z.string().trim().max(200),
  })
  .superRefine((v, ctx) => {
    if (v.family === "quote" && !v.rfqId)
      ctx.addIssue({
        code: "custom",
        path: ["rfqId"],
        message: "Select the originating RFQ",
      });
    if (v.family === "invoice" && v.invoiceType !== "proforma" && !v.dueDate)
      ctx.addIssue({
        code: "custom",
        path: ["dueDate"],
        message: "Enter the invoice due date",
      });
    if (v.dueDate && v.dueDate < v.documentDate)
      ctx.addIssue({
        code: "custom",
        path: ["dueDate"],
        message: "Due date cannot precede the document date",
      });
  });
export function validMoneyPrecision(amount: string, places: number) {
  return (amount.split(".")[1] ?? "").length <= places;
}
