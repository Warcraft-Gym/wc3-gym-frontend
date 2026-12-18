import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// fetch-wrapper.js reaches the store through the `@/` alias, which plain node does not resolve,
// so the one rule this file checks is read out of the source.
const source = readFileSync(new URL('./fetch-wrapper.js', import.meta.url), 'utf8');
const edgeCached = new RegExp(source.match(/^const EDGE_CACHED = \/(.+)\/;$/m)[1]);
const careerEdgeCached = new RegExp(source.match(/^const CAREER_EDGE_CACHED = \/(.+)\/;$/m)[1]);
const eventsListEdgeCached = new RegExp(source.match(/^const EVENTS_LIST_EDGE_CACHED = \/(.+)\/;$/m)[1]);

test('the open reads the edge caches send no bearer', () => {
  for (const url of ['/api/events/12/ladder', '/api/home/series', '/api/home/series/upcoming', '/api/koth/board', '/api/koth/nights/10/board']) {
    assert.equal(edgeCached.test(url), true, url);
  }
});

test('a read with a query of its own misses the pattern, so it carries the bearer and skips the cache', () => {
  // the dashboard after a signup and the run page after a write both read back with `?t=`
  assert.equal(edgeCached.test('/api/koth/board?t=1758380000000'), false);
  assert.equal(edgeCached.test('/api/koth/nights/10/board?t=1758380000000'), false);
  assert.equal(edgeCached.test('/api/koth/nights'), false);
  assert.equal(edgeCached.test('/api/events/12'), false);
});

test('the open league, map, config, player and team reads are edge cached', () => {
  for (const url of [
    '/api/leagues', '/api/maps', '/api/maps?limit=500', '/api/config/w3c', '/api/config/settings/fantasy_bet_points_value',
    '/api/events/12/ladder/players', '/api/users/3/ladder', '/api/users/3/ladder?season_id=2', '/api/users/3/history',
    '/api/users/3/ladder/w3c-season', '/api/users/3/ladder/w3c-season?race=HU',
    '/api/users/3/casts?limit=20&offset=0', '/api/users/3/casts?limit=20&offset=40',
    '/api/events/12/teams', '/api/events/12/teams/basic', '/api/events/12/teams/7',
    '/api/leagues/1/teams', '/api/leagues/1/teams/basic', '/api/leagues/1/teams/7',
  ]) {
    assert.equal(edgeCached.test(url), true, url);
  }
});

test('the open achievement and stage reads of an event are edge cached', () => {
  for (const url of [
    '/api/events/12/achievements',
    '/api/events/12/stages/4/series', '/api/events/12/stages/4/standings',
    '/api/events/12/series?player_id=3', '/api/events/12/series?is_fantasy_match=true',
  ]) {
    assert.equal(edgeCached.test(url), true, url);
  }
});

test('the replays of one series are edge cached, and a read after a write keeps the bearer', () => {
  for (const url of ['/api/series/9/replays', '/api/series/120/replays']) {
    assert.equal(edgeCached.test(url), true, url);
  }
  for (const url of ['/api/series/9/replays?t=123', '/api/series/9', '/api/series/9/games', '/api/player-series/9/replays/1', '/api/cup-series/9/replays', '/api/series/9/replays/1']) {
    assert.equal(edgeCached.test(url), false, url);
  }
});

test('career pages use the edge cache while fresh reads keep the bearer', () => {
  for (const url of [
    '/api/stats/career', '/api/stats/career/3',
    '/api/stats/career?limit=500&offset=0',
    '/api/stats/career?search=foo&sort=rating&order=desc',
  ]) {
    assert.equal(careerEdgeCached.test(url), true, url);
  }
  for (const url of ['/api/stats/career?t=123', '/api/stats/career?limit=500&t=123']) {
    assert.equal(careerEdgeCached.test(url), false, url);
  }
});

test('caller-dependent reads and other queries keep the bearer', () => {
  for (const url of [
    '/api/maps/sources', '/api/maps/sources/liquipedia', '/api/maps/sources/liquipedia?q=autumn',
    '/api/leagues/5', '/api/leagues/5?archived=false', '/api/events/5', '/api/config/settings', '/api/maps/ladder-import', '/api/maps/sources', '/api/maps?limit=500&t=123',
    '/api/users/3/ladder?t=123', '/api/users/3/ladder?season_id=2&t=123', '/api/users/3/ladder/w3c-season?race=HU&t=123', '/api/events/12/teams?t=123',
    '/api/users/3/casts', '/api/users/3/casts?limit=20&offset=0&t=123',
    '/api/events/12/teams/7/availability', '/api/config/discord-roles',
    '/api/events/12/series', '/api/events/12/series?match_id=5', '/api/events/12/series?team_id=5', '/api/events/12/entrants', '/api/events/12/entrants?t=123', '/api/events/12/stages/4/series?t=123',
  ]) {
    assert.equal(edgeCached.test(url), false, url);
  }
});

test('the open events list and its archived/league_id/kind/limit/offset queries are edge cached, other queries keep the bearer', () => {
  for (const url of [
    '/api/events', '/api/events?league_id=3', '/api/events?kind=koth', '/api/events?league_id=3&kind=gnl', '/api/events?kind=gnl&league_id=3',
    '/api/events?kind=koth&limit=25&offset=50', '/api/events?limit=25',
    '/api/events?archived=false', '/api/events?archived=true', '/api/events?archived=false&league_id=3', '/api/events?archived=false&league_id=3&kind=koth',
  ]) {
    assert.equal(eventsListEdgeCached.test(url), true, url);
  }
  for (const url of ['/api/events?t=123', '/api/events?published=false', '/api/events?league_id=3&t=123', '/api/events?kind=koth&limit=25&offset=0&t=123', '/api/events?limit=', '/api/me/events', '/api/events?archived=maybe', '/api/events?archived=false&t=123']) {
    assert.equal(eventsListEdgeCached.test(url), false, url);
  }
});

test('only a non-admin GET skips the bearer', () => {
  assert.match(source, /if \(method === 'GET' && \(EDGE_CACHED\.test\(url\) \|\| CAREER_EDGE_CACHED\.test\(url\) \|\| EVENTS_LIST_EDGE_CACHED\.test\(url\)\) && !store\.isAdmin\) return \{\};/);
});
