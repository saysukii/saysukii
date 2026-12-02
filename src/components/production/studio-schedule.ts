import { useQuery } from "@tanstack/react-query";

import {
  pickerTime,
  type MemberRate,
  type ProductionView,
  type RatePer,
  type StudioSchedule,
  type StudioShift,
} from "@/lib/os/production";
import type { ProductionApi } from "@/lib/production-api";

export type ShiftDraft = {
  id?: string;
  profile_id: string;
  /** a new shift can go on several days at once, at the same hours; a saved one is on one day */
  days: string[];
  starts: string;
  ends: string;
  role: string;
  location: string;
  /** what they're paid on this production, as typed: dollars, by the hour or flat */
  pay?: string;
  per?: RatePer;
};

/** the rate as typed, or none when the amount is empty */
export function typedRate(pay: string | undefined, per: RatePer | undefined): MemberRate | null {
  const dollars = Number(pay);
  if (!pay?.trim() || !Number.isFinite(dollars)) return null;
  return { cents: Math.round(dollars * 100), per: per ?? "hour" };
}

/** a shift on another production, with that production's name */
export type ElsewhereShift = StudioShift & { project: string };

export const STUDIO_SCHEDULE_KEY = ["os", "studio-schedule"] as const;

/** everyone's shifts on every other production still running, to see a clash before it's booked */
export function elsewhereShifts(
  schedule: StudioSchedule | undefined,
  inquiryId: string,
): ElsewhereShift[] {
  if (!schedule) return [];
  const names = new Map(schedule.productions.map((row) => [row.inquiry_id, row.project_name]));
  return schedule.shifts
    .filter((shift) => shift.inquiry_id !== inquiryId)
    .map((shift) => ({ ...shift, project: names.get(shift.inquiry_id) ?? "another production" }));
}

/** the studio's one schedule, which every production's schedule checks against */
export function useStudioSchedule(api: ProductionApi, enabled = true) {
  return useQuery({
    queryKey: [...STUDIO_SCHEDULE_KEY, api.preview],
    queryFn: () => api.schedule(),
    enabled,
  });
}

/**
 * Save a shift as the dialog gives it: the same hours on each day chosen, a shift a day, and what
 * the person is paid on this production when it changed.
 */
export async function saveShiftDraft(api: ProductionApi, view: ProductionView, next: ShiftDraft) {
  for (const day of [...next.days].sort()) {
    await api.saveShift({
      inquiry_id: view.production.inquiry_id,
      ...(next.id ? { id: next.id } : {}),
      profile_id: next.profile_id,
      day,
      starts: next.starts,
      ends: next.ends,
      role: next.role.trim(),
      location: next.location.trim(),
    });
  }
  if (view.canPay) {
    const rate = typedRate(next.pay, next.per);
    const before = view.rates[next.profile_id] ?? null;
    if (rate?.cents !== before?.cents || rate?.per !== before?.per) {
      await api.setRate(view.production.inquiry_id, next.profile_id, rate);
    }
  }
  return true;
}

/** "10a–6p", short enough for a roster square */
export function tinySpan(starts: string, ends: string) {
  const tiny = (clock: string) =>
    pickerTime(clock).replace(":00", "").replace(" am", "a").replace(" pm", "p");
  return `${tiny(starts)}–${tiny(ends)}`;
}

/**
 * Five pinks: each production takes the next pink down, a fill with a deeper edge, wherever the
 * studio's schedule shows it.
 */
export const FIVE_PINKS = [
  { fill: "#FDC3D1", mark: "#FB8CAC" },
  { fill: "#FDA8BF", mark: "#FF5C89" },
  { fill: "#FB8CAC", mark: "#E8457A" },
];

/** each running production's pink, in the order the studio's schedule lists them */
export function productionPinks(productions: Array<{ inquiry_id: string }>) {
  return new Map(
    productions.map((row, index) => [row.inquiry_id, FIVE_PINKS[index % FIVE_PINKS.length]!]),
  );
}

/** a pink as the styles read it */
export function pinkStyle(pink: { fill: string; mark: string } | undefined) {
  const chosen = pink ?? FIVE_PINKS[0]!;
  return { "--prod-fill": chosen.fill, "--prod-tint": chosen.mark } as Record<string, string>;
}

/** "12/7", a date alone, for saying when someone's also on another event */
export function shortDate(day: string) {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(day);
  return match ? `${Number(match[1])}/${Number(match[2])}` : day;
}
