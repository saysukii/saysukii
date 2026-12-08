import type {
  ClientRow,
  InquiryMessageRow,
  InquiryRow,
  InquiryStatus,
  ProfileRow,
  ProposalLineItemRow,
  ProposalRow,
  TaskRow,
  VendorRow,
  VenueRow,
} from "@/integrations/supabase/types";
import { assembleStudioToday } from "@/lib/os/studio-today";
import { readPreviewArrivals } from "@/lib/preview-arrivals";
import { clientSlugs, inquirySlugs } from "@/lib/os/inquiry-desk";
import { isBookInquiry } from "@/lib/os/inquiry-detection";
import { desiredInquiryAutoTask } from "@/lib/os/inquiry-tasks";
import {
  buildInquirySummaryFacts,
  resolveInquirySummaryText,
  type InquirySummaryProposal,
} from "@/lib/os/inquiry-summary";
import {
  FENTY_DEMO_INQUIRY,
  fentyDemoProposal,
  previewProposalForInquiry,
} from "@/lib/preview-proposals";
import { sentLetterLine, type SentLetter } from "@/lib/sent-letters";

const now = Date.now();
const iso = (days: number) => new Date(now + days * 86_400_000).toISOString();
const dateOnly = (days: number) => iso(days).slice(0, 10);

export const PREVIEW_IDS = {
  clientAmelia: "10000000-0000-4000-8000-000000000011",
  clientHarbor: "10000000-0000-4000-8000-000000000012",
  clientLumen: "10000000-0000-4000-8000-000000000013",
  clientMaya: "10000000-0000-4000-8000-000000000014",
  clientElena: "10000000-0000-4000-8000-000000000015",
  clientCamila: "10000000-0000-4000-8000-000000000016",
  clientNoor: "10000000-0000-4000-8000-000000000017",
  clientJules: "10000000-0000-4000-8000-000000000018",
  clientFenty: "10000000-0000-4000-8000-000000000019",
  clientAna: "10000000-0000-4000-8000-00000000001a",
  inquiryWedding: "20000000-0000-4000-8000-000000000021",
  inquiryBrand: "20000000-0000-4000-8000-000000000022",
  inquiryCorporate: "20000000-0000-4000-8000-000000000023",
  inquiryFresh: "20000000-0000-4000-8000-000000000027",
  inquiryCandidate: "20000000-0000-4000-8000-000000000028",
  inquiryReviewMaya: "20000000-0000-4000-8000-00000000002a",
  inquiryReviewLumen: "20000000-0000-4000-8000-00000000002b",
  inquiryReviewAmelia: "20000000-0000-4000-8000-00000000002c",
  inquiryReviewHarbor: "20000000-0000-4000-8000-00000000002d",
  inquiryReviewCamila: "20000000-0000-4000-8000-00000000002e",
  inquiryReviewNoor: "20000000-0000-4000-8000-00000000002f",
  inquiryReviewJules: "20000000-0000-4000-8000-000000000030",
  inquiryArrived: "20000000-0000-4000-8000-000000000029",
  inquiryFenty: FENTY_DEMO_INQUIRY,
  inquiryConcierge: "20000000-0000-4000-8000-000000000044",
  inquiryProduction: "20000000-0000-4000-8000-000000000041",
  inquiryWrapped: "20000000-0000-4000-8000-000000000042",
  inquirySupper: "20000000-0000-4000-8000-000000000043",
  proposalDraft: "40000000-0000-4000-8000-000000000041",
  proposalSent: "40000000-0000-4000-8000-000000000042",
  proposalAccepted: "40000000-0000-4000-8000-000000000043",
  projectEditorial: "30000000-0000-4000-8000-000000000031",
  projectWedding: "30000000-0000-4000-8000-000000000032",
  projectPopup: "30000000-0000-4000-8000-000000000033",
  inquiryProposalOut: "20000000-0000-4000-8000-000000000024",
  taskEditorialLoadIn: "b0000000-0000-4000-8000-0000000000b6",
  taskOasisOrder: "b0000000-0000-4000-8000-0000000000b7",
  taskWeddingDone: "b0000000-0000-4000-8000-0000000000b8",
  venueVizcaya: "50000000-0000-4000-8000-000000000051",
  venueHarbor: "50000000-0000-4000-8000-000000000052",
  vendorMiami: "60000000-0000-4000-8000-000000000061",
  vendorWholesale: "60000000-0000-4000-8000-000000000062",
} as const;

