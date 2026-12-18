import test from 'node:test';
import assert from 'node:assert/strict';
import { DateTime } from 'luxon';
import { vetoOf, actsForSeries, holdsResult, needsVeto, seriesContext, seriesEditBody, lobbyReportOf, reportOf, seriesMapLine, seriesSteps, shownGameMap, hidesResultByDefault } from './series-actions.mjs';
import { mapRuleTitle } from './event-labels.mjs';

const ME = 9;
const OPEN = { id: 12, player1_id: ME, player2_id: 4, player1_score: null, player2_score: null };
const NOW = DateTime.fromISO('2026-09-20T10:00:00Z');
const stateOf = (series, viewer = { id: ME }) =>
  Object.fromEntries(seriesSteps(series, viewer, NOW).steps.map((step) => [step.step, step.state]));

test('a team side is acted for by a player of that team, where the page knows the teams', () => {
  const row = { id: 5, entrant1_id: 10, entrant2_id: 11, team1: { id: 1 }, team2: { id: 2 }, player1_score: null, player2_score: null, rules: { map_rules: 'decider' } };
  assert.equal(vetoOf(row, { id: 7, teamIds: [2] }), true);
  assert.equal(vetoOf(row, { id: 7, teamIds: [3] }), false);
  // the waiting match over the draw is the caller's own team's, never another team's
  assert.equal(reportOf(row, { id: 7, teamIds: [2] }), 'report');
  assert.equal(reportOf(row, { id: 7, teamIds: [3] }), null);
});

test('a side of an open cup series vetoes from the draw, nobody else does', () => {
  const row = { id: 9, player1_id: 1, player2_id: 2, player1_score: null, player2_score: null, rules: { map_rules: 'decider,loser,loser' } };
  assert.equal(vetoOf(row, { id: 1 }), true);
  // a runner who plays neither side reports, but has no side to veto for
  assert.equal(vetoOf(row, { id: 7, runs: true }), false);
  // a series with a result, or a GNL series, vetoes nowhere on the draw
  assert.equal(vetoOf({ ...row, player1_score: 1, player2_score: 0 }, { id: 1 }), false);
  assert.equal(vetoOf({ ...row, rules: { map_rules: 'fixed,loser,loser' } }, { id: 1 }), false);
});

test('the steps run schedule, veto, report and name the next one', () => {
  assert.deepEqual(stateOf(OPEN), { schedule: 'next', veto: 'later', report: 'later' });
  assert.equal(seriesSteps(OPEN, { id: ME }, NOW).next, 'schedule');
});

test('a booked time offers the veto step next', () => {
  const booked = { ...OPEN, date_time: '2026-09-22T18:00:00Z' };
  assert.deepEqual(stateOf(booked), { schedule: 'done', veto: 'next', report: 'later' });
  assert.equal(seriesSteps(booked, { id: ME }, NOW).next, 'veto');
});

test('a time that has passed asks for the result, veto or no veto', () => {
  const played = { ...OPEN, date_time: '2026-09-19T18:00:00Z' };
  assert.equal(seriesSteps(played, { id: ME }, NOW).next, 'report');
  assert.deepEqual(stateOf(played), { schedule: 'done', veto: 'later', report: 'next' });
});

test('both picks finish the veto step', () => {
  const vetoed = { ...OPEN, date_time: '2026-09-22T18:00:00Z', player1_pick_map: 'Echo Isles', player2_pick_map: 'Terenas' };
  assert.deepEqual(stateOf(vetoed), { schedule: 'done', veto: 'done', report: 'next' });
  // a step it has taken offers its correction, so no button is named after a date or a state
  assert.deepEqual(seriesSteps(vetoed, { id: ME }, NOW).steps.map((step) => step.label), ['Change time', 'View veto', 'Report result']);
});

test('a step not taken keeps its own word', () => {
  assert.deepEqual(seriesSteps(OPEN, { id: ME }, NOW).steps.map((step) => step.label), ['Schedule', 'Veto maps', 'Report result']);
});

