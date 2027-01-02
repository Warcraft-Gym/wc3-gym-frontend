import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSignupRace, gnlSeasonsOf, matchesPlayerSearch, myProfilePath, playersWithCareers, runEach, signupGroups, sortPlayers, toggleIds } from './players.mjs';

test('the sort puts a row with no value last in both directions', () => {
  const rows = [{ key: 'a', rating: 1500 }, { key: 'b', rating: null }, { key: 'c', rating: 1700 }, { key: 'd' }];
  assert.deepEqual(sortPlayers(rows, 'rating', true).map((row) => row.key), ['c', 'a', 'b', 'd']);
  assert.deepEqual(sortPlayers(rows, 'rating', false).map((row) => row.key), ['a', 'c', 'b', 'd']);
});

test('the sort orders numbers by value and text in natural order', () => {
  assert.deepEqual(sortPlayers([{ n: 900 }, { n: 1200 }, { n: 80 }], 'n', false).map((row) => row.n), [80, 900, 1200]);
  assert.deepEqual(sortPlayers([{ name: 'bob10' }, { name: 'Bob2' }, { name: 'alice' }], 'name', false).map((row) => row.name), ['alice', 'Bob2', 'bob10']);
});

test('the sort reads the career row when the row holds no value of its own', () => {
  const rows = [{ key: 'a', career: { seasons_played: 2 } }, { key: 'b', seasons_played: 5 }, { key: 'c' }];
  assert.deepEqual(sortPlayers(rows, 'seasons_played', true).map((row) => row.key), ['b', 'a', 'c']);
});

test('the sort leaves the rows it is given in their order', () => {
  const rows = [{ n: 2 }, { n: 1 }];
  sortPlayers(rows, 'n', false);
  assert.deepEqual(rows.map((row) => row.n), [2, 1]);
});

// A signup needs the race of THIS season, and the profile race cannot carry
// that for a player who plays two. The last signup is his own answer; the
// ladder speaks for a player who has never signed up here.
test('the signup race comes from the last season he registered on', () => {
  const player = {
    signup_seasons: [{ id: 4, signup_race: 'UD' }, { id: 6, signup_race: 'NE' }],
    main_race: 'HU',
  };
  assert.equal(defaultSignupRace(player), 'NE');
});

test('a player with no signup falls back to his main ladder race', () => {
  assert.equal(defaultSignupRace({ main_race: 'OC', race_mmrs: [{ race: 'HU' }, { race: 'OC' }] }), 'OC');
});

test('a signup with no race and no main race prefill nothing', () => {
  assert.equal(defaultSignupRace({ signup_seasons: [{ id: 6 }], main_race: null, race_mmrs: [{ race: 'HU' }] }), null);
  assert.equal(defaultSignupRace(null), null);
});

// The players page lists every player once, with his career totals, and keeps
// the history rows no player claims, so the all-time record stays readable.
test('a career row joins its player, and a row no player claims stands alone', () => {
  const rows = playersWithCareers(
    [{ id: 8, name: 'Tha Grinchy UNO' }, { id: 9, name: 'Newcomer' }],
    [
      { id: 618, user_id: 8, rating: 2252 },
      { id: 700, user_id: null, player_name: 'Dekker', rating: 1539 },
      { id: null, user_id: 40, player_name: 'gone', user: { name: 'Gone' }, rating: 600 },
    ],
  );
  assert.deepEqual(rows.map(r => [r.key, r.id, r.name, r.rating]), [
    ['p8', 8, 'Tha Grinchy UNO', 2252],
    ['p9', 9, 'Newcomer', null],
    ['c700', null, 'Dekker', 1539],
    ['c40', null, 'Gone', 600],
  ]);
});

// A Twitch signup carries no users row, so the name falls back to the battle tag.
test('the account menu points at the own player page, or the signup page', () => {
  assert.equal(myProfilePath({ user: { id: 7, battleTag: 'thanks#11187' } }), '/player/thanks%2311187');
  assert.equal(myProfilePath({ user: { id: 7 } }), '/player/7');
  assert.equal(myProfilePath({ role: 'member' }), '/profile');
  assert.equal(myProfilePath(null), '/profile');
});

