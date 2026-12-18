import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DateTime } from 'luxon';
import { PANEL_ORDER, captainRow, cupSeriesLine, gameFile, homeRounds, homeSeason, myEventCards, ownScore, playedDay, recentGroups, recentRow, rowContext, seasonFixtures, seasonState, seriesGroups, seriesWhen, seriesZone, teamMatch, upcomingEvents } from './home-hub.mjs';

test('on a phone the own season and the own events come first, then the upcoming and the recent series, the events, then fantasy', () => {
  assert.deepEqual(PANEL_ORDER, { games: 1, mine: 2, next: 3, recent: 4, upcoming: 5, fantasy: 6 });
});

test('a series already under way reads the time it started', () => {
  const now = DateTime.fromISO('2026-09-20T20:00Z').toLocal();
  const at = (value) => DateTime.fromISO(value, { zone: 'utc' }).toLocal();
  assert.equal(seriesWhen({ date_time: '2026-09-20T19:00:00Z' }, now), `Started ${at('2026-09-20T19:00:00Z').toFormat('HH:mm')}`);
  assert.equal(seriesWhen({ date_time: '2026-09-21T19:00:00Z' }, now), at('2026-09-21T19:00:00Z').toFormat('ccc d LLL, HH:mm'));
  assert.equal(seriesWhen({ date_time: null }, now), 'No time booked');
  assert.equal(seriesWhen(null, now), 'No time booked');
});

test('upcoming events are the cups and lists open to the member, soonest first, and none they joined or are invited to', () => {
  const rows = [
    { id: 1, kind: 'cup', action: 'sign_up', joined: false, start: '2026-11-09' },
    { id: 2, kind: 'signup', action: 'sign_up', joined: false, start: '2026-10-20' },
    { id: 3, kind: 'gnl', action: 'sign_up', joined: false, start: '2026-10-01' },
    { id: 4, kind: 'koth', action: 'sign_up', joined: false, start: '2026-10-02' },
    { id: 5, kind: 'cup', action: 'withdraw', joined: true, start: '2026-10-03' },
    { id: 6, kind: 'cup', action: 'closed', joined: false, start: '2026-10-04' },
    { id: 7, kind: 'cup', action: 'sign_up', joined: false, start: null },
    { id: 8, kind: 'cup', action: 'sign_up', joined: false, start: '2026-10-05' },
    { id: 9, kind: 'cup', action: 'sign_up', joined: false, start: '2026-10-06' },
  ];
  // the cup the member is invited to sits in My events alone; the one they run but have not
  // entered stays open to them here too
  const cards = [
    { id: 8, row: null, invite: { team: { id: 3 } } },
    { id: 9, row: null, invite: null, organizer: true },
  ];
  assert.deepEqual(upcomingEvents(rows, cards).map((row) => row.id), [9, 2, 1, 7]);
});

