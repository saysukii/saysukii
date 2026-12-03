export type StudioNotice = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  /** when the thing itself happened (an inquiry arrived, a payment landed), when it's known */
  happenedAt?: string;
  read: boolean;
  toasted: boolean;
  href?: string;
  /** a member's own notice, for them alone; the studio's notices have none */
  forId?: string;
};

export function changeRequestedLine(contactName: string | null | undefined) {
  const first = contactName?.trim().split(/\s+/)[0];
  return first ? `${first} requested a change` : "a change was requested";
}

/** what this person has done with a notice anywhere they're signed in: toasted, read, cleared */
export type NoticeState = {
  notice_id: string;
  toasted_at: string | null;
  read_at: string | null;
  cleared_at: string | null;
};

type NoticeMark = "toasted" | "read" | "cleared";

// the state from every device, as last fetched; and where this device's own marks are sent
const shared = new Map<string, NoticeState>();
let sink: ((ids: string[], mark: NoticeMark) => void) | null = null;

/** where this device sends its marks, so the person's other devices hear them; none in the preview */
export function setNoticeSink(next: typeof sink) {
  sink = next;
}

function send(ids: string[], mark: NoticeMark) {
  if (ids.length && sink) sink(ids, mark);
}

/**
 * The person's notice state from every device: a notice cleared elsewhere goes, and never comes back;
 * one read or toasted elsewhere is marked so here, so it doesn't pop up again.
 */
export function applyNoticeStates(states: NoticeState[]) {
  for (const state of states) shared.set(state.notice_id, state);
  const cleared = states.filter((state) => state.cleared_at).map((state) => state.notice_id);
  if (cleared.length) remember(cleared);
  const current = read();
  let changed = false;
  const next = current.flatMap((notice) => {
    const state = shared.get(notice.id);
    if (!state) return [notice];
    if (state.cleared_at) {
      changed = true;
      return [];
    }
    const read = notice.read || Boolean(state.read_at);
    const toasted = notice.toasted || read || Boolean(state.toasted_at);
    if (read === notice.read && toasted === notice.toasted) return [notice];
    changed = true;
    return [{ ...notice, read, toasted }];
  });
  if (changed) write(next);
}

const KEY = "say-sukii-studio-notices";
// every notice this browser has had, even one cleared from the bell, so it never comes back
const SEEN_KEY = "say-sukii-studio-notices-seen";
const EVENT = "say-sukii-notice";

function readSeen(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function remember(ids: string[]) {
  const seen = readSeen();
  const fresh = ids.filter((id) => !seen.includes(id));
  if (!fresh.length) return;
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...fresh, ...seen].slice(0, 400)));
  } catch {
    // nothing to remember it in
  }
}

function read(): StudioNotice[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as StudioNotice[]) : [];
  } catch {
    return [];
  }
}

function write(notices: StudioNotice[]) {
  remember(notices.map((notice) => notice.id));
  localStorage.setItem(KEY, JSON.stringify(notices.slice(0, 40)));
  window.dispatchEvent(new Event(EVENT));
}

/** when a notice's activity happened: the message arriving, the call booked, the payment landing */
export function noticeAt(notice: Pick<StudioNotice, "createdAt" | "happenedAt">) {
  return notice.happenedAt ?? notice.createdAt;
}

/** newest activity first */
export function readNotices() {
  // times come from more than one place, written more than one way, so they're compared as times
  const time = (notice: StudioNotice) => Date.parse(noticeAt(notice)) || 0;
  return read().sort((a, b) => time(b) - time(a));
}

/** whether this browser has had the notice, so a moment isn't celebrated twice */
export function hasNotice(id: string) {
  return read().some((notice) => notice.id === id) || readSeen().includes(id);
}

export function pushNotice(input: {
  id?: string;
  title: string;
  body: string;
  href?: string;
  /** already shown some other way, like the booking's glitter, so it doesn't toast again */
  toasted?: boolean;
  /** a member's own notice, shown only when they're the one signed in */
  forId?: string;
  /** when the thing itself happened, so the bell pops up only what's new since the studio opened */
  happenedAt?: string | null;
}) {
  const current = read();
  // one already here, or one cleared from the bell, isn't shown again
  if (input.id && hasNotice(input.id)) return;
  // nor one cleared on another device; one read or toasted there doesn't pop up again here
  const state = input.id ? shared.get(input.id) : undefined;
  if (state?.cleared_at) {
    remember([state.notice_id]);
    return;
  }
  const notice: StudioNotice = {
    id: input.id ?? crypto.randomUUID(),
    title: input.title,
    body: input.body,
    createdAt: new Date().toISOString(),
    read: Boolean(state?.read_at),
    toasted: (input.toasted ?? false) || Boolean(state?.toasted_at || state?.read_at),
    ...(input.href ? { href: input.href } : {}),
    ...(input.forId ? { forId: input.forId } : {}),
    ...(input.happenedAt ? { happenedAt: input.happenedAt } : {}),
  };
  write([notice, ...current]);
  return notice;
}

export function markNoticeToasted(id: string) {
  write(read().map((notice) => (notice.id === id ? { ...notice, toasted: true } : notice)));
  send([id], "toasted");
}

export function dismissNotice(id: string) {
  write(read().filter((notice) => notice.id !== id));
  send([id], "cleared");
}

export function markNoticesRead() {
  const current = read();
  write(current.map((notice) => ({ ...notice, read: true, toasted: true })));
  send(
    current.filter((notice) => !notice.read).map((notice) => notice.id),
    "read",
  );
}

export const STUDIO_NOTICE_EVENT = EVENT;

/** when this visit to the studio began */
const OPENED_AT = Date.now();
/** a notice for something this long before the studio was opened still counts as just now */
const JUST_NOW_MS = 2 * 60_000;

/**
 * Whether a notice should pop up: only for what happens while the studio is open (or a moment
 * before). What happened while no one was looking waits in the bell, unread, without a toast, so
 * signing in isn't a pile of pop-ups for things that are hours old.
 */
export function noticeIsFresh(notice: {
  happenedAt?: string | null | undefined;
  createdAt?: string | undefined;
}) {
  const when = notice.happenedAt ?? notice.createdAt;
  if (!when) return true;
  const at = Date.parse(when);
  return Number.isNaN(at) || at >= OPENED_AT - JUST_NOW_MS;
}
