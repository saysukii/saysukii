import type { ReactNode } from "react";

import { Wordmark } from "@/components/portal/bits";
import {
  AGREEMENT_CONSENT,
  agreementSignedLine,
  floralAgreementBlocks,
  type FloralAgreementFields,
  type FloralBlock,
} from "@/lib/floral-agreement";

/** the agreement's blocks in runs: what's filled in for the client sits together in a pink box */
function agreementRuns(blocks: FloralBlock[]) {
  const runs: Array<{ box: boolean; blocks: FloralBlock[] }> = [];
  for (const block of blocks) {
    const box = Boolean(block.box);
    const last = runs[runs.length - 1];
    if (last && last.box === box) last.blocks.push(block);
    else runs.push({ box, blocks: [block] });
  }
  return runs;
}

function AgreementBlock({ block }: { block: FloralBlock }) {
  if (block.kind === "title") return <h2>{block.text}</h2>;
  if (block.kind === "heading") return <h3>{block.text}</h3>;
  if (block.kind === "subhead") return <p className="is-subhead">{block.text}</p>;
  if (block.kind === "note") return <p className="is-note">{block.text}</p>;
  if (block.kind === "line") return <p className="is-line">{block.text}</p>;
  return <p>{block.text}</p>;
}

export type SignerNames = {
  first: string;
  last: string;
  /** while the client can sign, they type their own name */
  onFirst?: (value: string) => void;
  onLast?: (value: string) => void;
};

/** Say Sukii's countersignature, from the owner's signature in settings */
export type StudioCountersign = {
  first: string;
  last: string;
  signature: ReactNode;
  signedAt: string;
};

export function FloralAgreement({
  fields,
  signature,
  signedAt,
  signer,
  studio,
}: {
  fields: FloralAgreementFields;
  /** the client's signature: a pad to draw on, the drawn ink, or a note to accept first */
  signature?: ReactNode;
  signedAt?: string | null | undefined;
  signer?: SignerNames;
  studio?: StudioCountersign | null;
}) {
  return (
    <article className="client-packet-agreement">
      <Wordmark tone="ink" className="client-packet-mark is-center" />
      {agreementRuns(floralAgreementBlocks(fields)).map((run, index) =>
        run.box ? (
          <div key={index} className="client-packet-box">
            {run.blocks.map((block, at) => (
              <AgreementBlock key={at} block={block} />
            ))}
          </div>
        ) : (
          run.blocks.map((block, at) => <AgreementBlock key={`${index}-${at}`} block={block} />)
        ),
      )}
      <AgreementSignatures
        signer={signer}
        signature={signature}
        signedAt={signedAt}
        studio={studio}
      />
    </article>
  );
}

/** Authorization: the client signs first, then Say Sukii countersigns. */
function AgreementSignatures({
  signer,
  signature,
  signedAt,
  studio,
}: {
  signer?: SignerNames | undefined;
  signature?: ReactNode;
  signedAt?: string | null | undefined;
  studio?: StudioCountersign | null | undefined;
}) {
  return (
    <section className="client-packet-auth" aria-label="authorization and confirmation">
      <h3>authorization / confirmation</h3>

      <h4>client signature</h4>
      <p>{AGREEMENT_CONSENT}</p>
      <div className="client-packet-auth-names">
        <NameLine
          label="first name"
          value={signer?.first ?? ""}
          onChange={signer?.onFirst}
          autoComplete="given-name"
        />
        <NameLine
          label="last name"
          value={signer?.last ?? ""}
          onChange={signer?.onLast}
          autoComplete="family-name"
        />
      </div>
      <p className="client-packet-auth-label">signature</p>
      <div className="client-packet-auth-box">{signature ?? <em>sign here</em>}</div>
      <p className="client-packet-auth-when">
        {signedAt
          ? `signed ${agreementSignedLine(signedAt)}`
          : "the date and time are recorded once the agreement is signed."}
      </p>

      <h4>Say Sukii signature</h4>
      {studio ? (
        <>
          <div className="client-packet-auth-names">
            <NameLine label="first name" value={studio.first} autoComplete="off" />
            <NameLine label="last name" value={studio.last} autoComplete="off" />
          </div>
          <p className="client-packet-auth-label">signature</p>
          <div className="client-packet-auth-box">{studio.signature}</div>
          <p className="client-packet-auth-when">signed {agreementSignedLine(studio.signedAt)}</p>
        </>
      ) : (
        <>
          <div className="client-packet-auth-names">
            <span>
              {" "}
              <small>first name</small>
            </span>
            <span>
              {" "}
              <small>last name</small>
            </span>
          </div>
          <p className="client-packet-auth-label">signature</p>
          <div className="client-packet-auth-box">
            <em>Say Sukii signs here</em>
          </div>
          <p className="client-packet-auth-when">the date is recorded once Say Sukii signs.</p>
        </>
      )}
    </section>
  );
}

/** A name line: a field while the client signs, the name once signed, blank otherwise. */
function NameLine({
  label,
  value,
  onChange,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange?: ((value: string) => void) | undefined;
  autoComplete: string;
}) {
  if (onChange) {
    return (
      <label>
        <input
          value={value}
          placeholder={label}
          autoComplete={autoComplete}
          aria-label={label}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
    );
  }
  // the name sits in its line; until there is one, the line reads its label
  return (
    <span className={value ? undefined : "is-empty"} aria-label={label}>
      {value || label}
    </span>
  );
}
