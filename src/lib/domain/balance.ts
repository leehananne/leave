import { addDays, toDate, type ISODate } from "./dates";

/**
 * Leave balance (domain-rules.md §5, D-012).
 *
 * One record per leave year, chained by carry-over. Inside a year two pools are drawn down in date order:
 * carried-in days first, then this year's days. Carried days left at the expiry date lapse.
 *
 *   available = entitlement + carried in (until it expires) + adjustment − taken − booked trips
 *
 * Watched trips are never subtracted: they are reported as "would use".
 */

/** A person's standing rules, asked at onboarding and editable in Settings. */
export interface LeaveRules {
  /** Month the leave year starts (1 = January). The year is labelled by the calendar year it starts in. */
  yearStartMonth: number;
  /** Days a year from the contract; each year can override it. */
  entitlement: number;
  /** Most days that roll into the next leave year: null = all of them, 0 = none. */
  carryCap: number | null;
  /** "MM-DD" in the next leave year when carried days lapse; null = they never expire. */
  carryExpiry: string | null;
  /** Days to keep back; going below only warns. */
  reserve: number;
}

/** What the person has told us about one leave year. Everything is optional except what they've used. */
export interface LeaveYearEntry {
  entitlement?: number;
  /** Overrides the carry worked out from the previous year. */
  carriedIn?: number;
  /** Days already used, as of `asOf`. */
  taken: number;
  /** When `taken`/`adjustment` were last set from the HR system. Booked trips leaving before it are already in `taken`. */
  asOf?: ISODate;
  /** Anything else: extra days, pro-rating, or the difference "days left now" works out. */
  adjustment: number;
}

/** A dated use of leave: a booked trip, or a watched trip's best window. */
export interface Spend {
  date: ISODate;
  days: number;
  label?: string;
}

/**
 * Days added to a leave year outside the HR balance: floating extra days (a day in lieu) and Saturday holidays
 * whose day off the person picks. They are not part of "days left now".
 */
/** Credits still to add to a year. One dated before the person typed their HR figure is already in that figure. */
const creditsToAdd = (credits: Credit[], year: number, asOf?: ISODate) =>
  credits.filter((c) => c.year === year && !(asOf && c.date && c.date < asOf));

export interface Credit {
  /** When it was earned, if it's tied to a date (a Saturday holiday). */
  date?: ISODate;
  year: number;
  days: number;
  label?: string;
}

export interface YearBalance {
  /** The day the person typed their HR figure, if they did. */
  asOf?: ISODate;
  year: number;
  start: ISODate;
  end: ISODate;
  entitlement: number;
  carriedIn: number;
  adjustment: number;
  /** Credits for this year (floating extra days, chosen Saturday days off). */
  extra: number;
  taken: number;
  /** Booked trips in the year not already inside `taken`. */
  booked: number;
  /** Days left at the end of the year, after booked trips and any lapse. Can go negative. */
  left: number;
  /** entitlement + carriedIn + adjustment + extra: the "of N" in "X of N days left". */
  total: number;
  /** Carried days that will lapse (or did) because booked trips don't use them. */
  lapsing: number;
  /** When carried days lapse; undefined when they never do or none were carried. */
  lapsesOn?: ISODate;
  /** Leave the watched trips in this year would use. */
  wouldUse: number;
  /** `left` if every watched trip were booked too. */
  leftIfAll: number;
  belowReserve: boolean;
}

export const DEFAULT_LEAVE_RULES: LeaveRules = {
  yearStartMonth: 1,
  entitlement: 18,
  carryCap: 0,
  carryExpiry: null,
  reserve: 0,
};

const pad = (n: number) => String(n).padStart(2, "0");

/** The leave year a date falls in, labelled by the calendar year that leave year starts in. */
export function leaveYearOf(date: ISODate, startMonth: number): number {
  const d = toDate(date);
  const y = d.getUTCFullYear();
  return d.getUTCMonth() + 1 >= startMonth ? y : y - 1;
}

export function yearBounds(year: number, startMonth: number): { start: ISODate; end: ISODate } {
  const start = `${year}-${pad(startMonth)}-01`;
  const next = `${year + 1}-${pad(startMonth)}-01`;
  return { start, end: addDays(next, -1) };
}

