import { clientCompany } from "@/lib/client-company";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouteContext, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Calendar,
  Check,
  FileText,
  Folder,
  MessageCircle,
  NotebookPen,
  Upload,
  User,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { TextShimmer } from "@/components/core/text-shimmer";
import { FloridaAddressPicker } from "@/components/inquiry/FloridaAddressPicker";
import { InquiryDatePicker } from "@/components/inquiry/InquiryDatePicker";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { markNames, PersonName, isPersonType } from "@/components/studio/PersonName";
import { PlaceLink } from "@/components/studio/PlaceLink";
import {
  fileContentType,
  inquiryHoldDates,
  isVenueTbd,
  studioFileKey,
} from "@/lib/os/inquiry-holds";
import { mailRecord, replyAllPeople, uniqueMails } from "@/lib/os/mail-people";
import { noteWriter, signatureName } from "@/lib/os/mail-signature";
import { fileLinkOld } from "@/lib/app-file-link";
import { convenienceFee } from "@/lib/convenience-fee";
import { DiscountField } from "@/components/inquiry/lead/discount-field";
import { discountCents, discountPercent, type DiscountMode } from "@/lib/discount";
import { fillTemplate } from "@/lib/email-templates";
import { applyTemplate } from "@/lib/os/mail-templates";
import { useEmailTemplates } from "@/lib/os/use-email-templates";
import type { InquiryMessageRow, InquiryStatus } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import {
  getDevPreviewInquiryWorkspace,
  previewArchiveInquiry,
  previewReviewDecision,
  previewSetInquiryStatus,
} from "@/lib/dev-preview";
import {
  markPreviewProposalSent,
  onPreviewProposalsChange,
  previewProposalForInquiry,
  previewTokenFor,
  readPreviewProposal,
  payPreviewProposal,
  clearPreviewProposal,
  savePreviewProposal,
  updatePreviewProposalTerms,
} from "@/lib/preview-proposals";
import {
  STATEMENT_FIELDS,
  courtesyFromNotes,
  discountFromNotes,
  fileNameFromNotes,
  floralPackageName,
  statementFromNotes,
  statementOfWork,
  type StatementOfWork,
} from "@/lib/floral-agreement";
import { invoiceTitle } from "@/lib/invoice-title";
import {
  CONCIERGE_EVENT_TYPE,
  CONCIERGE_LABEL,
  AGREEMENT_LETTER,
  CONCIERGE_LETTER,
  CONCIERGE_PAPER,
  CONCIERGE_STATEMENT,
  conciergeCanSplit,
  CONCIERGE_SPLIT_DAYS,
  conciergeDetails,
} from "@/lib/concierge";
import { ConciergeDetailsFields } from "@/components/inquiry/lead/concierge-details";
import {
  dollarsToCents,
  ensureProposalLink,
  formatDollarInput,
  proposalCards,
  PROPOSAL_MAX_BYTES,
  PROPOSAL_ORIGIN,
  PROPOSAL_TOO_BIG,
  proposalLink,
  proposalOrigin,
  proposalSlug,
  readFileDataUrl,
} from "@/lib/proposal-link";
import { formatDateNumeric, formatMoneyExact } from "@/lib/money";
import { formatPhone, typePhone } from "@/lib/phone";
import {
  EMPTY_INVOICE_DRAFT,
  PREVIEW_CATALOG,
  invoiceItemsTotal,
  keepInvoiceDraft,
  loadInvoiceDraft,
  type InvoiceDraft,
} from "@/lib/invoice-items";
import {
  cancelInquiryInvoice,
  peekNextInvoiceNumber,
  recordInvoicePayment,
  sendInquiryInvoice,
} from "@/lib/os/invoices.functions";
import { listSquareItems } from "@/lib/os/square-catalog.functions";
import {
  EVENT_LABEL,
  PIPELINE_PATH,
  boardStageId,
  confidenceLabel,
  formLine,
  inquiryAnswers,
  inquiryTime,
  recordSlug,
  sourceExcerpt,
} from "@/lib/os/inquiry-desk";
import { saveClient } from "@/lib/os/clients.functions";
import { isReviewCandidate } from "@/lib/os/inquiry-detection";
import {
  addInquiryMessage,
  attachInquiryFile,
  freshInquiryFileLink,
  cancelScheduledLetter,
  deleteInquiryNote,
  removeInquiryFile,
  getInquiryWorkspace,
  reviewDetectedInquiry,
  setInquiryStatus,
  updateInquiryMoment,
  updateInquiryNote,
} from "@/lib/os/inquiries.functions";
import { fillLetterWords } from "@/lib/letter-words";
import {
  clearProposal,
  importProposalPdf,
  recordProposalPayment,
  sendBalanceInvoice,
  shareProposal,
} from "@/lib/os/proposals.functions";
import { paidOnMoment } from "@/lib/payment-methods";
import { MarkPaidDialog, type MarkedPayment } from "@/components/inquiry/lead/mark-paid";
import { useDevPreview } from "@/lib/use-dev-preview";
import { cn } from "@/lib/utils";
import {
  type DraftFile,
  type HeldLetter,
  type LetterFile,
  LetterPreview,
  ThreadComposer,
  MailPeople,
} from "@/components/inquiry/lead/composer";
import { GrowBox } from "@/components/inquiry/lead/grow-box";
import { NoteList, MailFace } from "@/components/inquiry/lead/thread";
import {
  type ItemCatalog,
  type SentInvoice,
  InvoiceNumberField,
  InvoicePreview,
  PacketPreview,
  SignedPacket,
  type SignedPacketState,
} from "@/components/inquiry/lead/invoice";
import {
  PROPOSAL_THREAD,
  formatSendAt,
  latestMailThread,
  threadBase,
  firstName,
  problemText,
  copyText,
  writeClipboard,
  mailStamp,
  INVOICE_STATUS,
} from "@/components/inquiry/lead/helpers";

type Focus = "conversation" | "proposal" | "invoice" | "files" | "note";
export type LeadSurface = "full" | "job" | "mail" | "notes" | "activity" | "rail";

