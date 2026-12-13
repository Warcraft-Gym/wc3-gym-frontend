import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { withExtras } from './countries.mjs';
import { seasonAction } from './events.mjs';
import { COUNTRY_ZONE, battleTagError, canWithdrawSignup, isTagError, signupState, signupTitles, startZone } from './signup.mjs';

test('a player withdraws only before the season starts and while no team holds them', () => {
  const season = { phase: 'open', signed_up: true, team: null };
  assert.equal(canWithdrawSignup(season), true);
  assert.equal(canWithdrawSignup({ ...season, signups_open: false }), true);
  assert.equal(canWithdrawSignup({ ...season, team: { id: 3, name: 'Team A' } }), false);
  assert.equal(canWithdrawSignup({ ...season, phase: 'commenced' }), false);
  assert.equal(canWithdrawSignup({ ...season, signed_up: false }), false);
  assert.equal(canWithdrawSignup(null), false);
});

const base = createRequire(import.meta.url)('country-code-info/data/countries.json');

test('the browser zone wins over the country and shows no warning', () => {
  assert.deepEqual(startZone('Europe/Paris', 'US'), { zone: 'Europe/Paris', fallback: null });
});

test('with no browser zone the country gives its main zone and a warning', () => {
  assert.deepEqual(startZone(undefined, 'DE'), { zone: 'Europe/Berlin', fallback: 'country' });
  assert.deepEqual(startZone('', 'gb-sct'), { zone: 'Europe/London', fallback: 'country' });
});

test('a multi-zone country takes its most populous zone', () => {
  assert.equal(startZone(undefined, 'US').zone, 'America/New_York');
  assert.equal(startZone(undefined, 'AU').zone, 'Australia/Sydney');
  assert.equal(startZone(undefined, 'CA').zone, 'America/Toronto');
  assert.equal(startZone(undefined, 'BR').zone, 'America/Sao_Paulo');
  assert.equal(startZone(undefined, 'RU').zone, 'Europe/Moscow');
});

test('with neither a browser zone nor a known country the zone is UTC, with a warning', () => {
  assert.deepEqual(startZone(undefined, ''), { zone: 'UTC', fallback: 'utc' });
  assert.deepEqual(startZone(null, 'ZZ'), { zone: 'UTC', fallback: 'utc' });
});

test('every country the flag picker offers has a zone the browser accepts', () => {
  const codes = withExtras(base).map((c) => c.a2);
  assert.deepEqual(codes.filter((code) => !COUNTRY_ZONE[code]), []);
  for (const code of codes) assert.doesNotThrow(() => new Intl.DateTimeFormat('en', { timeZone: COUNTRY_ZONE[code] }), code);
});

test('the season phase and its signups_open switch pick the state', () => {
  assert.equal(signupState({ phase: 'open' }, false, true), 'signup'); // signups_open absent reads as true
  assert.equal(signupState({ phase: 'open', signups_open: true }, false, true), 'signup');
  assert.equal(signupState({ phase: 'open', signups_open: false }, false, true), 'request');
  assert.equal(signupState({ phase: 'commenced', signups_open: true }, false, true), 'request');
  assert.equal(signupState({ phase: 'overdue' }, false, true), 'request');
  assert.equal(signupState({ phase: 'complete', signups_open: true }, false, true), 'over');
});

test('a member with no users row can save a profile when no season takes a signup', () => {
  assert.equal(signupState({ phase: 'complete' }, false, false), 'profile');
  assert.equal(signupState(null, false, false), 'profile');
  assert.equal(signupState(null, false, true), 'profile');
});

test('a signed-up player sees the entry until the season is over', () => {
  assert.equal(signupState({ phase: 'open' }, true, true), 'joined');
  assert.equal(signupState({ phase: 'commenced' }, true, true), 'joined');
  assert.equal(signupState({ phase: 'complete' }, true, true), 'over');
});

test('/signup offers the same action as the home page for every season', () => {
  const seasons = [{ phase: 'open' }, { phase: 'open', signups_open: false }, { phase: 'open', signups_open: true },
    { phase: 'commenced', signups_open: false }, { phase: 'overdue' }, { phase: 'complete' }];
  for (const season of seasons) {
    const state = signupState(season, false, true);
    assert.equal(seasonAction(season), ['signup', 'request'].includes(state) ? state : null, JSON.stringify(season));
  }
});

test('only a state that still takes a signup names the season', () => {
  assert.equal(signupTitles('signup', 'GNL S18').card, 'Sign up for GNL S18');
  // a closed season's form saves the profile alone, so it offers no signup either
  assert.equal(signupTitles('request', 'GNL S18').card, 'Your Details');
  assert.equal(signupTitles('joined', 'GNL S18').card, 'Sign up for GNL S18');
  // the over state says the season is over right below the title, so the title must not offer a signup
  assert.equal(signupTitles('over', 'GNL S18').card, 'Your Details');
  assert.equal(signupTitles('profile', 'GNL S18').card, 'Your Details');
  assert.equal(signupTitles('signup', '').card, 'Your Details');
});

test('the heading follows the state: a profile-only form is not a signup', () => {
  assert.equal(signupTitles('profile', '').heading, 'Your Profile');
  assert.equal(signupTitles('request', 'GNL S18').heading, 'Your Profile');
  for (const state of ['signup', 'joined', 'over']) {
    assert.equal(signupTitles(state, 'GNL S18').heading, 'Your Signup', state);
  }
});

test('a battle tag passes with 3 to 8 digits after the name, and the space around it is cut', () => {
  for (const tag of ['Mirren#4410', ' Mirren#4410 ', 'Grubby#123', 'Player1#12345678', 'Müller#4410', 'นักรบ#4410', 'Mir-ren#4410']) {
    assert.equal(battleTagError(tag), null, tag);
  }
});

test('every other shape prints the one sentence that shows the form', () => {
  for (const tag of ['Mirren', 'Mirren#44', 'Mirren#123456789', '#4410', 'Mirren#abc', 'Mir ren#4410', 'Mirren#4410#1', '', null]) {
    assert.equal(battleTagError(tag), 'A battle tag looks like Name#1234.', String(tag));
  }
});

test('only a refusal that names the battle tag belongs under the field', () => {
  assert.equal(isTagError("'Mirren' is not a battle tag. A battle tag looks like Name#1234."), true);
  assert.equal(isTagError('The night is closed.'), false);
  assert.equal(isTagError(null), false);
});
