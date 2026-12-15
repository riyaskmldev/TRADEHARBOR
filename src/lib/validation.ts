import { z } from "zod";
import { currencyCodeSchema } from "./currencies";
const optionalText = (max: number) => z.string().trim().max(max);
export const partySchema = z.object({
  branchId: z.uuid(),
  id: z.union([z.uuid(), z.literal("")]),
  role: z.enum(["client", "vendor"]),
  name: z.string().trim().min(2, "Enter the organization name").max(180),
  code: z
    .string()
    .trim()
    .min(1, "Enter a reference code")
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, hyphens or underscores"),
  country: z.string().regex(/^[A-Z]{2}$/, "Use a two-letter country code"),
  currency: currencyCodeSchema,
  email: z.union([z.email(), z.literal("")]),
  phone: optionalText(40),
  taxNumber: optionalText(80),
  contact: optionalText(160),
  address: optionalText(1000),
  remarks: optionalText(2000),
});
export const rfqSchema = z
  .object({
    branchId: z.uuid(),
    partyId: z.uuid(),
    role: z.enum(["client", "vendor"]),
    externalNumber: optionalText(100),
    documentDate: z.iso.date(),
    closingDate: z.union([z.iso.date(), z.literal("")]),
    reference: optionalText(100),
    incoterm: z.enum(["DDP", "FCA", "EXW"]),
    remarks: optionalText(2000),
    items: z
      .array(
        z.object({
          description: z
            .string()
            .trim()
            .min(1, "Enter an item description")
            .max(2000),
          quantity: z
            .string()
            .regex(
              /^\d{1,14}(\.\d{1,6})?$/,
              "Use a positive quantity with up to 6 decimal places",
            )
            .refine(
              (v) => /[1-9]/.test(v),
              "Quantity must be greater than zero",
            ),
          uom: z.enum(["EA", "SET", "KG", "M"]),
        }),
      )
      .min(1)
      .max(100),
  })
  .refine((v) => !v.closingDate || v.closingDate >= v.documentDate, {
    path: ["closingDate"],
    message: "Closing date must be on or after the RFQ date",
  });
export type PartyInput = z.infer<typeof partySchema>;
export type RfqInput = z.infer<typeof rfqSchema>;
export type ActionState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[]>;
};