const PREVIEW_STUDIO_SIGNATURE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="140" viewBox="0 0 480 140"><path d="M24 92c18-58 46-70 52-30s-20 56-4 40 40-70 60-58-10 62 6 52 30-44 46-40-6 40 10 36 26-30 40-28 2 24 16 22 30-18 44-16" fill="none" stroke="#24221f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
)}`;

const clients: Record<string, ClientRow> = {
  // a floral concierge prospect, ready for her agreement and first invoice
  [PREVIEW_IDS.clientAna]: {
    id: PREVIEW_IDS.clientAna,
    name: "Ana Ruiz",
    email: "ana.ruiz@example.com",
    phone: "(305) 555-0177",
    organization: null,
    type: "individual",
    source: "Referral",
    notes: "Loves quiet colors. Two cats, so nothing toxic to them.",
    archived: false,
    created_at: iso(-9),
    updated_at: iso(-2),
  },
  // the client behind the /fenty-beauty demo proposal
  [PREVIEW_IDS.clientFenty]: {
    id: PREVIEW_IDS.clientFenty,
    name: "Fenty Beauty",
    email: "events@fentybeauty.com",
    phone: "(305) 555-0142",
    organization: "Fenty Beauty",
    type: "brand",
    source: "Website",
    notes: null,
    archived: false,
    created_at: iso(-6),
    updated_at: iso(-6),
  },
  [PREVIEW_IDS.clientAmelia]: {
    id: PREVIEW_IDS.clientAmelia,
    name: "Amelia Chen",
    email: "amelia@example.com",
    phone: "(305) 555-0112",
    organization: null,
    type: "individual",
    source: "Instagram",
    notes: "Prefers blush and ivory palette.",
    archived: false,
    created_at: iso(-12),
    updated_at: iso(-12),
  },
  [PREVIEW_IDS.clientHarbor]: {
    id: PREVIEW_IDS.clientHarbor,
    name: "Harbor House Events",
    email: "events@harborhouse.com",
    phone: "(786) 555-0198",
    organization: "Harbor House",
    type: "venue_partner",
    source: "Referral",
    notes: null,
    archived: false,
    created_at: iso(-6),
    updated_at: iso(-6),
  },
  [PREVIEW_IDS.clientLumen]: {
    id: PREVIEW_IDS.clientLumen,
    name: "Lumen Studio",
    email: "hello@lumenstudio.co",
    phone: null,
    organization: "Lumen Studio",
    type: "brand",
    source: "Website",
    notes: null,
    archived: false,
    created_at: iso(-2),
    updated_at: iso(-2),
  },
  [PREVIEW_IDS.clientMaya]: {
    id: PREVIEW_IDS.clientMaya,
    name: "Maya Santos",
    email: "maya@example.com",
    phone: "(305) 555-0176",
    organization: null,
    type: "individual",
    source: "instagram",
    notes: null,
    archived: false,
    created_at: iso(0),
    updated_at: iso(0),
  },
  [PREVIEW_IDS.clientElena]: {
    id: PREVIEW_IDS.clientElena,
    name: "Elena Ruiz",
    email: "elena@example.com",
    phone: null,
    organization: null,
    type: "individual",
    source: "gmail",
    notes: null,
    archived: false,
    created_at: iso(-2),
    updated_at: iso(-2),
  },
  [PREVIEW_IDS.clientCamila]: {
    id: PREVIEW_IDS.clientCamila,
    name: "Camila Reyes",
    email: "camila.reyes@gmail.com",
    phone: "(954) 555-0194",
    organization: null,
    type: "individual",
    source: "instagram",
    notes: null,
    archived: false,
    created_at: iso(0),
    updated_at: iso(0),
  },
  [PREVIEW_IDS.clientNoor]: {
    id: PREVIEW_IDS.clientNoor,
    name: "Noor Hale",
    email: "noor@example.com",
    phone: null,
    organization: null,
    type: "individual",
    source: "gmail",
    notes: null,
    archived: false,
    created_at: iso(-3),
    updated_at: iso(-3),
  },
  [PREVIEW_IDS.clientJules]: {
    id: PREVIEW_IDS.clientJules,
    name: "Jules Park",
    email: "jules@example.com",
    phone: null,
    organization: null,
    type: "brand",
    source: "gmail",
    notes: null,
    archived: false,
    created_at: iso(-4),
    updated_at: iso(-4),
  },
};

// the studio's venues and vendors as they sit in notion, so the directory reads like the real book
const venues: VenueRow[] = [
  {
    id: PREVIEW_IDS.venueVizcaya,
    name: "Vizcaya Museum & Gardens",
    address: "3251 S Miami Ave, Miami, FL 33129",
    category: "museum + gardens",
    website: "vizcaya.org",
    capacity: "300",
    contact_name: "Events desk",
    contact_email: "events@vizcaya.org",
    contact_phone: "(305) 250-9133",
    load_in_notes:
      "Service entrance on the south side after 2 PM. No open flame in the gardens, so candles stay in hurricanes.",
    archived: false,
    created_at: iso(-90),
    updated_at: iso(-11),
  },
  {
    id: PREVIEW_IDS.venueHarbor,
    name: "Harbor House",
    address: "Key Biscayne, FL",
    category: "event space",
    website: "harborhouseevents.com",
    capacity: "180",
    contact_name: "Morgan Lee",
    contact_email: "morgan@harborhouse.com",
    contact_phone: "(786) 555-0100",
    load_in_notes: "Freight elevator to terrace level. Load-in window is two hours before guests.",
    archived: false,
    created_at: iso(-60),
    updated_at: iso(-7),
  },
  {
    id: "50000000-0000-4000-8000-000000000053",
    name: "Studio 7 Miami",
    address: "638 NW 62nd St, Miami, FL 33150-4330",
    category: "event space",
    website: null,
    capacity: null,
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    load_in_notes: null,
    archived: false,
    created_at: iso(-60),
    updated_at: iso(-7),
  },
  {
    id: "50000000-0000-4000-8000-000000000054",
    name: "Nautilus by Sonesta",
    address: "1825 Collins Ave, Miami Beach, FL 33139-7414",
    category: "hotel",
    website: "sonesta.com",
    capacity: null,
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    load_in_notes: null,
    archived: false,
    created_at: iso(-60),
    updated_at: iso(-7),
  },
  {
    id: "50000000-0000-4000-8000-000000000055",
    name: "N'namdi Gallery",
    address: "6505 NE 2nd Ave, Miami, FL 33138-6008",
    category: "event space",
    website: "nnamdicontemporary.com",
    capacity: null,
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    load_in_notes: null,
    archived: false,
    created_at: iso(-60),
    updated_at: iso(-7),
  },
  {
    id: "50000000-0000-4000-8000-000000000056",
    name: "Ampersand Studios",
    address: "31 NE 17th St, Miami, FL 33132-1202",
    category: "event space",
    website: "amperstudios.com",
    capacity: null,
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    load_in_notes: null,
    archived: false,
    created_at: iso(-60),
    updated_at: iso(-7),
  },
  {
    id: "50000000-0000-4000-8000-000000000057",
    name: "HGAB Studios",
    address: "46 NW 36th St, Miami, FL 33127-3157",
    category: "event space",
    website: "hgabstudios.com",
    capacity: null,
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    load_in_notes: null,
    archived: false,
    created_at: iso(-60),
    updated_at: iso(-7),
  },
  {
    id: "50000000-0000-4000-8000-000000000058",
    name: "SCOPE Art Fair",
    address: "",
    category: "gallery",
    website: "scope-art.com",
    capacity: null,
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    load_in_notes: null,
    archived: false,
    created_at: iso(-60),
    updated_at: iso(-7),
  },
  {
    id: "50000000-0000-4000-8000-000000000059",
    name: "Museum of Contemporary Art",
    address: "Museum of Contemporary Art",
    category: "event space",
    website: null,
    capacity: null,
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    load_in_notes: null,
    archived: false,
    created_at: iso(-60),
    updated_at: iso(-7),
  },
  {
    id: "50000000-0000-4000-8000-00000000005a",
    name: "SOHO Beach House Miami",
    address: "Soho Beach House Miami in Miami",
    category: "event space",
    website: "sohohouse.com",
    capacity: null,
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    load_in_notes: null,
    archived: false,
    created_at: iso(-60),
    updated_at: iso(-7),
  },
  {
    id: "50000000-0000-4000-8000-00000000005b",
    name: "Lavan Venue",
    address: "3861 Stirling Rd, Fort Lauderdale, FL 33312-6216",
    category: "event space",
    website: "lavancateringandevents.com",
    capacity: null,
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    load_in_notes: null,
    archived: false,
    created_at: iso(-60),
    updated_at: iso(-7),
  },
  {
    id: "50000000-0000-4000-8000-00000000005c",
    name: "Perez Art Musem Miami",
    address: "1103 Biscayne Blvd, Miami, FL 33132-1758",
    category: "event space",
    website: "pamm.org",
    capacity: null,
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    load_in_notes: null,
    archived: false,
    created_at: iso(-60),
    updated_at: iso(-7),
  },
];

const vendors: VendorRow[] = [
  {
    id: PREVIEW_IDS.vendorMiami,
    name: "jet fresh flowers",
    type: "wholesaler",
    contact_name: null,
    contact_email: null,
    contact_phone: "305.499.9144",
    ordering_method: "Text the standing order by 10 AM. Pickup at the Doral cooler.",
    address: "7725 NW 41 St. Suite 100 Doral Florida 33166",
    archived: false,
    created_at: iso(-120),
    updated_at: iso(-6),
  },
  {
    id: PREVIEW_IDS.vendorWholesale,
    name: "mayesh flowers miami",
    type: "wholesaler",
    contact_name: null,
    contact_email: null,
    contact_phone: "305.468.8225",
    ordering_method: null,
    address: "1220 Oriole Ave. Miami Springs FL 33166",
    archived: false,
    created_at: iso(-120),
    updated_at: iso(-6),
  },
  {
    id: "60000000-0000-4000-8000-000000000063",
    name: "field of flowers",
    type: "wholesaler",
    contact_name: null,
    contact_email: null,
    contact_phone: "954.484.6771",
    ordering_method: null,
    address: "5101 S University Dr Davie FL 33328",
    archived: false,
    created_at: iso(-120),
    updated_at: iso(-6),
  },
  {
    id: "60000000-0000-4000-8000-000000000064",
    name: "quality wholesale",
    type: "wholesaler",
    contact_name: null,
    contact_email: null,
    contact_phone: "305.594.1801",
    ordering_method: null,
    address: "7074 NW 50th St. Miami FL 33166",
    archived: false,
    created_at: iso(-120),
    updated_at: iso(-6),
  },
  {
    id: "60000000-0000-4000-8000-000000000065",
    name: "island tropical",
    type: "wholesaler",
    contact_name: null,
    contact_email: null,
    contact_phone: "305.477.8914",
    ordering_method: null,
    address: "6903 NW 46th St. Miami FL 33166",
    archived: false,
    created_at: iso(-120),
    updated_at: iso(-6),
  },
];

function inquiry(
  id: string,
  clientId: string,
  status: InquiryStatus,
  overrides: Partial<InquiryRow> = {},
): InquiryRow {
  return {
    id,
    client_id: clientId,
    event_date: dateOnly(120),
    event_date_tbd: false,
    event_type: "wedding",
    venue_id: null,
    venue_text: "Vizcaya Museum & Gardens, Miami, FL",
    guest_count: 140,
    budget_range: "$20,000–$40,000",
    source: "Instagram",
    message: "Soft garden romance with orchids and trailing greenery.",
    status,
    closed_reason: status === "closed" ? "Timeline changed" : null,
    received_at: iso(status === "new" ? -5 : -14),
    contacted_at: ["contacted", "in_conversation", "proposal_sent", "booked", "closed"].includes(
      status,
    )
      ? iso(-10)
      : null,
    proposal_sent_at: ["proposal_sent", "booked"].includes(status) ? iso(-6) : null,
    booked_at: status === "booked" ? iso(-2) : null,
    closed_at: status === "closed" ? iso(-1) : null,
    archived: false,
    created_by: null,
    updated_at: iso(-1),
    origin: "form",
    detection_status: "na",
    detection_confidence: null,
    detection_reason: null,
    source_message_id: null,
    summary_text: null,
    summary_generated_at: null,
    ...overrides,
  };
}

const inquiries: InquiryRow[] = [
  // floral concierge: weekly flowers at home, starting soon, in conversation and ready to book
  inquiry(PREVIEW_IDS.inquiryConcierge, PREVIEW_IDS.clientAna, "in_conversation", {
    event_type: "subscription",
    event_date: dateOnly(9),
    venue_text: "3480 Main Hwy, Coconut Grove, FL",
    guest_count: null,
    budget_range: null,
    source: "Referral",
    message:
      "space: home\ncadence: weekly\nweekly flowers for the living room, dining table and the entry. quiet colors, something i can live with.",
    received_at: iso(-9),
    updated_at: iso(-2),
  }),
  // its proposal is the /fenty-beauty demo, so the summary follows the demo as it moves
  inquiry(PREVIEW_IDS.inquiryFenty, PREVIEW_IDS.clientFenty, "proposal_sent", {
    event_date: "2027-03-12",
    event_type: "private",
    venue_text: "The Shelbourne by Proper, 1801 Collins Ave, Miami Beach",
    guest_count: 40,
    budget_range: "$4,000–$5,000",
    message: "A private dinner for the team, with a long table in deep pinks.",
    received_at: iso(-6),
  }),
  inquiry(PREVIEW_IDS.inquiryWedding, PREVIEW_IDS.clientAmelia, "in_conversation", {
    received_at: iso(-5),
  }),
  inquiry(PREVIEW_IDS.inquiryBrand, PREVIEW_IDS.clientLumen, "new", {
    event_date: null,
    event_date_tbd: true,
    event_type: "brand_activation",
    venue_text: "Wynwood, Miami, FL",
    budget_range: "$10,000–$20,000",
    message: "Immersive floral moment for a product launch.",
    received_at: iso(-1),
  }),
  inquiry(PREVIEW_IDS.inquiryFresh, PREVIEW_IDS.clientMaya, "new", {
    event_date: "2026-10-01",
    event_type: "wedding",
    venue_text: "Seminole Hard Rock Hotel and Casino, 1 Seminole Way, Hollywood, FL",
    guest_count: null,
    budget_range: "$20,000+",
    source: "instagram",
    message: "Time: 7:00 pm\nwarm candlelight, garden roses, a long table that feels like dusk.",
    received_at: iso(0),
    updated_at: iso(0),
  }),
  inquiry(PREVIEW_IDS.inquiryCorporate, PREVIEW_IDS.clientHarbor, "in_conversation", {
    event_type: "corporate",
    venue_text: "Key Biscayne, FL",
    status: "in_conversation",
    received_at: iso(-8),
    message:
      "Corporate send for a spring editorial at the house. The arrival should feel like a garden room — orchard branches, pale citrus, and a long table that can hold conversation without shouting. Keep the palette quiet: oat, blush, a little sage. The team will walk the terrace at golden hour, then move inside for dinner. If the notes run long, they should still live on this card without stretching the desk.",
  }),
  inquiry(PREVIEW_IDS.inquiryProposalOut, PREVIEW_IDS.clientAmelia, "proposal_sent", {
    received_at: iso(-12),
  }),
  inquiry("20000000-0000-4000-8000-000000000025", PREVIEW_IDS.clientHarbor, "booked", {
    status: "booked",
    received_at: iso(-20),
  }),
  // a wedding that's come and gone, its production wrapped
  inquiry(PREVIEW_IDS.inquiryWrapped, PREVIEW_IDS.clientElena, "booked", {
    event_type: "wedding",
    event_date: dateOnly(-12),
    venue_text: "Vizcaya Museum & Gardens, 3251 S Miami Ave, Miami, FL",
    guest_count: 160,
    budget_range: "$20,000+",
    source: "instagram",
    message: "Garden ceremony at dusk, a long table under the loggia.",
    received_at: iso(-120),
  }),
  // a booked brand activation with its production underway, for the production tab
  inquiry(PREVIEW_IDS.inquiryProduction, PREVIEW_IDS.clientLumen, "booked", {
    event_type: "brand_activation",
    event_date: dateOnly(10),
    venue_text: "Pérez Art Museum Miami, 1103 Biscayne Blvd, Miami, FL",
    guest_count: 300,
    budget_range: "$20,000+",
    source: "Website",
    message: `Dates: ${dateOnly(10)}, ${dateOnly(11)}\nA live launch with two stages and a grand entrance.`,
    received_at: iso(-40),
  }),
  // a supper booked on one of lumen's days, so the studio's schedule has a clash to show
  inquiry(PREVIEW_IDS.inquirySupper, PREVIEW_IDS.clientHarbor, "booked", {
    event_type: "corporate",
    event_name: "Harbor House Winter Supper",
    event_date: dateOnly(7),
    venue_text: "The Shelbourne by Proper, 1801 Collins Ave, Miami Beach",
    guest_count: 60,
    budget_range: "$5,000–$10,000",
    source: "Referral",
    message: "A long supper table on the terrace, low and candlelit.",
    received_at: iso(-25),
  }),
  inquiry("20000000-0000-4000-8000-000000000026", PREVIEW_IDS.clientLumen, "closed", {
    status: "closed",
    closed_reason: "Budget shifted",
    received_at: iso(-30),
  }),
  inquiry(PREVIEW_IDS.inquiryArrived, PREVIEW_IDS.clientCamila, "new", {
    event_date: "2027-03-14",
    event_date_tbd: false,
    event_type: "wedding",
    venue_text: "The W Hotel, 401 N Fort Lauderdale Beach Blvd, Fort Lauderdale, FL",
    guest_count: null,
    budget_range: "$10,000 - $15,000",
    source: "instagram",
    message:
      "A garden ceremony at dusk. Garden roses, candlelight, and a long table that feels quiet rather than formal.",
    received_at: iso(0),
    updated_at: iso(0),
    contacted_at: null,
  }),
  inquiry(PREVIEW_IDS.inquiryCandidate, PREVIEW_IDS.clientElena, "new", {
    origin: "detected",
    detection_status: "candidate",
    detection_confidence: 0.86,
    detection_reason: "new wedding inquiry from gmail, no existing match",
    source: "gmail",
    event_type: "wedding",
    event_date: "2027-03-14",
    event_date_tbd: false,
    venue_text: "Pérez Art Museum Miami",
    budget_range: "$10,000–$20,000",
    message:
      "Hi Say Sukii — we're getting married at PAMM on March 14 and would love you for ceremony and reception. Garden, sculptural, a little wild. Budget around 10–20k.",
    received_at: iso(-2),
    source_message_id: "c0000000-0000-4000-8000-0000000000c1",
  }),
  inquiry(PREVIEW_IDS.inquiryReviewMaya, PREVIEW_IDS.clientMaya, "new", {
    origin: "detected",
    detection_status: "candidate",
    detection_confidence: 0.74,
    detection_reason: "ceremony flowers for a hotel wedding",
    source: "gmail",
    event_type: "wedding",
    venue_text: "Seminole Hard Rock Hotel",
    message: "Could you do ceremony flowers at the Hard Rock? Soft pinks, nothing too tall.",
    received_at: iso(-6),
  }),
  inquiry(PREVIEW_IDS.inquiryReviewLumen, PREVIEW_IDS.clientLumen, "new", {
    origin: "detected",
    detection_status: "candidate",
    detection_confidence: 0.81,
    detection_reason: "brand install for a wynwood pop-up",
    source: "gmail",
    event_type: "brand_activation",
    venue_text: "Wynwood",
    message: "We need a floral install for a two-day pop-up in Wynwood. Sculptural, mostly white.",
    received_at: iso(-5),
  }),
  inquiry(PREVIEW_IDS.inquiryReviewAmelia, PREVIEW_IDS.clientAmelia, "new", {
    origin: "detected",
    detection_status: "candidate",
    detection_confidence: 0.91,
    detection_reason: "reception flowers at vizcaya",
    source: "gmail",
    event_type: "wedding",
    venue_text: "Vizcaya Museum & Gardens",
    message: "Reception flowers at Vizcaya. Garden roses, low centerpieces, a quiet palette.",
    received_at: iso(-4),
  }),
  inquiry(PREVIEW_IDS.inquiryReviewHarbor, PREVIEW_IDS.clientHarbor, "new", {
    origin: "detected",
    detection_status: "candidate",
    detection_confidence: 0.68,
    detection_reason: "dinner arrangements on key biscayne",
    source: "gmail",
    event_type: "corporate",
    venue_text: "Key Biscayne",
    message: "Dinner for 40 on Key Biscayne. Arrangements for a long table, tropical but not loud.",
    received_at: iso(-3),
  }),
  inquiry(PREVIEW_IDS.inquiryReviewCamila, PREVIEW_IDS.clientCamila, "new", {
    origin: "detected",
    detection_status: "candidate",
    detection_confidence: 0.77,
    detection_reason: "garden ceremony at the w",
    source: "gmail",
    event_type: "wedding",
    venue_text: "The W Hotel",
    message: "A garden ceremony at the W. Candlelight, garden roses, and something a little wild.",
    received_at: iso(-2),
  }),
  inquiry(PREVIEW_IDS.inquiryReviewNoor, PREVIEW_IDS.clientNoor, "new", {
    origin: "detected",
    detection_status: "candidate",
    detection_confidence: 0.83,
    detection_reason: "standing weekly flowers",
    source: "gmail",
    event_type: "subscription",
    event_date_tbd: true,
    event_date: null,
    message: "I'd love weekly flowers for the house. Quiet colors, something I can live with.",
    received_at: iso(-1),
  }),
  inquiry(PREVIEW_IDS.inquiryReviewJules, PREVIEW_IDS.clientJules, "new", {
    origin: "detected",
    detection_status: "candidate",
    detection_confidence: 0.72,
    detection_reason: "brand dinner in the design district",
    source: "gmail",
    event_type: "brand_activation",
    venue_text: "Design District",
    message: "Brand dinner in the Design District next month. Flowers for the table and the entry.",
    received_at: iso(0),
  }),
];

const proposals: ProposalRow[] = [
  {
    id: PREVIEW_IDS.proposalDraft,
    number: "SS-2026-014",
    client_id: PREVIEW_IDS.clientAmelia,
    inquiry_id: PREVIEW_IDS.inquiryWedding,
    event_date: dateOnly(120),
    venue_id: PREVIEW_IDS.venueVizcaya,
    venue_text: "Vizcaya Museum & Gardens, Miami, FL",
    subtotal_cents: 2840000,
    tax_cents: 0,
    total_cents: 2840000,
    deposit_percent: 50,
    deposit_amount_cents: 1420000,
    vision_board_url: null,
    vision_image_paths: [],
    notes: "Includes ceremony arch, aisle markers, and reception centerpieces.",
    valid_until: dateOnly(45),
    status: "draft",
    access_token_hash: null,
    access_token_prefix: null,
    access_token: null,
    pdf_path: null,
    export_pdf_ref: null,
    sent_at: null,
    shared_at: null,
    viewed_at: null,
    accepted_at: null,
    declined_at: null,
    declined_reason: null,
    created_by: "00000000-0000-4000-8000-000000000001",
    archived: false,
    created_at: iso(-3),
    updated_at: iso(-1),
  },
  {
    id: PREVIEW_IDS.proposalSent,
    number: "SS-2026-011",
    client_id: PREVIEW_IDS.clientHarbor,
    inquiry_id: PREVIEW_IDS.inquiryCorporate,
    event_date: dateOnly(9),
    venue_id: PREVIEW_IDS.venueHarbor,
    venue_text: "Key Biscayne, FL",
    subtotal_cents: 1260000,
    tax_cents: 0,
    total_cents: 1260000,
    deposit_percent: 50,
    deposit_amount_cents: 630000,
    vision_board_url: null,
    vision_image_paths: [],
    notes: null,
    valid_until: dateOnly(20),
    status: "sent",
    access_token_hash: "preview",
    access_token_prefix: "ss11",
    access_token: null,
    pdf_path: null,
    export_pdf_ref: null,
    sent_at: iso(-2),
    shared_at: null,
    viewed_at: null,
    accepted_at: null,
    declined_at: null,
    declined_reason: null,
    created_by: "00000000-0000-4000-8000-000000000001",
    archived: false,
    created_at: iso(-10),
    updated_at: iso(-2),
  },
  {
    id: PREVIEW_IDS.proposalAccepted,
    number: "SS-2026-008",
    client_id: PREVIEW_IDS.clientAmelia,
    inquiry_id: PREVIEW_IDS.inquiryProposalOut,
    event_date: dateOnly(10),
    venue_id: null,
    venue_text: "Coral Gables, FL",
    subtotal_cents: 3420000,
    tax_cents: 0,
    total_cents: 3420000,
    deposit_percent: 50,
    deposit_amount_cents: 1710000,
    vision_board_url: null,
    vision_image_paths: [],
    notes: null,
    valid_until: null,
    status: "accepted",
    access_token_hash: "preview",
    access_token_prefix: "ss08",
    access_token: "preview_amelia8f3c1a9b2d4e6f708192a3b4c5d6e7",
    pdf_path: null,
    export_pdf_ref: null,
    sent_at: iso(-14),
    shared_at: null,
    viewed_at: iso(-2),
    accepted_at: iso(-10),
    declined_at: null,
    declined_reason: null,
    created_by: "00000000-0000-4000-8000-000000000001",
    archived: false,
    created_at: iso(-18),
    updated_at: iso(-10),
  },
];

const lineItems: ProposalLineItemRow[] = [
  {
    id: "b1000000-0000-4000-8000-0000000000b1",
    proposal_id: PREVIEW_IDS.proposalDraft,
    kind: "arrangement",
    label: "Ceremony arch",
    description: "Structural arch with layered garden roses and trailing ruscus.",
    quantity: 1,
    unit_price_cents: 850000,
    line_total_cents: 850000,
    snapshot: {},
    sort_order: 0,
    created_at: iso(-3),
  },
  {
    id: "b1000000-0000-4000-8000-0000000000b2",
    proposal_id: PREVIEW_IDS.proposalDraft,
    kind: "arrangement",
    label: "Low reception centerpiece",
    description: "Wide low bowl with garden roses and orchid accents.",
    quantity: 18,
    unit_price_cents: 18500,
    line_total_cents: 333000,
    snapshot: {},
    sort_order: 1,
    created_at: iso(-3),
  },
];

const projects = [
  {
    id: PREVIEW_IDS.projectEditorial,
    client_id: PREVIEW_IDS.clientHarbor,
    proposal_id: PREVIEW_IDS.proposalSent,
    event_name: "Harbor House Spring Editorial",
    event_date: dateOnly(9),
    venue_id: PREVIEW_IDS.venueHarbor,
    venue_text: "Key Biscayne, FL",
    status: "pre_production" as const,
    notes: "Editorial shoot — minimal palette, early load-in.",
    google_event_id: null,
    archived: false,
    created_at: iso(-30),
    updated_at: iso(-4),
  },
  {
    id: PREVIEW_IDS.projectWedding,
    client_id: PREVIEW_IDS.clientAmelia,
    proposal_id: PREVIEW_IDS.proposalAccepted,
    event_name: "Chen Wedding Ceremony",
    event_date: dateOnly(10),
    venue_id: null,
    venue_text: "Coral Gables, FL",
    status: "production" as const,
    notes: null,
    google_event_id: null,
    archived: false,
    created_at: iso(-45),
    updated_at: iso(-2),
  },
  {
    id: PREVIEW_IDS.projectPopup,
    client_id: PREVIEW_IDS.clientLumen,
    proposal_id: PREVIEW_IDS.proposalAccepted,
    event_name: "Lumen Pop-Up Installation",
    event_date: dateOnly(22),
    venue_id: null,
    venue_text: "Design District, Miami, FL",
    status: "pre_production" as const,
    notes: "Freestanding floral moment for launch week.",
    google_event_id: null,
    archived: false,
    created_at: iso(-8),
    updated_at: iso(-1),
  },
];

const extraTasks: TaskRow[] = [
  {
    id: PREVIEW_IDS.taskEditorialLoadIn,
    title: "confirm load-in window",
    linked_type: "project",
    linked_id: PREVIEW_IDS.projectEditorial,
    source: "auto",
    trigger_stage: "booked",
    due_at: iso(2),
    created_at: iso(-4),
    status: "open",
  },
  {
    id: PREVIEW_IDS.taskOasisOrder,
    title: "order oasis and chicken wire",
    linked_type: "none",
    linked_id: null,
    source: "manual",
    trigger_stage: null,
    due_at: iso(4),
    created_at: iso(-2),
    status: "open",
  },
  {
    id: PREVIEW_IDS.taskWeddingDone,
    title: "the date is held",
    linked_type: "project",
    linked_id: PREVIEW_IDS.projectWedding,
    source: "auto",
    trigger_stage: "booked",
    due_at: iso(-2),
    created_at: iso(-20),
    status: "done",
  },
];

function previewAutoTaskId(inquiryId: string, kind: string) {
  const suffix = inquiryId.replaceAll("-", "").slice(-10);
  const code =
    kind === "reply" ? "01" : kind === "follow_up" ? "02" : kind === "write_proposal" ? "03" : "05";
  return `b0000000-0000-4000-8000-${suffix}${code}`;
}

const reviewDecisions = new Map<
  string,
  { detection_status: InquiryRow["detection_status"]; status: InquiryStatus }
>();
const PREVIEW_STATUS_KEY = "say-sukii-preview-inquiry-status";

function storedPreviewStatuses(): Array<[string, InquiryStatus]> {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(PREVIEW_STATUS_KEY) || "{}") as Record<
      string,
      InquiryStatus
    >;
    return Object.entries(parsed);
  } catch {
    return [];
  }
}

const previewStatuses = new Map<string, InquiryStatus>(storedPreviewStatuses());

export function previewSetInquiryStatus(id: string, status: InquiryStatus) {
  previewStatuses.set(id, status);
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(
    PREVIEW_STATUS_KEY,
    JSON.stringify(Object.fromEntries(previewStatuses)),
  );
}

// archiving closes it, like the studio does, so it lands in the archived group
export function previewArchiveInquiry(id: string) {
  previewSetInquiryStatus(id, "closed");
}

export function previewReviewDecision(id: string, decision: "approve" | "dismiss") {
  if (decision === "approve") {
    reviewDecisions.set(id, { detection_status: "confirmed", status: "new" });
    return;
  }
  reviewDecisions.set(id, { detection_status: "dismissed", status: "new" });
}

/**
 * The fenty demo's conversation, as if the emails really went out: sukii's proposal letter, their
 * reply when they accept, and their thank-you to the receipt (which arrives as its own thread,
 * since the receipt itself stays out of the conversation).
 */
function fentyDemoMessages(inquiryId: string): InquiryMessageRow[] {
  const demo = fentyDemoProposal();
  const email = demo.clientEmail ?? "events@fentybeauty.com";
  const letter = (
    id: string,
    direction: "inbound" | "outbound",
    thread: string,
    subject: string,
    body: string,
    sentAt: string,
  ): InquiryMessageRow => ({
    id,
    inquiry_id: inquiryId,
    direction,
    channel: "email",
    subject,
    body,
    from_address: direction === "outbound" ? "info@saysukii.com" : email,
    to_address: direction === "outbound" ? email : "info@saysukii.com",
    gmail_message_id: `gmail-${id}`,
    gmail_thread_id: thread,
    author: direction === "outbound" ? "say sukii" : demo.clientName,
    sent_at: sentAt,
    status: direction === "outbound" ? "sent" : "received",
    created_by: null,
    created_at: sentAt,
  });
  const sentAt = demo.sentAt ?? iso(-3);
  const later = (iso: string, minutes: number) =>
    new Date(Date.parse(iso) + minutes * 60_000).toISOString();
  const rows = [
    letter(
      "fenty-proposal",
      "outbound",
      "thread-fenty-proposal",
      "your say sukii proposal",
      [
        "fenty — your proposal for the private dinner is here whenever you're ready to look it over.",
        "",
        "[your proposal](https://inside.saysukii.com/fenty-beauty)",
        "",
        "<3",
        "sukii",
      ].join("\n"),
      sentAt,
    ),
  ];
  if (demo.status === "accepted") {
    rows.push(
      letter(
        "fenty-accepting",
        "inbound",
        "thread-fenty-proposal",
        "Re: your say sukii proposal",
        "It's perfect. Accepting now and signing the agreement. Thank you!\n\nFenty Beauty Events",
        later(demo.acceptedAt ?? demo.signedAt ?? sentAt, -2),
      ),
    );
  }
  if (demo.paid) {
    rows.push(
      letter(
        "fenty-thanks",
        "inbound",
        "thread-fenty-receipt",
        `Re: your project is booked · receipt for ${demo.number}`,
        "Received, thank you so much! We can't wait for March.\n\nFenty Beauty Events",
        later(demo.paidAt ?? demo.signedAt ?? sentAt, 6),
      ),
    );
  }
  return rows;
}

/** what the app emailed fenty on its own, as the proposal tab lists it */
function fentyDemoLetters(): SentLetter[] {
  const demo = fentyDemoProposal();
  if (!demo.paid) return [];
  const email = demo.clientEmail ?? "events@fentybeauty.com";
  return [
    {
      id: "fenty-booked-letter",
      line: sentLetterLine("paid_letter", { to: email, booking: true }),
      at: demo.paidAt ?? demo.signedAt ?? iso(0),
      // locally, the line opens the letter as they received it
      href: "/email-preview?letter=paid in full at once",
    },
  ];
}

/** once the fenty demo is paid, its proposal, signed agreement and receipt sit in the files tab */
function fentyDemoFiles(inquiryId: string) {
  const demo = fentyDemoProposal();
  if (!demo.paid) return [];
  const paidAt = demo.paidAt ?? demo.signedAt ?? iso(0);
  return [
    ["proposal", `say-sukii-proposal-${demo.number}.pdf`, "/attachments/fenty-beauty-proposal.pdf"],
    ["agreement", `floral-service-agreement-${demo.number}.pdf`, "/dev-file/agreement"],
    ["receipt", `say-sukii-receipt-${demo.number}.pdf`, "/dev-file/receipt"],
  ].map(([key, name, url]) => ({
    id: `file-fenty-${key}`,
    owner_type: "inquiry" as const,
    owner_id: inquiryId,
    file_path: `clients/fenty/${name}`,
    file_type: "application/pdf",
    uploaded_by: null,
    created_at: paidAt,
    name: name ?? "",
    signed_url: (url ?? null) as string | null,
  }));
}

/** the fenty demo's proposal, read the way the summary reads a real one */
function fentyDemoForSummary(): InquirySummaryProposal {
  const demo = fentyDemoProposal();
  const accepted = demo.status === "accepted";
  return {
    status: demo.status,
    created_at: demo.sentAt ?? iso(-3),
    sent_at: demo.sentAt ?? iso(-3),
    viewed_at: demo.viewedAt ?? null,
    accepted_at: accepted ? (demo.acceptedAt ?? demo.signedAt ?? null) : null,
    signed_at: demo.signedAt,
    total_cents: demo.totalCents,
    paid_cents: demo.paid ? demo.depositCents : 0,
    paid_at: demo.paid ? (demo.paidAt ?? demo.signedAt) : null,
  };
}

function withReview(inquiry: InquiryRow): InquiryRow {
  // the fenty inquiry is booked once its demo proposal is paid
  if (inquiry.id === PREVIEW_IDS.inquiryFenty && fentyDemoProposal().paid) {
    return { ...inquiry, status: "booked", booked_at: inquiry.booked_at ?? iso(0) };
  }
  // the floral concierge sample is booked once its first payment is in, from its start date
  if (inquiry.id === PREVIEW_IDS.inquiryConcierge) {
    const local = previewProposalForInquiry(inquiry.id);
    if (local?.paid)
      return {
        ...inquiry,
        status: "booked",
        event_date: local.work?.startDate ?? local.eventDate ?? inquiry.event_date,
        booked_at: inquiry.booked_at ?? local.paidAt ?? iso(0),
      };
  }
  const patch = reviewDecisions.get(inquiry.id);
  const status = previewStatuses.get(inquiry.id);
  const next = patch ? { ...inquiry, ...patch } : inquiry;
  if (!status) return next;
  return {
    ...next,
    status,
    booked_at: status === "booked" ? (next.booked_at ?? new Date().toISOString()) : next.booked_at,
  };
}

const CANDIDATE_SOURCE = {
  subject: "wedding flowers at PAMM",
  body: "Hi Say Sukii — we're getting married at PAMM on March 14 and would love you for ceremony and reception. Garden, sculptural, a little wild. Budget around 10–20k.",
  from_addr: "elena@example.com",
};

const PREVIEW_REVIEW_MAIL: Record<string, { subject: string; body: string; from_addr: string }> = {
  [PREVIEW_IDS.inquiryCandidate]: CANDIDATE_SOURCE,
  [PREVIEW_IDS.inquiryReviewMaya]: {
    subject: "ceremony flowers for the hard rock",
    body: "Could you do ceremony flowers at the Hard Rock? Soft pinks, nothing too tall.",
    from_addr: "maya@example.com",
  },
  [PREVIEW_IDS.inquiryReviewLumen]: {
    subject: "wynwood pop-up install",
    body: "We need a floral install for a two-day pop-up in Wynwood. Sculptural, mostly white.",
    from_addr: "studio@lumen.example",
  },
  [PREVIEW_IDS.inquiryReviewAmelia]: {
    subject: "vizcaya reception flowers",
    body: "Reception flowers at Vizcaya. Garden roses, low centerpieces, a quiet palette.",
    from_addr: "amelia@example.com",
  },
  [PREVIEW_IDS.inquiryReviewHarbor]: {
    subject: "key biscayne dinner arrangements",
    body: "Dinner for 40 on Key Biscayne. Arrangements for a long table, tropical but not loud.",
    from_addr: "events@harbor.example",
  },
  [PREVIEW_IDS.inquiryReviewCamila]: {
    subject: "garden ceremony at the w",
    body: "A garden ceremony at the W. Candlelight, garden roses, and something a little wild.",
    from_addr: "camila.reyes@gmail.com",
  },
  [PREVIEW_IDS.inquiryReviewNoor]: {
    subject: "weekly flowers for the house",
    body: "I'd love weekly flowers for the house. Quiet colors, something I can live with.",
    from_addr: "noor@example.com",
  },
  [PREVIEW_IDS.inquiryReviewJules]: {
    subject: "brand dinner in the design district",
    body: "Brand dinner in the Design District next month. Flowers for the table and the entry.",
    from_addr: "jules@example.com",
  },
};

function previewReviewMail(id: string) {
  return PREVIEW_REVIEW_MAIL[id] ?? null;
}

function autoInquiryTasks(): TaskRow[] {
  return inquiries
    .map(withReview)
    .filter((inquiry) => inquiry.status !== "closed")
    .filter(isBookInquiry)
    .flatMap((inquiry) => {
      const draft = desiredInquiryAutoTask({
        inquiry,
        clientName: clients[inquiry.client_id]?.name ?? null,
        lastInboundAt: inquiry.received_at,
      });
      if (!draft) return [];
      return [
        {
          id: previewAutoTaskId(inquiry.id, draft.kind),
          title: draft.title,
          linked_type: draft.linked_type,
          linked_id: draft.linked_id,
          source: draft.source,
          trigger_stage: draft.trigger_stage,
          due_at: draft.due_at,
          created_at: inquiry.received_at,
          status: "open" as const,
        },
      ];
    });
}

function withClient<T extends { client_id: string }>(row: T) {
  return { ...row, client: clients[row.client_id] ?? null };
}

function hydratePreviewArrivals() {
  if (typeof window === "undefined") return;
  for (const arrival of readPreviewArrivals()) {
    if (inquiries.some((item) => item.id === arrival.id)) continue;
    const clientId = `preview-client-${arrival.id}`;
    clients[clientId] = {
      id: clientId,
      name: arrival.name,
      email: arrival.email,
      phone: arrival.phone || null,
      organization: null,
      type: "individual",
      source: "Website",
      notes: null,
      archived: false,
      created_at: arrival.receivedAt,
      updated_at: arrival.receivedAt,
    };
    inquiries.unshift(
      inquiry(arrival.id, clientId, "new", {
        event_date: arrival.eventDateTbd ? null : arrival.eventDate,
        event_date_tbd: arrival.eventDateTbd,
        event_type: arrival.eventType,
        venue_text: arrival.venue || null,
        guest_count: null,
        budget_range: arrival.budget || null,
        source: "Website",
        message: arrival.message || null,
        received_at: arrival.receivedAt,
        updated_at: arrival.receivedAt,
        contacted_at: null,
        proposal_sent_at: null,
        booked_at: null,
        closed_at: null,
        closed_reason: null,
      }),
    );
  }
}

function previewStudioWrote(id: string) {
  return (
    id === PREVIEW_IDS.inquiryFresh ||
    id === PREVIEW_IDS.inquiryWedding ||
    id === PREVIEW_IDS.inquiryArrived ||
    id === PREVIEW_IDS.inquiryProposalOut
  );
}

export function getDevPreviewPipeline() {
  hydratePreviewArrivals();
  const rows = inquiries
    .map(withReview)
    .filter((inquiry) => inquiry.detection_status !== "dismissed")
    .map((inquiry) => withClient(inquiry));
  const slugs = inquirySlugs(rows);
  return rows.map((inquiry) => ({
    ...inquiry,
    studio_wrote: previewStudioWrote(inquiry.id),
    // the wedding sample shows a client who wrote back and is waiting on the studio
    awaiting_reply: inquiry.id === PREVIEW_IDS.inquiryWedding,
    slug: slugs.get(inquiry.id) ?? inquiry.id,
    source_peek: previewReviewMail(inquiry.id),
  }));
}

const hoursAgo = (hours: number) => new Date(now - hours * 3_600_000).toISOString();

function spokenDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

function openingLetter(inquiry: InquiryRow) {
  const client = clients[inquiry.client_id]!;
  const first = client?.name?.split(/\s+/)[0] ?? "there";
  const time = inquiry.message?.match(/^Time:\s*(.+)$/m)?.[1]?.trim();
  const vision = (inquiry.message ?? "")
    .split("\n")
    .filter((line) => !/^(Size|Time|Recipient):/i.test(line.trim()))
    .join(" ")
    .trim();
  const place = inquiry.venue_text?.split(",")[0]?.trim();
  const when = inquiry.event_date_tbd
    ? "The date is still open."
    : inquiry.event_date
      ? `We're hoping for ${spokenDate(inquiry.event_date)}${time ? `, around ${time}` : ""}.`
      : time
        ? `Around ${time}.`
        : "";
  const figure = inquiry.budget_range ? `We can spend ${inquiry.budget_range}.` : "";
  const feeling = vision
    ? `${vision.charAt(0).toUpperCase()}${vision.slice(1).replace(/\.$/, "")}.`
    : "I'd love your help with the flowers.";
  const where = place ? `It would be at ${place}.` : "";
  const body = [
    `Hi Say Sukii —`,
    "",
    [feeling, where, when, figure].filter(Boolean).join(" "),
    "",
    first,
  ].join("\n");
  const subject = place ? `flowers for ${place}` : "a note about flowers";
  return { subject, body };
}

