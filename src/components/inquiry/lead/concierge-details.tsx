import type { ReactNode } from "react";

import { InquiryDatePicker } from "@/components/inquiry/InquiryDatePicker";
import {
  ACCOUNT_TYPES,
  billingDueLine,
  conciergeDetails,
  FREQUENCIES,
  INCLUDED,
  VESSELS,
  type ConciergeDetails,
} from "@/lib/concierge";
import type { StatementOfWork } from "@/lib/floral-agreement";
import { cn } from "@/lib/utils";

/**
 * The client's details for the floral concierge service agreement, in its four parts:
 * the service, the flowers, the investment, and anything else agreed. What's set here is what
 * the agreement reads.
 */
export function ConciergeDetailsFields({
  work,
  split,
  monthly,
  onChange,
}: {
  work: StatementOfWork;
  /** paid in two halves, so the billing reads that way; "choice" while the client picks */
  split: boolean | "choice";
  /** the monthly amount as it reads, "$650.00" */
  monthly: string;
  onChange: (next: (current: StatementOfWork) => StatementOfWork) => void;
}) {
  const detail = conciergeDetails(work.details);
  const set = (key: keyof ConciergeDetails, value: string) =>
    onChange((current) => ({
      ...current,
      details: { ...conciergeDetails(current.details), [key]: value },
    }));
  const text = (key: keyof ConciergeDetails, label: string, placeholder = "") => (
    <label className="studio-ask-field">
      <span className="studio-ask-label">{label}</span>
      <input
        className="studio-textarea"
        value={detail[key]}
        placeholder={placeholder}
        onChange={(event) => set(key, event.target.value)}
      />
    </label>
  );
  const passage = (key: keyof ConciergeDetails, label: string) => (
    <label className="studio-ask-field is-wide">
      <span className="studio-ask-label">{label}</span>
      <textarea
        className="studio-textarea studio-concierge-passage"
        rows={2}
        value={detail[key]}
        onChange={(event) => set(key, event.target.value)}
      />
    </label>
  );
  const picks = (key: keyof ConciergeDetails, label: string, options: readonly string[]) => (
    <div className="studio-ask-field" role="group" aria-label={label}>
      <span className="studio-ask-label">{label}</span>
      <div className="studio-shift-picks">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={detail[key] === option}
            className={cn("studio-shift-pick", detail[key] === option && "is-on")}
            // a second tap clears it
            onClick={() => set(key, detail[key] === option ? "" : option)}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
  const part = (title: string, children: ReactNode) => (
    <div className="studio-concierge-part">
      <p className="studio-concierge-part-title">{title}</p>
      <div className="studio-ask-grid is-two">{children}</div>
    </div>
  );
  const billingDue = billingDueLine(work.startDate, split);

  return (
    <div className="studio-concierge-details">
      {part(
        "a. service overview",
        <>
          {picks("accountType", "account type", ACCOUNT_TYPES)}
          <label className="studio-ask-field">
            <span className="studio-ask-label">service location</span>
            <input
              className="studio-textarea"
              value={work.venue}
              onChange={(event) => {
                const venue = event.target.value;
                onChange((current) => ({ ...current, venue }));
              }}
            />
          </label>
          <div className="studio-ask-field" data-whats-new="concierge-start">
            <span className="studio-ask-label">service commencement date</span>
            <InquiryDatePicker
              compact
              withTime={false}
              value={work.startDate ?? null}
              placeholder="pick the start date"
              onChange={(next) =>
                onChange((current) => ({ ...current, startDate: next ?? undefined }))
              }
            />
          </div>
          {picks("frequency", "subscription frequency", FREQUENCIES)}
          {text("serviceDay", "preferred service day", "thursdays")}
          {text("serviceWindow", "preferred service window", "9am – 12pm")}
        </>,
      )}
      {part(
        "b. floral deliverables",
        <>
          {text("arrangements", "number of arrangements")}
          {text("style", "design style / direction")}
          {text("locations", "design locations", "entry, dining table, primary bath")}
          {picks("vessels", "vessel arrangement", VESSELS)}
          {passage("additionalServices", "additional services included")}
          {passage("notes", "special notes / preferences")}
        </>,
      )}
      {part(
        "c. service investment",
        <>
          <div className="studio-ask-field">
            <span className="studio-ask-label">recurring subscription investment</span>
            <p className="studio-concierge-fixed">{monthly || "set the monthly amount above"}</p>
          </div>
          {text("billingFrequency", "billing frequency", "monthly")}
          <div className="studio-ask-field">
            <span className="studio-ask-label">billing due date</span>
            <p className="studio-concierge-fixed">{billingDue || "set the start date"}</p>
          </div>
          {picks("deliveryFees", "delivery / service fees", INCLUDED)}
          {picks("taxes", "applicable taxes", INCLUDED)}
          <div className="studio-ask-field">
            <span className="studio-ask-label">additional services</span>
            <p className="studio-concierge-fixed">quoted separately</p>
          </div>
        </>,
      )}
      {part(
        "d. additional details",
        <>
          {passage("instructions", "special instructions")}
          {passage("exceptions", "agreed-upon exceptions or additional terms")}
        </>,
      )}
    </div>
  );
}
