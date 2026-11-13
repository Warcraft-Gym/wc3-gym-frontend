import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asBusy, bitsOf, blocksOf, busyFields, busyLine, commonHours, dayLabel, daysOf, dirty, mark, playLine, playRows, weekFree, zoneBody } from './blocks.mjs';

test('weekday bits read as ISO days, Monday first', () => {
  assert.deepEqual(daysOf(1), [1]);
  assert.deepEqual(daysOf(64), [7]);
  assert.deepEqual(daysOf(31), [1, 2, 3, 4, 5]);
  assert.deepEqual(daysOf(0), []);
  assert.equal(bitsOf([1, 2, 3, 4, 5]), 31);
  assert.equal(bitsOf([7]), 64);
  assert.equal(bitsOf(daysOf(96)), 96);
});

test('a run of three days or more reads as a range', () => {
  assert.equal(dayLabel(31), 'Mon–Fri');
  assert.equal(dayLabel(96), 'Sat, Sun');
  assert.equal(dayLabel(5), 'Mon, Wed');
  assert.equal(dayLabel(127), 'Every day');
  assert.equal(dayLabel(1), 'Mon');
});

test('a play time past midnight says so, and midnight reads 24:00', () => {
  assert.equal(playLine({ days: [1, 2, 3, 4, 5], start: '19:00', end: '23:00' }), 'Mon–Fri 19:00–23:00');
  assert.equal(playLine({ days: [6, 7], start: '22:00', end: '02:00' }), 'Sat, Sun 22:00–02:00 (next day)');
  assert.equal(playLine({ days: [5], start: '20:00', end: '00:00' }), 'Fri 20:00–24:00');
  assert.equal(playLine({ days: [7], start: '00:00', end: '00:00' }), 'Sun all day');
});

const weekOf = (blocks) => weekFree(blocks).map((day) => day.line);

test('stored blocks read back as the play times they leave open', () => {
  const blocks = [
    { weekdays: 31, start_local: '09:00:00', end_local: '17:00:00' },   // Mon–Fri work
    { weekdays: 127, start_local: '23:00:00', end_local: '07:00:00' },  // asleep, past midnight
  ];
  assert.deepEqual(playRows(blocks), [
    { days: [1, 2, 3, 4, 5], start: '07:00', end: '09:00' },
    { days: [1, 2, 3, 4, 5], start: '17:00', end: '23:00' },
    { days: [6, 7], start: '07:00', end: '23:00' },
  ]);
  assert.deepEqual(weekOf(blocksOf(playRows(blocks))), weekOf(blocks));
});

test('a play time past midnight comes back as one row, Sunday into Monday too', () => {
  const rows = [
    { days: [5], start: '20:00', end: '02:00' },
    { days: [7], start: '21:00', end: '01:00' },
  ];
  const blocks = blocksOf(rows);
  assert.equal(weekFree(blocks)[5].line, '00:00–02:00');  // Friday's evening runs into Saturday
  assert.equal(weekFree(blocks)[0].line, '00:00–01:00');  // Sunday's into Monday
  assert.deepEqual(playRows(blocks), rows);
});

test('a whole day open or blocked, and no play time at all', () => {
  const allDay = [{ days: [6], start: '00:00', end: '00:00' }];
  assert.deepEqual(weekOf(blocksOf(allDay)), ['Nothing open', 'Nothing open', 'Nothing open', 'Nothing open', 'Nothing open', 'All day', 'Nothing open']);
  assert.deepEqual(playRows(blocksOf(allDay)), allDay);
  // a block cannot end where it starts, so a blocked day is two halves
  assert.ok(blocksOf(allDay).every((block) => block.start_local !== block.end_local));
  assert.deepEqual(blocksOf([]), []);
  assert.deepEqual(playRows([]), []);
});

test('busy days read as their window', () => {
  assert.equal(busyLine({ first_day: '2026-09-13', last_day: '2026-09-19' }), '13 to 19 Sep');
  assert.equal(busyLine({ first_day: '2026-09-13', last_day: '2026-09-13' }), '13 Sep');
});

test('the week preview is what the blocks leave open, spill included', () => {
  const blocks = [
    { weekdays: 31, start_local: '09:00:00', end_local: '17:00:00' },   // Mon–Fri work
    { weekdays: 127, start_local: '23:00:00', end_local: '07:00:00' },  // asleep, past midnight
  ];
  const week = weekFree(blocks);
  assert.equal(week.length, 7);
  assert.equal(week[0].name, 'Mon');
  assert.equal(week[0].line, '07:00–09:00, 17:00–23:00');  // Sunday's sleep spills into Monday
  assert.equal(week[5].line, '07:00–23:00');               // Saturday has no work block
});

test('a fully blocked day and a free day each get their own line', () => {
  const allDay = [
    { weekdays: 1, start_local: '00:00:00', end_local: '12:00:00' },
    { weekdays: 1, start_local: '12:00:00', end_local: '00:00:00' },
  ];
  assert.equal(weekFree(allDay)[0].line, 'Nothing open');
  assert.equal(weekFree([])[3].line, 'All day');
});

test('a row saved round-trip stops asking to be saved', () => {
  const fresh = mark(busyFields(null), asBusy);
  assert.equal(dirty(fresh, asBusy), true);  // no id yet, so the backend holds nothing

  const away = mark(busyFields({ id: 3, label: null, first_day: '2026-09-13', last_day: '2026-09-19' }), asBusy);
  assert.equal(dirty(away, asBusy), false);
  assert.deepEqual(asBusy(away), { label: null, first_day: '2026-09-13', last_day: '2026-09-19' });
  away.label = 'Trip';
  assert.equal(dirty(away, asBusy), true);
});

test('hours in common are worded, and zero says so', () => {
  assert.equal(commonHours(14), '14 h in common this round');
  assert.equal(commonHours(13.5), '13.5 h in common this round');
  assert.equal(commonHours(0.5), '30 min in common this round');
  assert.equal(commonHours(0), 'No hours in common in this round');
});

test('a profile with no zone saves the browser zone first', () => {
  assert.deepEqual(zoneBody(null, 'Europe/Berlin'), { timezone: 'Europe/Berlin' });
  assert.deepEqual(zoneBody('', 'Europe/Berlin'), { timezone: 'Europe/Berlin' });
  assert.equal(zoneBody('Europe/Paris', 'Europe/Berlin'), null);  // the profile zone stands, browser or not
});