function formMessage(inquiry: InquiryRow): InquiryMessageRow {
  const letter = openingLetter(inquiry);
  const body = letter.body;

  return {
    id: `msg-form-${inquiry.id}`,
    inquiry_id: inquiry.id,
    direction: "inbound",
    channel: "email",
    subject: letter.subject,
    body,
    from_address: clients[inquiry.client_id]?.email ?? null,
    to_address: "info@saysukii.com",
    gmail_message_id: null,
    gmail_thread_id: null,
    author: clients[inquiry.client_id]?.name ?? null,
    sent_at: inquiry.received_at,
    status: "received",
    created_by: null,
    created_at: inquiry.received_at,
  };
}

export function getDevPreviewInquiryWorkspace(id: string) {
  hydratePreviewArrivals();
  const slugs = inquirySlugs(
    inquiries.map((item) => ({ ...item, client: clients[item.client_id] ?? null })),
  );
  const found =
    inquiries.find((item) => item.id === id) ??
    inquiries.find((item) => slugs.get(item.id) === id) ??
    inquiries[0];
  if (!found) throw new Error("inquiry not found");
  const inquiry = withReview(found);
  const client = clients[inquiry.client_id] ?? null;
  const messages: InquiryMessageRow[] =
    inquiry.origin === "detected"
      ? [
          {
            id: `msg-mail-${inquiry.id}`,
            inquiry_id: inquiry.id,
            direction: "inbound",
            channel: "email",
            subject: previewReviewMail(inquiry.id)?.subject ?? CANDIDATE_SOURCE.subject,
            body: previewReviewMail(inquiry.id)?.body ?? inquiry.message ?? CANDIDATE_SOURCE.body,
            from_address:
              client?.email ??
              previewReviewMail(inquiry.id)?.from_addr ??
              CANDIDATE_SOURCE.from_addr,
            to_address: "info@saysukii.com",
            gmail_message_id: "gmail-preview-candidate",
            gmail_thread_id: "thread-preview-candidate",
            author: client?.name ?? null,
            sent_at: inquiry.received_at,
            status: "received",
            created_by: null,
            created_at: inquiry.received_at,
          },
        ]
      : [formMessage(inquiry)];

  if (inquiry.id === PREVIEW_IDS.inquiryFresh) {
    const opening = messages[0];
    if (opening) {
      opening.sent_at = hoursAgo(8);
      opening.created_at = opening.sent_at;
      opening.subject = "october 1 at the hard rock";
      opening.body = [
        "Hi Say Sukii —",
        "",
        "We're getting married on October 1 at the Seminole Hard Rock. I'm hoping for warm candlelight, garden roses, and a long table that feels like dusk. The ceremony would be around 7pm. We can spend $20,000 or more.",
        "",
        "Maya",
      ].join("\n");
    }
    messages.push(
      {
        id: "msg-out-maya",
        inquiry_id: inquiry.id,
        direction: "outbound",
        channel: "email",
        subject: "re: october 1 at the hard rock",
        body: "Maya — thank you for writing. October 1 at seven is held in my book, and the dusk table is a beautiful place to start. I'll send a first look at scale and palette this week.",
        from_address: "info@saysukii.com",
        to_address: client?.email ?? null,
        gmail_message_id: "gmail-out-maya",
        gmail_thread_id: "thread-maya",
        author: "say sukii",
        sent_at: hoursAgo(5),
        status: "sent",
        created_by: null,
        created_at: hoursAgo(5),
      },
      {
        // a sent letter with files: its chips open what's kept on the lead, under storage's names
        id: "msg-out-maya-files",
        inquiry_id: inquiry.id,
        direction: "outbound",
        channel: "email",
        subject: "re: october 1 at the hard rock",
        body: "The room as we have it so far.\n\nAttached: Ceremony Layout.pdf, Garden side, dusk.pdf",
        from_address: "info@saysukii.com",
        to_address: client?.email ?? null,
        gmail_message_id: "gmail-out-maya-files",
        gmail_thread_id: "thread-maya",
        author: "say sukii",
        sent_at: hoursAgo(4),
        status: "sent",
        created_by: null,
        created_at: hoursAgo(4),
      },
      {
        id: "msg-in-maya",
        inquiry_id: inquiry.id,
        direction: "inbound",
        channel: "email",
        subject: "re: october 1 at the hard rock",
        body: "Wonderful. If the weather holds we'd like the ceremony outside, then dinner inside. Garden roses can lead — nothing too precious.\n\nMaya\n\nAttached: ceremony-layout.pdf, reference-photos.zip",
        from_address: client?.email ?? null,
        to_address: "info@saysukii.com",
        gmail_message_id: "gmail-in-maya",
        gmail_thread_id: "thread-maya",
        author: client?.name ?? null,
        sent_at: hoursAgo(2),
        status: "received",
        created_by: null,
        created_at: hoursAgo(2),
      },
      {
        id: "msg-note-maya",
        inquiry_id: inquiry.id,
        direction: "note",
        channel: "note",
        subject: null,
        body: "Hold October 1. Ask whether the arch stays at the ceremony or moves inside for dinner.",
        from_address: null,
        to_address: null,
        gmail_message_id: null,
        gmail_thread_id: null,
        author: "Sukii",
        sent_at: hoursAgo(2),
        status: "sent",
        created_by: null,
        created_at: hoursAgo(2),
      },
    );
  }

  if (inquiry.id === PREVIEW_IDS.inquiryWedding) {
    messages.push(
      {
        id: "msg-out-amelia",
        inquiry_id: inquiry.id,
        direction: "outbound",
        channel: "email",
        subject: "your wedding flowers",
        body: "amelia — thank you for writing. i’ve read through the vision and i’ll send a first proposal this week so we can sit with scale and palette together.",
        from_address: "info@saysukii.com",
        to_address: client?.email ?? null,
        gmail_message_id: "gmail-out-amelia",
        gmail_thread_id: "thread-amelia",
        author: "say sukii",
        sent_at: iso(-4),
        status: "sent",
        created_by: null,
        created_at: iso(-4),
      },
      {
        id: "msg-in-amelia",
        inquiry_id: inquiry.id,
        direction: "inbound",
        channel: "email",
        subject: "re: your wedding flowers",
        body: "that would be lovely. we’re hoping for a ceremony arch if the budget can hold it — vizcaya at dusk is the feeling.",
        from_address: client?.email ?? null,
        to_address: "info@saysukii.com",
        gmail_message_id: "gmail-in-amelia",
        gmail_thread_id: "thread-amelia",
        author: client?.name ?? null,
        sent_at: iso(-3),
        status: "received",
        created_by: null,
        created_at: iso(-3),
      },
      {
        id: "msg-note-amelia",
        inquiry_id: inquiry.id,
        direction: "note",
        channel: "note",
        subject: null,
        body: "ask about aisle petals vs a grounded meadow at the altar. she mentioned orchids.",
        from_address: null,
        to_address: null,
        gmail_message_id: null,
        gmail_thread_id: null,
        author: "Sukii",
        sent_at: iso(-3),
        status: "sent",
        created_by: null,
        created_at: iso(-3),
      },
    );
  }

  if (inquiry.id === PREVIEW_IDS.inquiryProposalOut) {
    messages.push({
      id: "msg-out-amelia-proposal",
      inquiry_id: inquiry.id,
      direction: "outbound",
      channel: "email",
      subject: "re: flowers for vizcaya museum & gardens",
      body: [
        "amelia — the proposal is here whenever you want to sit with it.",
        "",
        "[your proposal](https://saysukii.com/proposal/preview_amelia8f3c1a9b2d4e6f708192a3b4c5d6e7)",
      ].join("\n"),
      from_address: "info@saysukii.com",
      to_address: client?.email ?? null,
      gmail_message_id: "gmail-out-amelia-proposal",
      gmail_thread_id: "thread-amelia-proposal",
      author: "say sukii",
      sent_at: iso(-6),
      status: "sent",
      created_by: null,
      created_at: iso(-6),
    });
    messages.push({
      id: "msg-in-amelia-reply",
      inquiry_id: inquiry.id,
      direction: "inbound",
      channel: "email",
      subject: "Re: flowers for vizcaya museum & gardens",
      body: [
        "Thank you!",
        "",
        "Warmly,",
        "",
        "Amelia",
        "",
        "On Mon, Oct 26, 2026 at 4:09 PM Say Sukii <info@saysukii.com> wrote:",
        "",
        "amelia — the proposal is here whenever you want to sit with it.",
        "",
        "your proposal",
        "https://saysukii.com/proposal/preview_amelia8f3c1a9b2d4e6f708192a3b4c5d6e7",
      ].join("\n"),
      from_address: client?.email ?? null,
      to_address: "info@saysukii.com",
      gmail_message_id: "gmail-in-amelia-reply",
      gmail_thread_id: "thread-amelia-proposal",
      author: client?.name ?? null,
      sent_at: iso(-1),
      status: "received",
      created_by: null,
      created_at: iso(-1),
    });
  }

  if (inquiry.id === PREVIEW_IDS.inquiryFenty) messages.push(...fentyDemoMessages(inquiry.id));

  const proposalRows = proposals
    .filter((item) => item.inquiry_id === inquiry.id)
    .map((item) => ({
      id: item.id,
      number: item.number,
      status: item.status,
      total_cents: item.total_cents,
      event_date: item.event_date,
      created_at: item.created_at,
      access_token: item.access_token,
      viewed_at: item.viewed_at,
      deposit_amount_cents: item.deposit_amount_cents,
      pdf_path: item.pdf_path,
      notes: item.notes,
      card_fee: false,
      pdf_url: null,
      file_name: "",
      invoice_number: null,
      signed: null as null | {
        at: string;
        signature: string;
        signer: { first: string; last: string } | null;
      },
      payments: [] as Array<{ amount_cents: number; paid_at: string | null }>,
    }));
  const summary = resolveInquirySummaryText(
    buildInquirySummaryFacts({
      status: inquiry.status,
      contacted_at: inquiry.contacted_at,
      messages,
      proposals:
        inquiry.id === PREVIEW_IDS.inquiryFenty
          ? [fentyDemoForSummary()]
          : proposals.filter((item) => item.inquiry_id === inquiry.id),
      meetings: [],
      details: {
        clientName: client?.name ?? null,
        clientEmail: client?.email ?? null,
        eventType: inquiry.event_type,
        eventDate: inquiry.event_date,
        eventDateTbd: inquiry.event_date_tbd,
        venue: inquiry.venue_text,
        guestCount: inquiry.guest_count,
        budget: inquiry.budget_range,
        receivedAt: inquiry.received_at,
        closedAt: inquiry.closed_at,
        closedReason: inquiry.closed_reason,
        detectionStatus: inquiry.detection_status,
      },
    }),
  );

  return {
    inquiry: { ...inquiry, summary_text: summary, summary_generated_at: inquiry.received_at },
    slug: slugs.get(inquiry.id) ?? inquiry.id,
    client,
    messages,
    proposals: proposalRows,
    sentLetters: inquiry.id === PREVIEW_IDS.inquiryFenty ? fentyDemoLetters() : [],
    files:
      inquiry.id === PREVIEW_IDS.inquiryFenty
        ? fentyDemoFiles(inquiry.id)
        : inquiry.id === PREVIEW_IDS.inquiryWedding
          ? [
              {
                id: "file-amelia-1",
                owner_type: "inquiry" as const,
                owner_id: inquiry.id,
                file_path: "inquiries/amelia-moodboard.pdf",
                file_type: "application/pdf",
                uploaded_by: null,
                created_at: iso(-4),
                name: "amelia-moodboard.pdf",
                signed_url: null as string | null,
              },
            ]
          : inquiry.id === PREVIEW_IDS.inquiryFresh
            ? [
                ["1793898269303-ceremony-layout.pdf", "file-maya-layout"],
                ["1793898269304-garden-side-dusk.pdf", "file-maya-garden"],
              ].map(([name, id]) => ({
                id: id!,
                owner_type: "inquiry" as const,
                owner_id: inquiry.id,
                file_path: `inquiries/${inquiry.id}/${name}`,
                file_type: "application/pdf",
                uploaded_by: null,
                created_at: hoursAgo(5),
                name: name!,
                signed_url: "/attachments/ceremony-layout.pdf" as string | null,
              }))
            : [],
    gmailConnected: false,
    // a stand-in for the owner's signature from settings
    studioSignature: { name: "Sukii", image: PREVIEW_STUDIO_SIGNATURE } as {
      name: string;
      image: string;
    } | null,
    invoices: [] as Array<{
      id: string;
      number: string;
      total_cents: number;
      due_now_cents: number;
      pay_in_full: boolean;
      status: "sent" | "deposit_paid" | "paid" | "canceled";
      public_url: string | null;
      sent_at: string;
      paid_cents: number;
    }>,
    source_message:
      inquiry.origin === "detected"
        ? {
            ...(previewReviewMail(inquiry.id) ?? CANDIDATE_SOURCE),
            received_at: inquiry.received_at,
          }
        : null,
  };
}

