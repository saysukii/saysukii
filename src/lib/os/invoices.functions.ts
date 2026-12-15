import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireAccess } from "@/integrations/supabase/studio-auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { fillTemplate } from "@/lib/email-templates";
import { signatureName } from "@/lib/os/mail-signature";
import { inquiryProblem } from "@/lib/os/inquiry-lookup";

const item = z.object({
  name: z.string().trim().max(200),
  note: z.string().trim().max(500).nullable(),
  quantity: z.number().int().min(1).max(999),
  unit_cents: z.number().int().min(0).max(100_000_000),
  square_id: z.string().trim().max(120).nullable(),
  catalog_cents: z.number().int().min(0).nullable(),
});

/**
 * Bills a lead for an add-on or on its own: an arrangement, a delivery. The invoice gets its own page
 * in the app, and the client gets Sukii's letter from gmail with a button to it.
 */
export const sendInquiryInvoice = createServerFn({ method: "POST" })
  .middleware([requireAccess("inquiries")])
  .validator((input: unknown) =>
    z
      .object({
        inquiry_id: z.string().uuid(),
        items: z.array(item).min(1).max(40),
        courtesy_cents: z.number().int().min(0),
        /** the discount as a percentage, when it was given as one */
        discount_percent: z.number().min(0).max(100).nullable().optional(),
        /** the discount's name: "returning client" */
        discount_label: z.string().trim().max(80).nullable().optional(),
        /** card and apple pay carry the 4% convenience fee */
        card_fee: z.boolean().optional().default(false),
        pay_in_full: z.boolean(),
        letter: z.string().trim().min(1).max(8000),
        /** "Booking for … per approved proposal." */
        booking: z.string().trim().max(300).optional(),
        /** the saved subject, with {invoice} where the number goes */
        subject: z.string().trim().max(300).optional(),
        to: z.array(z.string().trim().email().max(200)).max(12).optional().default([]),
        cc: z.array(z.string().trim().email().max(200)).max(12).optional().default([]),
        /** typed in by hand to match square; empty takes the next in line */
        number: z.string().trim().max(20).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const subtotal = data.items.reduce((sum, line) => sum + line.unit_cents * line.quantity, 0);
    if (subtotal <= 0) throw new Error("add a price to the items first.");
    if (data.courtesy_cents >= subtotal)
      throw new Error("the courtesy discount has to stay under the total.");
    const total = subtotal - data.courtesy_cents;
    const dueNow = data.pay_in_full ? total : Math.round(total / 2);

    const found = await context.supabase
      .from("inquiries")
      .select("id, client_id, event_date, event_date_tbd, archived")
      .eq("id", data.inquiry_id)
      .maybeSingle();
    if (found.error) throw new Error(found.error.message);
    const problem = inquiryProblem(found.data, "send an invoice");
    if (problem || !found.data) throw new Error(problem ?? "");
    const inquiry = { data: found.data };
    const person = await context.supabase
      .from("clients")
      .select("name, email")
      .eq("id", inquiry.data.client_id)
      .single();
    if (person.error) throw new Error(person.error.message);
    if (!person.data.email)
      throw new Error("this client needs an email address before you can invoice them.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { claimInvoiceNumber, typedInvoiceNumber } =
      await import("@/lib/os/invoice-number.server");
    const number = data.number?.trim()
      ? await typedInvoiceNumber(data.number)
      : await claimInvoiceNumber();

    // the invoice gets its own page in the app, paid in the same pop-up as a proposal's;
    // square sees the payment as an itemized order numbered like the invoice (SS-751)
    const { createPublicToken } = await import("@/lib/os/crypto.server");
    const { publicOrigin } = await import("@/lib/os/proposals.functions");
    const { token } = createPublicToken();
    const pageUrl = `${publicOrigin()}/invoice/${token}`;

    const saved = await context.supabase.from("inquiry_invoices").insert({
      inquiry_id: data.inquiry_id,
      number,
      items: data.items as unknown as Json,
      subtotal_cents: subtotal,
      courtesy_cents: data.courtesy_cents,
      total_cents: total,
      due_now_cents: dueNow,
      pay_in_full: data.pay_in_full,
      access_token: token,
      booking: data.booking || null,
      card_fee: data.card_fee,
      discount_percent: data.discount_percent ?? null,
      discount_label: data.discount_label || null,
      public_url: pageUrl,
      status: "sent",
      created_by: context.profile.id,
    });
    if (saved.error) {
      throw new Error(
        /access_token|booking|payments/.test(saved.error.message)
          ? "Run the invoice pages migration in Supabase first."
          : /card_fee|discount_percent|discount_label/.test(saved.error.message)
            ? "Run the card fee and discounts migration in Supabase first."
            : saved.error.message,
      );
    }

    const { deliverLetter } = await import("@/lib/os/letter-send.server");
    try {
      await deliverLetter(context.supabase, {
        inquiryId: data.inquiry_id,
        body: `${fillTemplate(data.letter, { invoice: number })}\n\n[pay your invoice](${pageUrl})\n\n<3`,
        subject: fillTemplate(data.subject || "{invoice}", { invoice: number }),
        fresh: true,
        threadId: null,
        to: data.to,
        cc: data.cc,
        attachments: [],
        sender: signatureName(context.profile.full_name),
        createdBy: context.profile.id,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "gmail didn't answer";
      throw new Error(
        `${number} is saved, but the letter didn't send (${reason}). copy the pay link from the invoice tab.`,
      );
    }
    return { number, url: pageUrl };
  });

/**
 * The studio marks an add-on invoice paid when it came another way: zelle, a bank transfer, cash,
 * a check. It's kept on the invoice like a card payment, and the receipt (when asked for) names how.
 */
export const recordInvoicePayment = createServerFn({ method: "POST" })
  .middleware([requireAccess("inquiries")])
  .validator((input: unknown) =>
    z
      .object({
        invoice_id: z.string().uuid(),
        amount_cents: z.number().int().min(1).max(100_000_000),
        method: z.enum(["zelle", "bank", "cash", "check", "other"]),
        paid_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        note: z.string().trim().max(500).optional(),
        send_receipt: z.boolean().default(true),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("inquiry_invoices")
      .select("id, total_cents, paid_cents")
      .eq("id", data.invoice_id)
      .single();
    if (error) throw new Error(error.message);
    const owed = row.total_cents - row.paid_cents;
    if (data.amount_cents > owed) throw new Error("that's more than what's owed on it.");
    const { manualMethodLabel, paidOnMoment } = await import("@/lib/payment-methods");
    const { settleInquiryInvoicePayment } = await import("@/lib/os/invoice-paid.server");
    await settleInquiryInvoicePayment(
      row.id,
      {
        id: `manual-${crypto.randomUUID()}`,
        amount_money: { amount: data.amount_cents },
        updated_at: paidOnMoment(data.paid_on),
      },
      {
        baseCents: data.amount_cents,
        feeCents: 0,
        method: manualMethodLabel(data.method),
        sendReceipt: data.send_receipt,
      },
    );
    return { paid: data.amount_cents >= owed };
  });

/**
 * Cancels an add-on invoice nothing has been paid on: its page stops taking payments and tells the
 * client it was canceled. One sent through square's own page is canceled in square too. An invoice
 * with a payment on it isn't canceled here, since that money would need a refund first.
 */
export const cancelInquiryInvoice = createServerFn({ method: "POST" })
  .middleware([requireAccess("inquiries")])
  .validator((input: unknown) => z.object({ invoice_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("inquiry_invoices")
      .select("id, number, status, paid_cents, square_invoice_id, inquiry_id")
      .eq("id", data.invoice_id)
      .single();
    if (error) throw new Error(error.message);
    if (row.status === "canceled") return { number: row.number };
    if (row.paid_cents > 0 || row.status !== "sent") {
      throw new Error(
        `${row.number} has a payment on it, so it can't be canceled here. refund it in square first.`,
      );
    }

    if (row.square_invoice_id) {
      const { cancelSquareInvoice } = await import("@/lib/os/square.server");
      const status = await cancelSquareInvoice(row.square_invoice_id).catch(
        (squareError: unknown) => {
          const reason =
            squareError instanceof Error ? squareError.message : "square didn't answer";
          throw new Error(`square didn't cancel ${row.number} (${reason}). nothing changed.`);
        },
      );
      if (status === "PAID") {
        throw new Error(`${row.number} was just paid in square, so it stays.`);
      }
    }

    // only while it's still unpaid, so a payment landing at the same moment wins
    const { data: saved, error: saveError } = await context.supabase
      .from("inquiry_invoices")
      .update({ status: "canceled" })
      .eq("id", row.id)
      .eq("status", "sent")
      .eq("paid_cents", 0)
      .select("id");
    if (saveError) throw new Error(saveError.message);
    if (!saved?.length) throw new Error(`${row.number} was just paid, so it stays.`);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { refreshInquirySummarySafe } = await import("@/lib/os/inquiry-summary.server");
    await refreshInquirySummarySafe(supabaseAdmin, row.inquiry_id);
    return { number: row.number };
  });

/**
 * The number the next invoice would get, shown on the invoice and proposal tabs so the studio knows
 * it before sending. Only looked at: nothing is held, so it can still change if square moves first.
 */
export const peekNextInvoiceNumber = createServerFn({ method: "GET" })
  .middleware([requireAccess("inquiries")])
  .handler(async () => {
    const { claimInvoiceNumber } = await import("@/lib/os/invoice-number.server");
    return { number: await claimInvoiceNumber() };
  });
