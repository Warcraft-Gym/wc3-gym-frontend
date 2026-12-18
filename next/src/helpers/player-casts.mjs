import { DateTime } from 'luxon';
import { local, timeMissing } from './schedule.mjs';
import { isUnscored } from './season-phase.mjs';

// One read of a member's casts holds this many series; the backend takes 1 to 50
export const CASTS_PAGE = 20;

/** @typedef {{ rows: any[], offset: number, total: number | null, more: boolean }} Casts */

// The card before its first read: no rows, no total, nothing more to ask for
/** @type {Casts} */
export const NO_CASTS = { rows: [], offset: 0, total: null, more: false };

/** When a cast row reads, in the Home rows' forms: a series still to play gives its local day and time, a
 *  played one its day alone, each with the year when it is not this year.
 *  @param {any} row @param {*} [now] */
export const castWhen = (row, now = DateTime.now()) => {
  if (!row?.date_time) return timeMissing(row, 'No time booked');
  const at = local(row.date_time);
  const day = at.year === now.year ? 'ccc d LLL' : 'ccc d LLL yyyy';
  return at.toFormat(isUnscored(row) ? `${day}, HH:mm` : day);
};

/** The card after one more page: the offset moves by what the read answered, a series already shown is
 *  not drawn twice, and more waits while the total says so, or while a read without a total comes back full.
 *  @param {Casts} shown @param {any[] | null | undefined} page @param {number | null | undefined} total @returns {Casts} */
export const addCasts = (shown, page, total) => {
  const items = page ?? [];
  const seen = new Set(shown.rows.map((row) => row.id));
  const offset = shown.offset + items.length;
  const known = total ?? null;
  return {
    rows: [...shown.rows, ...items.filter((row) => !seen.has(row.id))],
    offset,
    total: known,
    more: items.length > 0 && (known === null ? items.length >= CASTS_PAGE : offset < known),
  };
};

/** The count in the card head, as the upcoming page counts a day: "12 series", or "20+ series" while no total is known.
 *  @param {Casts} shown */
export const castsCount = (shown) =>
  shown.total === null ? `${shown.rows.length}${shown.more ? '+' : ''} series` : `${shown.total} series`;