function studioAt(dayOffset: number, hour: number, minute = 0) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const day = new Date(Date.UTC(read("year"), read("month") - 1, read("day") + dayOffset));
  const guess = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, minute);
  const shown = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(guess));
  const num = (type: string) => Number(shown.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(num("year"), num("month") - 1, num("day"), num("hour"), num("minute"));
  return new Date(guess - (asUtc - guess)).toISOString();
}

export function getDevPreviewAppointments() {
  return [
    {
      id: "preview-talk-maya",
      startsAt: studioAt(-1, 16),
      name: "Maya Santos",
      email: "maya@example.com",
      note: "hard rock follow-up",
    },
    {
      id: "preview-talk-camila",
      startsAt: studioAt(0, 15),
      name: "Camila Reyes",
      email: "camila.reyes@gmail.com",
      note: "wedding at the w hotel",
    },
    {
      id: "preview-talk-amelia",
      startsAt: studioAt(1, 10, 30),
      name: "Amelia Chen",
      email: "amelia@example.com",
      note: "vizcaya palette",
    },
    {
      id: "preview-talk-lumen",
      startsAt: studioAt(2, 13),
      name: "Lumen Studio",
      email: "hello@lumenstudio.co",
      note: "wynwood walk-through",
    },
    {
      id: "preview-talk-elena",
      startsAt: studioAt(4, 11),
      name: "Elena Ruiz",
      email: "elena@example.com",
      note: "pamm ceremony",
    },
  ];
}

