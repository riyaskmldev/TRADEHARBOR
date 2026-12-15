import { z } from "zod";
export const DEFAULT_CURRENCY = "SAR";
export const currencyCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/, "Select a valid currency");
export type CurrencyOption = {
  code: string;
  name: string;
  decimalPlaces: number;
};
export function selectedCurrency(
  requested: string | undefined,
  catalog: CurrencyOption[],
): string {
  return catalog.some((c) => c.code === requested)
    ? requested!
    : DEFAULT_CURRENCY;
}
