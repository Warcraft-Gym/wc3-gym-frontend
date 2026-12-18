// The three steps two sides take on a series, in order: agree a time, veto the maps, report the result
import { DateTime } from 'luxon';
import { mapRuleTitle } from './event-labels.mjs';
import { rulesOf } from './map-order.mjs';
import { isUnscored } from './season-phase.mjs';

const STEP_ORDER = ['schedule', 'veto', 'report'];
const STEP_LABEL = { schedule: 'Schedule', veto: 'Veto maps', report: 'Report result' };
// A step already taken offers its correction. The board of a finished veto takes a step back only for the side that took it, so that button opens it to look.
const DONE_LABEL = { schedule: 'Change time', veto: 'View veto', report: 'Edit result' };

// A game draws its map from the board under the veto and the loser rules, and a series with no rules plays the loser rule
export const needsVeto = (series) => rulesOf(series?.rules?.map_rules).some((rule) => rule === 'veto' || rule === 'loser');

// The board is done once both sides have picked; the series payload carries one pick a side
const vetoDone = (series) => !!series?.player1_pick_map && !!series?.player2_pick_map;

// A side whose entrant names no player is the team itself, so any member of its roster acts; no payload names the roster, so the API answers for the member
const unnamedSide = (series) => [1, 2].some((side) => series[`entrant${side}_id`] && !series[`player${side}_id`]);

// The team and the event behind each side: the team an entrant side names, else the two teams of the fixture. A side row names no event of its own, so an entrant side matches a seat on its team alone.
const teamSides = (series) => {
  const entrants = [1, 2].filter((side) => series[`entrant${side}_id`]);
  if (entrants.length) return entrants.map((side) => [series[`team${side}`]?.id, null]);
  return series.match ? [1, 2].map((side) => [series.match[`team${side}_id`], series.match.season_id]) : [];
};

// The viewer captains the team a fixture side fields: `/me` lists one seat per (team, event) pair he
// captains. A cup's team is no league team and holds no seat: its own players act for it.
const captainOfSide = (series, seats) => !series.match ? false : teamSides(series).some(([team, event]) => team != null
  && seats.some((seat) => Number(seat.team_id) === Number(team) && (event == null || Number(seat.season_id) === Number(event))));

/** Who may act on a series, the rule the API gate `acts_for_side` applies: the player a side names, a captain of the team that fields a side, a member of the roster of a side that names no player, and an admin, who acts for either side on the same routes.
 *  @param {any} series
 *  @param {{ id?: number|null, isAdmin?: boolean, seats?: { team_id: number, season_id: number }[], teamIds?: number[] | null }} [viewer] */
export const actsForSeries = (series, { id = null, isAdmin = false, seats = [], teamIds = null } = {}) => {
  if (isAdmin) return true;
  if (id == null || !series) return false;
  if (series.player1_id === id || series.player2_id === id) return true;
  if (captainOfSide(series, seats)) return true;
  if (!unnamedSide(series)) return false;
  // a page that knows the viewer's teams asks for a side of one; else the API decides
  return teamIds == null || teamSides(series).some(([team]) => team != null && teamIds.includes(Number(team)));
};

// A series is played once its booked time has passed; one with no time never is
const seriesPlayed = (series, now) =>
  !!series?.date_time && DateTime.fromISO(series.date_time, { zone: 'utc' }) <= now;

/** The three steps of one series for one viewer: each with its word and its state (`done`, `next`, `later`, `not needed`), which step comes next, and whether the viewer may act.
 *  @param {any} series
 *  @param {{ id?: number|null, isAdmin?: boolean }} [viewer]
 *  @param {any} [now] */
