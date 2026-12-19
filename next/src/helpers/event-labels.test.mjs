import test from 'node:test';
import assert from 'node:assert/strict';
import process from 'node:process';

import {
  dateRange, ENTRANT_KINDS, eventLabel, eventSummary, leaguePayload, ROUND_END_ZONES, SEED_SOURCES, seriesPerEntrant, seriesPerFixture,
  STATE_COLOR, STATE_LABEL, stateOf, titleOf, modeLabel, MAP_RULES, mapRuleTitle } from './event-labels.mjs';

process.env.TZ = 'Australia/Sydney';  // UTC+10, so a wall time and its stored instant differ

test('an event shows its start time, its two dates, one date, or nothing', () => {
  assert.equal(dateRange({ starts_at: '2026-10-01T09:00:00' }), '1 Oct 2026, 19:00');
  assert.equal(dateRange({ start_date: '2026-10-01', end_date: '2026-11-30' }), '1 Oct 2026 – 30 Nov 2026');
  assert.equal(dateRange({ start_date: '2026-10-01' }), '1 Oct 2026');
  assert.equal(dateRange({ start_date: '2026-10-01', end_date: '2026-10-01' }), '1 Oct 2026');
  assert.equal(dateRange({}), '');
});

test('the state reads off phase, and a word falls back to the stored value', () => {
  assert.equal(stateOf({ phase: 'running' }), 'running');
  assert.equal(stateOf({ state: 'checkin', phase: 'running' }), 'checkin');
  assert.equal(stateOf(null), null);
  assert.equal(titleOf(ENTRANT_KINDS, 'drafted_teams'), 'Drafted teams');
  assert.equal(titleOf(ENTRANT_KINDS, 'squads'), 'squads');
});

test('a blank field is sent as nothing, not as an empty string', () => {
  const body = leaguePayload({ name: '  Autumn league ', short_name: '', kind: 'custom', entrant_kind: 'solo', page_url: ' https://gnl.gg ' });
  assert.equal(body.name, 'Autumn league');
  assert.equal(body.short_name, null);
  assert.equal(body.page_url, 'https://gnl.gg');
  assert.equal('stream_url' in body, false);
});

test('an event name carries its league, and drops it when the name already opens with it', () => {
  const gnl = { name: 'GNL', short_name: 'GNL' };
  assert.equal(eventLabel({ name: 'Season 18', league_short_name: 'GNL' }), 'GNL \u00b7 Season 18');
  assert.equal(eventLabel({ name: 'GNL S18', league_short_name: 'GNL' }), 'GNL S18');
  assert.equal(eventLabel({ name: 'Season 18' }), 'Season 18');
  assert.equal(eventLabel({ season_name: 'Season 18', league_short_name: 'GNL' }), 'GNL \u00b7 Season 18');
  assert.equal(eventLabel({ name: 'Season 18' }, gnl), 'GNL \u00b7 Season 18');
  assert.equal(eventLabel({ name: 'Autumn cup' }, { name: 'Gym Cups' }), 'Gym Cups \u00b7 Autumn cup');
  assert.equal(eventLabel(null), '');
  assert.equal(eventLabel({ league_short_name: 'GNL' }), 'GNL');
});

test('a wide screen reads the long league name, and a phone or a missing one keeps the short', () => {
  const season = { name: 'Season 18', league_short_name: 'GNL', league_name: 'Gym Newbie League' };
  assert.equal(eventLabel(season, null, { long: true }), 'Gym Newbie League \u00b7 Season 18');
  assert.equal(eventLabel(season, null, { long: false }), 'GNL \u00b7 Season 18');
  assert.equal(eventLabel({ ...season, league_name: null }, null, { long: true }), 'GNL \u00b7 Season 18');
  assert.equal(eventLabel({ ...season, name: 'GNL S18' }, null, { long: true }), 'GNL S18');
  assert.equal(eventLabel({ name: 'Season 18' }, { name: 'Gym Newbie League', short_name: 'GNL' }, { long: true }), 'Gym Newbie League \u00b7 Season 18');
  assert.equal(eventLabel(season), 'GNL \u00b7 Season 18');  // node has no matchMedia, so a test reads narrow
});

test('a sign-up list in no league reads its own name at either width', () => {
  // the event read of a list with no league answers both league names as null
  const list = { name: 'Coaching night', league_id: null, league_short_name: null, league_name: null };
  assert.equal(eventLabel(list, null, { long: true }), 'Coaching night');
  assert.equal(eventLabel(list, null, { long: false }), 'Coaching night');
  // a page passes the league it found for the event, which is none
  assert.equal(eventLabel(list, undefined, { long: true }), 'Coaching night');
});

test('a GNL season phase is named and coloured', () => {
  assert.equal(STATE_LABEL.complete, 'Complete');
  assert.equal(STATE_LABEL.finished, 'Finished');
  assert.equal(STATE_COLOR.commenced, 'primary');
  assert.equal(STATE_COLOR.overdue, 'warning');
});