test('a reported series has no step left to take', () => {
  const scored = { ...OPEN, player1_score: 2, player2_score: 1 };
  assert.equal(seriesSteps(scored, { id: ME }, NOW).next, null);
  assert.equal(seriesSteps(scored, { id: ME }, NOW).steps.find((step) => step.step === 'report').label, 'Edit result');
  assert.deepEqual(stateOf(scored), { schedule: 'not needed', veto: 'not needed', report: 'done' });
  // a step it did take keeps its state, so the bar still names the time it was played at and offers to change it
  const booked = { ...scored, date_time: '2026-09-22T18:00:00Z' };
  assert.deepEqual(stateOf(booked), { schedule: 'done', veto: 'not needed', report: 'done' });
  assert.equal(seriesSteps(booked, { id: ME }, NOW).steps[0].label, 'Change time');
});

test('the veto step is needed whenever a game draws its map from the board', () => {
  assert.equal(needsVeto({}), true); // the default rules pick with the loser rule
  assert.equal(needsVeto({ rules: { map_rules: 'fixed,loser,loser' } }), true);
  assert.equal(needsVeto({ rules: { map_rules: 'veto,veto,veto' } }), true);
  assert.equal(needsVeto({ rules: { map_rules: 'fixed,host,host' } }), false);
  assert.deepEqual(stateOf({ ...OPEN, rules: { map_rules: 'fixed,host,host' } }), {
    schedule: 'next', veto: 'not needed', report: 'later',
  });
});

test('the two players, a captain of a side and an admin may act', () => {
  assert.equal(actsForSeries(OPEN, { id: ME }), true);
  assert.equal(actsForSeries(OPEN, { id: 4 }), true);
  assert.equal(actsForSeries(OPEN, { id: 77 }), false);
  // an admin who plays no side acts, on the same routes as the two players
  assert.equal(actsForSeries(OPEN, { id: 77, isAdmin: true }), true);
  assert.equal(actsForSeries(OPEN, {}), false);
  // a side that names no player is its team, so the API answers for the member of the roster
  assert.equal(actsForSeries({ id: 3, entrant1_id: 8 }, { id: 77 }), true);
  assert.equal(actsForSeries({ id: 3, entrant1_id: 8 }, {}), false);
  // both sides named: the captain of the team that fields one acts, a member of it does not
  const named = { id: 3, match: { id: 5 }, player1_id: 1, player2_id: 2, entrant1_id: 8, team1: { id: 21 } };
  assert.equal(actsForSeries(named, { id: 77 }), false);
  assert.equal(actsForSeries(named, { id: 77, seats: [{ team_id: 21, season_id: 19 }] }), true);
  assert.equal(actsForSeries(named, { id: 77, seats: [{ team_id: 22, season_id: 19 }] }), false);
  // a cup team is no league team: a captain seat that shares its id reaches nothing, its own players act
  const cup = { id: 3, entrant1_id: 8, entrant2_id: 9, team1: { id: 21 }, team2: { id: 22 } };
  assert.equal(actsForSeries(cup, { id: 77, seats: [{ team_id: 21, season_id: 19 }], teamIds: [] }), false);
  assert.equal(actsForSeries(cup, { id: 77, teamIds: [21] }), true);
});

test('a captain of a fixture team acts for the side his team fields, in that event alone', () => {
  const fixture = { ...OPEN, match: { id: 5, team1_id: 21, team2_id: 22, season_id: 19 } };
  assert.equal(actsForSeries(fixture, { id: 77, seats: [{ team_id: 21, season_id: 19 }] }), true);
  assert.equal(actsForSeries(fixture, { id: 77, seats: [{ team_id: 22, season_id: 19 }] }), true);
  // a seat of the same team in another event reaches nothing, and neither does a seat of a third team
  assert.equal(actsForSeries(fixture, { id: 77, seats: [{ team_id: 21, season_id: 18 }] }), false);
  assert.equal(actsForSeries(fixture, { id: 77, seats: [{ team_id: 23, season_id: 19 }] }), false);
  assert.equal(actsForSeries(fixture, { id: 77 }), false);
});