/** The first `MM-DD` on or after the start of the leave year. */
export function expiryDate(year: number, startMonth: number, mmdd: string): ISODate {
  const { start } = yearBounds(year, startMonth);
  const same = `${year}-${mmdd}`;
  return same >= start ? same : `${year + 1}-${mmdd}`;
}

/**
 * One spend per day that costs leave, so a trip over New Year or across the carry-over expiry date
 * is charged to the right year and the right pool.
 */
export function spendsOf(leave: { days: { date: ISODate; cost: number }[] }, label?: string): Spend[] {
  return leave.days.filter((d) => d.cost > 0).map((d) => ({ date: d.date, days: d.cost, label }));
}

/** Rounds to the nearest half day, so float sums like 0.1 + 0.2 never leak into the UI. */
const half = (n: number) => Math.round(n * 2) / 2;

interface Ledger {
  carried: number;
  annual: number;
  lapsed: number;
}

/** Draws `spends` from the carried pool first, then annual, lapsing carried days at `expiry`. */
function run(start: Ledger, spends: Spend[], expiry: ISODate | undefined, until: ISODate): Ledger {
  const l = { ...start };
  const events = [...spends].sort((a, b) => a.date.localeCompare(b.date));
  let expired = false;
  const lapse = () => {
    if (expired) return;
    expired = true;
    l.lapsed += Math.max(0, l.carried);
    l.carried = 0;
  };
  for (const e of events) {
    if (e.date > until) break;
    if (expiry && e.date > expiry) lapse();
    const fromCarried = Math.min(Math.max(0, l.carried), e.days);
    l.carried -= fromCarried;
    l.annual -= e.days - fromCarried;
  }
  if (expiry && until >= expiry) lapse();
  return l;
}

/**
 * Balances for a run of consecutive leave years, each carrying into the next.
 * `booked` and `watching` may span any years; each spend counts in the leave year of its date.
 */
export function leaveBalances(
  years: number[],
  rules: LeaveRules,
  entries: Record<string, LeaveYearEntry | undefined>,
  booked: Spend[],
  watching: Spend[] = [],
  credits: Credit[] = [],
): YearBalance[] {
  const sorted = [...new Set(years)].sort((a, b) => a - b);
  if (!sorted.length) return [];
  return chain(sorted[0], sorted[sorted.length - 1], rules, entries, booked, watching, credits).filter((b) => sorted.includes(b.year));
}

/**
 * The previous year's `left`, for carry-over — but only when that year is known: it has an entry, or carries
 * from a known year. A year nobody has told us about is not assumed unused, or uncapped carry would invent days.
 */
export function leftBefore(
  year: number,
  rules: LeaveRules,
  entries: Record<string, LeaveYearEntry | undefined>,
  booked: Spend[],
  credits: Credit[] = [],
): number | undefined {
  const prev = chain(year - 1, year - 1, rules, entries, booked, [], credits)[0];
  return prev.known ? prev.left : undefined;
}

function chain(
  from: number,
  to: number,
  rules: LeaveRules,
  entries: Record<string, LeaveYearEntry | undefined>,
  booked: Spend[],
  watching: Spend[],
  credits: Credit[],
): (YearBalance & { known: boolean })[] {
  const entryYears = Object.keys(entries).filter((k) => entries[k]).map(Number).filter((y) => y < from);
  const first = entryYears.length ? Math.min(...entryYears) : from;
  const out: (YearBalance & { known: boolean })[] = [];
  let prev: { left: number; known: boolean } | undefined;
  for (let year = first; year <= to; year++) {
    const b = yearBalance(year, rules, entries[year], booked, watching, prev?.known ? prev.left : undefined, credits);
    const known = Boolean(entries[year]) || Boolean(prev?.known);
    out.push({ ...b, known });
    prev = { left: b.left, known };
  }
  return out.filter((b) => b.year >= from);
}