test('the two series settings each read only where they apply', () => {
  assert.equal(seriesPerEntrant({ format: 'round_robin', series_per_entrant_per_round: 2 }), 2);
  assert.equal(seriesPerEntrant({ format: 'round_robin' }), 1);
  assert.equal(seriesPerEntrant({ format: 'single_elimination', series_per_entrant_per_round: 2 }), null);
  assert.equal(seriesPerEntrant(null), null);
  assert.equal(seriesPerFixture({ entrant_kind: 'team', series_per_round: 2 }), 2);
  assert.equal(seriesPerFixture({ entrant_kind: 'team' }), 1);
  assert.equal(seriesPerFixture({ entrant_kind: 'solo', series_per_round: 2 }), null);
  assert.equal(seriesPerFixture(null), null);
});

test('the round end zones open on the clear item and offer UTC', () => {
  assert.equal(ROUND_END_ZONES[0].value, '');
  // a season with no zone ends its rounds at 00:00 UTC, as the server does
  assert.equal(ROUND_END_ZONES[0].title, 'No zone (rounds end at 00:00 UTC)');
  assert.ok(ROUND_END_ZONES.some((item) => item.value === 'UTC'));
  assert.equal(ROUND_END_ZONES.filter((item) => item.value === 'UTC').length, 1);
});

test('no seed source offers a qualifier, and the previous stage stays', () => {
  const values = SEED_SOURCES.map((row) => row.value);
  assert.ok(!values.includes('qualifier'));
  assert.ok(values.includes('previous_stage'));
});

test('a shared link reads the format, the start in UTC, the state and the entrant count', () => {
  const cup = {
    stages: [{ format: 'single_elimination' }],
    starts_at: '2026-10-17T08:00:00Z',
    phase: 'signups_open',
    entrant_count: 12,
  };
  assert.equal(eventSummary(cup), 'Single elimination \u00b7 Sat 17 Oct 2026, 08:00 UTC \u00b7 Signups open \u00b7 12 entrants');
  assert.equal(eventSummary({ ...cup, starts_at: '2026-10-17T08:00:00+00:00' }), eventSummary(cup));
  const stages = [{ format: 'round_robin' }, { format: 'single_elimination' }, { format: 'single_elimination' }];
  assert.equal(eventSummary({ stages }), 'Round robin then Single elimination');
});

test('a shared link leaves out each part the event lacks', () => {
  assert.equal(eventSummary({ start_date: '2026-10-01', phase: 'running', entrant_count: 1, stages: [] }), 'Thu 1 Oct 2026 \u00b7 Running \u00b7 1 entrant');
  assert.equal(eventSummary({ phase: 'finished', entrant_count: 0 }), 'Finished \u00b7 0 entrants');
  assert.equal(eventSummary({ phase: 'running', entrant_count: null }), 'Running');
  assert.equal(eventSummary({}), '');
  assert.equal(eventSummary(null), '');
});

test('the mode label names the cup: its side size, a free for all and a custom game', () => {
  assert.equal(modeLabel({ kind: 'cup' }), '1v1 cup');
  assert.equal(modeLabel({ kind: 'cup', team_size: 2 }), '2v2 cup');
  assert.equal(modeLabel({ kind: 'cup', ffa: true }), 'FFA, solo');
  assert.equal(modeLabel({ kind: 'cup', ffa: true, team_size: 3 }), 'FFA, teams of 3');
  assert.equal(modeLabel({ kind: 'cup', custom_game: true, team_size: 4 }), 'Custom game, 4v4');
  assert.equal(modeLabel({ kind: 'cup', custom_game: true, ffa: true }), 'Custom game, FFA, solo');
  assert.equal(modeLabel({ kind: 'signup' }), 'Sign-up list');
  assert.equal(modeLabel({ kind: 'gnl' }), null);
});

test('a list row carries no ffa flag, so a free for all stage tells it', () => {
  assert.equal(modeLabel({ kind: 'cup', stages: [{ format: 'ffa' }] }), 'FFA, solo');
  assert.equal(modeLabel({ kind: 'cup', team_size: 2, stages: [{ format: 'ffa' }] }), 'FFA, teams of 2');
  assert.equal(modeLabel({ kind: 'cup', stages: [{ format: 'swiss' }, { format: 'single_elimination' }] }), '1v1 cup');
  // a read that names the flag is believed over the stages
  assert.equal(modeLabel({ kind: 'cup', ffa: false, stages: [{ format: 'ffa' }] }), '1v1 cup');
});

test('a shown map rule reads all five rules, and the season rule select still offers the four', () => {
  assert.deepEqual(['veto', 'loser', 'host', 'fixed', 'decider'].map(mapRuleTitle), ['Veto', 'Loser picks', 'Host picks', 'Fixed map', 'The map the veto leaves']);
  assert.deepEqual(MAP_RULES.map((rule) => rule.value), ['veto', 'loser', 'host', 'fixed']);
  assert.equal(mapRuleTitle(null), '—');
});