test('my events merge the joined events, the cups run, the invites and the open series, one card an event', () => {
  const events = [
    { id: 1, kind: 'cup', name: 'Solo Cup', joined: true, action: 'withdraw', start: '2026-10-20' },
    { id: 2, kind: 'cup', name: 'Duo Cup', joined: true, action: 'check_in', start: '2026-10-25', team_size: 2, cup_team: { id: 9, name: 'Blue', captain: false, players: 2 } },
    { id: 3, kind: 'gnl', name: 'Season 20', joined: true, action: 'view' },
    { id: 4, kind: 'cup', name: 'Old Cup', joined: true, action: 'view', phase: 'finished' },
    { id: 5, kind: 'cup', name: 'Trio Cup', joined: false, action: 'sign_up', team_size: 3, start: '2026-11-01' },
    { id: 6, kind: 'signup', name: 'Not mine', joined: false, action: 'sign_up' },
  ];
  const organized = [
    { id: 7, kind: 'cup', name: 'My Cup', published: false, state: 'draft', starts_at: '2026-12-01T18:00:00Z' },
    { id: 8, kind: 'cup', name: 'Done Cup', state: 'finished' },
  ];
  const invites = [
    { event_id: 5, event_name: 'Trio Cup', team: { id: 3, name: 'Red' }, captain: { id: 11, name: 'Cap' } },
    // an invite to a cup the member already plays in a team is no card of its own
    { event_id: 2, event_name: 'Duo Cup', team: { id: 4, name: 'Green' }, captain: { id: 12, name: 'Other' } },
  ];
  const series = [{ event_id: 1, event_name: 'Solo Cup', round_number: 1, series: { id: 40 } }];
  const cards = myEventCards({ events, organized, invites, series });
  // something to do first, then the soonest: the series, the check-in, the invite, then the draft
  assert.deepEqual(cards.map((card) => card.id), [1, 2, 5, 7]);
  const [solo, duo, trio, mine] = cards;
  assert.equal(solo.role, 'player');
  assert.equal(solo.series.length, 1);
  assert.equal(solo.to, '/events/1');
  assert.equal(solo.format, '1v1 cup');
  assert.equal(duo.role, 'team');
  assert.equal(duo.team.name, 'Blue');
  assert.equal(duo.checkIn, true);
  assert.equal(duo.invite, null);
  assert.equal(duo.waiting, null);
  assert.equal(solo.waiting, null);
  assert.equal(trio.role, 'invited');
  assert.equal(trio.invite.team.name, 'Red');
  assert.equal(trio.format, '3v3 cup');
  assert.equal(mine.role, 'organizer');
  assert.equal(mine.draft, true);
  assert.equal(mine.to, '/events/7/admin');
});

test('a KOTH league takes one card, tonight\'s night, never every night the member joined', () => {
  const events = [
    { id: 20, kind: 'koth', name: 'KOTH 20', joined: true, action: 'withdraw', start: '2026-10-08' },
    { id: 21, kind: 'koth', name: 'KOTH 21', joined: true, action: 'withdraw', start: '2026-10-15' },
    { id: 1, kind: 'cup', name: 'Solo Cup', joined: true, action: 'withdraw', start: '2026-10-20' },
  ];
  assert.deepEqual(myEventCards({ events }).map((card) => card.id).sort(), [1, 21]);
});

test('a draft cup with no member row names its format from the event itself', () => {
  const organized = [
    { id: 7, kind: 'cup', name: 'Duo Draft', published: false, state: 'draft', team_size: 2 },
    { id: 8, kind: 'cup', name: 'FFA Draft', published: false, state: 'draft', team_size: 3, ffa: true },
    { id: 9, kind: 'cup', name: 'Custom Draft', published: false, state: 'draft', custom_game: true },
  ];
  const cards = myEventCards({ organized });
  assert.deepEqual(cards.map((card) => [card.id, card.format]), [[7, '2v2 cup'], [8, 'FFA, teams of 3'], [9, 'Custom game, 1v1']]);
});

test('a cup team still short of players says how many accepted, and offers no check-in', () => {
  const events = [
    { id: 3, kind: 'cup', name: 'Trio Cup', joined: true, action: 'view', checkin_open: true, team_size: 3, cup_team: { id: 4, name: 'Red', captain: true, players: 1 } },
  ];
  const [card] = myEventCards({ events });
  assert.deepEqual(card.waiting, { players: 1, size: 3 });
  assert.equal(card.checkIn, false);
});

test('an open cup series reads where it sits, who plays it and whether it vetoes first', () => {
  const match = cupSeriesLine({
    stage_name: 'Playoffs',
    round_number: 2,
    series: { entrant1_id: 1, entrant2_id: 2, player1: { name: 'Ann' }, team2: { name: 'Blue' }, rules: { map_rules: 'decider,loser,loser' } },
  });
  assert.deepEqual(match, { where: 'Playoffs · Round 2', sides: 'Ann vs Blue', lobby: false, veto: true });
  const lobby = cupSeriesLine({
    round_name: 'Heat 1',
    series: { sides: [{ side_no: 1, user_id: 1 }, { side_no: 2, user_id: 2 }, { side_no: 3, user_id: 3 }], lobby_map: { name: 'Twisted Meadows' }, rules: { map_rules: 'fixed' } },
  });
  assert.deepEqual(lobby, { where: 'Heat 1', sides: '3 in the lobby · Twisted Meadows', lobby: true, veto: false });
});

