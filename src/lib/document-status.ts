export function nextStatuses(
  family: string,
  role: string,
  status: string,
): string[] {
  if (family === "rfq")
    return (
      (
        {
          draft: [role === "client" ? "open" : "issued", "cancelled"],
          open: ["closed", "cancelled"],
          issued: ["responded", "closed", "cancelled"],
          responded: ["closed", "cancelled"],
        } as Record<string, string[]>
      )[status] ?? []
    );
  if (family === "quote")
    return (
      (
        {
          draft: [role === "client" ? "issued" : "received", "cancelled"],
          issued: ["accepted", "rejected", "expired", "cancelled"],
          received: ["accepted", "rejected", "expired", "cancelled"],
        } as Record<string, string[]>
      )[status] ?? []
    );
  return [];
}