/** One year's balance. `prevLeft` is the previous year's `left`, used for carry-over when not overridden. */
export function yearBalance(
  year: number,
  rules: LeaveRules,
  entry: LeaveYearEntry | undefined,
  booked: Spend[],
  watching: Spend[] = [],
  prevLeft?: number,
  credits: Credit[] = [],
): YearBalance {
  const { start, end } = yearBounds(year, rules.yearStartMonth);
  const e: LeaveYearEntry = entry ?? { taken: 0, adjustment: 0 };
  const entitlement = e.entitlement ?? rules.entitlement;
  const carriedIn = e.carriedIn ?? carryFrom(prevLeft, rules.carryCap);
  const expiry = rules.carryExpiry && carriedIn > 0 ? expiryDate(year, rules.yearStartMonth, rules.carryExpiry) : undefined;

  const inYear = (s: Spend) => s.date >= start && s.date <= end;
  const counted = booked.filter((s) => inYear(s) && (!e.asOf || s.date >= e.asOf));
  const watched = watching.filter(inYear);

  // `taken` is in the past, so it is drawn first and from the carried pool first.
  const extra = creditsToAdd(credits, year, e.asOf).reduce((n, c) => n + c.days, 0);
  const opening: Ledger = { carried: carriedIn, annual: entitlement + e.adjustment + extra, lapsed: 0 };
  const taken = run(opening, [{ date: start, days: e.taken }], undefined, start);
  const withBooked = run(taken, counted, expiry, end);
  const withAll = run(taken, [...counted, ...watched], expiry, end);

  const left = half(withBooked.carried + withBooked.annual);
  const sum = (xs: Spend[]) => half(xs.reduce((s, x) => s + x.days, 0));
  return {
    year,
    start,
    end,
    asOf: e.asOf,
    entitlement,
    carriedIn,
    adjustment: e.adjustment,
    extra: half(extra),
    taken: e.taken,
    booked: sum(counted),
    left,
    total: half(entitlement + carriedIn + e.adjustment + extra),
    lapsing: half(withBooked.lapsed),
    lapsesOn: expiry,
    wouldUse: sum(watched),
    leftIfAll: half(withAll.carried + withAll.annual),
    belowReserve: rules.reserve > 0 && left < rules.reserve,
  };
}

function carryFrom(prevLeft: number | undefined, cap: number | null): number {
  if (prevLeft == null || prevLeft <= 0) return 0;
  return half(cap == null ? prevLeft : Math.min(cap, prevLeft));
}

/**
 * "Days left right now", read off the HR system on `today`: keeps `taken`, stamps `asOf`, and sets the adjustment
 * so the balance on `today` (before any booked trip from today on) equals `daysLeft`.
 */
export function setDaysLeftNow(
  year: number,
  daysLeft: number,
  today: ISODate,
  rules: LeaveRules,
  entry: LeaveYearEntry | undefined,
  prevLeft?: number,
): LeaveYearEntry {
  const base: LeaveYearEntry = { ...(entry ?? { taken: 0, adjustment: 0 }), adjustment: 0, asOf: today };
  const now = balanceOn(year, today, rules, base, prevLeft);
  return { ...base, adjustment: half(daysLeft - now) };
}

/** Days left on `date` with nothing but `taken` used (and any lapse that has already happened). */
export function balanceOn(year: number, date: ISODate, rules: LeaveRules, entry: LeaveYearEntry, prevLeft?: number): number {
  const { start } = yearBounds(year, rules.yearStartMonth);
  const entitlement = entry.entitlement ?? rules.entitlement;
  const carriedIn = entry.carriedIn ?? carryFrom(prevLeft, rules.carryCap);
  const expiry = rules.carryExpiry && carriedIn > 0 ? expiryDate(year, rules.yearStartMonth, rules.carryExpiry) : undefined;
  const opening: Ledger = { carried: carriedIn, annual: entitlement + entry.adjustment, lapsed: 0 };
  const l = run(opening, [{ date: start, days: entry.taken }], expiry, date);
  return half(l.carried + l.annual);
}

/** Today's balance as the HR system would show it: before booked trips from today on. */
export function daysLeftOn(
  today: ISODate,
  rules: LeaveRules,
  entries: Record<string, LeaveYearEntry | undefined>,
  booked: Spend[],
  credits: Credit[] = [],
): number {
  const year = leaveYearOf(today, rules.yearStartMonth);
  const entry = entries[year] ?? { taken: 0, adjustment: 0 };
  const from = entry.asOf ?? yearBounds(year, rules.yearStartMonth).start;
  const usedSince = booked.filter((s) => s.date >= from && s.date < today).reduce((n, s) => n + s.days, 0);
  return balanceOn(year, today, rules, entry, leftBefore(year, rules, entries, booked, credits)) - usedSince;
}

