import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";

import { ShiftDialog } from "@/components/production/ProductionSchedule";
import {
  elsewhereShifts,
  pinkStyle,
  productionPinks,
  saveShiftDraft,
  STUDIO_SCHEDULE_KEY,
  tinySpan,
  useStudioSchedule,
  type ShiftDraft,
} from "@/components/production/studio-schedule";
import {
  clashingShiftIds,
  firstName,
  hoursLabel,
  shiftHours,
  shortDayLabel,
  shortProjectName,
  studioToday,
  type ProductionView,
  type StudioScheduleProduction,
  type StudioShift,
} from "@/lib/os/production";
import { useProductionApi } from "@/lib/production-api";
import { cn } from "@/lib/utils";

/** a yyyy-mm-dd day, moved by some days */
function addDays(day: string, count: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** the sunday a day's week starts on */
function weekOf(day: string) {
  const date = new Date(`${day}T12:00:00Z`);
  return addDays(day, -date.getUTCDay());
}

/** "nov 29 – dec 5" */
function weekLabel(start: string) {
  const say = (day: string) =>
    new Date(`${day}T12:00:00Z`)
      .toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
      .toLowerCase();
  return `${say(start)} – ${say(addDays(start, 6))}`;
}

type Editing = { view: ProductionView; draft: ShiftDraft };

/**
 * The studio's one production schedule: a roster of everyone across the week, each shift naming the
 * event it's for, so it's plain who's where. A shift that meets one on another event says "also on".
 * Anyone can be put on a production day from here, with the same shift the production page adds.
 */
export function ProductionWeek({ tabs }: { tabs: ReactNode }) {
  const api = useProductionApi();
  const queryClient = useQueryClient();
  const schedule = useStudioSchedule(api);
  const today = studioToday();
  const [chosenWeek, setChosenWeek] = useState<string | null>(null);
  // a person's empty day on the roster, on a day with more than one production: which one
  const [rosterPick, setRosterPick] = useState<{ profileId: string; day: string } | null>(null);
  // one person's shifts brought forward, the rest let fade
  const [focus, setFocus] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [opening, setOpening] = useState(false);
  const [busy, setBusy] = useState(false);

  const data = schedule.data;
  const productions = useMemo(() => data?.productions ?? [], [data]);
  const shifts = useMemo(() => data?.shifts ?? [], [data]);
  const tint = useMemo(() => productionPinks(productions), [productions]);
  const clashing = useMemo(() => clashingShiftIds(shifts), [shifts]);

  // it opens on this week, or on the next week with a production day when this one has none
  const productionDays = productions.flatMap((row) => row.days.map((entry) => entry.day)).sort();
  const thisWeek = weekOf(today);
  const defaultWeek =
    productionDays.some((day) => weekOf(day) === thisWeek) || !productionDays.length
      ? thisWeek
      : weekOf(productionDays.find((day) => day >= today) ?? productionDays.at(-1)!);
  const week = chosenWeek ?? defaultWeek;
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(week, index));
  const onDay = (day: string) =>
    productions.filter((row) => row.days.some((entry) => entry.day === day));
  /**
   * what someone can be put on, on a day: the productions with a day there, or, on any other day
   * (one before or between production days, or one already past, to back-date), every production
   * with a team
   */
  const addable = (day: string) => {
    const on = onDay(day).filter((row) => row.has_team);
    return on.length ? on : productions.filter((row) => row.has_team);
  };

  const weekShifts = shifts.filter((shift) => weekDays.includes(shift.day));
  // everyone active, and anyone inactive still on the week; those working it first
  const people = (data?.people ?? [])
    .filter((person) => person.active || weekShifts.some((s) => s.profile_id === person.id))
    .sort(
      (a, b) =>
        Number(weekShifts.some((s) => s.profile_id === b.id)) -
          Number(weekShifts.some((s) => s.profile_id === a.id)) || a.name.localeCompare(b.name),
    );

  function moveWeek(by: number) {
    setChosenWeek(addDays(week, by * 7));
    setRosterPick(null);
  }

  /** open the shift dialog on a production, for a new shift or one already there */
  async function openShift(inquiryId: string, prefill: Partial<ShiftDraft>, shiftId?: string) {
    setOpening(true);
    setRosterPick(null);
    try {
      const view = await queryClient.fetchQuery({
        queryKey: ["os", "production", inquiryId, api.preview],
        queryFn: () => api.get(inquiryId),
        staleTime: 0,
      });
      const saved = shiftId ? view.shifts.find((shift) => shift.id === shiftId) : null;
      if (saved) {
        setEditing({
          view,
          draft: {
            id: saved.id,
            profile_id: saved.profile_id,
            days: [saved.day],
            starts: saved.starts,
            ends: saved.ends,
            role: saved.role,
            location: saved.location,
          },
        });
        return;
      }
      // a new shift starts from the person's last one on this production
      const last = [...view.shifts]
        .filter((shift) => shift.profile_id === prefill.profile_id)
        .sort((a, b) => `${b.day}${b.starts}`.localeCompare(`${a.day}${a.starts}`))[0];
      setEditing({
        view,
        draft: {
          profile_id: "",
          days: [],
          starts: last?.starts ?? "",
          ends: last?.ends ?? "",
          role: last?.role ?? "",
          location: last?.location ?? "studio",
          ...prefill,
        },
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "the production didn't open. try again.",
      );
    } finally {
      setOpening(false);
    }
  }

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: STUDIO_SCHEDULE_KEY }),
      queryClient.invalidateQueries({ queryKey: ["os", "production-page"] }),
    ]);
  }

  /** a person's empty day on the roster: straight to the shift when one production runs */
  function addFor(profileId: string, day: string) {
    const running = addable(day);
    if (!running.length) return;
    if (running.length === 1) {
      void openShift(running[0]!.inquiry_id, { profile_id: profileId, days: [day] });
      return;
    }
    setRosterPick({ profileId, day });
  }

  const style = (inquiryId: string) => pinkStyle(tint.get(inquiryId)) as CSSProperties;

  return (
    <div className="studio-home is-book">
      <header className="studio-home-hello">
        <div>
          <p className="studio-kicker">the book</p>
          <h1>schedule</h1>
          <p>everyone&apos;s shifts, across every production, week by week.</p>
        </div>
      </header>

      <div className="studio-book-body studio-schedule-scroll">
        {tabs}
        {schedule.isPending ? <p className="studio-empty">gathering…</p> : null}
        {schedule.isError ? (
          <p className="studio-empty">the productions didn&apos;t load. try again in a moment.</p>
        ) : null}
        <div className="studio-schedule is-full">
          <section
            className="studio-agenda studio-crew-week"
            aria-label="week"
            data-whats-new="production-week"
          >
            <div className="studio-cal-head">
              <button
                type="button"
                className="studio-cal-nav"
                aria-label="previous week"
                onClick={() => moveWeek(-1)}
              >
                <ChevronLeft aria-hidden="true" />
              </button>
              <h2>{weekLabel(week)}</h2>
              <button
                type="button"
                className="studio-cal-nav"
                aria-label="next week"
                onClick={() => moveWeek(1)}
              >
                <ChevronRight aria-hidden="true" />
              </button>
            </div>
            <div className="studio-crew-bar">
              {/* everyone on the week; pick one to bring their shifts forward */}
              <div className="studio-crew-people" role="group" aria-label="whose shifts">
                <button
                  type="button"
                  aria-pressed={!focus}
                  className={cn("studio-crew-person-pick", !focus && "is-on")}
                  onClick={() => setFocus(null)}
                >
                  everyone
                </button>
                {people.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    aria-pressed={focus === person.id}
                    className={cn("studio-crew-person-pick", focus === person.id && "is-on")}
                    onClick={() => setFocus(focus === person.id ? null : person.id)}
                  >
                    <i aria-hidden="true">{firstName(person.name).charAt(0).toLowerCase()}</i>
                    {firstName(person.name).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            <RosterWeek
              days={weekDays}
              today={today}
              people={people}
              shifts={weekShifts}
              productions={productions}
              clashing={clashing}
              focus={focus}
              pick={rosterPick}
              opening={opening}
              style={style}
              addable={addable}
              onOpen={(shift) => void openShift(shift.inquiry_id, {}, shift.id)}
              onAdd={addFor}
              onPick={(inquiryId, profileId, day) =>
                void openShift(inquiryId, { profile_id: profileId, days: [day] })
              }
              onCancelPick={() => setRosterPick(null)}
            />
            {!schedule.isPending && !productions.length ? (
              <p className="studio-empty">no productions running. booked jobs show here.</p>
            ) : null}
          </section>
        </div>
      </div>

      {editing ? (
        <ShiftDialog
          draft={editing.draft}
          view={editing.view}
          otherShifts={elsewhereShifts(data, editing.view.production.inquiry_id)}
          showProduction
          days={editing.view.days.map((row) => row.day)}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async (next) => {
            if (!next.days.length || !next.profile_id || !next.starts || !next.ends) return;
            setBusy(true);
            try {
              await saveShiftDraft(api, editing.view, next);
              await refresh();
              setEditing(null);
              const count = next.days.length;
              toast.success(
                `${count > 1 ? `${count} shifts saved` : "saved"}. they'll hear when you share ${shortProjectName(editing.view.production.project_name).toLowerCase()} with the team.`,
              );
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "that didn't save. try again.");
            } finally {
              setBusy(false);
            }
          }}
          onRemove={async (id) => {
            setBusy(true);
            try {
              await api.removeShift(id);
              await refresh();
              setEditing(null);
              toast.success("shift removed");
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "that didn't save. try again.");
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * The week as the roster a production's own schedule draws: people down the side, the days across,
 * each shift a square with its hours, the hours added up by person and by day. Each square takes
 * its production's pink, with the event named in a small line above the hours.
 */
function RosterWeek({
  days,
  today,
  people,
  shifts,
  productions,
  clashing,
  focus,
  pick,
  opening,
  style,
  addable,
  onOpen,
  onAdd,
  onPick,
  onCancelPick,
}: {
  days: string[];
  today: string;
  people: Array<{ id: string; name: string; active: boolean }>;
  shifts: StudioShift[];
  productions: StudioScheduleProduction[];
  clashing: Set<string>;
  focus: string | null;
  pick: { profileId: string; day: string } | null;
  opening: boolean;
  style: (inquiryId: string) => CSSProperties;
  addable: (day: string) => StudioScheduleProduction[];
  onOpen: (shift: StudioShift) => void;
  onAdd: (profileId: string, day: string) => void;
  onPick: (inquiryId: string, profileId: string, day: string) => void;
  onCancelPick: () => void;
}) {
  const names = new Map(productions.map((row) => [row.inquiry_id, row.project_name]));
  const hoursOf = (list: StudioShift[]) =>
    Math.round(list.reduce((sum, shift) => sum + shiftHours(shift.starts, shift.ends), 0) * 100) /
    100;
  const total = hoursOf(shifts);
  return (
    <>
      <div className="studio-roster-wrap">
        <table className="studio-roster studio-crew-table">
          <thead>
            <tr>
              <th scope="col">who</th>
              {days.map((day) => (
                <th key={day} scope="col" className={cn(day === today && "is-today")}>
                  {shortDayLabel(day)}
                </th>
              ))}
              <th scope="col">hours</th>
            </tr>
          </thead>
          <tbody>
            {people.map((person) => {
              const theirs = shifts.filter((shift) => shift.profile_id === person.id);
              return (
                <tr key={person.id} className={cn(focus && focus !== person.id && "is-faded")}>
                  <th scope="row">
                    <span className="studio-schedule-who">
                      <i aria-hidden="true">{firstName(person.name).charAt(0).toLowerCase()}</i>
                      {firstName(person.name)}
                    </span>
                  </th>
                  {days.map((day) => {
                    const onIt = theirs
                      .filter((shift) => shift.day === day)
                      .sort((a, b) => a.starts.localeCompare(b.starts));
                    const canAdd = person.active && addable(day).length > 0;
                    const picking = pick?.profileId === person.id && pick.day === day;
                    return (
                      <td key={day}>
                        {onIt.map((shift) => (
                          <button
                            key={shift.id}
                            type="button"
                            className="studio-roster-shift"
                            style={style(shift.inquiry_id)}
                            disabled={opening}
                            title={[names.get(shift.inquiry_id), shift.role, shift.location]
                              .filter(Boolean)
                              .join(" · ")}
                            onClick={() => onOpen(shift)}
                          >
                            {/* the event they're working, named above the hours */}
                            <small className="studio-crew-event-name">
                              {shortProjectName(
                                names.get(shift.inquiry_id) ?? "a production",
                              ).toLowerCase()}
                            </small>
                            <b>{tinySpan(shift.starts, shift.ends)}</b>
                            <small>{hoursLabel(shiftHours(shift.starts, shift.ends))}</small>
                          </button>
                        ))}
                        {picking ? (
                          <div
                            className="studio-crew-pick"
                            role="group"
                            aria-label="which production"
                          >
                            {addable(day).map((row) => (
                              <button
                                key={row.inquiry_id}
                                type="button"
                                className="studio-crew-pick-one"
                                style={style(row.inquiry_id)}
                                disabled={opening}
                                onClick={() => onPick(row.inquiry_id, person.id, day)}
                              >
                                {shortProjectName(row.project_name).toLowerCase()}
                              </button>
                            ))}
                            <button
                              type="button"
                              className="studio-crew-pick-off"
                              onClick={onCancelPick}
                            >
                              never mind
                            </button>
                          </div>
                        ) : canAdd && !onIt.length ? (
                          <button
                            type="button"
                            className="studio-roster-empty"
                            disabled={opening}
                            aria-label={`add a shift for ${firstName(person.name)} on ${shortDayLabel(day)}`}
                            onClick={() => onAdd(person.id, day)}
                          >
                            <Plus aria-hidden="true" strokeWidth={1.5} />
                          </button>
                        ) : null}
                      </td>
                    );
                  })}
                  <td className="is-total">{theirs.length ? hoursLabel(hoursOf(theirs)) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">each day</th>
              {days.map((day) => {
                const hours = hoursOf(shifts.filter((shift) => shift.day === day));
                return <td key={day}>{hours ? hoursLabel(hours) : "—"}</td>;
              })}
              <td className="is-total">{hoursLabel(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