export function getDevPreviewDashboard() {
  return assembleStudioToday({
    inquiries: getDevPreviewPipeline().filter(isBookInquiry),
    projects: projects.map((project) => ({
      ...project,
      client: clients[project.client_id] ?? null,
    })),
    tasks: getDevPreviewTasks(),
    appointments: getDevPreviewAppointments(),
  });
}

export function getDevPreviewTasks() {
  return [...autoInquiryTasks(), ...extraTasks];
}

export function getDevPreviewProposals() {
  return proposals.map((proposal) => ({
    ...proposal,
    clients: { name: clients[proposal.client_id]!.name, email: clients[proposal.client_id]!.email },
    inquiries: {
      event_type:
        inquiries.find((item) => item.id === proposal.inquiry_id)?.event_type ?? "wedding",
    },
  }));
}

export function getDevPreviewProposal(id: string) {
  const proposal = proposals.find((item) => item.id === id) ?? proposals[0]!;
  const client = clients[proposal.client_id]!;
  const inquiryRow = inquiries.find((item) => item.id === proposal.inquiry_id) ?? inquiries[0]!;
  const venue = venues.find((item) => item.id === proposal.venue_id) ?? null;
  return {
    ...proposal,
    clients: client,
    inquiries: inquiryRow,
    venues: venue,
    proposal_line_items: lineItems.filter((item) => item.proposal_id === proposal.id),
    agreements: [],
    invoices:
      proposal.status === "accepted"
        ? [
            {
              id: "c1000000-0000-4000-8000-0000000000c1",
              proposal_id: proposal.id,
              number: "INV-2026-008-DEP",
              amount_cents: proposal.deposit_amount_cents,
              status: "paid" as const,
              due_date: dateOnly(-5),
              square_payment_link: null,
              square_order_id: null,
              pdf_path: null,
              created_at: iso(-10),
              updated_at: iso(-9),
            },
          ]
        : [],
  };
}

