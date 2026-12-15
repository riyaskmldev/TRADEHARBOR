// Decimal strings stay exact; Number conversion is reserved for chart geometry.
export function formatAmount(value: string): string {
  const [integer, fraction] = value.split(".");
  const tail = (fraction ?? "").replace(/0+$/, "");
  return (
    integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (tail ? `.${tail}` : "")
  );
}
