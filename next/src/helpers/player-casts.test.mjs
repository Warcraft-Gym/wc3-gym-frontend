import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DateTime } from 'luxon';
import { CASTS_PAGE, NO_CASTS, addCasts, castWhen, castsCount } from './player-casts.mjs';

const at = (value) => DateTime.fromISO(value, { zone: 'utc' }).toLocal();
const page = (from, count) => Array.from({ length: count }, (_, i) => ({ id: from + i }));

test('a cast row reads its day and time, past or not, and the year only when it is not this year', () => {
  const now = DateTime.fromISO('2026-12-18T20:00Z').toLocal();
  assert.equal(castWhen({ date_time: '2026-12-12T19:00:00Z' }, now), at('2026-12-12T19:00:00Z').toFormat('ccc d LLL, HH:mm'));
  assert.equal(castWhen({ date_time: '2026-12-20T19:00:00Z' }, now), at('2026-12-20T19:00:00Z').toFormat('ccc d LLL, HH:mm'));
  assert.equal(castWhen({ date_time: '2025-06-12T19:00:00Z' }, now), at('2025-06-12T19:00:00Z').toFormat('ccc d LLL yyyy, HH:mm'));
  // a played series reads its day alone
  assert.equal(castWhen({ date_time: '2026-12-12T19:00:00Z', player1_score: 2, player2_score: 0 }, now), at('2026-12-12T19:00:00Z').toFormat('ccc d LLL'));
  assert.equal(castWhen({ date_time: '2025-06-12T19:00:00Z', player1_score: 2, player2_score: 1 }, now), at('2025-06-12T19:00:00Z').toFormat('ccc d LLL yyyy'));
});

test('a cast row with no time reads as a played series with none written down, or one still to book', () => {
  assert.equal(castWhen({ date_time: null, player1_score: 2, player2_score: 1 }), 'Not recorded');
  assert.equal(castWhen({ date_time: null }), 'No time booked');
});

test('the total of the read decides whether more casts wait', () => {
  const first = addCasts(NO_CASTS, page(1, CASTS_PAGE), 45);
  assert.equal(first.rows.length, CASTS_PAGE);
  assert.equal(first.offset, CASTS_PAGE);
  assert.equal(first.more, true);
  const second = addCasts(first, page(21, CASTS_PAGE), 45);
  assert.equal(second.more, true);
  const last = addCasts(second, page(41, 5), 45);
  assert.deepEqual([last.rows.length, last.offset, last.more], [45, 45, false]);
  assert.equal(addCasts(NO_CASTS, page(1, 3), 3).more, false);
});

test('a read without a total offers more while the last page came back full', () => {
  assert.equal(addCasts(NO_CASTS, page(1, CASTS_PAGE), null).more, true);
  assert.equal(addCasts(NO_CASTS, page(1, CASTS_PAGE), undefined).total, null);
  assert.equal(addCasts(NO_CASTS, page(1, 7), null).more, false);
  assert.equal(addCasts(addCasts(NO_CASTS, page(1, CASTS_PAGE), null), [], null).more, false);
});

test('a series already on the card is not drawn twice, and the offset still moves past it', () => {
  const first = addCasts(NO_CASTS, page(1, CASTS_PAGE), 30);
  const next = addCasts(first, page(20, 10), 30);
  assert.deepEqual(next.rows.map((row) => row.id), page(1, 29).map((row) => row.id));
  assert.equal(next.offset, 30);
  assert.equal(next.more, false);
});

test('the head counts the series the member cast, or the loaded ones with a plus while more wait', () => {
  assert.equal(castsCount(addCasts(NO_CASTS, page(1, CASTS_PAGE), 12)), '12 series');
  assert.equal(castsCount(addCasts(NO_CASTS, page(1, 1), 1)), '1 series');
  assert.equal(castsCount(addCasts(NO_CASTS, page(1, CASTS_PAGE), null)), '20+ series');
  assert.equal(castsCount(addCasts(NO_CASTS, page(1, 7), null)), '7 series');
});