const LOCAL_REVIEW_CLIENTS = new Set<string>([PREVIEW_IDS.clientNoor, PREVIEW_IDS.clientJules]);

function studioClients() {
  return Object.values(clients).filter((client) => !LOCAL_REVIEW_CLIENTS.has(client.id));
}

export function getDevPreviewProposalBuilderData() {
  return {
    clients: studioClients(),
    inquiries: inquiries
      .filter(
        (item) =>
          item.detection_status !== "candidate" &&
          ["new", "contacted", "in_conversation"].includes(item.status),
      )
      .map((item) => ({ ...item, clients: clients[item.client_id] })),
    venues,
  };
}

export function getDevPreviewProjects() {
  const venueById = new Map(venues.map((venue) => [venue.id, venue]));
  return {
    role: "admin" as const,
    projects: projects.map((project) => ({
      id: project.id,
      event_name: project.event_name,
      event_date: project.event_date,
      venue_id: project.venue_id,
      venue_text: project.venue_text,
      status: project.status,
      notes: project.notes,
      archived: project.archived,
      created_at: project.created_at,
      updated_at: project.updated_at,
      venue: project.venue_id ? (venueById.get(project.venue_id) ?? null) : null,
      client: clients[project.client_id]
        ? {
            id: clients[project.client_id]!.id,
            name: clients[project.client_id]!.name,
            email: clients[project.client_id]!.email,
            organization: clients[project.client_id]!.organization,
            phone: clients[project.client_id]!.phone,
          }
        : null,
      proposal: proposals.find((item) => item.id === project.proposal_id)
        ? {
            id: project.proposal_id,
            number: proposals.find((item) => item.id === project.proposal_id)!.number,
            status: proposals.find((item) => item.id === project.proposal_id)!.status,
            total_cents: proposals.find((item) => item.id === project.proposal_id)!.total_cents,
            deposit_amount_cents: proposals.find((item) => item.id === project.proposal_id)!
              .deposit_amount_cents,
          }
        : null,
    })),
  };
}