test('a result reads the viewer his own score first', () => {
  const series = { player1_id: 7, player2_id: 8, player1_score: 2, player2_score: 1 };
  assert.deepEqual(ownScore(series, 7), { text: '2 – 1', won: true, lost: false, label: 'Won 2 – 1' });
  assert.deepEqual(ownScore(series, 8), { text: '1 – 2', won: false, lost: true, label: 'Lost 1 – 2' });
  assert.equal(ownScore({ player1_score: null, player2_score: null }, 7), null);
  assert.equal(ownScore(null, 7), null);
});

test('a captain fixture names its round and how much of it is drafted', () => {
  const today = DateTime.fromISO('2026-09-20T10:00');
  const fixture = { match_id: 29, playday: 4, round_start: '2026-09-28', series_per_round: 3, drafted: 0 };
  assert.deepEqual(captainRow(fixture, today), {
    when: 'Round 4 opens Mon 28 Sep',
    drafted: 'No pairing drafted yet',
    to: '/match/29',
  });
  const running = captainRow({ ...fixture, round_start: '2026-09-14', drafted: 2 }, today);
  assert.equal(running.when, 'Round 4');
  assert.equal(running.drafted, '2 of 3 pairings drafted');
  assert.equal(captainRow(null, today), null);
});

test('a home series row names its league once', () => {
  assert.equal(rowContext({ league: 'GNL', event: 'Season 19', stage: null, round: 'Round 3' }), 'GNL · Season 19 · Round 3');
  assert.equal(rowContext({ league: 'GNL', event: 'GNL S18', round: 'Round 1' }), 'GNL S18 · Round 1');
  assert.equal(rowContext({ event: 'Autumn Cup', stage: 'Group stage', round: 'Round 2' }), 'Autumn Cup · Group stage · Round 2');
  assert.equal(rowContext({}), '');
});

test('a series time carries the offset of its own instant, so daylight saving gives July and December two zones', () => {
  const july = { date_time: '2026-07-15T18:00:00Z' };
  const december = { date_time: '2026-12-15T18:00:00Z' };
  assert.equal(seriesZone(july, 'Europe/London'), 'GMT+1');
  assert.equal(seriesZone(december, 'Europe/London'), 'GMT');
  assert.equal(seriesZone(july, 'America/New_York'), 'GMT−4');
  assert.equal(seriesZone(december, 'America/New_York'), 'GMT−5');
});

test('a series time in a half-hour zone keeps its minutes', () => {
  assert.equal(seriesZone({ date_time: '2026-12-15T18:00:00Z' }, 'Asia/Kolkata'), 'GMT+5:30');
  assert.equal(seriesZone({ date_time: '2026-12-15T18:00:00Z' }, 'America/St_Johns'), 'GMT−3:30');
});

test('a played series carries no zone, because it prints its day alone', () => {
  assert.equal(seriesZone({ date_time: '2026-07-11T19:00:00Z', player1_score: 2, player2_score: 0 }, 'Europe/London'), '');
});

test('a row with no time carries no zone', () => {
  assert.equal(seriesZone({ date_time: null, player1_score: 2, player2_score: 0 }, 'Europe/London'), '');
  assert.equal(seriesZone({}, 'Asia/Kolkata'), '');
  assert.equal(seriesZone(null), '');
});

test('a scored series with no time never had one written down', () => {
  const now = DateTime.fromISO('2026-09-21T12:00:00Z');
  assert.equal(seriesWhen({ date_time: null, player1_score: 2, player2_score: 0 }, now), 'Not recorded');
});

test('an unscored series with no time is still waiting on a booking', () => {
  const now = DateTime.fromISO('2026-09-21T12:00:00Z');
  assert.equal(seriesWhen({ date_time: null, player1_score: null, player2_score: null }, now), 'No time booked');
});

test('the member is on a team, waiting for the draft, or not in the current season', () => {
  assert.equal(seasonState({ id: 20, team: { id: 3 }, signed_up: true }), 'playing');
  assert.equal(seasonState({ id: 20, team: null, signed_up: true }), 'waiting');
  assert.equal(seasonState({ id: 20, team: null, signed_up: false }), 'not_in');
  assert.equal(seasonState(undefined), 'not_in');
});

