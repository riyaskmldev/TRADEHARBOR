"use client";
import { createContext, useContext } from "react";
import type { CurrencyOption } from "@/lib/currencies";
const Catalog = createContext<CurrencyOption[]>([]);
export function CurrencyProvider({
  currencies,
  children,
}: {
  currencies: CurrencyOption[];
  children: React.ReactNode;
}) {
  return <Catalog.Provider value={currencies}>{children}</Catalog.Provider>;
}
export function useCurrencies() {
  return useContext(Catalog);
}