export function getDevPreviewProject(id: string) {
  const project = projects.find((item) => item.id === id) ?? projects[0]!;
  const client = clients[project.client_id]!;
  const proposal = proposals.find((item) => item.id === project.proposal_id)!;
  const venue = venues.find((item) => item.id === project.venue_id) ?? null;
  return {
    role: "admin" as const,
    project: {
      id: project.id,
      event_name: project.event_name,
      event_date: project.event_date,
      venue_id: project.venue_id,
      venue_text: project.venue_text,
      status: project.status,
      notes: project.notes,
      google_event_id: project.google_event_id,
      archived: project.archived,
      created_at: project.created_at,
      updated_at: project.updated_at,
    },
    venue,
    files: [],
    admin: {
      client: {
        id: client.id,
        name: client.name,
        email: client.email,
        phone: client.phone,
        organization: client.organization,
        notes: client.notes,
      },
      proposal: {
        id: proposal.id,
        number: proposal.number,
        status: proposal.status,
        subtotal_cents: proposal.subtotal_cents,
        tax_cents: proposal.tax_cents,
        total_cents: proposal.total_cents,
        deposit_amount_cents: proposal.deposit_amount_cents,
        accepted_at: proposal.accepted_at,
        pdf_path: proposal.pdf_path,
      },
      invoices: [],
      payments: [],
    },
  };
}