// a /me seasons row is the season's own fields and the member's own fields
const S19 = {
  id: 19, name: 'GNL S19', league_short_name: 'GNL', phase: 'commenced', signups_open: false, scheduling_enabled: false,
  checkin_days: 3, start_date: '2027-01-04', end_date: '2027-03-01',
};
const MINE = { signed_up: true, team: { id: 4, name: 'Blue' }, captain: true };

test('the current season is its /me row laid over the list row of the same id, with no field of the member', () => {
  const seasons = [
    { id: 18, name: 'GNL S18', phase: 'complete' },
    { id: 19, name: 'Season 19', league_short_name: 'GNL', phase: 'open', signups_open: true, scheduling_enabled: true, checkin_days: 2, start_date: '2027-01-01', end_date: '2027-02-28', round_end_zone: 'Europe/Berlin', early_checkin: true, published: true },
  ];
  const me = { season_id: 19, seasons: [{ ...S19, id: 20, name: 'GNL S20', ...MINE }, { ...S19, ...MINE }] };
  assert.deepEqual(homeSeason(seasons, me), { ...S19, round_end_zone: 'Europe/Berlin', early_checkin: true, published: true });
});

test('a list row with no published field still takes the /me row over it', () => {
  const seasons = [{ id: 18, name: 'GNL S18', phase: 'complete' }, { id: 19, name: 'GNL S19', phase: 'open', signups_open: false, early_checkin: true }];
  const me = { season_id: 19, seasons: [{ ...S19, phase: 'open', signups_open: true, ...MINE }] };
  assert.deepEqual(homeSeason(seasons, me), { ...S19, phase: 'open', signups_open: true, early_checkin: true });
});

test('a current season the list does not hold is never taken from /me: the season is the last row of the list', () => {
  const seasons = [{ id: 17, name: 'GNL S17', phase: 'complete' }, { id: 18, name: 'GNL S18', phase: 'complete' }];
  const open = { ...S19, phase: 'open', signups_open: true };
  const me = { season_id: 19, seasons: [{ ...open, signed_up: false, team: null, captain: false }] };
  assert.equal(homeSeason(seasons, me), seasons[1]);
  assert.equal(homeSeason([], me), null);
});

test('a list row marked unpublished stays as the list has it, whatever /me says of the season', () => {
  const draft = { id: 19, name: 'GNL S19', phase: 'open', signups_open: false, published: false };
  const seasons = [{ id: 18, name: 'GNL S18', phase: 'complete', published: true }, draft];
  const me = { season_id: 19, seasons: [{ ...S19, phase: 'open', signups_open: true, signed_up: false, team: null, captain: false }] };
  assert.equal(homeSeason(seasons, me), draft);
  assert.deepEqual(draft, { id: 19, name: 'GNL S19', phase: 'open', signups_open: false, published: false });
});

test('with no /me row of the current season, the season is the list row of its id, else the last row', () => {
  const seasons = [{ id: 17, name: 'GNL S17', phase: 'complete' }, { id: 18, name: 'GNL S18', phase: 'complete' }];
  // an admin closed the current season, so /me lists only the other running seasons
  assert.equal(homeSeason(seasons, { season_id: 17, seasons: [{ ...S19, id: 20, ...MINE }] }), seasons[0]);
  assert.equal(homeSeason(seasons, { season_id: 19, seasons: [] }), seasons[1]);
  assert.equal(homeSeason(seasons, { season_id: null, seasons: [{ ...S19, ...MINE }] }), seasons[1]);
  // /me has not answered yet
  assert.equal(homeSeason(seasons, null), seasons[1]);
  assert.equal(homeSeason([], null), null);
});

test('the rounds to play come first in order, the rounds played after, the most recent first', () => {
  const cards = [1, 2, 3, 4, 5].map((playday) => ({ playday, over: playday <= 2 }));
  const { ahead, played } = homeRounds(cards);
  assert.deepEqual(ahead.map((card) => card.playday), [3, 4, 5]);
  assert.deepEqual(played.map((card) => card.playday), [2, 1]);
});

