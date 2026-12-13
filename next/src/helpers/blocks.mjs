// A player's soft blocks: the weekday bits the backend stores, the play times the
// page asks for in their place, and the free time two players of a series share.
import { dayDate, dayIso } from './date-input.mjs';
import { roundLabel } from './rounds.mjs';
import { viewerZone } from './timezone.mjs';

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const DAY = 24 * 60;

// ISO weekday bits: Monday = 1, Tuesday = 2, ... Sunday = 64
export const daysOf = (bits) => [1, 2, 3, 4, 5, 6, 7].filter(day => (bits ?? 0) & (1 << (day - 1)));
export const bitsOf = (days = []) => days.reduce((bits, day) => bits | (1 << (day - 1)), 0);

// "Mon–Fri", "Mon, Wed", "Every day"; a run of three days or more reads as a range
export const dayLabel = (bits) => {
  const days = daysOf(bits);
  if (days.length === 7) return 'Every day';
  const runs = [];
  for (const day of days) {
    const last = runs.at(-1);
    if (last && day === last[1] + 1) last[1] = day;
    else runs.push([day, day]);
  }
  return runs
    .map(([from, to]) => (to - from >= 2
      ? `${DAY_NAMES[from - 1]}–${DAY_NAMES[to - 1]}`
      : DAY_NAMES.slice(from - 1, to).join(', ')))
    .join(', ');
};

// The backend refuses a block while the profile has no zone, so the first save writes one
export const zoneBody = (profileZone, browserZone = viewerZone()) => (profileZone ? null : { timezone: browserZone });

// A backend row as the editor's fields, and back. The editor adds its own `key`.
const isoDay = (date) => dayIso(date) || null;

export const busyFields = (row) => ({ id: row?.id ?? null, label: row?.label ?? '', first: dayDate(row?.first_day), last: dayDate(row?.last_day) });
export const asBusy = (row) => ({ label: row.label || null, first_day: isoDay(row.first), last_day: isoDay(row.last) });

// A row remembers what the backend holds, so an untouched row shows no Save
export const mark = (row, shape) => Object.assign(row, { saved: JSON.stringify(shape(row)) });
export const dirty = (row, shape) => !row.id || JSON.stringify(shape(row)) !== row.saved;

// "09:00:00" or "09:00" as minutes past local midnight
const minutes = (value) => {
  const [hour, minute] = String(value ?? '').split(':').map(Number);
  return (hour || 0) * 60 + (minute || 0);
};

const clock = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

// A run of whole days reads like a round window: "13 to 19 Sep", "28 Sep to 4 Oct", "13 Sep"
export const busyLine = (row) => roundLabel({ start_date: row?.first_day, end_date: row?.last_day });

// "Mon–Fri 19:00–23:00", "Sat 20:00–02:00 (next day)", "Sun all day". An end at or before the start
// runs into the next day, so an end at midnight reads 24:00 and equal times are 24 hours.
export const playLine = (row) => {
  const from = minutes(row?.start);
  const to = minutes(row?.end);
  const hours = from === 0 && to === 0 ? 'all day' : `${clock(from)}–${to === 0 ? '24:00' : clock(to)}${to && to <= from ? ' (next day)' : ''}`;
  return `${dayLabel(bitsOf(row?.days))} ${hours}`;
};

// Merge overlapping spans and answer what is left of the day
const freeOf = (spans) => {
  const busy = [...spans].sort((a, b) => a[0] - b[0]);
  const free = [];
  let open = 0;
  for (const [from, to] of busy) {
    if (from > open) free.push([open, from]);
    open = Math.max(open, to);
  }
  if (open < DAY) free.push([open, DAY]);
  return free;
};

const line = (free) => {
  if (!free.length) return 'Nothing open';
  if (free.length === 1 && free[0][0] === 0 && free[0][1] === DAY) return 'All day';
  return free.map(([from, to]) => `${clock(from)}–${to === DAY ? '24:00' : clock(to)}`).join(', ');
};

// What the repeating blocks leave open on each weekday, as the week preview's output
export const weekFree = (blocks = []) => DAY_NAMES.map((name, index) => {
  const day = index + 1;
  const before = day === 1 ? 7 : day - 1;
  const spans = [];
  for (const block of blocks) {
    const from = minutes(block.start_local);
    const to = minutes(block.end_local);
    const runsOver = to <= from;
    if (daysOf(block.weekdays).includes(day)) spans.push([from, runsOver ? DAY : to]);
    if (runsOver && daysOf(block.weekdays).includes(before)) spans.push([0, to]);
  }
  const free = freeOf(spans);
  return { day, name, free, line: line(free) };
});

// Rows of `[from, to]` minute spans keyed by span, each holding the days that share it
const grouped = (week, make) => {
  const rows = new Map();
  week.forEach((spans, index) => {
    for (const [from, to] of spans) {
      const key = `${from}-${to}`;
      if (!rows.has(key)) rows.set(key, make(from, to));
      rows.get(key).days.push(index + 1);
    }
  });
  return [...rows.values()];
};

// The stored blocks as the play times they leave open, one row per span the days share. A span to
// midnight joins the next day's span from midnight, Sunday into Monday, so 20:00–02:00 stays one row.
// No blocks is no play time entered, which reads as open.
export const playRows = (blocks = []) => {
  if (!blocks.length) return [];
  const week = weekFree(blocks).map((day) => day.free.map((span) => [...span]));
  week.forEach((spans, index) => {
    const last = spans.at(-1);
    const next = week[(index + 1) % 7];
    if (!last || last[1] !== DAY || last[0] === 0 || next[0]?.[0] !== 0 || next[0][1] === DAY) return;
    last[1] = DAY + next[0][1];
    next.shift();
  });
  return grouped(week, (from, to) => ({ days: [], start: clock(from), end: clock(to % DAY) }));
};

// Play times as the blocks the backend stores: what each day leaves outside them. A whole blocked
// day is two blocks, because a block cannot end where it starts. No play time stores no block.
export const blocksOf = (rows = []) => {
  if (!rows.length) return [];
  const open = DAY_NAMES.map(() => []);
  for (const row of rows) {
    const from = minutes(row.start);
    const to = minutes(row.end) <= from ? minutes(row.end) + DAY : minutes(row.end);
    for (const day of row.days) {
      open[day - 1].push([from, Math.min(to, DAY)]);
      if (to > DAY) open[day % 7].push([0, to - DAY]);
    }
  }
  const blocked = open.map((spans) => freeOf(spans).flatMap(([from, to]) => (from === 0 && to === DAY ? [[0, DAY / 2], [DAY / 2, DAY]] : [[from, to]])));
  return grouped(blocked, (from, to) => ({ days: [], start: clock(from), end: clock(to % DAY) })).map((row) => ({
    label: null,
    weekdays: bitsOf(row.days),
    start_local: row.start,
    end_local: row.end,
  }));
};

// "14 h in common this round"; under an hour counts in minutes
export const commonHours = (hours) => {
  if (!hours) return 'No hours in common in this round';
  if (hours < 1) return `${Math.round(hours * 60)} min in common this round`;
  return `${Number(hours.toFixed(1))} h in common this round`;
};