/**
 * Changes a standing rule. The rule replaces what an older version of Settings let people set for one year, and:
 * - the current year gets an entry, so what's left of it can carry over. The person has seen its balance next to the rules.
 * - "days left today", if they've typed it, stays as typed: the HR system's number wins over the rules.
 */
export function changeRules(
  patch: Partial<LeaveRules>,
  today: ISODate,
  rules: LeaveRules,
  entries: Record<string, LeaveYearEntry | undefined>,
  booked: Spend[],
  credits: Credit[] = [],
): { rules: LeaveRules; entries: Record<string, LeaveYearEntry> } {
  const next = { ...rules, ...patch };
  const year = leaveYearOf(today, next.yearStartMonth);
  const out: Record<string, LeaveYearEntry> = {};
  for (const [y, e] of Object.entries(entries)) {
    if (!e) continue;
    out[y] = {
      ...e,
      ...("entitlement" in patch && Number(y) >= year && { entitlement: undefined }),
      ...("carryCap" in patch && Number(y) > year && { carriedIn: undefined }),
    };
  }
  out[year] ??= { taken: 0, adjustment: 0 };
  if (entries[year]?.asOf) {
    const typed = daysLeftOn(today, rules, entries, booked, credits);
    out[year] = setDaysLeftNow(year, typed, today, next, out[year], leftBefore(year, next, out, booked, credits));
  }
  return { rules: next, entries: out };
}

/** "2027", or "2026/27" for a leave year that doesn't start in January. */
export const leaveYearName = (year: number, startMonth: number) => (startMonth === 1 ? String(year) : `${year}/${pad((year + 1) % 100)}`);

/** One line of "How it adds up". */
export interface BalanceLine {
  label: string;
  days: number;
  /** `total` is the sum of the parts before it; `after` lines say what then happens to it. */
  kind: "part" | "total" | "after";
}

/** "31 March", for sentences. */
const longDate = (iso: ISODate) => toDate(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/**
 * A year's balance as lines a person can add up. This year starts from today's HR figure (`leftToday`), so days already
 * taken aren't listed; a year ahead starts from the entitlement.
 */
export function balanceLines(
  y: YearBalance,
  { leftToday, today, booked, credits, next }: { leftToday?: number; today: ISODate; booked: Spend[]; credits: Credit[]; next?: YearBalance },
): BalanceLine[] {
  const now = leftToday !== undefined;
  const startMonth = toDate(y.start).getUTCMonth() + 1;
  const parts: BalanceLine[] = [];
  const add = (label: string, days: number) => {
    const same = parts.find((p) => p.label === label);
    if (same) same.days += days;
    else parts.push({ label, days, kind: "part" });
  };

  if (now) add("Left today", leftToday);
  else {
    add("For the year", y.entitlement);
    add("Carried over", y.carriedIn);
    if (y.adjustment) add("Other changes", y.adjustment);
    if (y.taken) add("Already taken", -y.taken);
  }
  for (const c of creditsToAdd(credits, y.year, y.asOf)) add(c.label ?? "Extra days off", c.days);
  if (now) for (const s of booked) { if (s.date >= today && s.date <= y.end) add(`${s.label ?? "Trip"}, booked`, -s.days); }
  else add("Booked trips", -y.booked);
  if (y.lapsing > 0 && y.lapsesOn && (!now || y.lapsesOn >= today)) add(`Not used by ${longDate(y.lapsesOn)}`, -y.lapsing);

  const total: BalanceLine = { label: "Left to use", days: y.left, kind: "total" };
  if (!next) return [...parts, total];
  return [
    ...parts,
    total,
    { label: `Carries into ${leaveYearName(next.year, startMonth)}`, days: next.carriedIn, kind: "after" },
    { label: `Expires on ${longDate(y.end)}`, days: Math.max(0, y.left - next.carriedIn), kind: "after" },
  ];
}
