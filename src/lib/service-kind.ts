/** what kind of work a job is, as the productions list tells them apart */
export type ServiceKind = "wedding" | "event" | "delivery" | "concierge";

export function serviceKind(eventType: string | null | undefined): ServiceKind {
  if (eventType === "wedding") return "wedding";
  if (eventType === "subscription") return "concierge";
  if (eventType === "other") return "delivery";
  return "event";
}

export const SERVICE_LABEL: Record<ServiceKind, string> = {
  wedding: "wedding",
  event: "event",
  delivery: "delivery",
  concierge: "floral concierge",
};