test("the current season's fixtures go to My Season and every other event's draft to Upcoming Series", () => {
  const matches = [{ match_id: 7, playday: 1 }, { match_id: 1, playday: 2 }];
  const events = [
    { id: 19, name: 'Season 19', captain_fixture: { match_id: 1, playday: 2 }, captain_matches: matches },
    { id: 40, name: 'Cup', captain_fixture: { match_id: 2, playday: 1 }, captain_matches: [] },
    { id: 41, name: 'Open', captain_fixture: null, captain_matches: [] },
  ];
  assert.deepEqual(seasonFixtures(events, 19), { matches, others: [{ match_id: 2, playday: 1, event: 'Cup' }] });
  // a season id read as text still finds its row
  assert.deepEqual(seasonFixtures(events, '19').matches, matches);
  assert.deepEqual(seasonFixtures(events, null).others.map((row) => row.event), ['Season 19', 'Cup']);
  assert.deepEqual(seasonFixtures(undefined, 19), { matches: [], others: [] });
});

test('a fully published season round keeps its fixture on Home', () => {
  // the round is published, so the draft row has walked on; the list still holds it
  const events = [{ id: 19, captain_fixture: null, captain_matches: [{ match_id: 7, playday: 1, published: 4 }] }];
  assert.deepEqual(seasonFixtures(events, 19).matches.map((row) => row.match_id), [7]);
  // a row from before the list falls back to the one fixture still to draft
  assert.deepEqual(seasonFixtures([{ id: 19, captain_fixture: { match_id: 8 } }], 19).matches, [{ match_id: 8 }]);
  assert.deepEqual(seasonFixtures([{ id: 19, captain_fixture: null }], 19).matches, []);
});

test("a team match names the other team, how far its series are, and the match page", () => {
  const fixture = { match_id: 31, team1: { id: 4 }, team2: { id: 9 }, series_per_round: 4, published: 0, drafted: 0, played: 0 };
  assert.deepEqual(teamMatch(fixture, 4), { opponent: { id: 9 }, status: 'No series published yet', to: '/match/31' });
  assert.equal(teamMatch(fixture, 9).opponent.id, 4);
  assert.equal(teamMatch(fixture, null).opponent, null);
  assert.equal(teamMatch({ ...fixture, drafted: 3 }, 4).status, 'No series published yet · 3 in draft');
  assert.equal(teamMatch({ ...fixture, published: 2, drafted: 1 }, 4).status, '2 of 4 published · 1 in draft · 0 played');
  assert.equal(teamMatch({ ...fixture, published: 4, played: 1 }, 4).status, '4 of 4 published · 1 played');
  assert.equal(teamMatch({ ...fixture, published: 4, played: 4 }, 4).status, '4 of 4 published · all played');
  assert.equal(teamMatch(null, 4), null);
});

test('the cast series lead Upcoming Series and the next series fill the five places, none of them twice', () => {
  const next = [1, 2, 3, 4, 5].map((id) => ({ id }));
  const casts = [{ id: 2 }, { id: 7 }];
  const groups = seriesGroups(next, casts);
  assert.deepEqual(groups, { casts, next: [{ id: 1 }, { id: 3 }, { id: 4 }] });
});

test('with no cast series the next group is the first five next series', () => {
  const next = [1, 2, 3, 4, 5, 6].map((id) => ({ id }));
  assert.deepEqual(seriesGroups(next), { casts: [], next: next.slice(0, 5) });
  assert.deepEqual(seriesGroups(), { casts: [], next: [] });
});

test('a cast series past the cast group stays in the next group with its cast', () => {
  const next = [1, 2, 3, 4, 5].map((id) => ({ id, cast: { name: 'Caster', url: 'https://twitch.tv/caster' } }));
  const groups = seriesGroups(next, next.slice(0, 3));
  assert.deepEqual(groups.next.map((row) => row.id), [4, 5]);
  assert.equal(groups.next[0].cast.name, 'Caster');
});

