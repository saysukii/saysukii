import {
  floralAgreementPlain,
  statementOfWork,
  type StatementOfWork,
} from "@/lib/floral-agreement";

type AgreementContext = {
  clientName: string;
  /** a brand or company client, with clientName as its point of contact */
  clientCompany?: string | null;
  contactName: string | null;
  projectTitle: string;
  eventDate: string | null;
  venue: string | null;
  totalCents: number;
  depositCents: number;
  proposalNumber: string;
  statement?: StatementOfWork | null | undefined;
};

function dollars(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * The agreement's text as it's kept with the proposal: the floral service agreement for an event,
 * or the floral concierge agreement when the statement of work is for floral concierge.
 */
export function buildAgreementContent(ctx: AgreementContext): string {
  const balance = Math.max(0, ctx.totalCents - ctx.depositCents);
  const work = statementOfWork({
    ...ctx.statement,
    flowers: ctx.statement?.flowers || ctx.projectTitle,
    eventWhen: ctx.statement?.eventWhen || ctx.eventDate || "",
    occasion: ctx.statement?.occasion || ctx.projectTitle,
    venue: ctx.statement?.venue || ctx.venue || "",
    delivery: ctx.statement?.delivery,
    taxes: ctx.statement?.taxes,
    rentals: ctx.statement?.rentals,
    rentalDeposit: ctx.statement?.rentalDeposit,
  });
  return floralAgreementPlain({
    ...work,
    clientName: ctx.clientName,
    clientCompany: ctx.clientCompany ?? null,
    total: dollars(ctx.totalCents),
    deposit: dollars(ctx.depositCents),
    balance: dollars(balance),
  });
}
