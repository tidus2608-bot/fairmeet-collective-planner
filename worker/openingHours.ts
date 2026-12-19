// A small reader for the common forms of OpenStreetMap's opening_hours tag,
// such as "Mo-Fr 08:00-22:00; Sa,Su 09:00-23:00", "24/7" or "10:00-02:00".
// Anything it doesn't understand (public holidays, months, sunrise, comments)
// gives null, meaning "unknown", so a venue is never dropped on a guess.

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

type Interval = [number, number]; // minutes from the start of the day; end may pass 1440

function parseDays(spec: string): number[] | null {
  const out = new Set<number>();
  for (const part of spec.split(',')) {
    const range = part.trim().match(/^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/);
    if (!range) return null;
    const a = DAYS.indexOf(range[1]);
    const b = range[2] ? DAYS.indexOf(range[2]) : a;
    for (let d = a; ; d = (d + 1) % 7) {
      out.add(d);
      if (d === b) break;
    }
  }
  return [...out];
}

function parseTimes(spec: string): Interval[] | null {
  const out: Interval[] = [];
  for (const part of spec.split(',')) {
    const t = part.trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
    if (!t) return null;
    const start = Number(t[1]) * 60 + Number(t[2]);
    let end = Number(t[3]) * 60 + Number(t[4]);
    if (start > 1440 || end > 1440 + 720) return null;
    if (end <= start) end += 1440; // runs past midnight
    out.push([start, end]);
  }
  return out;
}

/** Weekly schedule (index 0 = Monday), or null when the tag can't be read. */
export function parseOpeningHours(tag: string): Interval[][] | null {
  const value = tag.trim();
  if (!value) return null;
  if (value === '24/7') return DAYS.map(() => [[0, 1440]]);
  const week: Interval[][] = DAYS.map(() => []);
  for (const raw of value.split(';')) {
    const rule = raw.trim();
    if (!rule) continue;
    // "Mo-Fr 08:00-17:00", "Su off", "Sa,Su closed", or "08:00-17:00" for every day
    const m = rule.match(/^(?:([A-Za-z,\- ]+?)\s+)?(off|closed|[\d:,\- ]+)$/);
    if (!m) return null;
    const days = m[1] ? parseDays(m[1].replace(/\s+/g, '')) : DAYS.map((_, i) => i);
    if (!days) return null;
    const closed = m[2] === 'off' || m[2] === 'closed';
    const times = closed ? [] : parseTimes(m[2].replace(/\s+/g, ''));
    if (!times) return null;
    // A later rule replaces earlier ones for the days it names.
    for (const d of days) week[d] = times;
  }
  return week;
}

/** Local weekday (0 = Monday) and minutes since midnight in a time zone. */
export function localTime(now: Date, timeZone: string | undefined, lng: number): { day: number; minutes: number } {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(now);
      const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
      const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday'));
      if (day >= 0) return { day, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
    } catch {
      // unknown zone: fall back below
    }
  }
  // Rough fallback: one hour per 15 degrees of longitude.
  const shifted = new Date(now.getTime() + Math.round(lng / 15) * 3_600_000);
  return { day: (shifted.getUTCDay() + 6) % 7, minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes() };
}

/** true = open, false = closed, null = unknown. */
export function isOpenAt(tag: string | undefined, at: { day: number; minutes: number }): boolean | null {
  if (!tag) return null;
  const week = parseOpeningHours(tag);
  if (!week) return null;
  const today = week[at.day];
  const yesterday = week[(at.day + 6) % 7];
  if (today.some(([s, e]) => at.minutes >= s && at.minutes < e)) return true;
  if (yesterday.some(([, e]) => e > 1440 && at.minutes + 1440 < e)) return true;
  return false;
}