test('a recording reads the day it was played, with the year once it is not this year', () => {
  const now = DateTime.fromISO('2026-12-18T12:00:00Z').toLocal();
  const at = (value) => DateTime.fromISO(value, { zone: 'utc' }).toLocal();
  assert.equal(playedDay({ date_time: '2026-12-12T12:00:00Z' }, now), at('2026-12-12T12:00:00Z').toFormat('ccc d LLL'));
  assert.equal(playedDay({ date_time: '2025-06-14T12:00:00Z' }, now), at('2025-06-14T12:00:00Z').toFormat('ccc d LLL yyyy'));
  assert.equal(playedDay({ date_time: null, player1_score: 2, player2_score: 1 }, now), 'Not recorded');
});

test('recent series lists the played series, then the recordings it does not list already, in the order served', () => {
  const recent = [{ id: 9 }, { id: 7 }, { id: 4 }];
  const vods = [{ id: 8 }, { id: 7 }, { id: 3 }, { id: '4' }];
  assert.deepEqual(recentGroups(recent, vods), { completed: recent, vods: [{ id: 8 }, { id: 3 }] });
});

test('recent series with one list holds that list alone', () => {
  const vods = [{ id: 8 }, { id: 3 }];
  assert.deepEqual(recentGroups([], vods), { completed: [], vods });
  assert.deepEqual(recentGroups([{ id: 8 }]), { completed: [{ id: 8 }], vods: [] });
  assert.deepEqual(recentGroups(), { completed: [], vods: [] });
});

test('a recent row opens on a toggle that starts with its day, and reads its result player 1 first with both names', () => {
  const now = DateTime.fromISO('2026-12-18T12:00:00Z').toLocal();
  const played = '2026-12-17T12:00:00Z';
  const day = playedDay({ date_time: played }, now);
  const row = { date_time: played, player1: { name: 'Ann' }, player2: { name: 'Bob' }, player1_score: 1, player2_score: 2, games: 5 };
  assert.deepEqual(recentRow(row, now), {
    day,
    label: `${day}, details of Ann vs Bob`,
    reveal: 'Show result of Ann vs Bob',
    result: 'Ann 1 – 2 Bob',
    games: 5,
  });
  // a side with no player names its team, and a side with neither is still to be decided
  const teams = recentRow({ ...row, player1: null, player2: null, team1: { name: 'Blue' } }, now);
  assert.equal(teams.label, `${day}, details of Blue vs To be decided`);
  assert.equal(teams.result, 'Blue 1 – 2 To be decided');
  assert.equal(recentRow({ ...row, player1_score: 0, player2_score: 0 }, now).result, 'Ann 0 – 0 Bob');
});

test('a recent row with no result has no result line, and one that names no game count lists three games', () => {
  const now = DateTime.fromISO('2026-12-18T12:00:00Z').toLocal();
  const row = { date_time: '2026-12-17T12:00:00Z', player1: { name: 'Ann' }, player2: { name: 'Bob' } };
  assert.equal(recentRow(row, now).result, null);
  assert.equal(recentRow({ ...row, player1_score: 2, player2_score: null }, now).result, null);
  assert.equal(recentRow(row, now).games, 3);
});

const REPLAYS = [{ game_no: 1, url: 'https://files.example/game1.w3g' }];

test('a game with a stored file gives its file', () => {
  assert.deepEqual(gameFile({ player1_score: 2, player2_score: 0 }, 1, REPLAYS), { url: 'https://files.example/game1.w3g', note: null });
});

test('a game past the games the score adds up to reads "Game not played"', () => {
  assert.deepEqual(gameFile({ player1_score: 2, player2_score: 0 }, 3, REPLAYS), { url: null, note: 'Game not played' });
});

test('a played game with no stored file reads "No replay saved"', () => {
  assert.deepEqual(gameFile({ player1_score: 2, player2_score: 0 }, 2, REPLAYS), { url: null, note: 'No replay saved' });
  assert.deepEqual(gameFile({ player1_score: 2, player2_score: 1 }, 3, REPLAYS), { url: null, note: 'No replay saved' });
});

test('a row with no scores never calls a game not played', () => {
  assert.deepEqual(gameFile({}, 3, REPLAYS), { url: null, note: 'No replay saved' });
  assert.deepEqual(gameFile({ player1_score: 2 }, 3), { url: null, note: 'No replay saved' });
  assert.deepEqual(gameFile(null, 1, REPLAYS), { url: 'https://files.example/game1.w3g', note: null });
});
