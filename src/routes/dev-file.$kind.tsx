import { createFileRoute, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";

import { ProposalPages } from "@/components/proposal/ProposalPages";
import { renderDemoFile } from "@/lib/dev-demo-files.functions";
import { fentyDemoProposal } from "@/lib/preview-proposals";

// local only: opens the fenty demo's signed agreement or receipt from the inquiry's files tab
export const Route = createFileRoute("/dev-file/$kind")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: DemoFile,
});

/** the owner's stand-in signature, drawn to a png the pdf can hold */
async function studioSignaturePng() {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="140" viewBox="0 0 480 140"><path d="M24 92c18-58 46-70 52-30s-20 56-4 40 40-70 60-58-10 62 6 52 30-44 46-40-6 40 10 36 26-30 40-28 2 24 16 22 30-18 44-16" fill="none" stroke="#24221f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 140;
  canvas.getContext("2d")?.drawImage(image, 0, 0);
  return canvas.toDataURL("image/png");
}

function DemoFile() {
  const { kind } = Route.useParams();
  const render = useServerFn(renderDemoFile);
  const [problem, setProblem] = useState("");
  // the concierge sample is drawn on the page, so it shows in browsers that won't open a pdf
  const [shown, setShown] = useState<{ url: string; pages: number } | null>(null);

  useEffect(() => {
    void (async () => {
      if (kind !== "agreement" && kind !== "receipt") {
        setProblem("that file isn't here.");
        return;
      }
      // "?sample=concierge": ana ruiz's floral concierge, $650 a month paid in full, from friday 12/11
      if (new URLSearchParams(window.location.search).get("sample") === "concierge") {
        const ink = await studioSignaturePng();
        const signedAt = "2026-12-07T19:00:00.000Z";
        const base64 = await render({
          data: {
            kind,
            number: "SS120",
            clientName: "Ana Ruiz",
            clientEmail: "ana.ruiz@example.com",
            clientPhone: "(305) 555-0177",
            eventLabel: "floral concierge",
            eventDate: "2026-12-11",
            venue: "3480 Main Hwy, Coconut Grove, FL",
            totalCents: 65000,
            depositCents: 65000,
            courtesyCents: 0,
            paidAt: signedAt,
            client: { first: "Ana", last: "Ruiz", image: ink, signedAt },
            studio: { first: "Sukii", last: "", image: ink, signedAt },
            concierge: true,
          },
        });
        const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
        setShown({
          url: URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })),
          pages: 1,
        });
        return;
      }
      const demo = fentyDemoProposal();
      if (!demo.signedName || !demo.signedAt) {
        setProblem("sign and pay the fenty demo first.");
        return;
      }
      const base64 = await render({
        data: {
          kind,
          number: demo.number,
          clientName: demo.clientName,
          clientEmail: demo.clientEmail ?? "",
          clientPhone: demo.clientPhone ?? "",
          eventLabel: demo.eventLabel,
          eventDate: demo.eventDate,
          venue: demo.venueText,
          totalCents: demo.totalCents,
          depositCents: demo.depositCents,
          courtesyCents: demo.courtesyCents ?? 0,
          paidAt: demo.paidAt ?? null,
          client: {
            first: demo.signer?.first ?? "",
            last: demo.signer?.last ?? "",
            image: demo.signedName,
            signedAt: demo.signedAt,
          },
          studio: {
            first: "Sukii",
            last: "",
            image: await studioSignaturePng(),
            signedAt: demo.signedAt,
          },
        },
      });
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      window.location.replace(URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })));
    })().catch((error: unknown) =>
      setProblem(error instanceof Error ? error.message : "could not open the file."),
    );
  }, [kind, render]);

  if (shown) {
    return (
      <main style={{ display: "grid", gap: 24, maxWidth: 760, margin: "0 auto", padding: 24 }}>
        {Array.from({ length: shown.pages }, (_, page) => (
          <ProposalPages
            key={page}
            src={shown.url}
            page={page}
            onPages={(count) =>
              setShown((current) =>
                current && current.pages !== count ? { ...current, pages: count } : current,
              )
            }
          />
        ))}
      </main>
    );
  }

  return <p style={{ padding: 24, fontSize: 13 }}>{problem || "opening…"}</p>;
}
