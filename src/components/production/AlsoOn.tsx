import { useRef, useState } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type AlsoOnLine = {
  key: string;
  /** which event, so two shifts on one event count once */
  eventId: string;
  /** the other event's name */
  event: string;
  /** "12/7 5p–10p" */
  when: string;
};

/**
 * A small count in the corner of someone's day, "+1", "+2", for how many other events they're on
 * that day. It opens on hover with a mouse, and on a tap on a phone, and says where else they are.
 */
export function AlsoOn({ who, lines }: { who: string; lines: AlsoOnLine[] }) {
  const [open, setOpen] = useState(false);
  const closing = useRef<number | null>(null);
  // other events, not other shifts: two shifts on one event still count once
  const events = [...new Map(lines.map((line) => [line.eventId, line.event])).values()];
  if (!events.length) return null;

  // a mouse opens it on the way in and lets it go on the way out, with a moment to reach it
  const hold = () => {
    if (closing.current) window.clearTimeout(closing.current);
    closing.current = null;
  };
  const enter = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    hold();
    setOpen(true);
  };
  const leave = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    hold();
    closing.current = window.setTimeout(() => setOpen(false), 120);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn("studio-also-on", open && "is-open")}
          aria-label={`${who} is also on ${events.join(" and ")}`}
          onPointerEnter={enter}
          onPointerLeave={leave}
          onClick={(event) => event.stopPropagation()}
        >
          +{events.length}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="center"
        sideOffset={6}
        className="studio-also-on-card"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onPointerEnter={enter}
        onPointerLeave={leave}
      >
        <p>{who} is also on</p>
        {lines.map((line) => (
          <span key={line.key}>
            <b>{line.event}</b>
            <small>{line.when}</small>
          </span>
        ))}
      </PopoverContent>
    </Popover>
  );
}