// A person is found by any tag he holds, not only the active one
test('the player search matches a tag the person holds besides the active one', () => {
  const player = { name: 'FattsRussell', battleTag: 'BeLit#11855', tags: [{ tag: 'BeLit#11855' }, { tag: 'MangoIsNice#1230' }] };
  assert.equal(matchesPlayerSearch(player, 'mango'), true);
  assert.equal(matchesPlayerSearch(player, 'nobody'), false);
});

// The Seasons column names GNL seasons alone, whatever else a signup row points at
test('the seasons of a player are the GNL seasons they signed up for, newest first', () => {
  // an imported season carries a higher id than a later one
  const season17 = { id: 4, name: 'Season 17', start_date: '2026-03-02' };
  const season18 = { id: 5, name: 'Season 18', start_date: '2026-09-07' };
  const season9 = { id: 20, name: 'Season 9', start_date: '2022-03-07' };
  const cup = { id: 7, name: 'Winter Cup', start_date: '2026-12-01' };
  const player = { signup_seasons: [season9, season17, cup] };
  assert.deepEqual(gnlSeasonsOf(player, [season9, season17, season18]), [season17, season9]);
  const gnl = [season9, season17, season18];
  assert.deepEqual(gnlSeasonsOf({}, gnl), []);
});

// Only an admin's and a captain's player list carry the Discord name; a row without one is never matched by it
test('the player search matches the Discord name a row carries', () => {
  const player = { name: 'Other', battleTag: 'BeLit#11855', discordTag: 'Fatts' };
  assert.equal(matchesPlayerSearch(player, 'fatts'), true);
  assert.equal(matchesPlayerSearch({ ...player, discordTag: null }, 'fatts'), false);
});

// The row and the header checkboxes of the players page tick and untick ids
// without touching the set the page holds.
test('ticking and unticking ids answers a new set', () => {
  const selected = new Set([1, 2]);
  assert.deepEqual([...toggleIds(selected, [3, 4], true)], [1, 2, 3, 4]);
  assert.deepEqual([...toggleIds(selected, [2, 5], false)], [1]);
  assert.deepEqual([...selected], [1, 2]);
});

// The signup call takes one race for all its players, so a bulk signup sends
// one call per race and leaves out who is already in the season.
test('a bulk signup groups the players by race and skips the signed up', () => {
  const players = [
    { id: 1, signup_seasons: [] },
    { id: 2, signup_seasons: [{ id: 7 }] },
    { id: 3 },
    { id: 4, signup_seasons: [{ id: 6 }] },
  ];
  const { groups, skipped, missingRace } = signupGroups(players, { 1: 'HU', 2: 'OC', 3: 'OC', 4: 'HU' }, 7);
  assert.deepEqual(groups, [{ race: 'HU', ids: [1, 4] }, { race: 'OC', ids: [3] }]);
  assert.deepEqual(skipped.map((player) => player.id), [2]);
  assert.deepEqual(missingRace, []);
});

test('a player with no race holds the bulk signup back', () => {
  const { groups, missingRace } = signupGroups([{ id: 1 }, { id: 2 }], { 1: 'NE' }, 7);
  assert.deepEqual(groups, [{ race: 'NE', ids: [1] }]);
  assert.deepEqual(missingRace.map((player) => player.id), [2]);
});

// A failed sync or delete must not stop the rest, and the page keeps the
// failed players ticked for a retry.
test('a bulk run goes one item after another and collects the failures', async () => {
  const order = [];
  const steps = [];
  const { done, failed } = await runEach([1, 2, 3], async (id) => {
    order.push(id);
    if (id === 2) throw new Error('down');
    return id * 10;
  }, (index) => steps.push(index));
  assert.deepEqual(order, [1, 2, 3]);
  assert.deepEqual(steps, [0, 1, 2]);
  assert.deepEqual(done, [{ item: 1, result: 10 }, { item: 3, result: 30 }]);
  assert.equal(failed.length, 1);
  assert.equal(failed[0].item, 2);
  assert.equal(failed[0].error.message, 'down');
});