export function getDevPreviewClients() {
  return studioClients();
}

export function getDevPreviewClient(id: string) {
  const slugs = clientSlugs(Object.values(clients));
  const client =
    clients[id] ??
    Object.values(clients).find((item) => slugs.get(item.id) === id) ??
    Object.values(clients)[0]!;
  return {
    client,
    slug: slugs.get(client.id) ?? client.id,
    inquiries: inquiries
      .map(withReview)
      .filter((item) => item.client_id === client.id)
      .map((item) => ({
        ...item,
        slug:
          inquirySlugs(
            inquiries.map((row) => ({ ...row, client: clients[row.client_id] ?? null })),
          ).get(item.id) ?? item.id,
      })),
    proposals: proposals
      .filter((item) => item.client_id === client.id)
      .map((proposal) => ({
        id: proposal.id,
        number: proposal.number,
        inquiry_id: proposal.inquiry_id,
        event_date: proposal.event_date,
        venue_id: proposal.venue_id,
        venue_text: proposal.venue_text,
        total_cents: proposal.total_cents,
        deposit_amount_cents: proposal.deposit_amount_cents,
        status: proposal.status,
        pdf_path: proposal.pdf_path,
        sent_at: proposal.sent_at,
        accepted_at: proposal.accepted_at,
        created_at: proposal.created_at,
      })),
    projects: projects.filter((item) => item.client_id === client.id),
    files: [],
  };
}

export function getDevPreviewSettings() {
  const members: ProfileRow[] = [
    {
      id: "00000000-0000-4000-8000-000000000001",
      full_name: "Sukii",
      email: "info@saysukii.com",
      role: "admin",
      active: true,
      created_at: iso(-200),
      updated_at: iso(-1),
      last_seen_at: iso(0),
    },
    {
      id: "00000000-0000-4000-8000-000000000002",
      full_name: "Production Lead",
      email: "production@saysukii.com",
      role: "team",
      active: true,
      created_at: iso(-120),
      updated_at: iso(-2),
      last_seen_at: iso(-1),
    },
  ];

  return {
    connections: [
      {
        id: "f1000000-0000-4000-8000-0000000000f1",
        provider: "square",
        status: "disconnected",
        expires_at: null,
        metadata: {},
        connected_by: null,
        updated_at: iso(-2),
      },
      {
        id: "f1000000-0000-4000-8000-0000000000f2",
        provider: "google",
        status: "connected",
        expires_at: iso(30),
        metadata: {},
        connected_by: "00000000-0000-4000-8000-000000000001",
        updated_at: iso(-1),
      },
      {
        id: "f1000000-0000-4000-8000-0000000000f3",
        provider: "gmail",
        status: "connected",
        expires_at: iso(30),
        metadata: {},
        connected_by: "00000000-0000-4000-8000-000000000001",
        updated_at: iso(0),
        account_email: "info@saysukii.com",
      },
    ],
    granola: {
      status: "disconnected" as const,
      connected_at: null,
      updated_at: null,
    },
    failedEvents: [
      {
        id: "f3000000-0000-4000-8000-0000000000f1",
        provider: "square",
        event_type: "payment_link_create",
        status: "failed" as const,
        reference_type: "proposal",
        reference_id: null,
        error_message: "Square did not create the deposit link for SS101.",
        attempts: 1,
        payload: {},
        created_at: iso(-1),
        updated_at: iso(-1),
      },
      {
        id: "f3000000-0000-4000-8000-0000000000f2",
        provider: "gmail",
        event_type: "send",
        status: "failed" as const,
        reference_type: "inquiry",
        reference_id: null,
        error_message: "Gmail could not send the invoice letter. It stayed in the studio.",
        attempts: 2,
        payload: {},
        created_at: iso(0),
        updated_at: iso(0),
      },
      {
        id: "f3000000-0000-4000-8000-0000000000f3",
        provider: "resend",
        event_type: "team_invite",
        status: "failed" as const,
        reference_type: "team_invite",
        reference_id: null,
        error_message: "The invitation email did not send.",
        attempts: 1,
        payload: {},
        created_at: iso(-2),
        updated_at: iso(-2),
      },
    ],
    members,
    invites: [
      {
        id: "f2000000-0000-4000-8000-0000000000f1",
        email: "newmember@saysukii.com",
        role: "team" as const,
        expires_at: iso(5),
        accepted_at: null,
        created_at: iso(-2),
      },
    ],
  };
}

export function getDevPreviewDirectories() {
  return { venues, vendors };
}

/** the preview's granola summaries, by meeting: yesterday's call with maya has one */
export function getDevPreviewMeetingSummaries() {
  return [
    {
      eventId: "preview-talk-maya",
      summary:
        "sample summary: maya wants the hard rock ceremony outside if the weather holds, then dinner inside. garden roses lead, nothing too precious. she'll send the final guest count by friday.",
    },
  ];
}