export const seriesSteps = (series, viewer = {}, now = DateTime.now()) => {
  // ponytail: no payload carries a scheduling mode of assigned or immediate yet, so the schedule step is always needed
  const needed = { schedule: true, veto: needsVeto(series), report: true };
  const done = {
    schedule: !!series?.date_time,
    veto: vetoDone(series),
    report: !!series && !isUnscored(series),
  };
  // A reported series has nothing left to take, and once the booked time has passed the result leads, because a missing veto warns and never blocks
  const next = done.report ? null
    : seriesPlayed(series, now) ? 'report'
    : STEP_ORDER.find((step) => needed[step] && !done[step]) ?? null;
  const steps = STEP_ORDER.map((step) => ({
    step,
    // A step names what it does next: its own word, then its correction once it is taken
    label: done[step] ? DONE_LABEL[step] : STEP_LABEL[step],
    state: done[step] ? 'done' : !needed[step] || done.report ? 'not needed' : step === next ? 'next' : 'later',
  }));
  return { steps, next, mayAct: actsForSeries(series, viewer) };
};

// How each rule gives the map of the game after the next one; the decider reads as its rule title does, inside a sentence
const decider = mapRuleTitle('decider');
const NEXT_MAP = { fixed: 'the round map', loser: 'the loser picks', veto: 'the veto gives it', host: 'the host picks', decider: decider[0].toLowerCase() + decider.slice(1) };

/** The map fact of a series: the next game to play, the map it plays, and the rule that gives the
 *  map after it. Null once every game is played. `games` names the map and the winner of each game.
 *  @param {string|null|undefined} mapRules
 *  @param {{ map?: string|null, winner?: string|null }[]} [games] */
export const seriesMapLine = (mapRules, games = []) => {
  const rules = rulesOf(mapRules);
  const index = games.findIndex((game) => !game.winner);
  if (index === -1) return null;
  const map = games[index]?.map || null;
  if (!map) return `Game ${index + 1} map: ${NEXT_MAP[rules[index]] ?? 'the reporter names it'}`;
  const after = NEXT_MAP[rules[index + 1]];
  return after ? `Game ${index + 1} on ${map}, then ${after}` : `Game ${index + 1} on ${map}`;
};

/** Whether a series page hides the result from a reader who has made no choice: it does, for a guest and an admin
 *  too, except from a reader who plays in the series, on either side or in a side's named roster, who knows it.
 *  @param {any} series @param {number|null|undefined} viewerId @param {any} [stageRow] the fixture's row of the series */
export const hidesResultByDefault = (series, viewerId, stageRow = null) => {
  if (viewerId == null) return true;
  const players = [series?.player1_id, series?.player2_id, ...(stageRow?.sides ?? []).map((seat) => seat.user_id)];
  return !players.some((id) => id != null && Number(id) === Number(viewerId));
};

/** The map a game row names: every map while the results show, and only a fixed map while they are hidden,
 *  because every other map is chosen as the series plays. Null for a game that names none.
 *  @param {string} rule @param {string|null|undefined} map @param {boolean} hidden */
export const shownGameMap = (rule, map, hidden) => (hidden && rule !== 'fixed' ? null : map ?? null);

/** The other side of a series, read from one player's side. Null when the series is not his.
 *  @param {any} series @param {number|null} [playerId] */
const opponentOf = (series, playerId) => {
  if (playerId == null) return null;
  if (series?.player1_id === playerId) return series?.player2 ?? null;
  if (series?.player2_id === playerId) return series?.player1 ?? null;
  return null;
};

/** Where a series sits: "GNL - Season 19 - Regular season - Round 2 - vs <name>". A part the series names no value for is left out with its separator. The opponent shows only for a player of the series. `event` of false leaves the event out, where the page title already names it.
 *  @param {any} series
 *  @param {{ event?: any, stage?: any, round?: number|null, playerId?: number|null }} [options] */
