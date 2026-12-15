import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { invoiceTitle } from "@/lib/invoice-title";

/** the count at the end of a number: "SS751" and "SS-751" are both 751 */
function countOf(number: string | null | undefined) {
  return Number(number?.match(/(\d+)\s*$/)?.[1] ?? 0) || 0;
}

/**
 * The numbers clients have seen from here: every invoice sent on its own, and a proposal's once the
 * proposal went out or something was paid on it. A draft that never went out isn't counted.
 */
async function sentNumbers() {
  const [proposals, own] = await Promise.all([
    supabaseAdmin.from("invoices").select("number, status, proposals(sent_at)"),
    supabaseAdmin.from("inquiry_invoices").select("number"),
  ]);
  if (proposals.error) throw new Error(proposals.error.message);
  if (own.error) throw new Error(own.error.message);
  const sentProposals = (proposals.data ?? []).filter(
    (row) =>
      row.status !== "unpaid" ||
      Boolean((row.proposals as { sent_at?: string | null } | null)?.sent_at),
  );
  return [...sentProposals, ...(own.data ?? [])].map((row) => countOf(row.number));
}

/** every number already on an invoice here, drafts too, so a new one never repeats one */
async function heldNumbers() {
  const [proposals, own] = await Promise.all([
    supabaseAdmin.from("invoices").select("number"),
    supabaseAdmin.from("inquiry_invoices").select("number"),
  ]);
  if (proposals.error) throw new Error(proposals.error.message);
  if (own.error) throw new Error(own.error.message);
  return new Set(
    [...(proposals.data ?? []), ...(own.data ?? [])].map((row) => countOf(row.number)),
  );
}

/**
 * The next invoice number: one past the highest in square (made there by hand too, so square's
 * SS-126 makes the next one here SS127), or one past the last sent from here when that's higher.
 * Drafts that never went out don't push it ahead, and a number a draft is holding is stepped over.
 * "SS127" here; square shows it as "SS-127".
 */
export async function claimInvoiceNumber() {
  const { highestSquareInvoiceNumber } = await import("./square.server");
  const [square, sent, held] = await Promise.all([
    highestSquareInvoiceNumber().catch((error: unknown) => {
      console.error("[invoice number] square's invoices couldn't be read:", error);
      return null;
    }),
    sentNumbers(),
    heldNumbers(),
  ]);
  // when square can't be read, stay past everything here so nothing is repeated
  const floor = square == null ? Math.max(0, ...held) : Math.max(square, 0, ...sent);
  let next = floor + 1;
  while (held.has(next)) next += 1;
  return invoiceTitle(String(next));
}

/**
 * A number typed in by hand, so it can match square: "751", "SS751" and "SS-751" all become SS751.
 * It can't already be on another invoice here. The invoice it's being kept on is left out.
 */
export async function typedInvoiceNumber(typed: string, keep: { invoiceId?: string | null } = {}) {
  const count = countOf(typed);
  if (!count || !/^\s*(ss)?[\s-]*\d+\s*$/i.test(typed))
    throw new Error("the invoice number should be digits, like 751 or SS-751.");
  const number = invoiceTitle(String(count));
  const variants = [number, `SS-${count}`, String(count)];
  const [proposals, own] = await Promise.all([
    supabaseAdmin.from("invoices").select("id, number").in("number", variants),
    supabaseAdmin.from("inquiry_invoices").select("id, number").in("number", variants),
  ]);
  const taken = [...(proposals.data ?? []), ...(own.data ?? [])].some(
    (row) => row.id !== keep.invoiceId,
  );
  if (taken) throw new Error(`${number} is already on another invoice.`);
  return number;
}