test('the context label skips a part the series names no value for', () => {
  const series = { ...OPEN, player2: { name: 'Scorch' }, match: { playday: 2, season: { league_short_name: 'GNL', name: 'Season 19' } } };
  assert.equal(seriesContext(series, { playerId: ME }), 'GNL - Season 19 - Round 2 - vs Scorch');
  assert.equal(seriesContext(series, { playerId: ME, stage: { name: 'Regular season' } }),
    'GNL - Season 19 - Regular season - Round 2 - vs Scorch');
  assert.equal(seriesContext(series), 'GNL - Season 19 - Round 2');
  // the series page titles the event, so its eyebrow leaves the event out
  assert.equal(seriesContext(series, { event: false, playerId: ME }), 'Round 2 - vs Scorch');
  // an event named after its own league says it once
  assert.equal(seriesContext({ match: { playday: 2, season: { league_short_name: 'GNL', name: 'GNL S18' } } }), 'GNL S18 - Round 2');
  assert.equal(seriesContext(series, { playerId: 77 }), 'GNL - Season 19 - Round 2');
  assert.equal(seriesContext({ ...OPEN, player2: { name: 'Scorch' } }, { playerId: ME, round: 4 }), 'Round 4 - vs Scorch');
  assert.equal(seriesContext(OPEN, { playerId: ME, round: 4 }), 'Round 4 - vs your opponent');
});

test('the map line names the next game, its map and the rule after it', () => {
  const games = [{ map: 'Echo Isles', winner: null }, { map: null, winner: null }, { map: null, winner: null }];
  assert.equal(seriesMapLine('fixed,loser,loser', games), 'Game 1 on Echo Isles, then the loser picks');
  const played = [{ map: 'Echo Isles', winner: 'A' }, { map: 'Twisted Meadows', winner: null }, { map: null, winner: null }];
  assert.equal(seriesMapLine('fixed,loser,loser', played), 'Game 2 on Twisted Meadows, then the loser picks');
});

test('the map line names the rule alone while the map is unknown, and nothing once the series is played', () => {
  assert.equal(seriesMapLine('veto,veto,veto', [{ map: null, winner: null }]), 'Game 1 map: the veto gives it');
  assert.equal(seriesMapLine('fixed,loser,loser', [{ map: 'Echo Isles', winner: 'A' }, { map: 'Last Refuge', winner: 'A' }]), null);
  assert.equal(seriesMapLine('fixed,loser', [{ map: 'Echo Isles', winner: 'A' }, { map: 'Last Refuge', winner: null }]), 'Game 2 on Last Refuge');
});

test('the series edit sends the fields the dialog holds and never the players or the fixture', () => {
  const row = { ...OPEN, match_id: 3, host_player_id: 4, player1: { id: ME }, date_time: '2026-09-22T18:00:00Z', is_fantasy_match: null };
  assert.deepEqual(seriesEditBody(row), {
    date_time: '2026-09-22T18:00:00Z',
    player1_score: null,
    player2_score: null,
    player1_off_race: null,
    player2_off_race: null,
    host_player_id: 4,
    is_fantasy_match: false,
  });
});

test('a 0-0 holds a result to clear, an unscored series none', () => {
  assert.equal(holdsResult(OPEN), false);
  assert.equal(holdsResult({ ...OPEN, player1_score: 0, player2_score: 0 }), true);
  assert.equal(holdsResult({ ...OPEN, player1_score: 2, player2_score: 1 }), true);
});

test('the draw offers a report to whoever acts for a side, and an edit once a result is in', () => {
  const open = { id: 1, player1_id: 7, player2_id: 8, result_kind: 'played' };
  assert.equal(reportOf(open, { id: 7 }), 'report');
  assert.equal(reportOf(open, { id: 9 }), null);
  assert.equal(reportOf(open, { id: 9, runs: true }), 'report');
  assert.equal(reportOf(open, { isAdmin: true }), 'report');
  assert.equal(reportOf({ ...open, player1_score: 2, player2_score: 1 }, { id: 8 }), 'edit');
  // a side still to come, a bye, a lobby and a walkover offer nothing
  assert.equal(reportOf({ ...open, player2_id: null }, { id: 7 }), null);
  assert.equal(reportOf({ ...open, sides: [{ side_no: 1 }] }, { id: 7 }), null);
  assert.equal(reportOf({ ...open, result_kind: 'walkover', player1_score: 2, player2_score: 0 }, { id: 7 }), null);
  assert.equal(reportOf(null, { id: 7 }), null);
});