export const seriesContext = (series, { event = null, stage = null, round = null, playerId = null } = {}) => {
  const run = event === false ? null : event ?? series?.match?.season ?? null;
  const playday = round ?? series?.match?.playday ?? null;
  const mine = playerId != null && [series?.player1_id, series?.player2_id].includes(playerId);
  const league = run?.league_short_name || run?.league_name || null;
  const name = run?.name || run?.season_name || null;
  return [
    // an event name that already opens with its league, "GNL S18", says it once
    league && !String(name ?? '').toLowerCase().startsWith(league.toLowerCase()) ? league : null,
    name,
    stage?.name || null,
    playday ? `Round ${playday}` : null,
    mine ? `vs ${opponentOf(series, playerId)?.name ?? 'your opponent'}` : null,
  ].filter(Boolean).join(' - ');
};

// The fields the edit of a published series writes. A captain of the fixture sends these and no other, so the players and the fixture stay an admin's.
const EDIT_FIELDS = ['date_time', 'player1_score', 'player2_score', 'player1_off_race', 'player2_off_race', 'host_player_id'];

/** The body of the series edit: the fields the dialog holds, a blank one as null, and the fantasy mark as a flag.
 *  @param {any} row */
export const seriesEditBody = (row) => ({
  ...Object.fromEntries(EDIT_FIELDS.map((field) => [field, row?.[field] ?? null])),
  is_fantasy_match: !!row?.is_fantasy_match,
});

/** Whether the series holds a result to clear: both scores, a 0-0 of a series never played included.
 *  @param {any} series */
export const holdsResult = (series) => series?.player1_score != null && series?.player2_score != null;

/** What the draw offers on one series box: `report` while it waits for a result, `edit` once it
 *  holds one, or null. Null too while a side is still to be decided, for a free for all lobby,
 *  whose places its organizers enter, and for a walkover or a forfeit, which only they record.
 *  `runs` is an organizer of the event, who acts for either side as an admin does.
 *  @param {any} series
 *  @param {{ id?: number|null, isAdmin?: boolean, runs?: boolean, seats?: { team_id: number, season_id: number }[] }} [viewer] */
/** Whether the viewer vetoes this series from the draw: a side of it, never a runner who
 *  plays neither, while it has no result, on a cup series, whose game 1 is the map the veto
 *  leaves. A GNL series vetoes on its own page.
 *  @param {any} series @param {{ id?: number | null, seats?: any[] }} viewer */
export const vetoOf = (series, viewer = {}) =>
  rulesOf(series?.rules?.map_rules).includes('decider') && reportOf(series, { id: viewer.id ?? null, seats: viewer.seats ?? [], teamIds: viewer.teamIds ?? null }) === 'report';

/** What the draw offers on a free for all lobby: `report` while it waits for its places, `edit`
 *  once it holds them, or null. A player seated in the lobby enters its places, and so does an
 *  organizer or an admin, and in a team free for all every player of a seated team; a lobby
 *  still waiting for a player of the round before offers nothing.
 *  @param {any} series @param {{ id?: number | null, isAdmin?: boolean, runs?: boolean }} [viewer] */
export const lobbyReportOf = (series, viewer = {}) => {
  const seats = series?.sides || [];
  if (!seats.length || series.entrant1_id || series.entrant2_id) return null;
  if (seats.some((seat) => !seat.entrant_id)) return null;
  // a seat of the viewer's own, or of a team the viewer plays in; a Left seat reports nothing
  const seated = viewer.id != null && seats.some((seat) => !seat.left && (seat.user_id === viewer.id || seat.user?.id === viewer.id || (seat.players || []).some((/** @type {any} */ one) => one.id === viewer.id)));
  if (!seated && !viewer.isAdmin && !viewer.runs) return null;
  return holdsResult(series) ? 'edit' : 'report';
};

export const reportOf = (series, viewer = {}) => {
  if (!series || series.sides?.length) return null;
  const named = (side) => series[`player${side}_id`] ?? series[`entrant${side}_id`] ?? series[`team${side}`]?.id;
  if (!named(1) || !named(2)) return null;
  if (series.result_kind && !['played', null].includes(series.result_kind)) return null;
  if (!actsForSeries(series, { ...viewer, isAdmin: !!(viewer.isAdmin || viewer.runs) })) return null;
  return holdsResult(series) ? 'edit' : 'report';
};