function MomentEdit({
  label,
  value,
  placeholder,
  onSave,
  map = false,
}: {
  label: string;
  value: string;
  placeholder: string;
  onSave: (next: string) => void;
  map?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <div>
      <dt>{label}</dt>
      <dd className="studio-fact-edit">
        <input
          className="studio-fact-input"
          value={draft}
          placeholder={placeholder}
          aria-label={label}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => {
            if (draft.trim() !== value.trim()) onSave(draft.trim());
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
        />
        {map && value ? <PlaceLink place={value}>map</PlaceLink> : null}
      </dd>
    </div>
  );
}

const shimmer = "[--base-color:#ff4d94] [--base-gradient-color:#ff1493]";

function AnswerField({
  label,
  value,
  wide = false,
  lines = false,
}: {
  label: string;
  value: string;
  wide?: boolean | undefined;
  lines?: boolean | undefined;
}) {
  return (
    <label className={cn("studio-ask-field", wide && "studio-ask-span")}>
      <span className="studio-ask-label">{label}</span>
      {lines ? <textarea readOnly value={value} /> : <input readOnly value={value} />}
    </label>
  );
}

function ShimmerLabel({ children }: { children: string }) {
  return (
    <TextShimmer duration={1.2} className={shimmer}>
      {children}
    </TextShimmer>
  );
}

function outgoingChannel(
  surface: LeadSurface,
  activityTab: "messages" | "notes",
  channel: "email" | "note",
): "email" | "note" {
  if (surface === "notes" || surface === "rail") return "note";
  if (surface === "mail") return "email";
  if (surface === "activity") return activityTab === "notes" ? "note" : "email";
  return channel;
}

function RecordHello({
  title,
  note,
  actions,
}: {
  title: string;
  note: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="studio-home-hello">
      <div>
        <Link
          to="/pipeline"
          activeOptions={{ exact: true }}
          className="studio-record-back"
          aria-label="back to the book"
        >
          <ArrowLeft aria-hidden="true" strokeWidth={1.5} />
        </Link>
        <h1>{title}</h1>
        <p>{note}</p>
      </div>
      {actions ? <div className="studio-home-hello-go">{actions}</div> : null}
    </header>
  );
}

/**
 * The event's own name, under the client's: what the job is called, so it carries over as the
 * production's name when it's booked. Saved when you click away.
 */
/**
 * The record's title: the client's name until the studio names the job. Typing here names this
 * inquiry (and its production), never the client: their details stay as they are.
 */
function RecordTitle({
  value,
  clientName,
  onSave,
}: {
  /** the job's own name, when it has one */
  value: string;
  clientName: string;
  onSave: (next: string) => void;
}) {
  const shown = value.trim() || clientName;
  const [draft, setDraft] = useState(shown);
  return (
    <label className="studio-record-title">
      <span className="sr-only">name this inquiry</span>
      <input
        value={draft}
        maxLength={120}
        placeholder={clientName || "name this inquiry"}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          const next = draft.trim();
          // left empty, or back to the client's name: it follows the client's name again
          const named = next && next !== clientName.trim() ? next : "";
          if (!named) setDraft(clientName);
          if (named !== value.trim()) onSave(named);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            setDraft(shown);
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

function RecordMast({
  title,
  date,
  time,
  place,
  below,
}: {
  title: ReactNode;
  date: string;
  time: string;
  place: string;
  /** under the title */
  below?: ReactNode;
}) {
  const when = [date, time].filter(Boolean).join(" · ");
  return (
    <header className="studio-home-hello is-beside">
      <div>
        <RecordBack />
        <h1>{title}</h1>
        {below}
      </div>
      {when || place ? (
        <p className="studio-hello-meta">
          {when ? <span>{when}</span> : null}
          {place ? <span>{place}</span> : null}
        </p>
      ) : null}
    </header>
  );
}

function RecordBack() {
  return (
    <Link
      to="/pipeline"
      activeOptions={{ exact: true }}
      className="studio-record-back"
      aria-label="back to the book"
    >
      <ArrowLeft aria-hidden="true" strokeWidth={1.5} />
    </Link>
  );
}

export function InquiryLeadPane({ id, surface = "full" }: { id: string; surface?: LeadSurface }) {
  const devPreview = useDevPreview();
  const { template: emailTemplate } = useEmailTemplates();
  const proposalTemplate = emailTemplate("proposal");
  const navigate = useNavigate();
  const { profile } = useRouteContext({ from: "/_authenticated" });
  const queryClient = useQueryClient();
  const fetchWorkspace = useServerFn(getInquiryWorkspace);
  const sendMessage = useServerFn(addInquiryMessage);
  const unscheduleLetter = useServerFn(cancelScheduledLetter);
  const reviseNote = useServerFn(updateInquiryNote);
  const dropNote = useServerFn(deleteInquiryNote);
  const importProposal = useServerFn(importProposalPdf);
  const shareProposalLink = useServerFn(shareProposal);
  const clearProposalFn = useServerFn(clearProposal);
  const [confirmClear, setConfirmClear] = useState(false);
  const saveFile = useServerFn(attachInquiryFile);
  const freshFileLink = useServerFn(freshInquiryFileLink);
  const dropFile = useServerFn(removeInquiryFile);
  const updateStatus = useServerFn(setInquiryStatus);
  const saveMomentFields = useServerFn(updateInquiryMoment);
  const reviewCandidate = useServerFn(reviewDetectedInquiry);
  const submitClient = useServerFn(saveClient);
  const [clientFormOpen, setClientFormOpen] = useState(false);
  // a brand or company client: the company, with the client's name as its point of contact
  const [clientForm, setClientForm] = useState({ name: "", email: "", phone: "", company: "" });
  const mailScroll = useRef<HTMLDivElement>(null);
  // "#proposal" on the address opens the proposal tab, as the what's new tour does
  const hash = useRouterState({ select: (state) => state.location.hash });
  const [focus, setFocus] = useState<Focus>(() =>
    hash === "proposal" ? "proposal" : hash === "invoice" ? "invoice" : "conversation",
  );
  useEffect(() => {
    if (hash === "proposal") setFocus("proposal");
    // "#invoice" opens the invoice tab, as the what's new tour does
    if (hash === "invoice") setFocus("invoice");
  }, [hash, id]);
  const channel: "email" | "note" = surface === "notes" || surface === "rail" ? "note" : "email";
  const [activityTab, setActivityTab] = useState<"messages" | "notes">("messages");
  const [draft, setDraft] = useState("");
  const [letterFiles, setLetterFiles] = useState<DraftFile[]>([]);
  const [letterSendAt, setLetterSendAt] = useState("");
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [localMessages, setLocalMessages] = useState<InquiryMessageRow[]>([]);
  const [moreTo, setMoreTo] = useState<string[]>([]);
  const [copyTo, setCopyTo] = useState<string[]>([]);
  const [noteBodies, setNoteBodies] = useState<Record<string, string>>({});
  const [removedNotes, setRemovedNotes] = useState<string[]>([]);
  const [threadKey, setThreadKey] = useState<string | null>(null);
  const [placeDraft, setPlaceDraft] = useState<string | null>(null);
  const [dateDraft, setDateDraft] = useState<{
    event_date: string | null;
    event_date_tbd: boolean;
  } | null>(null);
  const [startingThread, setStartingThread] = useState(false);
  const [namingThread, setNamingThread] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const threadRef = useRef({
    fresh: false,
    subject: "",
    threadId: null as string | null,
    base: "",
  });
  const [localFiles, setLocalFiles] = useState<Array<{ id: string; name: string; file: File }>>([]);
  const [fileToRemove, setFileToRemove] = useState<{ id: string; name: string } | null>(null);
  const [removingFile, setRemovingFile] = useState<string | null>(null);
  const [openable, setOpenable] = useState<Record<string, string>>({});
  const [fileOver, setFileOver] = useState(false);
  const [proposalHref, setProposalHref] = useState<string | null>(null);
  // the proposal's own token; the link the client sees carries their name
  const proposalKey = useRef<string | null>(null);
  const [proposalFile, setProposalFile] = useState<File | null>(null);
  const importedFile = useRef<File | null>(null);
  const localProposalUrl = useMemo(
    () => (proposalFile ? URL.createObjectURL(proposalFile) : ""),
    [proposalFile],
  );
  useEffect(() => {
    if (!localProposalUrl) return;
    return () => URL.revokeObjectURL(localProposalUrl);
  }, [localProposalUrl]);
  const [keptPdfUrl, setKeptPdfUrl] = useState("");
  const [proposalName, setProposalName] = useState("");
  const [proposalOver, setProposalOver] = useState(false);
  const [proposalAmount, setProposalAmount] = useState("");
  // the proposal's invoice number, typed in by hand to match square; empty keeps the one it has
  const [proposalInvoiceNo, setProposalInvoiceNo] = useState("");
  const proposalInvoiceField = proposalInvoiceNo ? { invoice_number: proposalInvoiceNo } : {};
  const [proposalCourtesy, setProposalCourtesy] = useState("");
  const [proposalPay, setProposalPay] = useState<"deposit" | "full">("deposit");
  // the 4% convenience fee on card payments is the studio's choice, proposal by proposal
  const [proposalFee, setProposalFee] = useState(false);
  const [proposalDiscountMode, setProposalDiscountMode] = useState<DiscountMode>("amount");
  const [proposalDiscountName, setProposalDiscountName] = useState("");
  // the discount's name and percentage go with the proposal, so its invoice reads "returning client (10%)"
  const proposalDiscountFields = {
    discount_label: proposalDiscountName.trim() || null,
    discount_percent: proposalDiscountMode === "percent" ? discountPercent(proposalCourtesy) : null,
  };
  /** the discount in cents: dollars as typed, or a percentage of the amount */
  const proposalDiscount = (list: number | null | undefined) =>
    discountCents(proposalCourtesy, proposalDiscountMode, list ?? null);
  const [markPaid, setMarkPaid] = useState<{
    kind: "proposal" | "invoice";
    id: string | null;
    title: string;
    dueCents: number;
  } | null>(null);
  const [work, setWork] = useState<StatementOfWork>(() => statementOfWork());
  const [proposalError, setProposalError] = useState("");
  const [proposalBusy, setProposalBusy] = useState(false);
  const [proposalShare, setProposalShare] = useState(false);
  const [shareMenu, setShareMenu] = useState(false);
  const [packetOpen, setPacketOpen] = useState(false);
  const [invoiceShare, setInvoiceShare] = useState(false);
  const [invoiceView, setInvoiceView] = useState(false);
  // the proposal and invoice letters, as edited in their previews before they send
  const [proposalWords, setProposalWords] = useState<{ subject: string; text: string } | null>(
    null,
  );
  const [invoiceWords, setInvoiceWords] = useState<string | null>(null);
  const [packetKind, setPacketKind] = useState<"proposal" | "agreement" | "invoice">("proposal");
  const [copiedLink, setCopiedLink] = useState(false);
  const copiedTimer = useRef<number | null>(null);
  const proposalSeeded = useRef(false);
  const workSeeded = useRef(false);
  const proposalDirty = useRef(false);
  const savingProposal = useRef(false);
  const keptPdfPath = useRef("");
  const keepProposal = useRef<() => void>(() => {});

  const { data, dataUpdatedAt, isPending, isError } = useQuery({
    queryKey: ["os", "inquiry-workspace", id, devPreview],
    queryFn: () =>
      devPreview ? getDevPreviewInquiryWorkspace(id) : fetchWorkspace({ data: { id } }),
  });
  const inquiryId = data?.inquiry.id ?? id;

  // locally, a preview proposal moving in another tab (accepted, signed, paid) refreshes this one
  useEffect(() => {
    if (!devPreview) return;
    return onPreviewProposalsChange(() => {
      void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace"] });
      void queryClient.invalidateQueries({ queryKey: ["inquiry-pipeline"] });
    });
  }, [devPreview, queryClient]);

  useEffect(() => {
    setThreadKey(null);
    setStartingThread(false);
    proposalSeeded.current = false;
    workSeeded.current = false;
    proposalDirty.current = false;
    emptyProposal();
    setMoreTo([]);
    setCopyTo([]);
  }, [data?.inquiry.id]);

  /** The proposal panel back to its first, empty state. */
  function emptyProposal() {
    importedFile.current = null;
    keptPdfPath.current = "";
    setKeptPdfUrl("");
    setProposalFile(null);
    setProposalName("");
    setProposalHref(null);
    proposalKey.current = null;
    setProposalAmount("");
    setProposalInvoiceNo("");
    setProposalCourtesy("");
    setProposalPay("deposit");
    setProposalError("");
  }

  // the balance invoice, sent by hand: a look at the letter first, then the send
  const balanceInvoiceFn = useServerFn(sendBalanceInvoice);
  const recordProposalPaymentFn = useServerFn(recordProposalPayment);
  const recordInvoicePaymentFn = useServerFn(recordInvoicePayment);
  const cancelInvoiceFn = useServerFn(cancelInquiryInvoice);
  const [balanceLetter, setBalanceLetter] = useState<{
    proposalId: string;
    to: string;
    html: string;
    words: string;
  } | null>(null);
  const balanceInvoice = useMutation({
    mutationFn: (input: { proposalId: string; send: boolean; body?: string }) =>
      balanceInvoiceFn({
        data: {
          proposal_id: input.proposalId,
          send: input.send,
          ...(input.body ? { body: input.body } : {}),
        },
      }),
    onSuccess: (result, input) => {
      if (!result.sent) {
        setBalanceLetter({
          proposalId: input.proposalId,
          to: result.to,
          html: result.html,
          words: result.words,
        });
        return;
      }
      setBalanceLetter(null);
      toast.success(`invoice sent to ${result.to}`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const clearOffer = useMutation({
    mutationFn: async () => {
      if (devPreview) {
        clearPreviewProposal(inquiryId);
        return { cleared: true };
      }
      return clearProposalFn({ data: { inquiry_id: inquiryId } });
    },
    onSuccess: () => {
      setConfirmClear(false);
      emptyProposal();
      proposalSeeded.current = true;
      void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
      void queryClient.invalidateQueries({ queryKey: ["inquiry-pipeline"] });
      toast.success("proposal cleared");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  useEffect(() => {
    if (!proposalDirty.current) return;
    const freshFile = Boolean(proposalFile && proposalFile !== importedFile.current);
    const timer = window.setTimeout(() => keepProposal.current(), freshFile ? 0 : 400);
    return () => window.clearTimeout(timer);
  }, [
    proposalAmount,
    proposalInvoiceNo,
    proposalCourtesy,
    proposalDiscountMode,
    proposalDiscountName,
    proposalPay,
    proposalFee,
    work,
    proposalFile,
  ]);

  useEffect(() => {
    const flush = () => {
      if (proposalDirty.current) keepProposal.current();
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  useEffect(() => {
    if (!data?.slug || data.slug === id) return;
    // the tab asked for on the address ("#proposal") comes along to the named address
    void navigate({
      to: "/pipeline/$id",
      params: { id: data.slug },
      replace: true,
      ...(hash ? { hash } : {}),
    });
  }, [data?.slug, id, navigate, hash]);

  useEffect(() => {
    if (!data || typeof window === "undefined") return;
    const stored =
      data.proposals.find((item) => ("pdf_path" in item && item.pdf_path) || item.total_cents) ??
      data.proposals[0];
    const preview = previewProposalForInquiry(data.inquiry.id);
    const token =
      (stored && "access_token" in stored && typeof stored.access_token === "string"
        ? stored.access_token
        : null) ??
      preview?.token ??
      null;
    const slug =
      (stored && "slug" in stored && typeof stored.slug === "string" ? stored.slug : null) ??
      (preview && preview.token === token ? proposalSlug(preview.clientName) : null);
    if (token) {
      proposalKey.current = token;
      setProposalHref(
        slug
          ? proposalLink(proposalOrigin(), slug)
          : `${proposalOrigin()}/proposal/${encodeURIComponent(token)}`,
      );
    }
    const pdfUrl =
      stored && "pdf_url" in stored && typeof stored.pdf_url === "string" ? stored.pdf_url : "";
    const pdfPath =
      stored && "pdf_path" in stored && typeof stored.pdf_path === "string" ? stored.pdf_path : "";
    if (pdfUrl) setKeptPdfUrl((current) => current || pdfUrl);
    if (pdfPath) keptPdfPath.current = pdfPath;
    if (proposalSeeded.current) return;
    const notes =
      stored && "notes" in stored && typeof stored.notes === "string" ? stored.notes : null;
    const savedWork = preview?.work ?? statementFromNotes(notes);
    const total = preview?.totalCents ?? stored?.total_cents ?? 0;
    const fileName =
      fileNameFromNotes(notes) ||
      preview?.fileName ||
      (preview?.pdfDataUrl || stored?.pdf_path ? "proposal.pdf" : "");
    if (!fileName && !total && !savedWork) return;
    const courtesy = preview?.courtesyCents ?? courtesyFromNotes(notes);
    const depositCents = preview?.depositCents ?? stored?.deposit_amount_cents;
    proposalSeeded.current = true;
    if (fileName) setProposalName(fileName);
    if (total > 0) {
      setProposalAmount(formatDollarInput(String((total + courtesy) / 100)));
      setProposalCourtesy(courtesy > 0 ? formatDollarInput(String(courtesy / 100)) : "");
      setProposalPay(depositCents != null && depositCents >= total ? "full" : "deposit");
    }
    setProposalFee(
      preview
        ? Boolean(preview.cardFee)
        : Boolean(stored && "card_fee" in stored && stored.card_fee),
    );
    const discount = preview
      ? { label: preview.courtesyNote ?? null, percent: preview.discountPercent ?? null }
      : discountFromNotes(notes);
    setProposalDiscountName(discount.label ?? "");
    if (discount.percent && courtesy > 0) {
      setProposalDiscountMode("percent");
      setProposalCourtesy(String(discount.percent));
    }
  }, [data]);

  useEffect(() => {
    if (!data || workSeeded.current) return;
    workSeeded.current = true;
    const preview = previewProposalForInquiry(data.inquiry.id);
    const stored = data.proposals.find((item) => "notes" in item && item.notes);
    const saved =
      preview?.work ?? statementFromNotes(stored && "notes" in stored ? stored.notes : null);
    const occasion = EVENT_LABEL[data.inquiry.event_type];
    const when = data.inquiry.event_date_tbd
      ? "tbd"
      : [formatDateNumeric(data.inquiry.event_date), inquiryTime(data.inquiry.message)]
          .filter(Boolean)
          .join(" · ");
    // floral concierge books by the month from its start date, as an agreement and invoice unless
    // the studio adds a proposal
    if (data.inquiry.event_type === CONCIERGE_EVENT_TYPE && !saved?.service) {
      // floral concierge starts on pay in full; 50 / 50 is a tap away
      if (!saved) setProposalPay("full");
      setWork(
        statementOfWork({
          ...saved,
          flowers: saved?.flowers || "floral concierge",
          occasion: CONCIERGE_LABEL,
          venue: saved?.venue || data.inquiry.venue_text || "",
          service: "concierge",
          startDate: data.inquiry.event_date ?? undefined,
          agreementOnly: !saved,
          // account type and frequency start unset: the studio chooses them
          details: conciergeDetails(),
        }),
      );
      return;
    }
    setWork(
      saved
        ? statementOfWork(saved)
        : statementOfWork({
            flowers: occasion,
            eventWhen: when,
            occasion,
            venue: data.inquiry.venue_text ?? "",
          }),
    );
  }, [data]);

  // floral concierge is saved as pay in full: with a $1,000+ month, the client can pick 50 / 50
  // on the invoice
  useEffect(() => {
    if (data?.inquiry.event_type === CONCIERGE_EVENT_TYPE && proposalPay !== "full")
      setProposalPay("full");
  }, [data, proposalPay]);

  useEffect(() => {
    if (!workSeeded.current) return;
    const token = proposalKey.current ?? "";
    if (!token.startsWith("preview_")) return;
    const cents = dollarsToCents(proposalAmount);
    const courtesy = proposalDiscount(cents);
    if (!cents) return;
    const net = Math.max(0, cents - courtesy);
    updatePreviewProposalTerms(
      token,
      net,
      proposalPay === "full" ? 100 : 50,
      work,
      courtesy,
      proposalFee,
      {
        label: proposalDiscountFields.discount_label,
        percent: proposalDiscountFields.discount_percent,
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    proposalHref,
    proposalAmount,
    proposalCourtesy,
    proposalDiscountMode,
    proposalDiscountName,
    proposalPay,
    proposalFee,
    work,
  ]);

  const viewedAtByToken = useMemo(() => {
    const views: Record<string, string> = {};
    for (const item of data?.proposals ?? []) {
      const token =
        "access_token" in item && typeof item.access_token === "string" ? item.access_token : "";
      const viewed =
        "viewed_at" in item && typeof item.viewed_at === "string" ? item.viewed_at : "";
      const slug = "slug" in item && typeof item.slug === "string" ? item.slug : "";
      if (token && viewed) views[token] = viewed;
      if (slug && viewed) views[slug] = viewed;
    }
    if (data && typeof window !== "undefined") {
      const preview = previewProposalForInquiry(data.inquiry.id);
      if (preview?.token && preview.viewedAt) {
        views[preview.token] = preview.viewedAt;
        views[proposalSlug(preview.clientName)] = preview.viewedAt;
      }
    }
    return views;
  }, [data]);

  const saveMoment = useMutation({
    mutationFn: async (patch: {
      event_name?: string;
      venue_text?: string;
      budget_range?: string;
      event_date?: string | null;
      event_date_tbd?: boolean;
    }) => {
      const inquiryId = data?.inquiry.id;
      if (!inquiryId) return;
      if (patch.event_date !== undefined || patch.event_date_tbd !== undefined) {
        setDateDraft({
          event_date: patch.event_date_tbd ? null : (patch.event_date ?? null),
          event_date_tbd: Boolean(patch.event_date_tbd),
        });
      }
      if (devPreview) return;
      await saveMomentFields({ data: { id: inquiryId, ...patch } });
    },
    onSuccess: () => {
      if (!devPreview)
        void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const move = useMutation({
    mutationFn: (args: { status: InquiryStatus; closed_reason?: string }) => {
      if (devPreview) {
        if (args.status === "closed") {
          previewArchiveInquiry(inquiryId);
          return Promise.resolve({ ok: true as const });
        }
        previewSetInquiryStatus(inquiryId, args.status);
        return Promise.resolve({ ok: true as const });
      }
      return updateStatus({
        data: { id: inquiryId, status: args.status, closed_reason: args.closed_reason ?? "" },
      });
    },
    onSuccess: async (_result, args) => {
      setConfirmArchive(false);
      void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
      void queryClient.invalidateQueries({ queryKey: ["inquiry-pipeline"] });
      void queryClient.invalidateQueries({ queryKey: ["inquiry-dashboard"] });
      if (args.status === "closed") {
        toast.success("inquiry archived");
        await navigate({ to: "/pipeline" });
        return;
      }
      toast.success("lead updated");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const review = useMutation({
    mutationFn: async (decision: "approve" | "dismiss") => {
      if (devPreview) {
        previewReviewDecision(inquiryId, decision);
        return { ok: true as const, decision };
      }
      return reviewCandidate({ data: { id: inquiryId, decision } });
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
      void queryClient.invalidateQueries({ queryKey: ["inquiry-pipeline"] });
      void queryClient.invalidateQueries({ queryKey: ["inquiry-dashboard"] });
      if (result.decision === "dismiss") {
        toast.success("left off the book");
        void navigate({ to: "/pipeline" });
        return;
      }
      toast.success("in the book — waiting");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const keepClient = useMutation({
    mutationFn: async () => {
      const current = data?.client;
      if (!current) throw new Error("this client could not be opened.");
      const name = clientForm.name.trim();
      const email = clientForm.email.trim();
      if (!name || !email) throw new Error("name and email hold the record.");
      if (devPreview) {
        toast.message("preview mode — client not saved");
        return current;
      }
      return submitClient({
        data: {
          id: current.id,
          name,
          email,
          phone: clientForm.phone,
          organization: clientForm.company.trim() || null,
          type: current.type,
          source: current.source,
          notes: current.notes,
        },
      });
    },
    onSuccess: () => {
      if (!devPreview) toast.success("client updated");
      setClientFormOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
      void queryClient.invalidateQueries({ queryKey: ["os", "clients"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const post = useMutation({
    mutationFn: async ({
      body,
      sendAt,
      fresh,
      subject,
      attachments = [],
    }: {
      body: string;
      sendAt?: string;
      fresh?: boolean;
      subject?: string;
      attachments?: LetterFile[];
    }) => {
      const text = body.trim();
      if (!text) throw new Error("write a note first");
      const asChannel =
        surface === "full"
          ? focus === "note" && !fresh
            ? "note"
            : "email"
          : outgoingChannel(surface, activityTab, channel);
      const when = sendAt ? new Date(sendAt) : new Date();
      if (sendAt && Number.isNaN(when.getTime())) throw new Error("pick a time to send");
      const people = mailRecord(uniqueMails([data?.client?.email, ...moreTo]), copyTo);
      const thread = fresh
        ? { fresh: true, subject: subject?.trim() ?? "", threadId: null as string | null, base: "" }
        : threadRef.current;
      if (asChannel === "email" && !people.to.length) throw new Error("add an email.");
      if (devPreview) {
        for (const card of proposalCards(text).cards) {
          const token = previewTokenFor(card.key);
          if (token) markPreviewProposalSent(token);
        }
        if (asChannel === "email" && thread.fresh && !thread.subject) {
          throw new Error("add a subject for the new conversation.");
        }
        const subject =
          asChannel === "email"
            ? thread.fresh
              ? thread.subject
              : thread.base && thread.base !== "conversation"
                ? `Re: ${thread.base}`
                : "from say sukii"
            : null;
        setLocalMessages((current) => [
          ...current,
          {
            id: crypto.randomUUID(),
            inquiry_id: inquiryId,
            direction: asChannel === "email" ? "outbound" : "note",
            channel: asChannel,
            subject,
            body: text,
            from_address: asChannel === "email" ? "info@saysukii.com" : null,
            to_address:
              people.cc.length || people.to.length > 1
                ? people.line
                : (data?.client?.email ?? people.to[0] ?? null),
            gmail_message_id: asChannel === "email" ? `preview-out-${Date.now()}` : null,
            gmail_thread_id:
              asChannel === "email"
                ? thread.fresh
                  ? `thread-${crypto.randomUUID()}`
                  : (thread.threadId ?? "preview-thread")
                : null,
            author: asChannel === "email" ? signatureName(profile.full_name) : noteWriter(profile),
            sent_at: when.toISOString(),
            status: sendAt ? "queued" : "sent",
            created_by: profile.id,
            created_at: new Date().toISOString(),
          },
        ]);
        return {
          ok: true as const,
          channel: asChannel,
          scheduled: Boolean(sendAt),
          when: sendAt ?? "",
          opened: thread.fresh ? thread.subject : "",
        };
      }
      if (asChannel === "email" && thread.fresh && !thread.subject) {
        throw new Error("add a subject for the new conversation.");
      }
      const sent = await sendMessage({
        data: {
          inquiry_id: inquiryId,
          channel: asChannel,
          body: text,
          subject: thread.fresh ? thread.subject : "",
          fresh: thread.fresh,
          thread_id: thread.fresh ? null : thread.threadId,
          ...(asChannel === "email" ? { to: people.to, cc: people.cc, attachments } : {}),
          ...(asChannel === "email" && sendAt ? { send_at: when.toISOString() } : {}),
        },
      });
      const scheduled = "scheduled" in sent && sent.scheduled === true;
      return {
        ...sent,
        channel: asChannel,
        scheduled,
        when: sendAt ?? "",
        opened: thread.fresh ? thread.subject : "",
      };
    },
    onSuccess: (result) => {
      setDraft("");
      if (result.opened) {
        setFocus("conversation");
        setThreadKey(result.opened.toLowerCase());
        setStartingThread(false);
        setNamingThread(false);
        setNewSubject("");
      } else if (threadRef.current.fresh) {
        setThreadKey(threadRef.current.subject.toLowerCase());
        setStartingThread(false);
        setNamingThread(false);
        setNewSubject("");
      }
      if (result.scheduled) toast.message(`scheduled for ${formatSendAt(result.when)}`);
      else if (result.channel === "email") toast.success("sent");
      else toast.success("note kept on the lead");
      void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
      void queryClient.invalidateQueries({ queryKey: ["inquiry-pipeline"] });
      void queryClient.invalidateQueries({ queryKey: ["inquiry-dashboard"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  /** a payment that came another way, kept like a card payment */
  const markPaidMutation = useMutation({
    mutationFn: async (payment: MarkedPayment) => {
      const target = markPaid;
      if (!target) return { preview: false };
      if (devPreview || !target.id) {
        // the local preview keeps it in this browser
        if (target.kind === "proposal") {
          const token = proposalKey.current ?? "";
          if (token.startsWith("preview_")) {
            payPreviewProposal(token, payment.method, paidOnMoment(payment.paidOn));
          }
        } else {
          setPreviewInvoices((current) =>
            current.map((row) => {
              if (row.id !== target.id) return row;
              const paid = row.paid_cents + payment.amountCents;
              return {
                ...row,
                paid_cents: paid,
                status: paid >= row.total_cents ? "paid" : "deposit_paid",
              };
            }),
          );
        }
        return { preview: true };
      }
      const fields = {
        amount_cents: payment.amountCents,
        method: payment.method,
        paid_on: payment.paidOn,
        ...(payment.note ? { note: payment.note } : {}),
        send_receipt: payment.sendReceipt,
      };
      if (target.kind === "proposal") {
        await recordProposalPaymentFn({ data: { proposal_id: target.id, ...fields } });
      } else {
        await recordInvoicePaymentFn({ data: { invoice_id: target.id, ...fields } });
      }
      return { preview: false };
    },
    onSuccess: (result) => {
      setMarkPaid(null);
      toast.success(result.preview ? "marked paid · preview" : "marked paid");
      void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  /** the invoice whose cancel is being asked about, and the ones canceled in the local preview */
  const [cancelAsk, setCancelAsk] = useState<string | null>(null);
  const [previewCanceled, setPreviewCanceled] = useState<string[]>([]);
  const cancelInvoiceMutation = useMutation({
    mutationFn: async (invoice: { id: string; number: string }) => {
      if (devPreview) {
        setPreviewCanceled((current) => [...current, invoice.id]);
        return { number: invoice.number, preview: true };
      }
      const result = await cancelInvoiceFn({ data: { invoice_id: invoice.id } });
      return { number: result.number, preview: false };
    },
    onSuccess: (result) => {
      setCancelAsk(null);
      toast.success(`${result.number} canceled${result.preview ? " · preview" : ""}`);
      void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const sendHold = useRef<{ timer: number; run: () => void; undo: () => void } | null>(null);
  const [holding, setHolding] = useState<{ id: number; line: string } | null>(null);

  /** Undoing or failing a send only stops the send: the words, files and time all come back. */
  function restoreLetter(held: HeldLetter) {
    setDraft((current) => {
      const typed = current.trim();
      if (!typed || typed === held.text.trim()) return held.text;
      return `${held.text.trim()}\n\n${typed}`;
    });
    setLetterFiles((current) => [...held.files, ...current]);
    setLetterSendAt((current) => current || held.sendAt);
  }

  /** Every letter waits ten seconds under the ribbon, so a slip can be caught before it leaves. */
  function queueLetter(run: () => void, restore?: () => void, who?: string | null) {
    if (sendHold.current) {
      window.clearTimeout(sendHold.current.timer);
      sendHold.current.run();
    }
    const timer = window.setTimeout(() => {
      if (sendHold.current?.timer !== timer) return;
      sendHold.current = null;
      setHolding(null);
      run();
    }, SEND_HOLD_MS);
    const undo = () => {
      if (sendHold.current?.timer !== timer) return;
      window.clearTimeout(timer);
      sendHold.current = null;
      setHolding(null);
      restore?.();
    };
    sendHold.current = { timer, run, undo };
    const line =
      sendAs === "note" ? "keeping the note" : who ? `sending to ${firstName(who)}` : "sending";
    setHolding({ id: timer, line });
  }

  useEffect(() => {
    return () => {
      const hold = sendHold.current;
      if (!hold) return;
      window.clearTimeout(hold.timer);
      sendHold.current = null;
      hold.run();
    };
  }, []);

  const messages = useMemo(() => {
    const removed = new Set(removedNotes);
    return [...(data?.messages ?? []), ...localMessages]
      .filter((item) => !removed.has(item.id))
      .map((item) => {
        const edited = noteBodies[item.id];
        return edited !== undefined ? { ...item, body: edited } : item;
      });
  }, [data?.messages, localMessages, noteBodies, removedNotes]);
  const sendAs =
    surface === "full"
      ? focus === "note"
        ? "note"
        : "email"
      : outgoingChannel(surface, activityTab, channel);
  const visibleMessages = messages
    .filter((item) => {
      const note = item.channel === "note" || item.direction === "note";
      if (surface === "full") return focus === "note" ? note : !note;
      if (
        surface === "notes" ||
        surface === "rail" ||
        (surface === "activity" && activityTab === "notes")
      )
        return note;
      if (surface === "mail" || (surface === "activity" && activityTab === "messages"))
        return !note;
      return true;
    })
    .sort((a, b) =>
      (a.sent_at || a.created_at || "").localeCompare(b.sent_at || b.created_at || ""),
    );

  const mailThreads: string[] = [];
  if (sendAs === "email") {
    for (const item of visibleMessages) {
      const key = threadBase(item.subject).toLowerCase();
      if (!mailThreads.includes(key)) mailThreads.push(key);
    }
  }
  const pendingSubject =
    !namingThread && newSubject.trim() && !mailThreads.includes(newSubject.trim().toLowerCase())
      ? newSubject.trim()
      : "";
  const shownThreads = mailThreads.filter((key) => key !== "conversation");
  const newestThread = latestMailThread(visibleMessages);
  const activeThread =
    sendAs === "email" && !startingThread
      ? threadKey && mailThreads.includes(threadKey)
        ? threadKey
        : newestThread && mailThreads.includes(newestThread)
          ? newestThread
          : (mailThreads.at(-1) ?? null)
      : null;
  const threadedMessages =
    sendAs === "note" || startingThread
      ? sendAs === "note"
        ? visibleMessages
        : []
      : visibleMessages.filter(
          (item) => threadBase(item.subject).toLowerCase() === (activeThread ?? "conversation"),
        );
  const activeGmailThread =
    [...threadedMessages].reverse().find((item) => item.gmail_thread_id)?.gmail_thread_id ?? null;
  threadRef.current = {
    fresh: sendAs === "email" && startingThread,
    subject: newSubject.trim(),
    threadId: activeGmailThread,
    base: activeThread ?? "",
  };

  useEffect(() => {
    const node = mailScroll.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [focus, id, threadedMessages.length, activeThread, startingThread]);

  const fetchSquareItems = useServerFn(listSquareItems);
  const squareItems = useQuery({
    queryKey: ["os", "square-items", devPreview],
    enabled: focus === "invoice",
    staleTime: 5 * 60_000,
    queryFn: async () =>
      devPreview ? { items: PREVIEW_CATALOG, problem: null } : fetchSquareItems(),
  });
  const catalog: ItemCatalog = {
    items: squareItems.data?.items ?? [],
    problem:
      squareItems.data?.problem ??
      (squareItems.isError ? "square didn't answer. you can still add a custom item." : null),
    loading: squareItems.isPending && focus === "invoice",
  };
  const sendInvoice = useServerFn(sendInquiryInvoice);
  const [invoiceDraft, setInvoiceDraft] = useState<InvoiceDraft>(() => loadInvoiceDraft(id));
  const [previewInvoices, setPreviewInvoices] = useState<SentInvoice[]>([]);
  // the number the next invoice gets (square's last plus one), shown before anything is sent
  const fetchNextInvoiceNumber = useServerFn(peekNextInvoiceNumber);
  const nextInvoice = useQuery({
    queryKey: ["os", "next-invoice-number", devPreview, previewInvoices.length],
    enabled: focus === "invoice" || focus === "proposal",
    staleTime: 30_000,
    queryFn: async () =>
      devPreview
        ? { number: `SS${String(100 + previewInvoices.length + 1)}` }
        : fetchNextInvoiceNumber(),
  });
  const nextInvoiceTitle = nextInvoice.data?.number ?? "";
  useEffect(() => {
    setInvoiceDraft(loadInvoiceDraft(id));
  }, [id]);

  function editInvoice(patch: Partial<InvoiceDraft>) {
    setInvoiceDraft((current) => {
      const next = { ...current, ...patch };
      keepInvoiceDraft(id, next);
      return next;
    });
  }

  const invoiceItems = invoiceDraft.items;
  const invoiceListCents = invoiceItems.length
    ? invoiceItemsTotal(invoiceItems)
    : (dollarsToCents(invoiceDraft.amount) ?? 0);
  const invoiceDiscountMode = invoiceDraft.discountMode ?? "amount";
  const invoiceCourtesyCents = discountCents(
    invoiceDraft.courtesy,
    invoiceDiscountMode,
    invoiceListCents,
  );
  // kept with the invoice so it reads "discount (10%)"
  const invoiceDiscountPercent =
    invoiceDiscountMode === "percent" ? discountPercent(invoiceDraft.courtesy) : null;
  const invoiceTotalCents = Math.max(0, invoiceListCents - invoiceCourtesyCents);
  const invoiceDueCents =
    invoiceDraft.pay === "full" ? invoiceTotalCents : Math.round(invoiceTotalCents / 2);

  // a new conversation (a template, a fresh subject) starts with everyone from the latest email,
  // so a planner on cc isn't dropped; anyone can still be removed
  const replyAll = replyAllPeople(
    threadedMessages.length
      ? threadedMessages
      : visibleMessages.filter((item) => item.channel === "email"),
    data?.client?.email,
  );
  const replyKey = `${replyAll.to.join(",")}|${replyAll.cc.join(",")}`;
  useEffect(() => {
    const [to = "", cc = ""] = replyKey.split("|");
    setMoreTo(to ? to.split(",") : []);
    setCopyTo(cc ? cc.split(",") : []);
  }, [replyKey]);

  if (isPending) {
    const rows =
      queryClient.getQueryData<
        Array<{
          id: string;
          slug: string;
          event_date: string | null;
          event_date_tbd: boolean;
          venue_text: string | null;
          client: { name: string; type: string } | null;
        }>
      >(["inquiry-pipeline", devPreview]) ?? [];
    const known = rows.find((item) => item.slug === id || item.id === id);
    const who = known?.client;
    if (!known || !who) return null;
    return (
      <div className="studio-lead is-new is-layout-workflow">
        <div className="studio-lead-top is-mast">
          <RecordMast
            title={<PersonName name={who.name} />}
            date={known.event_date_tbd ? "date tbd" : formatDateNumeric(known.event_date)}
            time=""
            place={known.venue_text?.split(",")[0]?.trim() ?? ""}
          />
        </div>
      </div>
    );
  }

  if (isError || !data?.inquiry) return <LeadMiss id={id} />;

  const { inquiry, client, files, gmailConnected, source_message } = data;
  clearLeadRetry(id);
  // floral concierge: a monthly service, sent as an agreement and invoice, with a proposal when added
  const concierge = inquiry.event_type === CONCIERGE_EVENT_TYPE;
  // every other service: a client with no proposal gets their invoice with the service agreement,
  // from the invoice tab. Once they've signed, the invoice tab goes back to plain invoices (add-ons).
  const storedRow = data.proposals[0] ?? null;
  const storedPreview = previewProposalForInquiry(inquiry.id);
  const storedWork =
    storedPreview?.work ??
    statementFromNotes(
      storedRow && "notes" in storedRow ? (storedRow.notes as string | null) : null,
    );
  const hasStoredProposal = Boolean(storedRow || storedPreview);
  const signedAlready =
    data.proposals.some((item) => item.signed) || Boolean(storedPreview?.signedAt);
  const invoiceTakesAgreement =
    !concierge && !signedAlready && (!hasStoredProposal || Boolean(storedWork?.agreementOnly));
  // the agreement went out with an invoice: it's kept on the invoice tab, not the proposal tab
  const agreementOnInvoice = invoiceTakesAgreement && hasStoredProposal;
  const agreementInvoice = surface === "full" && focus === "invoice" && invoiceTakesAgreement;
  const agreementOnly = (concierge && Boolean(work.agreementOnly)) || agreementInvoice;
  // the letter that goes with it: the proposal letter, or for an agreement alone, its own
  const sendTemplate = agreementOnly
    ? { ...proposalTemplate, ...(concierge ? CONCIERGE_LETTER : AGREEMENT_LETTER) }
    : proposalTemplate;
  // the letter's button: the proposal, or the service agreement when it goes alone
  const linkLabel = agreementOnly ? "your service agreement" : "your proposal";
  const sentInvoices: SentInvoice[] = [
    ...previewInvoices,
    ...("invoices" in data && Array.isArray(data.invoices) ? (data.invoices as SentInvoice[]) : []),
  ].map((sent) => (previewCanceled.includes(sent.id) ? { ...sent, status: "canceled" } : sent));
  const time = inquiryTime(inquiry.message);
  const allFiles = [
    ...files,
    ...localFiles.map((file) => ({
      id: file.id,
      name: file.name,
      file: file.file,
      file_path: file.name,
      file_type: file.file.type || "",
      signed_url: null as string | null,
      created_at: "",
    })),
  ];

  // a page left open outlives its file links, so an old one is swapped for a new one on the tap
  function openFile(event: MouseEvent<HTMLAnchorElement>, fileId: string) {
    if (!fileLinkOld(dataUpdatedAt)) return;
    event.preventDefault();
    const current = event.currentTarget.href;
    // the tab opens now, not after the wait: a phone blocks one opened any later than the tap
    const tab = window.open("", "_blank");
    const link = devPreview
      ? Promise.resolve(current)
      : freshFileLink({ data: { id: fileId } }).then((fresh) => fresh.href);
    void link
      .then((href) => {
        if (tab) tab.location.href = href;
        else window.location.href = href;
        void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
      })
      .catch((error: unknown) => {
        tab?.close();
        toast.error(error instanceof Error ? error.message : "could not open this file");
      });
  }

  async function cancelLetter(messageId: string) {
    if (devPreview) {
      setLocalMessages((current) => current.filter((item) => item.id !== messageId));
      toast.message("letter cancelled");
      return;
    }
    try {
      await unscheduleLetter({ data: { id: messageId } });
      toast.message("letter cancelled");
      await queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "could not cancel the letter");
    }
  }

  async function removeStudioFile(target: { id: string; name: string }) {
    setFileToRemove(null);
    if (localFiles.some((file) => file.id === target.id)) {
      setLocalFiles((current) => current.filter((file) => file.id !== target.id));
      toast.success("file removed");
      return;
    }
    setRemovingFile(target.id);
    try {
      await dropFile({ data: { id: target.id } });
      toast.success("file removed");
      await queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "could not remove this file");
    } finally {
      setRemovingFile(null);
    }
  }

  async function keepStudioFile(file: File): Promise<string | null> {
    if (devPreview) {
      setLocalFiles((current) => [...current, { id: crypto.randomUUID(), name: file.name, file }]);
      return `preview/${file.name}`;
    }
    const path = studioFileKey(`inquiries/${inquiryId}`, file.name);
    try {
      const upload = await supabase.storage.from("project-files").upload(path, file, {
        contentType: fileContentType(file),
        upsert: false,
      });
      if (upload.error) throw new Error(upload.error.message);
      await saveFile({
        data: { inquiry_id: inquiryId, file_path: path, file_type: fileContentType(file) },
      });
      void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
      return path;
    } catch (error) {
      const reason = error instanceof Error ? error.message : "something went wrong";
      toast.error(`${file.name} didn't upload: ${reason}`);
      return null;
    }
  }

  /** the files tab has no chip to show a file arrived, so it says so */
  async function addToFiles(file: File) {
    if (await keepStudioFile(file)) toast.success("file added");
  }

  const candidate = isReviewCandidate(inquiry);
  const peek = sourceExcerpt(source_message?.subject, source_message?.body ?? inquiry.message, 280);
  const confidence = confidenceLabel(inquiry.detection_confidence);
  const stage = boardStageId(inquiry);
  const dateTbd = dateDraft?.event_date_tbd ?? inquiry.event_date_tbd;
  const dateValue = dateDraft ? dateDraft.event_date : inquiry.event_date;
  const eventWhen = dateDraft
    ? dateTbd
      ? "tbd"
      : formatDateNumeric(dateValue)
    : inquiry.event_date_tbd
      ? "tbd"
      : [
          inquiryHoldDates(inquiry)
            .map((date) => formatDateNumeric(date))
            .filter(Boolean)
            .join(" · "),
          inquiryHoldDates(inquiry).length > 1 ? "" : time,
        ]
          .filter(Boolean)
          .join(" · ");
  const formBlob = [
    inquiry.message,
    ...messages
      .filter(
        (item) => item.channel === "form" || /^new inquiry$/i.test(item.subject?.trim() ?? ""),
      )
      .map((item) => item.body),
  ]
    .filter(Boolean)
    .join("\n");
  const space = formLine(formBlob, "space");
  const cadence = formLine(formBlob, "cadence");
  const placeText = placeDraft ?? inquiry.venue_text ?? "";
  const answers = inquiryAnswers({
    event_type: inquiry.event_type,
    message: formBlob,
    venue_text: inquiry.venue_text,
    budget_range: inquiry.budget_range,
    guest_count: inquiry.guest_count,
    source: inquiry.source,
    eventWhen,
  });
  const place = isVenueTbd(placeText) ? "venue tbd" : (placeText.split(",")[0]?.trim() ?? "");
  const holdDates = inquiryHoldDates(inquiry);
  const holdLabel = holdDates
    .map((date) => formatDateNumeric(date))
    .filter(Boolean)
    .join(" · ");

  function keepPlace(next: string) {
    const before = placeDraft ?? inquiry.venue_text ?? "";
    setPlaceDraft(next);
    // the proposal's venue follows the place, unless it was written differently there
    if (!signedPacket) {
      setWork((current) =>
        !current.venue.trim() || current.venue === before ? { ...current, venue: next } : current,
      );
    }
    if (next === (inquiry.venue_text ?? "")) return;
    saveMoment.mutate({ venue_text: next });
  }

  function chooseStatus(status: InquiryStatus) {
    if (status === "closed") {
      setConfirmArchive(true);
      return;
    }
    setConfirmArchive(false);
    move.mutate({ status });
  }

  const showJob = surface === "full" || surface === "job";
  const showStack = surface === "full";
  const showSideThread =
    surface === "mail" || surface === "notes" || surface === "activity" || surface === "rail";

  const threadOpen =
    showSideThread || (showStack && (focus === "conversation" || focus === "note"));
  const offerOpen = showStack && focus === "proposal";
  const invoiceOpen = showStack && focus === "invoice";
  const filesOpen = showStack && focus === "files";
  const stackTabs: Focus[] = ["conversation", "proposal", "invoice", "files", "note"];
  const replyFacts = {
    eventDate: inquiry.event_date,
    dateTbd: inquiry.event_date_tbd,
    place: inquiry.venue_text,
    job: EVENT_LABEL[inquiry.event_type],
  };
  async function importProposalFile(
    file: File,
    totalCents: number,
    depositPercent: number,
    statement: StatementOfWork,
    courtesyCents = 0,
  ) {
    const pdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!pdf) throw new Error("drop the proposal pdf.");
    if (file.size > 50 * 1024 * 1024) throw new Error("that pdf is larger than 50mb.");
    if (devPreview) {
      const pdfDataUrl = await readFileDataUrl(file);
      if (pdfDataUrl.length > 4_500_000)
        throw new Error("this preview keeps the pdf under about 3mb.");
      const saved = savePreviewProposal({
        inquiryId,
        clientName: client?.name ?? "Client",
        eventDate: inquiry.event_date,
        venueText: inquiry.venue_text,
        eventLabel: EVENT_LABEL[inquiry.event_type],
        totalCents,
        courtesyCents,
        cardFee: proposalFee,
        depositPercent,
        pdfDataUrl,
        fileName: file.name,
        work: statement,
      });
      const href = proposalLink(proposalOrigin(), proposalSlug(saved.clientName));
      proposalKey.current = saved.token;
      setProposalHref(href);
      importedFile.current = file;
      return href;
    }
    const incoming = `${inquiryId}/${crypto.randomUUID()}.pdf`;
    const upload = await supabase.storage.from("documents").upload(incoming, file, {
      contentType: "application/pdf",
      upsert: false,
    });
    if (upload.error) throw new Error(upload.error.message);
    const result = await importProposal({
      data: {
        inquiry_id: inquiryId,
        total_cents: totalCents,
        courtesy_cents: courtesyCents,
        card_fee: proposalFee,
        ...proposalDiscountFields,
        ...proposalInvoiceField,
        deposit_percent: depositPercent,
        statement,
        file_name: file.name,
        pdf_path: incoming,
      },
    });
    const href = proposalLink(proposalOrigin(), result.slug);
    proposalKey.current = result.token;
    setProposalHref(href);
    importedFile.current = file;
    if (result.pdf_path) keptPdfPath.current = result.pdf_path;
    void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
    return href;
  }

  /** Floral concierge without a proposal: the agreement and invoice are kept with no pdf. */
  async function saveAgreementOnly(
    totalCents: number,
    depositPercent: number,
    terms: StatementOfWork,
    courtesyCents = 0,
  ) {
    // kept as an agreement and invoice alone, whichever tab it went from
    const statement: StatementOfWork = { ...terms, agreementOnly: true };
    if (devPreview) {
      const saved = savePreviewProposal({
        inquiryId,
        clientName: client?.name ?? "Client",
        eventDate: statement.startDate ?? inquiry.event_date,
        venueText: statement.venue || inquiry.venue_text,
        eventLabel: concierge ? CONCIERGE_LABEL : EVENT_LABEL[inquiry.event_type],
        totalCents,
        courtesyCents,
        cardFee: proposalFee,
        depositPercent,
        pdfDataUrl: "",
        work: statement,
      });
      updatePreviewProposalTerms(
        saved.token,
        totalCents,
        depositPercent,
        statement,
        courtesyCents,
        proposalFee,
        {
          label: proposalDiscountFields.discount_label,
          percent: proposalDiscountFields.discount_percent,
        },
      );
      const href = proposalLink(proposalOrigin(), proposalSlug(saved.clientName));
      proposalKey.current = saved.token;
      setProposalHref(href);
      return href;
    }
    const result = await importProposal({
      data: {
        inquiry_id: inquiryId,
        total_cents: totalCents,
        courtesy_cents: courtesyCents,
        card_fee: proposalFee,
        ...proposalDiscountFields,
        ...proposalInvoiceField,
        deposit_percent: depositPercent,
        statement,
      },
    });
    const href = proposalLink(proposalOrigin(), result.slug);
    proposalKey.current = result.token;
    setProposalHref(href);
    void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
    return href;
  }

  keepProposal.current = () => {
    if (savingProposal.current) return;
    const stored = data?.proposals.find(
      (item) => "pdf_path" in item && typeof item.pdf_path === "string" && item.pdf_path,
    );
    const pdfPath =
      (stored && typeof stored.pdf_path === "string" ? stored.pdf_path : "") || keptPdfPath.current;
    if (!proposalFile && !pdfPath && !agreementOnly) return;
    if (stored?.status === "accepted") return;
    const typed = dollarsToCents(proposalAmount);
    // an agreement alone is kept once it has an amount to bill
    if (agreementOnly && !typed) return;
    const courtesy = proposalDiscount(typed);
    const net = typed == null ? (stored?.total_cents ?? 0) : Math.max(0, typed - courtesy);
    if (typed != null && courtesy >= typed) return;
    const deposit = proposalPay === "full" ? 100 : 50;
    savingProposal.current = true;
    proposalDirty.current = false;
    void (async () => {
      try {
        if (agreementOnly) {
          await saveAgreementOnly(net, deposit, work, courtesy);
          return;
        }
        if (proposalFile && proposalFile !== importedFile.current) {
          await importProposalFile(proposalFile, net, deposit, work, courtesy);
          return;
        }
        if (devPreview) {
          const token = proposalKey.current ?? "";
          if (token.startsWith("preview_"))
            updatePreviewProposalTerms(token, net, deposit, work, courtesy, proposalFee, {
              label: proposalDiscountFields.discount_label,
              percent: proposalDiscountFields.discount_percent,
            });
          return;
        }
        if (!pdfPath) return;
        const saved = await importProposal({
          data: {
            inquiry_id: inquiryId,
            total_cents: net,
            courtesy_cents: courtesy,
            card_fee: proposalFee,
            ...proposalDiscountFields,
            ...proposalInvoiceField,
            deposit_percent: deposit,
            statement: work,
            file_name: proposalName || "proposal.pdf",
            pdf_path: pdfPath,
          },
        });
        if (saved.pdf_path) keptPdfPath.current = saved.pdf_path;
        void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
      } catch (error) {
        // say what went wrong once; the next change or copy tries again, not an endless retry
        setProposalError(problemText(error, "could not keep the proposal"));
      } finally {
        savingProposal.current = false;
        if (proposalDirty.current) keepProposal.current();
      }
    })();
  };

  function takeProposal(file: File | undefined) {
    if (!file) return;
    const pdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!pdf) {
      setProposalError("drop the proposal pdf.");
      return;
    }
    if (file.size > PROPOSAL_MAX_BYTES) {
      setProposalError(PROPOSAL_TOO_BIG);
      toast.error(PROPOSAL_TOO_BIG);
      return;
    }
    setProposalError("");
    proposalDirty.current = true;
    setProposalFile(file);
    setProposalName(file.name);
  }

  function proposalProblem() {
    if (concierge && !work.startDate) return "add the start date.";
    if (!agreementOnly && !proposalFile && !proposalHref) return "drop the proposal.";
    // switched from an agreement alone to one with a proposal: the pdf comes first
    if (concierge && !agreementOnly && !proposalFile && !proposalName) return "drop the proposal.";
    const list = dollarsToCents(proposalAmount);
    const courtesy = proposalDiscount(list);
    if (!list) return "add the amount.";
    if (courtesy >= list) return "the courtesy discount has to stay under the amount.";
    return null;
  }

  async function readyProposalHref() {
    const problem = proposalProblem();
    if (problem) throw new Error(problem);
    const list = dollarsToCents(proposalAmount) ?? 0;
    const courtesy = proposalDiscount(list);
    const cents = Math.max(0, list - courtesy);
    const deposit = proposalPay === "full" ? 100 : 50;
    if (agreementOnly) return saveAgreementOnly(cents, deposit, work, courtesy);
    const fileChanged = Boolean(proposalFile && proposalFile !== importedFile.current);
    const stored = data?.proposals.find(
      (item) => "pdf_path" in item && typeof item.pdf_path === "string" && item.pdf_path,
    );
    const accepted = stored?.status === "accepted";
    const href =
      fileChanged && proposalFile && !accepted
        ? await importProposalFile(proposalFile, cents, deposit, work, courtesy)
        : proposalHref;
    if (!href) throw new Error("drop the proposal.");
    if (!devPreview && !fileChanged && stored?.pdf_path && !accepted) {
      await importProposal({
        data: {
          inquiry_id: inquiryId,
          total_cents: cents,
          courtesy_cents: courtesy,
          card_fee: proposalFee,
          ...proposalDiscountFields,
          deposit_percent: deposit,
          statement: work,
          file_name: proposalName || "proposal.pdf",
          pdf_path: stored.pdf_path,
        },
      });
    }
    const key = proposalKey.current ?? "";
    if (!proposalFile && key.startsWith("preview_")) {
      updatePreviewProposalTerms(key, cents, deposit, work, courtesy, proposalFee, {
        label: proposalDiscountFields.discount_label,
        percent: proposalDiscountFields.discount_percent,
      });
    }
    return href;
  }

  function markCopied() {
    setCopiedLink(true);
    toast.success("copied");
    if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => {
      setCopiedLink(false);
      setShareMenu(false);
      copiedTimer.current = null;
    }, 2200);
  }

  /** A copied link is a shared one: the client can approve it or ask for changes. */
  function markShared() {
    const key = proposalKey.current ?? "";
    if (key.startsWith("preview_")) {
      markPreviewProposalSent(key);
      return;
    }
    if (devPreview || !key) return;
    void shareProposalLink({ data: { inquiry_id: inquiryId } })
      .then(() => queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] }))
      .catch((error: unknown) =>
        setProposalError(problemText(error, "the link copied, but the proposal isn't marked sent")),
      );
  }

  async function copyProposal() {
    setProposalError("");
    const fileChanged = Boolean(proposalFile && proposalFile !== importedFile.current);
    if (proposalHref && !fileChanged) {
      const copied = await writeClipboard(proposalHref);
      if (!copied) {
        setProposalError("could not copy the link");
        return;
      }
      markShared();
      markCopied();
      proposalDirty.current = true;
      keepProposal.current();
      return;
    }
    const pending = readyProposalHref();
    // start the copy inside the click, so safari still allows it once the link is ready
    const held =
      typeof ClipboardItem !== "undefined" && navigator.clipboard?.write
        ? navigator.clipboard
            .write([
              new ClipboardItem({
                "text/plain": pending.then((href) => new Blob([href], { type: "text/plain" })),
              }),
            ])
            .then(
              () => true,
              () => false,
            )
        : null;
    setProposalBusy(true);
    try {
      const href = await pending;
      const copied = (held && (await held)) || (await writeClipboard(href));
      if (!copied) throw new Error("could not copy the link");
      markShared();
      markCopied();
    } catch (error) {
      setProposalError(problemText(error, "could not copy the link"));
    } finally {
      setProposalBusy(false);
    }
  }

  function downloadProposal() {
    if (proposalFile) {
      const url = URL.createObjectURL(proposalFile);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = proposalFile.name || "proposal.pdf";
      anchor.click();
      URL.revokeObjectURL(url);
      return;
    }
    const token = proposalKey.current ?? "";
    const stored = token ? readPreviewProposal(token) : null;
    if (stored?.pdfDataUrl) {
      const anchor = document.createElement("a");
      anchor.href = stored.pdfDataUrl;
      anchor.download = proposalName || "proposal.pdf";
      anchor.click();
      return;
    }
    setProposalError("drop the proposal.");
  }

  async function emailProposal() {
    const template = sendTemplate;
    setProposalBusy(true);
    setProposalError("");
    try {
      const href = await readyProposalHref();
      // the words as edited in the preview, with the proposal's link kept on
      const body = ensureProposalLink(
        proposalWords?.text ??
          applyTemplate(template.body, client?.name, EVENT_LABEL[inquiry.event_type]),
        href,
        linkLabel,
      );
      await post.mutateAsync({
        body,
        fresh: true,
        subject: proposalWords?.subject.trim() || template.subject || PROPOSAL_THREAD,
      });
      setProposalShare(false);
    } catch (error) {
      setProposalError(problemText(error, "could not send the proposal"));
    } finally {
      setProposalBusy(false);
    }
  }

  /** the invoice letter in the studio's saved words; the server fills in the invoice's number */
  function invoiceLetter() {
    const template = emailTemplate("invoice");
    return {
      subject: applyTemplate(template.subject, client?.name, EVENT_LABEL[inquiry.event_type]),
      text: applyTemplate(template.body, client?.name, EVENT_LABEL[inquiry.event_type]),
    };
  }

  function invoiceProblem() {
    if (invoiceTotalCents <= 0)
      return invoiceItems.length ? "add a price to the items." : "add the amount or an item.";
    if (invoiceCourtesyCents >= invoiceListCents)
      return "the courtesy discount has to stay under the total.";
    if (!client?.email) return "this client needs an email address before you can invoice them.";
    return null;
  }

  function previewInvoice() {
    const problem = invoiceProblem();
    setProposalError(problem ?? "");
    if (problem) return;
    setInvoiceWords(invoiceLetter().text);
    setInvoiceShare(true);
  }

  /** the invoice waits ten seconds under the ribbon before it goes, like every letter */
  function sendInvoiceSoon() {
    const problem = invoiceProblem();
    if (problem) {
      setProposalError(problem);
      return;
    }
    const words = invoiceWords;
    setInvoiceShare(false);
    queueLetter(
      () => void emailInvoice(words),
      () => {
        setInvoiceWords(words);
        setInvoiceShare(true);
      },
      client?.name,
    );
  }

  async function emailInvoice(words: string | null = invoiceWords) {
    const problem = invoiceProblem();
    if (problem) {
      setProposalError(problem);
      return;
    }
    const lines = invoiceItems.length
      ? invoiceItems
      : [
          {
            key: "base",
            name: floralPackageName(work.occasion || work.flowers),
            note: null,
            unitCents: invoiceListCents,
            quantity: 1,
            squareId: null,
          },
        ];
    setProposalBusy(true);
    setProposalError("");
    try {
      // the words as edited in the preview
      const letter = words?.trim() || invoiceLetter().text;
      const subject = invoiceLetter().subject;
      if (devPreview) {
        const number = invoiceDraft.number
          ? invoiceTitle(invoiceDraft.number)
          : `SS${String(100 + previewInvoices.length + 1)}`;
        setPreviewInvoices((current) => [
          {
            id: crypto.randomUUID(),
            number,
            total_cents: invoiceTotalCents,
            due_now_cents: invoiceDueCents,
            pay_in_full: invoiceDraft.pay === "full",
            status: "sent",
            public_url: null,
            sent_at: new Date().toISOString(),
            paid_cents: 0,
          },
          ...current,
        ]);
        await post.mutateAsync({
          body: `${fillTemplate(letter, { invoice: number })}\n\n[pay your invoice](https://squareup.com/pay-invoice/preview)\n\n<3`,
          fresh: true,
          subject: fillTemplate(subject, { invoice: number }),
        });
        toast.success(`${number} sent`);
      } else {
        const sent = await sendInvoice({
          data: {
            inquiry_id: inquiryId,
            items: lines.map((line) => ({
              name: line.name.trim(),
              note: line.note?.trim() || null,
              quantity: line.quantity,
              unit_cents: line.unitCents,
              square_id: line.squareId,
              catalog_cents: "catalogCents" in line ? (line.catalogCents ?? null) : null,
            })),
            courtesy_cents: invoiceCourtesyCents,
            discount_percent: invoiceDiscountPercent,
            discount_label: invoiceDraft.discountName?.trim() || null,
            card_fee: Boolean(invoiceDraft.cardFee),
            pay_in_full: invoiceDraft.pay === "full",
            letter,
            subject,
            to: uniqueMails([client?.email, ...moreTo]),
            cc: copyTo,
            ...(invoiceDraft.number ? { number: invoiceDraft.number } : {}),
          },
        });
        toast.success(`${sent.number} sent`);
        void nextInvoice.refetch();
        void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace", id] });
      }
      editInvoice(EMPTY_INVOICE_DRAFT);
      setInvoiceShare(false);
    } catch (error) {
      setProposalError(problemText(error, "could not send the invoice"));
    } finally {
      setProposalBusy(false);
    }
  }

  const listCents = dollarsToCents(proposalAmount);
  const courtesyCents = proposalDiscount(listCents);
  const proposalCents = listCents == null ? null : Math.max(0, listCents - courtesyCents);
  const depositCents = proposalCents
    ? proposalPay === "full"
      ? proposalCents
      : Math.round(proposalCents / 2)
    : 0;
  const savedInvoice = data.proposals.find(
    (item) =>
      "invoice_number" in item && typeof item.invoice_number === "string" && item.invoice_number,
  );
  const savedInvoiceTitle =
    savedInvoice && typeof savedInvoice.invoice_number === "string"
      ? invoiceTitle(savedInvoice.invoice_number)
      : "";
  // once the client signs, the proposal is settled: it shows as they see it and can't be edited
  const signedRow = data.proposals.find((item) => item.signed) ?? null;
  const signedPreview = proposalKey.current?.startsWith("preview_")
    ? readPreviewProposal(proposalKey.current)
    : null;
  const signedPacket: SignedPacketState | null = signedRow?.signed
    ? {
        proposalId: signedRow.id,
        signed: signedRow.signed,
        payments: signedRow.payments,
        totalCents: signedRow.total_cents,
        depositCents: signedRow.deposit_amount_cents,
        eventDate: signedRow.event_date ?? inquiry.event_date,
        cardFee: "card_fee" in signedRow && Boolean(signedRow.card_fee),
        concierge,
        agreementOnly,
      }
    : signedPreview?.signedAt && signedPreview.signedName?.startsWith("data:image")
      ? {
          proposalId: null,
          signed: {
            signature: signedPreview.signedName,
            at: signedPreview.signedAt,
            signer: signedPreview.signer ?? null,
          },
          payments: signedPreview.paid
            ? [{ amount_cents: signedPreview.depositCents, paid_at: signedPreview.signedAt }]
            : [],
          totalCents: signedPreview.totalCents,
          depositCents: signedPreview.depositCents,
          eventDate: signedPreview.eventDate,
          cardFee: Boolean(signedPreview.cardFee),
          concierge,
          agreementOnly,
        }
      : null;
  // an agreement sent alone has no proposal to preview
  const shownPacketKind = agreementOnly && packetKind === "proposal" ? "agreement" : packetKind;
  const proposalLetterBody = ensureProposalLink(
    applyTemplate(sendTemplate.body, client?.name, EVENT_LABEL[inquiry.event_type]),
    proposalHref || `${PROPOSAL_ORIGIN}/${proposalSlug(client?.name ?? "")}`,
    linkLabel,
  );

  const composer = (
    <ThreadComposer
      sendAs={sendAs}
      sender={profile.full_name}
      subject={
        threadRef.current.fresh
          ? threadRef.current.subject
          : threadRef.current.base && threadRef.current.base !== "conversation"
            ? `Re: ${threadRef.current.base}`
            : ""
      }
      draft={draft}
      setDraft={setDraft}
      files={letterFiles}
      setFiles={setLetterFiles}
      sendAt={letterSendAt}
      setSendAt={setLetterSendAt}
      pending={post.isPending}
      canSend={sendAs === "note" || gmailConnected || devPreview}
      clientName={client?.name}
      facts={replyFacts}
      messages={visibleMessages}
      blockedNote={
        sendAs === "email" && !gmailConnected && !devPreview
          ? "connect gmail in settings to send."
          : null
      }
      clientEmail={client?.email}
      moreTo={moreTo}
      copyTo={copyTo}
      onMoreTo={setMoreTo}
      onCopyTo={setCopyTo}
      onSend={(body, sendAt, attachments, held) =>
        queueLetter(
          () =>
            post.mutate(
              {
                body,
                ...(sendAt ? { sendAt } : {}),
                ...(attachments.length ? { attachments } : {}),
              },
              { onError: () => restoreLetter(held) },
            ),
          () => restoreLetter(held),
          client?.name ?? null,
        )
      }
      onUseSubject={(subject) => {
        setNewSubject(subject);
        setNamingThread(false);
        setStartingThread(true);
        setThreadKey(subject.toLowerCase());
      }}
      onOpenable={(files) => setOpenable((current) => ({ ...current, ...files }))}
      onKeep={(files) => Promise.all(files.map((file) => keepStudioFile(file)))}
    />
  );
  const sendRibbon = holding ? (
    <SendRibbon key={holding.id} line={holding.line} onUndo={() => sendHold.current?.undo()} />
  ) : null;

  return (
    <div
      className={cn(
        "studio-lead",
        `is-${stage}`,
        "is-layout-workflow",
        showSideThread && "is-side",
      )}
    >
      {showJob ? (
        <>
          <div className="studio-lead-top is-mast">
            <RecordMast
              title={
                <RecordTitle
                  key={inquiry.id}
                  value={inquiry.event_name ?? ""}
                  clientName={client?.name ?? "client"}
                  onSave={(next) => saveMoment.mutate({ event_name: next })}
                />
              }
              date={
                dateTbd
                  ? "date tbd"
                  : dateDraft
                    ? formatDateNumeric(dateValue)
                    : holdLabel || formatDateNumeric(inquiry.event_date)
              }
              time={dateTbd ? "" : time}
              place={place}
            />

            <div className="studio-lead-tags">
              <span className="studio-tag">{EVENT_LABEL[inquiry.event_type]}</span>
              {candidate ? <span className="studio-tag">needs review</span> : null}
              {inquiry.source ? <span className="studio-tag">{inquiry.source}</span> : null}
            </div>

            {candidate ? null : (
              <div className="studio-lead-path">
                <ol className="studio-steps" aria-label="job path">
                  {PIPELINE_PATH.map((step) => {
                    const on = step.statuses.includes(inquiry.status);
                    return (
                      <li key={step.id}>
                        <button
                          type="button"
                          className={cn(
                            `is-${step.id}`,
                            on && "is-on",
                            inquiry.status === "closed" && "is-dim",
                          )}
                          disabled={move.isPending || on}
                          onClick={() => chooseStatus(step.apply(inquiry.status))}
                        >
                          {on ? <i className="studio-pill-dot" aria-hidden="true" /> : null}
                          {step.label}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}
          </div>

          {inquiry.status === "closed" ? (
            <p className="studio-muted">{inquiry.closed_reason || "this inquiry is archived."}</p>
          ) : null}

          <Dialog open={confirmArchive} onOpenChange={setConfirmArchive}>
            <DialogContent
              overlayClassName="studio-task-veil"
              className="studio-task-modal is-ask is-confirm is-soft"
              hideClose
            >
              <div className="studio-task-head">
                <DialogClose className="studio-task-close" aria-label="Close">
                  <X aria-hidden="true" />
                </DialogClose>
              </div>
              <DialogTitle className="sr-only">archive this inquiry</DialogTitle>
              <DialogDescription className="sr-only">
                confirm before this inquiry leaves the book.
              </DialogDescription>
              <div className="studio-task-form">
                <p className="studio-review-confirm">archive this inquiry? it leaves the book.</p>
                <div className="studio-ask-foot is-pair is-spread">
                  <button
                    type="button"
                    className="studio-ghost"
                    disabled={move.isPending}
                    onClick={() => setConfirmArchive(false)}
                  >
                    keep it
                  </button>
                  <button
                    type="button"
                    className="studio-today-go"
                    disabled={move.isPending}
                    onClick={() => move.mutate({ status: "closed" })}
                  >
                    archive
                  </button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          {!candidate && inquiry.summary_text ? (
            <section className="studio-module is-summary">
              <p className="studio-home-label" title="written by studio intelligence">
                <span className="studio-summary-mark" aria-hidden="true" />
                <span>summary</span>
                <span className="sr-only">written by studio intelligence</span>
              </p>
              {(() => {
                const lines = inquiry.summary_text
                  .split("\n")
                  .map((line) => line.trim())
                  .filter(Boolean);
                const nextLine = lines.find((line) => /^next:/i.test(line));
                const story = lines.filter((line) => line !== nextLine).join(" ");
                return (
                  <>
                    {story ? <p>{markNames(story, [client?.name])}</p> : null}
                    {nextLine ? (
                      <p className="studio-summary-next">
                        <span>next</span>
                        {markNames(nextLine.replace(/^next:\s*/i, ""), [client?.name])}
                      </p>
                    ) : null}
                  </>
                );
              })()}
            </section>
          ) : null}

          {candidate ? (
            <section className="studio-module is-next">
              <p className="studio-home-label">needs review</p>
              <h3>is this a true inquiry?</h3>
              <p>
                {inquiry.detection_reason ||
                  "gmail thinks this is a lead. it stays out of the book until you say so."}
                {confidence ? ` · ${confidence} confident` : ""}
              </p>
              {peek ? <p className="studio-muted">{peek}</p> : null}
              <div className="studio-views">
                <button
                  type="button"
                  className="studio-today-go"
                  disabled={review.isPending}
                  onClick={() => review.mutate("approve")}
                >
                  approve
                </button>
                <button
                  type="button"
                  className="studio-ghost"
                  disabled={review.isPending}
                  onClick={() => review.mutate("dismiss")}
                >
                  dismiss
                </button>
              </div>
            </section>
          ) : null}

          <div className="studio-lead-grid">
            <section className="studio-module is-rows studio-event">
              <p className="studio-home-label">
                <Calendar aria-hidden="true" strokeWidth={1.5} />
                the moment
              </p>
              <dl className="studio-facts">
                <div>
                  <dt>date</dt>
                  <dd className="studio-fact-date">
                    <InquiryDatePicker
                      compact
                      allowPast
                      withTime={false}
                      value={dateTbd ? null : dateValue}
                      placeholder={dateTbd ? "tbd" : "add a date"}
                      disabled={dateTbd}
                      onChange={(next) => {
                        saveMoment.mutate(
                          next
                            ? { event_date: next, event_date_tbd: false }
                            : { event_date: null, event_date_tbd: true },
                        );
                      }}
                    />
                    <label>
                      <input
                        type="checkbox"
                        checked={dateTbd}
                        onChange={(event) =>
                          saveMoment.mutate({
                            event_date: null,
                            event_date_tbd: event.target.checked,
                          })
                        }
                      />
                      tbd
                    </label>
                  </dd>
                </div>
                {space ? (
                  <div>
                    <dt>space</dt>
                    <dd>{space}</dd>
                  </div>
                ) : null}
                {cadence ? (
                  <div>
                    <dt>cadence</dt>
                    <dd>{cadence}</dd>
                  </div>
                ) : null}
                <div className="studio-facts-place">
                  <dt>place</dt>
                  <dd>
                    <FloridaAddressPicker
                      line
                      label="place"
                      value={placeText}
                      placeholder="add a place"
                      onChange={setPlaceDraft}
                      onCommit={keepPlace}
                    />
                  </dd>
                </div>
              </dl>
              {client ? (
                <div className="studio-row-action">
                  <button
                    type="button"
                    className="studio-ghost"
                    aria-expanded={clientFormOpen}
                    onClick={() => {
                      setClientForm({
                        name: client.name,
                        email: client.email ?? "",
                        phone: client.phone ?? "",
                        company: client.organization ?? "",
                      });
                      setClientFormOpen(true);
                    }}
                  >
                    <ShimmerLabel>client form</ShimmerLabel>
                  </button>
                </div>
              ) : null}
              {client ? (
                <Dialog open={clientFormOpen} onOpenChange={setClientFormOpen}>
                  <DialogContent
                    overlayClassName="studio-task-veil"
                    className="studio-task-modal is-ask"
                    hideClose
                  >
                    <div className="studio-task-head">
                      <DialogClose className="studio-task-close" aria-label="Close">
                        <X aria-hidden="true" />
                      </DialogClose>
                    </div>
                    <DialogTitle className="sr-only">client form</DialogTitle>
                    <DialogDescription className="sr-only">
                      their details, and what they answered.
                    </DialogDescription>
                    <form
                      className="studio-task-form"
                      onSubmit={(event: FormEvent) => {
                        event.preventDefault();
                        keepClient.mutate();
                      }}
                    >
                      <label className="studio-task-composer-title">
                        <span className="sr-only">name</span>
                        <input
                          autoFocus
                          value={clientForm.name}
                          maxLength={160}
                          autoComplete="name"
                          placeholder="who is this…"
                          onChange={(event) =>
                            setClientForm({ ...clientForm, name: event.target.value })
                          }
                        />
                      </label>
                      <div className="studio-ask-grid is-two">
                        <label className="studio-ask-field">
                          <span className="studio-ask-label">email</span>
                          <input
                            type="email"
                            value={clientForm.email}
                            maxLength={320}
                            autoComplete="email"
                            required
                            onChange={(event) =>
                              setClientForm({ ...clientForm, email: event.target.value })
                            }
                          />
                        </label>
                        <label className="studio-ask-field">
                          <span className="studio-ask-label">phone</span>
                          <input
                            type="tel"
                            value={clientForm.phone}
                            maxLength={40}
                            autoComplete="tel"
                            onChange={(event) =>
                              setClientForm({ ...clientForm, phone: typePhone(event.target.value) })
                            }
                          />
                        </label>
                        <label className="studio-ask-field studio-ask-span">
                          <span className="studio-ask-label">company</span>
                          <input
                            value={clientForm.company}
                            maxLength={160}
                            autoComplete="organization"
                            placeholder="optional · for brands and companies"
                            onChange={(event) =>
                              setClientForm({ ...clientForm, company: event.target.value })
                            }
                          />
                        </label>
                        <span className="studio-ask-label studio-ask-span">they answered</span>
                        {answers.map((field) => (
                          <AnswerField
                            key={field.label}
                            label={field.label}
                            value={field.value}
                            wide={field.wide}
                            lines={field.lines}
                          />
                        ))}
                      </div>
                      <div className="studio-ask-foot">
                        <button
                          type="submit"
                          className="studio-today-go"
                          disabled={
                            keepClient.isPending ||
                            !clientForm.name.trim() ||
                            !clientForm.email.trim()
                          }
                        >
                          {keepClient.isPending ? "saving…" : "keep"}
                        </button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
              ) : null}
            </section>

            <section className="studio-module is-rows studio-client">
              <p className="studio-home-label">
                <User aria-hidden="true" strokeWidth={1.5} />
                client details
              </p>
              <dl className="studio-facts">
                <div>
                  <dt>name</dt>
                  <dd>
                    {client?.name ? <PersonName name={client.name} /> : (client?.name ?? "client")}
                    {clientCompany(client) ? (
                      <span className="studio-fact-note"> · point of contact</span>
                    ) : null}
                  </dd>
                </div>
                {clientCompany(client) ? (
                  <div>
                    <dt>company</dt>
                    <dd>{clientCompany(client)}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>email</dt>
                  <dd>{client?.email}</dd>
                </div>
                {client?.phone ? (
                  <div>
                    <dt>phone</dt>
                    <dd>{formatPhone(client.phone)}</dd>
                  </div>
                ) : null}
              </dl>
              {client ? (
                <div className="studio-row-action">
                  <Link
                    to="/clients/$id"
                    params={{ id: recordSlug(client.name) }}
                    className="studio-ghost"
                  >
                    <ShimmerLabel>client file</ShimmerLabel>
                  </Link>
                </div>
              ) : null}
            </section>
          </div>
        </>
      ) : null}

      {showStack ? (
        <div className="studio-tabs" role="tablist" aria-label="job sections">
          {stackTabs.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={focus === item}
              className={focus === item ? "is-on" : undefined}
              onClick={() => setFocus(item)}
            >
              {focus === item ? <i className="studio-pill-dot" aria-hidden="true" /> : null}
              {item === "note" ? "internal note" : item}
              {/* signed: the proposal side is all set */}
              {item === "proposal" && signedPacket ? (
                <Check className="studio-tab-done" aria-label="signed" strokeWidth={2} />
              ) : null}
            </button>
          ))}
        </div>
      ) : null}

      {threadOpen ? (
        <section
          className={cn("studio-module studio-lead-thread", showSideThread && "studio-activity")}
        >
          <p className="studio-home-label">
            {sendAs === "note" ? (
              <NotebookPen aria-hidden="true" strokeWidth={1.5} />
            ) : (
              <MessageCircle aria-hidden="true" strokeWidth={1.5} />
            )}
            {sendAs === "note" ? "internal note" : "conversation"}
          </p>
          {surface === "activity" ? (
            <div className="studio-tabs">
              <button
                type="button"
                className={activityTab === "messages" ? "is-on" : undefined}
                onClick={() => setActivityTab("messages")}
              >
                messages
              </button>
              <button
                type="button"
                className={activityTab === "notes" ? "is-on" : undefined}
                onClick={() => setActivityTab("notes")}
              >
                notes
              </button>
            </div>
          ) : null}
          {sendAs === "email" ? (
            <div className="studio-threads" role="tablist" aria-label="conversations">
              {shownThreads.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={!startingThread && activeThread === key}
                  className={!startingThread && activeThread === key ? "is-on" : undefined}
                  onClick={() => {
                    setStartingThread(false);
                    setThreadKey(key);
                  }}
                >
                  {key}
                </button>
              ))}
              {pendingSubject ? (
                <button
                  type="button"
                  role="tab"
                  aria-selected={startingThread}
                  className={startingThread ? "is-on" : undefined}
                  onClick={() => {
                    setNamingThread(false);
                    setStartingThread(true);
                    setThreadKey(pendingSubject.toLowerCase());
                  }}
                >
                  {pendingSubject}
                </button>
              ) : null}
              {namingThread ? (
                <input
                  className="studio-thread-name"
                  value={newSubject}
                  autoFocus
                  placeholder="subject"
                  aria-label="new conversation subject"
                  onChange={(event) => setNewSubject(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      const subject = newSubject.trim();
                      if (!subject) return;
                      setNewSubject(subject);
                      setNamingThread(false);
                      setStartingThread(true);
                      setThreadKey(subject.toLowerCase());
                    }
                    if (event.key === "Escape") {
                      setNamingThread(false);
                      setStartingThread(false);
                      setNewSubject("");
                    }
                  }}
                  onBlur={() => {
                    const subject = newSubject.trim();
                    if (!subject) {
                      setNamingThread(false);
                      setStartingThread(false);
                      setNewSubject("");
                      return;
                    }
                    setNewSubject(subject);
                    setNamingThread(false);
                    setStartingThread(true);
                    setThreadKey(subject.toLowerCase());
                  }}
                />
              ) : (
                <button
                  type="button"
                  role="tab"
                  aria-selected={false}
                  onClick={() => {
                    setNewSubject("");
                    setNamingThread(true);
                    setStartingThread(true);
                  }}
                >
                  new
                </button>
              )}
            </div>
          ) : null}
          {showSideThread ? (
            <>
              {composer}
              {sendRibbon}
            </>
          ) : null}
          <div className="studio-mail-scroll" ref={mailScroll}>
            {sendAs === "note" ? (
              <NoteList
                messages={visibleMessages}
                profile={profile}
                onSave={async (noteId, body) => {
                  if (!devPreview) await reviseNote({ data: { id: noteId, body } });
                  setNoteBodies((current) => ({ ...current, [noteId]: body }));
                  if (!devPreview)
                    void queryClient.invalidateQueries({
                      queryKey: ["os", "inquiry-workspace", id],
                    });
                }}
                onDelete={async (noteId) => {
                  if (!devPreview) await dropNote({ data: { id: noteId } });
                  setRemovedNotes((current) => [...current, noteId]);
                  if (!devPreview)
                    void queryClient.invalidateQueries({
                      queryKey: ["os", "inquiry-workspace", id],
                    });
                }}
              />
            ) : (
              <MailFace
                messages={threadedMessages}
                clientName={client?.name}
                person={isPersonType(client?.type)}
                files={allFiles}
                openable={openable}
                onOpenFile={openFile}
                viewedAtByToken={viewedAtByToken}
                onCancel={(messageId) => void cancelLetter(messageId)}
              />
            )}
          </div>
          {showSideThread ? null : (
            <>
              {composer}
              {sendRibbon}
            </>
          )}
        </section>
      ) : null}

      {surface === "rail" ? (
        <section className="studio-module">
          <p className="studio-home-label">
            <Calendar aria-hidden="true" strokeWidth={1.5} />
            the moment
          </p>
          <h3>what we’re designing</h3>
          <dl className="studio-facts">
            <div>
              <dt>date</dt>
              <dd className="studio-fact-date">
                <InquiryDatePicker
                  compact
                  allowPast
                  withTime={false}
                  value={dateTbd ? null : dateValue}
                  placeholder={dateTbd ? "tbd" : "add a date"}
                  disabled={dateTbd}
                  onChange={(next) => {
                    saveMoment.mutate(
                      next
                        ? { event_date: next, event_date_tbd: false }
                        : { event_date: null, event_date_tbd: true },
                    );
                  }}
                />
                <label>
                  <input
                    type="checkbox"
                    checked={dateTbd}
                    onChange={(event) =>
                      saveMoment.mutate({ event_date: null, event_date_tbd: event.target.checked })
                    }
                  />
                  tbd
                </label>
              </dd>
            </div>
            {space ? (
              <div>
                <dt>space</dt>
                <dd>{space}</dd>
              </div>
            ) : null}
            {cadence ? (
              <div>
                <dt>cadence</dt>
                <dd>{cadence}</dd>
              </div>
            ) : null}
            <div className="studio-facts-place">
              <dt>place</dt>
              <dd>
                <FloridaAddressPicker
                  line
                  label="place"
                  value={placeText}
                  placeholder="add a place"
                  onChange={setPlaceDraft}
                  onCommit={keepPlace}
                />
              </dd>
            </div>
          </dl>
        </section>
      ) : null}

      {offerOpen && agreementOnInvoice ? (
        // the agreement went out with an invoice: it lives on the invoice tab
        <section className="studio-module studio-lead-offer">
          <p className="studio-home-label">
            <FileText aria-hidden="true" strokeWidth={1.5} />
            proposal
          </p>
          <p className="studio-composer-note">
            this client got their invoice with the service agreement, no proposal.
          </p>
          <div className="studio-row-action">
            <button type="button" className="studio-ghost" onClick={() => setFocus("invoice")}>
              <ShimmerLabel>open the invoice</ShimmerLabel>
            </button>
          </div>
        </section>
      ) : null}

      {(offerOpen && !agreementOnInvoice) || agreementInvoice ? (
        <section className="studio-module studio-lead-offer">
          <p className="studio-home-label">
            <FileText aria-hidden="true" strokeWidth={1.5} />
            {agreementInvoice ? "invoice" : concierge ? CONCIERGE_LABEL : "proposal"}
          </p>
          {signedPacket ? (
            <SignedPacket
              packet={signedPacket}
              letters={data.sentLetters}
              preview={{
                clientName: client?.name ?? "",
                clientEmail: client?.email ?? "",
                clientCompany: clientCompany(client),
                clientPhone: client?.phone ?? "",
                work,
                totalCents: proposalCents ?? signedPacket.totalCents,
                courtesyCents,
                cardFee: Boolean(signedPacket.cardFee),
                discountName: proposalDiscountFields.discount_label,
                discountPercent: proposalDiscountFields.discount_percent,
                depositCents: signedPacket.depositCents,
                fileUrl: localProposalUrl || keptPdfUrl,
                invoiceNumber: savedInvoiceTitle,
                stored: signedPreview,
                studioSigned: data.studioSignature ?? null,
              }}
              {...(proposalHref
                ? {
                    onCopy: () => {
                      if (copyText(proposalHref)) markCopied();
                      else toast.error("could not copy the link");
                    },
                  }
                : {})}
              {...(signedPacket.proposalId
                ? {
                    onSendBalance: () =>
                      balanceInvoice.mutate({
                        proposalId: signedPacket.proposalId ?? "",
                        send: false,
                      }),
                  }
                : {})}
              sending={balanceInvoice.isPending && !balanceLetter}
              onMarkPaid={() => {
                const paidSoFar = signedPacket.payments.reduce(
                  (sum, row) => sum + row.amount_cents,
                  0,
                );
                const first = paidSoFar === 0;
                setMarkPaid({
                  kind: "proposal",
                  id: signedPacket.proposalId,
                  title: first
                    ? signedPacket.depositCents < signedPacket.totalCents
                      ? "the deposit"
                      : "the invoice"
                    : "the balance",
                  dueCents: first
                    ? signedPacket.depositCents
                    : Math.max(0, signedPacket.totalCents - paidSoFar),
                });
              }}
            />
          ) : null}
          {signedPacket ? (
            sendRibbon
          ) : (
            <div className="studio-proposal-desk">
              {concierge ? (
                <label className="studio-fee-check is-wide" data-whats-new="concierge-proposal">
                  <input
                    type="checkbox"
                    checked={!agreementOnly}
                    onChange={(event) => {
                      proposalDirty.current = true;
                      setWork((current) => ({ ...current, agreementOnly: !event.target.checked }));
                    }}
                  />
                  <span>attach a proposal</span>
                </label>
              ) : null}
              {agreementOnly ? null : (
                <div className="studio-proposal-drop">
                  <label
                    className={cn(
                      "studio-file-drop",
                      proposalOver && "is-over",
                      (proposalFile || proposalName) && "is-set",
                    )}
                    onDragEnter={(event) => {
                      event.preventDefault();
                      setProposalOver(true);
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDragLeave={(event) => {
                      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                      setProposalOver(false);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      takeProposal(event.dataTransfer.files[0]);
                    }}
                  >
                    <Upload aria-hidden="true" strokeWidth={1.5} />
                    {proposalName ? <b className="studio-proposal-file">{proposalName}</b> : null}
                    <small>{proposalName ? "replace" : "or browse"}</small>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="sr-only"
                      onChange={(event) => {
                        takeProposal(event.target.files?.[0]);
                        event.target.value = "";
                      }}
                    />
                  </label>
                  {profile.role === "admin" && (proposalName || proposalHref) ? (
                    <button
                      type="button"
                      className="studio-proposal-clear"
                      aria-label="clear this proposal"
                      title="clear this proposal"
                      disabled={clearOffer.isPending}
                      onClick={() => setConfirmClear(true)}
                    >
                      <X aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              )}
              <div className="studio-proposal-terms is-cards">
                <InvoiceNumberField
                  value={proposalInvoiceNo}
                  placeholder={savedInvoiceTitle.replace(/^SS0*/, "")}
                  next={savedInvoiceTitle ? "" : nextInvoiceTitle}
                  onChange={(next) => {
                    proposalDirty.current = true;
                    setProposalInvoiceNo(next);
                  }}
                />
                <div className="studio-proposal-money">
                  <label className="studio-ask-field">
                    <span className="studio-ask-label">
                      {concierge ? "monthly amount" : "amount"}
                    </span>
                    <span className="studio-money">
                      <span aria-hidden="true">$</span>
                      <input
                        className="studio-textarea"
                        value={proposalAmount}
                        onChange={(event) => {
                          setProposalAmount(formatDollarInput(event.target.value));
                        }}
                        placeholder="12,000"
                        inputMode="decimal"
                      />
                    </span>
                  </label>
                  <DiscountField
                    value={{
                      name: proposalDiscountName,
                      text: proposalCourtesy,
                      mode: proposalDiscountMode,
                    }}
                    onChange={(next) => {
                      proposalDirty.current = true;
                      if (next.name !== undefined) setProposalDiscountName(next.name);
                      if (next.mode !== undefined) setProposalDiscountMode(next.mode);
                      if (next.text !== undefined) setProposalCourtesy(next.text);
                    }}
                  />
                </div>
                {concierge ? (
                  // floral concierge: the client picks on the invoice when the month is $1,000+
                  <div
                    className="studio-proposal-cards is-single"
                    role="group"
                    aria-label="payment"
                  >
                    <div className="studio-proposal-card is-on is-static">
                      <span className="studio-proposal-card-title">
                        <i className="studio-pill-dot" aria-hidden="true" />
                        {conciergeCanSplit(proposalCents)
                          ? "pay in full or 50 / 50, their choice"
                          : "pay in full"}
                      </span>
                      <small>
                        {conciergeCanSplit(proposalCents)
                          ? `they choose on the invoice: ${formatMoneyExact(proposalCents ?? 0)}, or ${formatMoneyExact(Math.round((proposalCents ?? 0) / 2))} now and the rest ${CONCIERGE_SPLIT_DAYS} days after the start date`
                          : "under $1,000 a month is paid in full. from $1,000, they can choose 50 / 50 on the invoice."}
                      </small>
                    </div>
                  </div>
                ) : (
                  <div className="studio-proposal-cards" role="group" aria-label="payment method">
                    <div
                      className={cn("studio-proposal-card", proposalPay === "deposit" && "is-on")}
                      onClick={() => {
                        proposalDirty.current = true;
                        setProposalPay("deposit");
                      }}
                    >
                      <button
                        type="button"
                        aria-pressed={proposalPay === "deposit"}
                        onClick={() => {
                          proposalDirty.current = true;
                          setProposalPay("deposit");
                        }}
                      >
                        {proposalPay === "deposit" ? (
                          <i className="studio-pill-dot" aria-hidden="true" />
                        ) : null}
                        {concierge ? "50 / 50" : "deposit"}
                      </button>
                      <small>
                        {concierge
                          ? proposalCents
                            ? `${formatMoneyExact(Math.round(proposalCents / 2))} now, ${formatMoneyExact(proposalCents - Math.round(proposalCents / 2))} in ${CONCIERGE_SPLIT_DAYS} days`
                            : `half now, half in ${CONCIERGE_SPLIT_DAYS} days`
                          : proposalCents
                            ? formatMoneyExact(Math.round(proposalCents / 2))
                            : "half the amount"}
                      </small>
                    </div>
                    <div
                      className={cn("studio-proposal-card", proposalPay === "full" && "is-on")}
                      onClick={() => {
                        proposalDirty.current = true;
                        setProposalPay("full");
                      }}
                    >
                      <button
                        type="button"
                        aria-pressed={proposalPay === "full"}
                        onClick={() => {
                          proposalDirty.current = true;
                          setProposalPay("full");
                        }}
                      >
                        {proposalPay === "full" ? (
                          <i className="studio-pill-dot" aria-hidden="true" />
                        ) : null}
                        pay in full
                      </button>
                      <small>
                        {concierge
                          ? proposalCents
                            ? formatMoneyExact(proposalCents)
                            : "the whole month"
                          : proposalCents
                            ? formatMoneyExact(proposalCents)
                            : "the whole amount"}
                      </small>
                    </div>
                  </div>
                )}
                <label className="studio-fee-check is-wide">
                  <input
                    type="checkbox"
                    checked={proposalFee}
                    onChange={(event) => {
                      proposalDirty.current = true;
                      setProposalFee(event.target.checked);
                    }}
                  />
                  <span>
                    add the 4% convenience fee to card + apple pay
                    {proposalFee && proposalCents
                      ? ` · ${formatMoneyExact(convenienceFee(proposalCents))}`
                      : ""}
                  </span>
                </label>
                <div
                  className="studio-proposal-work"
                  {...(agreementInvoice ? { "data-whats-new": "invoice-statement" } : {})}
                >
                  <p className="studio-home-label">
                    {concierge ? CONCIERGE_STATEMENT : "statement of work"}
                  </p>
                  {concierge ? (
                    <ConciergeDetailsFields
                      work={work}
                      split={conciergeCanSplit(proposalCents) ? "choice" : false}
                      monthly={proposalCents ? formatMoneyExact(proposalCents) : ""}
                      onChange={(next) => {
                        proposalDirty.current = true;
                        setWork(next);
                      }}
                    />
                  ) : (
                    <div className="studio-ask-grid is-two">
                      {STATEMENT_FIELDS.map((field) => (
                        <label
                          key={field.key}
                          className={cn("studio-ask-field", field.box && "studio-ask-span")}
                        >
                          <span className="studio-ask-label">{field.label}</span>
                          {field.box ? (
                            // the order and its logistics: text boxes, a line for each piece
                            <GrowBox
                              value={work[field.key]}
                              maxLength={2000}
                              onChange={(event) => {
                                proposalDirty.current = true;
                                setWork((current) => ({
                                  ...current,
                                  [field.key]: event.target.value,
                                }));
                              }}
                            />
                          ) : (
                            <input
                              className="studio-textarea"
                              value={work[field.key]}
                              onChange={(event) => {
                                proposalDirty.current = true;
                                setWork((current) => ({
                                  ...current,
                                  [field.key]: event.target.value,
                                }));
                              }}
                            />
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {proposalError && !proposalShare ? (
                <p className="studio-composer-note">{proposalError}</p>
              ) : null}
              <div
                className={cn("studio-ask-foot", profile.role === "admin" && "is-spread")}
                {...(agreementInvoice ? { "data-whats-new": "invoice-send" } : {})}
              >
                {profile.role === "admin" ? (
                  <button
                    type="button"
                    className="studio-proposal-preview"
                    onClick={() => setPacketOpen(true)}
                  >
                    preview
                  </button>
                ) : null}
                <Popover open={shareMenu} onOpenChange={setShareMenu}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="studio-today-go"
                      aria-expanded={shareMenu}
                      disabled={proposalBusy || post.isPending}
                    >
                      {copiedLink ? "copied" : "share"}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="end"
                    side="top"
                    sideOffset={8}
                    collisionPadding={16}
                    className="studio-proposal-share w-44 border-0 shadow-none data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100"
                    onOpenAutoFocus={(event) => event.preventDefault()}
                    onCloseAutoFocus={(event) => event.preventDefault()}
                    onFocusOutside={(event) => event.preventDefault()}
                  >
                    <button
                      type="button"
                      disabled={proposalBusy && !proposalHref}
                      onClick={() => {
                        if (!proposalHref) {
                          void copyProposal();
                          return;
                        }
                        const href = proposalHref;
                        const write = navigator.clipboard?.writeText?.(href);
                        setProposalError("");
                        markShared();
                        if (!write) {
                          if (copyText(href)) markCopied();
                          else setProposalError("could not copy the link");
                          return;
                        }
                        void write.then(
                          () => markCopied(),
                          () => {
                            setProposalError("could not copy the link");
                            toast.error("could not copy the link");
                          },
                        );
                      }}
                    >
                      {copiedLink ? "copied" : "copy link"}
                    </button>
                    <button
                      type="button"
                      disabled={proposalBusy}
                      onClick={() => {
                        setShareMenu(false);
                        downloadProposal();
                      }}
                    >
                      download
                    </button>
                    <button
                      type="button"
                      disabled={proposalBusy || post.isPending}
                      onClick={() => {
                        const problem = proposalProblem();
                        setShareMenu(false);
                        if (problem) {
                          setProposalError(problem);
                          return;
                        }
                        setProposalError("");
                        setProposalWords({
                          subject: sendTemplate?.subject || PROPOSAL_THREAD,
                          text: proposalCards(proposalLetterBody).text,
                        });
                        setProposalShare(true);
                      }}
                    >
                      email
                    </button>
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          )}
          <Dialog
            open={Boolean(balanceLetter)}
            onOpenChange={(open) => {
              if (!open && !balanceInvoice.isPending) setBalanceLetter(null);
            }}
          >
            <DialogContent
              overlayClassName="studio-task-veil"
              className="studio-task-modal is-ask is-soft"
              hideClose
              onOpenAutoFocus={(event) => event.preventDefault()}
            >
              <div className="studio-task-head">
                <DialogClose className="studio-task-close" aria-label="Close">
                  <X aria-hidden="true" />
                </DialogClose>
              </div>
              <DialogTitle className="sr-only">send the balance invoice</DialogTitle>
              <DialogDescription className="sr-only">
                this is the letter they will receive.
              </DialogDescription>
              <div className="studio-task-form">
                <p className="studio-proposal-signed-note">to {balanceLetter?.to}</p>
                {/* the words are editable here; the letter below fills in as they're typed */}
                <textarea
                  className="studio-letter-edit studio-balance-words"
                  value={balanceLetter?.words ?? ""}
                  rows={4}
                  aria-label="the letter's words"
                  onChange={(event) => {
                    const words = event.target.value;
                    setBalanceLetter((current) => (current ? { ...current, words } : current));
                  }}
                />
                <iframe
                  title="the balance invoice letter"
                  srcDoc={fillLetterWords(balanceLetter?.html ?? "", balanceLetter?.words ?? "")}
                  className="studio-balance-letter"
                />
                <div className="studio-ask-foot">
                  <button
                    type="button"
                    className="studio-today-go"
                    disabled={balanceInvoice.isPending}
                    onClick={() => {
                      const letter = balanceLetter;
                      if (!letter) return;
                      // ten seconds to undo, then it goes
                      setBalanceLetter(null);
                      queueLetter(
                        () =>
                          balanceInvoice.mutate({
                            proposalId: letter.proposalId,
                            send: true,
                            body: letter.words,
                          }),
                        () => setBalanceLetter(letter),
                        client?.name,
                      );
                    }}
                  >
                    {balanceInvoice.isPending ? "sending" : "send"}
                  </button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          <Dialog open={confirmClear} onOpenChange={setConfirmClear}>
            <DialogContent
              overlayClassName="studio-task-veil"
              className="studio-task-modal is-ask is-confirm is-soft"
              hideClose
            >
              <div className="studio-task-head">
                <DialogClose className="studio-task-close" aria-label="Close">
                  <X aria-hidden="true" />
                </DialogClose>
              </div>
              <DialogTitle className="sr-only">clear this proposal</DialogTitle>
              <DialogDescription className="sr-only">
                confirm before the proposal comes off this inquiry.
              </DialogDescription>
              <div className="studio-task-form">
                <p className="studio-review-confirm">
                  clear this proposal? its link stops working, and you can start a new one.
                </p>
                <div className="studio-ask-foot is-pair is-spread">
                  <button
                    type="button"
                    className="studio-ghost"
                    disabled={clearOffer.isPending}
                    onClick={() => setConfirmClear(false)}
                  >
                    keep it
                  </button>
                  <button
                    type="button"
                    className="studio-today-go"
                    disabled={clearOffer.isPending}
                    onClick={() => clearOffer.mutate()}
                  >
                    {clearOffer.isPending ? "clearing…" : "clear"}
                  </button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          <Dialog open={packetOpen} onOpenChange={setPacketOpen}>
            <DialogContent
              overlayClassName="studio-task-veil"
              className="studio-task-modal is-packet is-soft"
              hideClose
              onOpenAutoFocus={(event) => event.preventDefault()}
            >
              <div className="studio-task-head is-ask studio-packet-nav">
                <div className="studio-proposal-preview-nav" role="tablist" aria-label="preview">
                  {(
                    [
                      ["proposal", "proposal"],
                      ["agreement", concierge ? CONCIERGE_PAPER : "service agreement"],
                      ["invoice", "invoice"],
                    ] as const
                  )
                    .filter(([kind]) => !(agreementOnly && kind === "proposal"))
                    .map(([kind, label]) => (
                      <button
                        key={kind}
                        type="button"
                        role="tab"
                        aria-selected={shownPacketKind === kind}
                        className={shownPacketKind === kind ? "is-on" : undefined}
                        onClick={() => setPacketKind(kind)}
                      >
                        {label}
                      </button>
                    ))}
                </div>
                <DialogClose className="studio-task-close" aria-label="Close">
                  <X aria-hidden="true" />
                </DialogClose>
              </div>
              <DialogTitle className="sr-only">preview the packet</DialogTitle>
              <DialogDescription className="sr-only">
                proposal, service agreement, and invoice.
              </DialogDescription>
              <PacketPreview
                kind={shownPacketKind}
                clientName={client?.name ?? ""}
                clientEmail={client?.email ?? ""}
                clientCompany={clientCompany(client)}
                clientPhone={client?.phone ?? ""}
                work={work}
                totalCents={proposalCents ?? 0}
                courtesyCents={courtesyCents}
                cardFee={proposalFee}
                discountName={proposalDiscountFields.discount_label}
                discountPercent={proposalDiscountFields.discount_percent}
                depositCents={depositCents}
                fileUrl={localProposalUrl || keptPdfUrl}
                invoiceNumber={
                  proposalInvoiceNo
                    ? invoiceTitle(proposalInvoiceNo)
                    : savedInvoiceTitle || nextInvoiceTitle
                }
                stored={
                  proposalKey.current?.startsWith("preview_")
                    ? readPreviewProposal(proposalKey.current)
                    : null
                }
              />
            </DialogContent>
          </Dialog>
          <Dialog open={proposalShare} onOpenChange={setProposalShare}>
            <DialogContent
              overlayClassName="studio-task-veil"
              className="studio-task-modal is-ask is-soft"
              hideClose
              onOpenAutoFocus={(event) => event.preventDefault()}
            >
              <div className="studio-task-head">
                <DialogClose className="studio-task-close" aria-label="Close">
                  <X aria-hidden="true" />
                </DialogClose>
              </div>
              <DialogTitle className="sr-only">email the proposal</DialogTitle>
              <DialogDescription className="sr-only">
                this is the letter they will receive.
              </DialogDescription>
              <div className="studio-task-form">
                <LetterPreview
                  button={linkLabel}
                  body={proposalWords?.text ?? proposalLetterBody}
                  subject={proposalWords?.subject ?? (sendTemplate.subject || PROPOSAL_THREAD)}
                  href={proposalHref}
                  sender={signatureName(profile.full_name)}
                  onBody={(text) =>
                    setProposalWords((current) => ({
                      subject: current?.subject ?? PROPOSAL_THREAD,
                      text,
                    }))
                  }
                  onSubject={(subject) =>
                    setProposalWords((current) => ({
                      subject,
                      text: current?.text ?? proposalCards(proposalLetterBody).text,
                    }))
                  }
                />
                {proposalError ? <p className="studio-composer-note">{proposalError}</p> : null}
                <div className="studio-ask-foot">
                  <button
                    type="button"
                    className="studio-today-go"
                    disabled={proposalBusy || post.isPending}
                    onClick={() => void emailProposal()}
                  >
                    {proposalBusy || post.isPending ? "sending" : "send"}
                  </button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </section>
      ) : null}

      {invoiceOpen && !invoiceTakesAgreement ? (
        <section className="studio-module studio-lead-offer">
          <p className="studio-home-label">
            <FileText aria-hidden="true" strokeWidth={1.5} />
            invoice
          </p>
          <div className="studio-proposal-terms is-cards">
            <InvoiceNumberField
              value={invoiceDraft.number ?? ""}
              next={nextInvoiceTitle}
              onChange={(number) => editInvoice({ number })}
            />
            <div className="studio-proposal-money">
              <label className="studio-ask-field">
                <span className="studio-ask-label">amount</span>
                <span className="studio-money">
                  <span aria-hidden="true">$</span>
                  <input
                    className="studio-textarea"
                    value={
                      invoiceItems.length
                        ? formatDollarInput(String(invoiceListCents / 100))
                        : invoiceDraft.amount
                    }
                    readOnly={invoiceItems.length > 0}
                    title={invoiceItems.length > 0 ? "set by the items below" : undefined}
                    onChange={(event) =>
                      editInvoice({ amount: formatDollarInput(event.target.value) })
                    }
                    placeholder="250"
                    inputMode="decimal"
                  />
                </span>
              </label>
              <DiscountField
                value={{
                  name: invoiceDraft.discountName ?? "",
                  text: invoiceDraft.courtesy,
                  mode: invoiceDiscountMode,
                }}
                onChange={(next) =>
                  editInvoice({
                    ...(next.name !== undefined ? { discountName: next.name } : {}),
                    ...(next.mode !== undefined ? { discountMode: next.mode } : {}),
                    ...(next.text !== undefined ? { courtesy: next.text } : {}),
                  })
                }
              />
            </div>
            <div className="studio-proposal-cards" role="group" aria-label="payment">
              {(
                [
                  [
                    "full",
                    "pay in full",
                    invoiceTotalCents ? formatMoneyExact(invoiceTotalCents) : "the whole amount",
                  ],
                  [
                    "deposit",
                    "deposit",
                    invoiceTotalCents
                      ? formatMoneyExact(Math.round(invoiceTotalCents / 2))
                      : "half the amount",
                  ],
                ] as const
              ).map(([pay, label, hint]) => (
                <div
                  key={pay}
                  className={cn("studio-proposal-card", invoiceDraft.pay === pay && "is-on")}
                  onClick={() => editInvoice({ pay })}
                >
                  <button
                    type="button"
                    aria-pressed={invoiceDraft.pay === pay}
                    onClick={() => editInvoice({ pay })}
                  >
                    {invoiceDraft.pay === pay ? (
                      <i className="studio-pill-dot" aria-hidden="true" />
                    ) : null}
                    {label}
                  </button>
                  <small>{hint}</small>
                </div>
              ))}
            </div>
            <label className="studio-fee-check is-wide">
              <input
                type="checkbox"
                checked={Boolean(invoiceDraft.cardFee)}
                onChange={(event) => editInvoice({ cardFee: event.target.checked })}
              />
              <span>
                add the 4% convenience fee to card + apple pay
                {invoiceDraft.cardFee && invoiceTotalCents
                  ? ` · ${formatMoneyExact(convenienceFee(invoiceTotalCents))}`
                  : ""}
              </span>
            </label>
          </div>
          {proposalError ? <p className="studio-composer-note">{proposalError}</p> : null}
          <InvoicePreview
            cardFee={Boolean(invoiceDraft.cardFee)}
            discountPercent={invoiceDiscountPercent}
            discountName={invoiceDraft.discountName?.trim() || null}
            clientName={client?.name || "client"}
            clientEmail={client?.email ?? ""}
            clientCompany={clientCompany(client)}
            number={
              invoiceDraft.number
                ? invoiceTitle(invoiceDraft.number)
                : nextInvoiceTitle || "new invoice"
            }
            service={floralPackageName(work.occasion || work.flowers)}
            // an invoice of its own carries no booking line; each item can have its own detail
            bookingLine=""
            listCents={invoiceListCents}
            courtesyCents={invoiceCourtesyCents}
            totalCents={invoiceTotalCents}
            depositCents={invoiceDueCents}
            issuedOn={new Date().toISOString()}
            items={invoiceItems}
            catalog={catalog}
            onItems={(items) => editInvoice({ items })}
            onSend={previewInvoice}
            onPreview={() => setInvoiceView(true)}
            sending={proposalBusy || post.isPending}
            people={
              <MailPeople
                inline
                clientEmail={client?.email ?? null}
                more={moreTo}
                copy={copyTo}
                onMore={setMoreTo}
                onCopy={setCopyTo}
              />
            }
          />
          {sendRibbon}
          {sentInvoices.length ? (
            <div className="studio-sent-invoices">
              <p className="studio-ask-label">sent</p>
              {sentInvoices.map((sent) => (
                <div
                  key={sent.id}
                  className={cn("studio-ledger-row", sent.status === "canceled" && "is-canceled")}
                >
                  <b>
                    {sent.number}
                    <small>
                      {formatMoneyExact(sent.total_cents)}
                      {sent.pay_in_full
                        ? ""
                        : ` · ${formatMoneyExact(sent.due_now_cents)} deposit`}{" "}
                      · {mailStamp(sent.sent_at)}
                    </small>
                  </b>
                  <span className="studio-file-actions">
                    <i className={cn("studio-invoice-status", `is-${sent.status}`)}>
                      {INVOICE_STATUS[sent.status] ?? sent.status}
                    </i>
                    {sent.public_url ? (
                      <a
                        href={sent.public_url}
                        target="_blank"
                        rel="noreferrer"
                        className="auth-text-action"
                      >
                        {sent.public_url.includes("squareup.com")
                          ? "open in square"
                          : "open invoice"}
                      </a>
                    ) : null}
                    {sent.status === "sent" || sent.status === "deposit_paid" ? (
                      <button
                        type="button"
                        className="auth-text-action"
                        onClick={() =>
                          setMarkPaid({
                            kind: "invoice",
                            id: sent.id,
                            title: sent.number,
                            dueCents:
                              sent.paid_cents > 0
                                ? sent.total_cents - sent.paid_cents
                                : sent.due_now_cents,
                          })
                        }
                      >
                        mark paid
                      </button>
                    ) : null}
                    {/* only an invoice nothing's been paid on; one with a payment needs a refund */}
                    {sent.status === "sent" && sent.paid_cents === 0 && cancelAsk !== sent.id ? (
                      <button
                        type="button"
                        className="auth-text-action"
                        onClick={() => setCancelAsk(sent.id)}
                      >
                        cancel
                      </button>
                    ) : null}
                  </span>
                  {cancelAsk === sent.id ? (
                    <div className="studio-invoice-cancel" role="alert">
                      <span>cancel {sent.number}? its pay link stops working.</span>
                      <button
                        type="button"
                        className="auth-text-action is-danger"
                        disabled={cancelInvoiceMutation.isPending}
                        onClick={() =>
                          cancelInvoiceMutation.mutate({ id: sent.id, number: sent.number })
                        }
                      >
                        {cancelInvoiceMutation.isPending ? "canceling…" : "cancel invoice"}
                      </button>
                      <button
                        type="button"
                        className="auth-text-action"
                        disabled={cancelInvoiceMutation.isPending}
                        onClick={() => setCancelAsk(null)}
                      >
                        keep it
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {filesOpen ? (
        <section className="studio-module studio-lead-files">
          <p className="studio-home-label">
            <Folder aria-hidden="true" strokeWidth={1.5} />
            files
          </p>
          <label
            className={cn("studio-file-drop", fileOver && "is-over")}
            onDragEnter={(event) => {
              event.preventDefault();
              setFileOver(true);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
              setFileOver(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setFileOver(false);
              const dropped = event.dataTransfer.files;
              for (const file of Array.from(dropped)) void addToFiles(file);
            }}
          >
            <Upload aria-hidden="true" strokeWidth={1.5} />
            <b>{fileOver ? "drop it here" : "drop a file here"}</b>
            {fileOver ? null : <small>or browse</small>}
            <input
              type="file"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void addToFiles(file);
              }}
            />
          </label>
          {allFiles.map((file) => {
            const name = file.name ?? file.file_path;
            // the whole row opens the file; the x to remove it shows on hover
            return (
              <div key={file.id} className="studio-ledger-row studio-file-row">
                {"signed_url" in file && file.signed_url ? (
                  <a
                    href={file.signed_url}
                    target="_blank"
                    rel="noreferrer"
                    className="studio-file-open"
                    onClick={(event) => openFile(event, file.id)}
                  >
                    <b>{name}</b>
                  </a>
                ) : (
                  <b>{name}</b>
                )}
                <button
                  type="button"
                  className="studio-file-remove"
                  aria-label={`remove ${name}`}
                  title="remove"
                  disabled={removingFile === file.id}
                  onClick={() => setFileToRemove({ id: file.id, name })}
                >
                  <X aria-hidden="true" strokeWidth={1.5} />
                </button>
              </div>
            );
          })}
        </section>
      ) : null}

      <Dialog
        open={Boolean(fileToRemove)}
        onOpenChange={(open) => (open ? null : setFileToRemove(null))}
      >
        <DialogContent
          overlayClassName="studio-task-veil"
          className="studio-task-modal is-ask is-confirm is-soft"
          hideClose
        >
          <div className="studio-task-head">
            <DialogClose className="studio-task-close" aria-label="Close">
              <X aria-hidden="true" />
            </DialogClose>
          </div>
          <DialogTitle className="sr-only">remove this file</DialogTitle>
          <DialogDescription className="sr-only">
            confirm before the file leaves this lead.
          </DialogDescription>
          <div className="studio-task-form">
            <p className="studio-review-confirm">
              remove {fileToRemove?.name}? it leaves this lead for good.
            </p>
            <div className="studio-ask-foot is-pair is-spread">
              <button type="button" className="studio-ghost" onClick={() => setFileToRemove(null)}>
                keep it
              </button>
              <button
                type="button"
                className="studio-today-go"
                onClick={() => fileToRemove && void removeStudioFile(fileToRemove)}
              >
                remove
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <MarkPaidDialog
        open={Boolean(markPaid)}
        title={markPaid?.title ?? "it"}
        dueCents={markPaid?.dueCents ?? 0}
        busy={markPaidMutation.isPending}
        onOpenChange={(open) => {
          if (!open) setMarkPaid(null);
        }}
        onConfirm={(payment) => markPaidMutation.mutate(payment)}
      />
      <Dialog open={invoiceView} onOpenChange={setInvoiceView}>
        <DialogContent
          overlayClassName="studio-task-veil"
          className="studio-task-modal is-packet is-invoice-view is-soft"
          hideClose
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <div className="studio-task-head is-ask studio-packet-nav">
            <div className="studio-proposal-preview-nav" role="tablist" aria-label="preview">
              <button type="button" role="tab" aria-selected className="is-on">
                invoice
              </button>
            </div>
            <DialogClose className="studio-task-close" aria-label="Close">
              <X aria-hidden="true" />
            </DialogClose>
          </div>
          <DialogTitle className="sr-only">preview the invoice</DialogTitle>
          <DialogDescription className="sr-only">
            the invoice as the client sees it.
          </DialogDescription>
          <div className="client-packet is-preview">
            <InvoicePreview
              cardFee={Boolean(invoiceDraft.cardFee)}
              discountPercent={invoiceDiscountPercent}
              discountName={invoiceDraft.discountName?.trim() || null}
              clientName={client?.name || "client"}
              clientEmail={client?.email ?? ""}
              clientCompany={clientCompany(client)}
              number={
                invoiceDraft.number
                  ? invoiceTitle(invoiceDraft.number)
                  : nextInvoiceTitle || "SS… · given on send"
              }
              service={floralPackageName(work.occasion || work.flowers)}
              bookingLine=""
              listCents={invoiceListCents}
              courtesyCents={invoiceCourtesyCents}
              totalCents={invoiceTotalCents}
              depositCents={invoiceDueCents}
              issuedOn={new Date().toISOString()}
              items={invoiceItems}
            />
          </div>
          <div className="studio-ask-foot is-pair is-spread">
            <button type="button" className="studio-ghost" onClick={() => setInvoiceView(false)}>
              keep editing
            </button>
            <button
              type="button"
              className="studio-today-go"
              disabled={proposalBusy || post.isPending}
              onClick={() => {
                setInvoiceView(false);
                previewInvoice();
              }}
            >
              send invoice
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={invoiceShare} onOpenChange={setInvoiceShare}>
        <DialogContent
          overlayClassName="studio-task-veil"
          className="studio-task-modal is-ask is-soft"
          hideClose
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <div className="studio-task-head">
            <DialogClose className="studio-task-close" aria-label="Close">
              <X aria-hidden="true" />
            </DialogClose>
          </div>
          <DialogTitle className="sr-only">email the invoice</DialogTitle>
          <DialogDescription className="sr-only">
            this is the letter they will receive.
          </DialogDescription>
          <div className="studio-task-form">
            {invoiceShare ? (
              <LetterPreview
                subject={fillTemplate(invoiceLetter().subject, {
                  invoice: invoiceDraft.number ? invoiceTitle(invoiceDraft.number) : "SS…",
                })}
                body={invoiceWords ?? invoiceLetter().text}
                onBody={setInvoiceWords}
                href={null}
                button="pay your invoice"
                to={mailRecord(uniqueMails([client?.email, ...moreTo]), copyTo).line}
                sender={signatureName(profile.full_name)}
              />
            ) : null}
            {proposalError ? <p className="studio-composer-note">{proposalError}</p> : null}
            <div className="studio-ask-foot is-pair is-spread">
              <button
                type="button"
                className="studio-ghost"
                disabled={proposalBusy || post.isPending}
                onClick={() => setInvoiceShare(false)}
              >
                keep editing
              </button>
              <button
                type="button"
                className="studio-today-go"
                disabled={proposalBusy || post.isPending}
                onClick={sendInvoiceSoon}
              >
                {proposalBusy || post.isPending ? "sending" : "send invoice"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {showJob && !candidate && inquiry.status !== "closed" ? (
        <button
          type="button"
          className="studio-ghost studio-lead-archive"
          onClick={() => setConfirmArchive(true)}
        >
          archive this inquiry
        </button>
      ) : null}
    </div>
  );
}

const SEND_HOLD_MS = 10_000;

/** The ten seconds after send: a pink line drains under the letter, with undo beside it. */
function SendRibbon({ line, onUndo }: { line: string; onUndo: () => void }) {
  const [left, setLeft] = useState(SEND_HOLD_MS / 1000);
  const ribbon = useRef<HTMLDivElement>(null);
  // sent from the bottom of a long invoice, the ribbon comes into view so undo is in reach
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ribbon.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "nearest" });
  }, []);
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => {
      setLeft(Math.max(0, Math.ceil((SEND_HOLD_MS - (Date.now() - started)) / 1000)));
    }, 250);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div ref={ribbon} className="studio-send-ribbon" role="status">
      <div className="studio-send-ribbon-row">
        <span>
          {line} in <em>{left}</em>
        </span>
        <button type="button" className="studio-send-undo" onClick={onUndo}>
          undo
        </button>
      </div>
      <div className="studio-send-ribbon-track" aria-hidden="true">
        <i style={{ animationDuration: `${SEND_HOLD_MS}ms` }} />
      </div>
    </div>
  );
}

const LEAD_RETRY_KEY = "say-sukii-lead-retry";
const LEAD_RETRY_SECONDS = 5;

/**
 * An inquiry that didn't open. Usually the studio was just updated while this tab was open,
 * so the page reloads itself once; if that doesn't help, it says so and offers a way through.
 */
function LeadMiss({ id }: { id: string }) {
  const [tried, setTried] = useState<boolean | null>(null);
  const [left, setLeft] = useState(LEAD_RETRY_SECONDS);

  useEffect(() => {
    let already = false;
    try {
      already = sessionStorage.getItem(LEAD_RETRY_KEY) === id;
    } catch {
      already = false;
    }
    setTried(already);
    if (already) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const remaining = LEAD_RETRY_SECONDS - Math.floor((Date.now() - started) / 1000);
      setLeft(Math.max(0, remaining));
      if (remaining <= 0) {
        window.clearInterval(timer);
        reloadOnce(id);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [id]);

  if (tried === null) return null;

  if (!tried) {
    return (
      <div className="studio-lead-miss">
        <div className="studio-lead-miss-outline" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="studio-lead-miss-try" role="status">
          <span>
            trying again in <em>{left}</em>
          </span>
          <button type="button" className="studio-ghost" onClick={() => reloadOnce(id)}>
            reload now
          </button>
        </div>
        <div className="studio-lead-miss-track" aria-hidden="true">
          <b style={{ animationDuration: `${LEAD_RETRY_SECONDS}s` }} />
        </div>
        <p className="studio-lead-miss-note">it opens on its own once the page catches up.</p>
      </div>
    );
  }

  return (
    <div className="studio-lead-miss">
      <RecordHello title="this inquiry" note="it didn't open just now." />
      <section className="studio-module is-summary">
        <p className="studio-home-label">
          <span className="studio-summary-mark" aria-hidden="true" />
          <span>summary</span>
        </p>
        <p>
          this inquiry didn't open, even after a fresh start. nothing is lost: its letters,
          proposal, and notes are all still on it.
        </p>
        <p className="studio-summary-next">
          <span>next</span>
          reload once more. if it still won't open, the studio can look into it.
        </p>
      </section>
      <div className="studio-ask-foot is-pair">
        <button type="button" className="studio-today-go" onClick={() => reloadOnce(id)}>
          reload
        </button>
        <Link to="/pipeline" className="studio-ghost">
          back to inquiries
        </Link>
      </div>
    </div>
  );
}

function reloadOnce(id: string) {
  try {
    sessionStorage.setItem(LEAD_RETRY_KEY, id);
  } catch {
    // without storage the reload still happens; the fallback just won't know it was tried
  }
  window.location.reload();
}

function clearLeadRetry(id: string) {
  try {
    if (typeof window !== "undefined" && sessionStorage.getItem(LEAD_RETRY_KEY) === id) {
      sessionStorage.removeItem(LEAD_RETRY_KEY);
    }
  } catch {
    // nothing to clear
  }
}
