/**
 * The company a client is, when they're a brand or company with a point of contact: the client's
 * organization, unless it's empty or just their own name again. Empty for a person.
 */
export function clientCompany(
  client: { name?: string | null; organization?: string | null } | null | undefined,
) {
  const company = client?.organization?.trim() ?? "";
  if (!company) return "";
  return company.toLowerCase() === (client?.name ?? "").trim().toLowerCase() ? "" : company;
}
