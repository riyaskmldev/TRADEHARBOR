import "server-only";
import { cache } from "react";
import { db } from "./db";
import type { CurrencyOption } from "@/lib/currencies";
export const currencyCatalog = cache(async (): Promise<CurrencyOption[]> => {
  const { rows } = await db().query<CurrencyOption>(
    `SELECT code,name,decimal_places AS "decimalPlaces" FROM sales.currencies ORDER BY (code='SAR') DESC,code`,
  );
  return rows;
});
export async function supportsCurrency(code: string) {
  return (await currencyCatalog()).some((c) => c.code === code);
}