test('a lobby offers its places to a player seated in it and to its organizers', () => {
  const lobby = { id: 5, sides: [{ side_no: 1, entrant_id: 11, user_id: 7 }, { side_no: 2, entrant_id: 12, user_id: 8 }, { side_no: 3, entrant_id: 13, user_id: 9 }] };
  assert.equal(lobbyReportOf(lobby, { id: 8 }), 'report');
  assert.equal(lobbyReportOf(lobby, { id: 4 }), null);
  // a player whose seat reads Left has left the cup
  assert.equal(lobbyReportOf({ ...lobby, sides: lobby.sides.map((seat) => ({ ...seat, left: seat.user_id === 8 })) }, { id: 8 }), null);
  assert.equal(lobbyReportOf(lobby, { id: 4, runs: true }), 'report');
  assert.equal(lobbyReportOf({ ...lobby, player1_score: 1, player2_score: 0 }, { id: 7 }), 'edit');
  // a seat still waiting for the round before, and a two-sided series, offer nothing here
  assert.equal(lobbyReportOf({ ...lobby, sides: [...lobby.sides, { side_no: 4, entrant_id: null, user_id: null }] }, { id: 7 }), null);
  assert.equal(lobbyReportOf({ id: 1, player1_id: 7, player2_id: 8 }, { id: 7 }), null);
});

test('a team lobby offers its places to every player of a seated team', () => {
  const lobby = {
    id: 6,
    sides: [
      { side_no: 1, entrant_id: 21, user_id: null, team: { id: 3, name: 'Pair' }, players: [{ id: 7 }, { id: 8 }] },
      { side_no: 2, entrant_id: 22, user_id: null, team: { id: 4, name: 'Duo' }, players: [{ id: 9 }, { id: 10 }] },
      { side_no: 3, entrant_id: 23, user_id: null, team: { id: 5, name: 'Twins' }, players: [{ id: 11 }, { id: 12 }] },
    ],
  };
  assert.equal(lobbyReportOf(lobby, { id: 8 }), 'report');
  assert.equal(lobbyReportOf(lobby, { id: 13 }), null);
});

test('a decider game with no map yet reads the decider the way its rule title does', () => {
  assert.equal(seriesMapLine('decider,loser,loser', [{ map: null, winner: null }]), 'Game 1 map: the map the veto leaves');
  assert.equal(seriesMapLine('decider,loser,loser', [{ map: null, winner: null }]).endsWith(mapRuleTitle('decider').toLowerCase()), true);
});

test('a game hidden from the reader names only a fixed map, which was known before the series', () => {
  assert.equal(shownGameMap('fixed', 'Echo Isles', true), 'Echo Isles');
  assert.equal(shownGameMap('veto', 'Last Refuge', true), null);
  assert.equal(shownGameMap('loser', 'Twisted Meadows', true), null);
  assert.equal(shownGameMap('decider', 'Concealed Hill', true), null);
  // with the results shown every game names its map
  assert.equal(shownGameMap('veto', 'Last Refuge', false), 'Last Refuge');
  assert.equal(shownGameMap('loser', null, false), null);
});

test('a series page shows the result by default to a reader who plays in the series, on either side', () => {
  const series = { player1_id: 7, player2_id: 8 };
  assert.equal(hidesResultByDefault(series, 7), false);
  assert.equal(hidesResultByDefault(series, 8), false);
});

test('a series page shows the result by default to a reader in a side\'s named roster', () => {
  const stageRow = { sides: [{ side_no: 1, user_id: 21 }, { side_no: 2, user_id: 34 }] };
  assert.equal(hidesResultByDefault({ player1_id: null, player2_id: null }, 34, stageRow), false);
});

test('a series page hides the result by default from a guest, an admin and any other reader', () => {
  const series = { player1_id: 7, player2_id: 8 };
  assert.equal(hidesResultByDefault(series, null), true);
  // an admin who plays no side reads it hidden like anyone else
  assert.equal(hidesResultByDefault(series, 99, { sides: [{ side_no: 1, user_id: 21 }] }), true);
  // a page whose series has not loaded hides too, so it never draws a result first
  assert.equal(hidesResultByDefault(null, 7), true);
});
