// The pure parts of the home hub: the panel order, the member's season and rounds, the captain row, the series groups, and the events side.
import { DateTime } from 'luxon';
import { record } from './figures.mjs';
import { local, timeMissing } from './schedule.mjs';
import { rulesOf } from './map-order.mjs';
import { isUnscored } from './season-phase.mjs';
import { isLobby } from './stage-view.mjs';
import { myNight } from './koth.mjs';
import { modeLabel } from './event-labels.mjs';
import { gmt } from './timezone.mjs';

/** The CSS order of each Home panel. One order drives both layouts: the phone stack, and the panels
 *  inside each desktop column, where the GNL panels stand on the left and the events on the right.
 *  On a phone the member's own season and own events come first, then what is coming up. */
export const PANEL_ORDER = { games: 1, mine: 2, next: 3, recent: 4, upcoming: 5, fantasy: 6 };

// The kinds of event the events side lists; a GNL season sits in My Season, a KOTH night on its own page
const EVENT_KINDS = ['cup', 'signup'];

// A start that sorts an event with no date last
const startKey = (value) => String(value ?? '9999');

/** The cups and sign-up lists the member may still enter, soonest first. One the member joined or
 *  is invited to is in My events instead. One they run stays here until they sign up for it, since
 *  an organizer may play their own cup; My events lists it too, for the run page.
 *  @param {any[]} [rows] the GET /me/events rows @param {any[]} [cards] the cards of myEventCards */
export const upcomingEvents = (rows = [], cards = []) => {
  const skip = new Set(cards.filter((card) => card.row || card.invite).map((card) => Number(card.id)));
  return rows
    .filter((row) => EVENT_KINDS.includes(row.kind) && row.action === 'sign_up' && !row.joined && !skip.has(Number(row.id)))
    .sort((a, b) => startKey(a.start).localeCompare(startKey(b.start)));
};

/** The member's own events, one card each: the cups and lists they play in, alone or in a cup team,
 *  tonight's KOTH night, the cups whose team invited them, and the events they run. A KOTH league
 *  runs one night after another, so only tonight's night takes a card. Each card carries the matches and
 *  lobbies still to play, the check-in and the invite, and the link in: the player's page, or the
 *  run page for an organizer. A card with something to do comes first, then the soonest.
 *  @param {{ events?: any[], organized?: any[], invites?: any[], series?: any[] }} sources
 *    the GET /me/events, /me/organized-events, /me/team-invites and /me/cup-series answers */
export const myEventCards = ({ events = [], organized = [], invites = [], series = [] } = {}) => {
  const cards = new Map();
  const card = (id, fields) => {
    const key = Number(id);
    const known = cards.get(key) ?? { id: key, name: null, kind: null, start: null, row: null, organizer: false, invite: null, series: [] };
    cards.set(key, { ...known, ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null)) });
  };
  const night = myNight(events);
  for (const row of events) {
    if (row.kind === 'gnl' || !row.joined || row.phase === 'finished') continue;
    if (row.kind === 'koth' && row.id !== night?.id) continue;
    card(row.id, { name: row.name, kind: row.kind, start: row.start, row });
  }
  for (const event of organized) {
    if (event.state === 'finished' || event.phase === 'finished' || event.state === 'closed') continue;
    // a draft has no /me/events row, so its format chip reads the event itself
    card(event.id, { name: event.name, kind: event.kind, start: event.starts_at ?? event.start_date ?? null, organizer: true, draft: event.published === false, team_size: event.team_size, ffa: event.ffa, custom_game: event.custom_game });
  }
  for (const invite of invites) {
    // a player who already plays the cup in a team reads that team, not the invite
    if (cards.get(Number(invite.event_id))?.row?.cup_team) continue;
    card(invite.event_id, { name: invite.event_name, invite });
  }
  for (const one of series) {
    card(one.event_id, { name: one.event_name });
    cards.get(Number(one.event_id)).series.push(one);
  }
  const todo = (one) => one.series.length > 0 || !!one.invite || one.row?.action === 'check_in';
  // a cup team that waits for invited players: how many accepted, of the team size
  const waiting = (row) => {
    const size = Number(row?.team_size) || 0;
    const players = row?.cup_team?.players ?? size;
    return size && players < size ? { players, size } : null;
  };
  return [...cards.values()]
    .map((one) => {
      const row = one.row ?? events.find((event) => Number(event.id) === one.id) ?? null;
      return {
        ...one,
        format: modeLabel(row ?? one),
        role: one.organizer ? 'organizer' : row?.cup_team ? 'team' : one.row ? 'player' : one.invite ? 'invited' : 'player',
        team: row?.cup_team ?? null,
        checkIn: one.row?.action === 'check_in',
        checkedIn: !!one.row?.checked_in_at,
        waiting: waiting(one.row),
        to: one.organizer ? `/events/${one.id}/admin` : `/events/${one.id}`,
        todo: todo(one),
      };
    })
    .sort((a, b) => Number(b.todo) - Number(a.todo) || startKey(a.start).localeCompare(startKey(b.start)));
};

/** One open cup series as My events lists it: where it sits, who plays it, and what the member does.
 *  A lobby reports its places; a series with a veto offers it before its result.
 *  @param {any} one a GET /me/cup-series row */
export const cupSeriesLine = (one) => {
  const box = one?.series ?? {};
  const lobby = isLobby(box);
  const round = one?.round_name || (one?.round_number ? `Round ${one.round_number}` : null);
  const sides = lobby
    ? `${box.sides.length} in the lobby${box.lobby_map?.name ? ` · ${box.lobby_map.name}` : ''}`
    : [box.player1?.name || box.team1?.name, box.player2?.name || box.team2?.name].map((name) => name || 'To be decided').join(' vs ');
  return {
    where: [one?.stage_name, round].filter(Boolean).join(' · '),
    sides,
    lobby,
    // a cup series vetoes first: game 1 plays the map the veto leaves
    veto: !lobby && rulesOf(box.rules?.map_rules).includes('decider'),
  };
};

/** When a series row reads: its local day and time, "Started HH:mm" once its time has passed, or no time.
 *
 *  A series with no time that is already scored never had one written down,
 *  and the seasons imported from the old league sheets hold many of those, so
 *  it reads "Not recorded" rather than promising a booking.
 *  @param {any} row @param {*} [now] */
export const seriesWhen = (row, now = DateTime.now()) => {
  if (!row?.date_time) return timeMissing(row, 'No time booked');
  const at = local(row.date_time);
  return at < now ? `Started ${at.toFormat('HH:mm')}` : at.toFormat('ccc d LLL, HH:mm');
};

/** The zone a series time reads in, as its offset at the series' own instant, "GMT+1", "GMT−3:30" or "GMT",
 *  so daylight saving moves it with the date; '' for a row with no time and for a played series, which prints its day alone.
 *  @param {any} row @param {string} [zone] the reader's zone, else the zone of this browser */
export const seriesZone = (row, zone) => {
  // a played series prints its day alone, and a day carries no zone
  if (!row?.date_time || !isUnscored(row)) return '';
  const at = zone ? local(row.date_time).setZone(zone) : local(row.date_time);
  return at.isValid ? gmt(at.offset) : '';
};

/** The day a recorded series was played on the reader's clock, "Sat 12 Dec", with the year when it is not this year.
 *  @param {any} row @param {*} [now] */
export const playedDay = (row, now = DateTime.now()) => {
  if (!row?.date_time) return timeMissing(row, 'No time booked');
  const at = local(row.date_time);
  return at.toFormat(at.year === now.year ? 'ccc d LLL' : 'ccc d LLL yyyy');
};

// Upcoming Series shows five series at most; "All upcoming" holds the rest
const MAX_NEXT = 5;

/** The groups of Upcoming Series: the cast series to play, then the next series that group does not hold,
 *  five in all. Each list keeps the order the GET /home/series answer serves.
 *  @param {any[]} [next] @param {any[]} [castsUpcoming] */
export const seriesGroups = (next = [], castsUpcoming = []) => {
  const casts = castsUpcoming.slice(0, MAX_NEXT);
  const cast = new Set(casts.map((row) => Number(row.id)));
  return {
    casts,
    next: next.filter((row) => !cast.has(Number(row.id))).slice(0, MAX_NEXT - casts.length),
  };
};

/** The groups of Recent Series: the newest played series, then the newest recordings that group does not hold.
 *  Each list keeps the order the GET /home/series answer serves.
 *  @param {any[]} [recent] @param {any[]} [castsRecent] */
export const recentGroups = (recent = [], castsRecent = []) => {
  const listed = new Set(recent.map((row) => Number(row.id)));
  return { completed: recent, vods: castsRecent.filter((row) => !listed.has(Number(row.id))) };
};

/** What a recent row draws: the day it was played, the name of the toggle that opens it, which starts with
 *  that day and names the series, the name of the button that shows the result, the result in pairing order,
 *  "Ann 2 – 1 Bob", or null while there is none, and the most games the series can hold, which the replays list.
 *  @param {any} row @param {*} [now] */
export const recentRow = (row, now = DateTime.now()) => {
  const day = playedDay(row, now);
  const [one, two] = [1, 2].map((side) => row?.[`player${side}`]?.name ?? row?.[`team${side}`]?.name ?? 'To be decided');
  return {
    day,
    label: `${day}, details of ${one} vs ${two}`,
    reveal: `Show result of ${one} vs ${two}`,
    result: row && !isUnscored(row) ? `${one} ${row.player1_score} – ${row.player2_score} ${two}` : null,
    games: Number(row?.games) || 3,
  };
};

/** What one game's button of a recent row gives once clicked: its stored file, or the words the Discord result
 *  card prints for it, "Game not played" past the games the score adds up to, else "No replay saved".
 *  @param {any} row @param {number} game @param {any[]} [replays] the GET /series/{id}/replays answer */
export const gameFile = (row, game, replays = []) => {
  const stored = replays.find((replay) => Number(replay.game_no) === game);
  if (stored) return { url: stored.url, note: null };
  // a series with no score names no games played, so a missing file is never called a game not played
  const played = isUnscored(row ?? {}) ? Infinity : Number(row.player1_score) + Number(row.player2_score);
  return { url: null, note: game > played ? 'Game not played' : 'No replay saved' };
};

/** Where the member stands in the current season, from its /me seasons row: on a team ('playing'),
 *  signed up and waiting for the draft ('waiting'), or not in it ('not_in').
 *  @param {any} entry */
export const seasonState = (entry) => (entry?.team ? 'playing' : entry?.signed_up ? 'waiting' : 'not_in');

// The season fields a /me seasons row carries; its signed_up, team and captain are the member's own
const ME_SEASON_FIELDS = ['id', 'name', 'league_short_name', 'phase', 'signups_open', 'scheduling_enabled', 'checkin_days', 'start_date', 'end_date'];

/** The current season Home follows: its fresh /me row over its published list row, else its list row, else the latest season.
 *  @param {any[]} [seasons] the season list, oldest first @param {any} [me] the GET /me answer */
export const homeSeason = (seasons = [], me = null) => {
  const id = Number(me?.season_id);
  const listed = seasons.find((season) => Number(season.id) === id);
  const fresh = (me?.seasons ?? []).find((season) => Number(season.id) === id);
  // the list decides which seasons a member may see, so /me only freshens a published row it holds
  if (!listed || listed.published === false || !fresh) return listed ?? seasons[seasons.length - 1] ?? null;
  return { ...listed, ...Object.fromEntries(ME_SEASON_FIELDS.filter((key) => key in fresh).map((key) => [key, fresh[key]])) };
};

/** The round cards of a season as Home lists them: the rounds still to play in round order, the one
 *  in play first, then the rounds played, the most recent first.
 *  @param {any[]} [cards] the cards of roundCards */
export const homeRounds = (cards = []) => ({
  ahead: cards.filter((card) => !card.over),
  played: cards.filter((card) => card.over).reverse(),
});

/** The score of a played series read from one player's side: his own score first, whether he won,
 *  and the sentence a screen reader gets. Null while the series carries no result.
 *  @param {any} series @param {number|null} [playerId] */
export const ownScore = (series, playerId = null) => {
  if (!series || isUnscored(series)) return null;
  const mine = series.player1_id === playerId;
  const my = (mine ? series.player1_score : series.player2_score) ?? 0;
  const theirs = (mine ? series.player2_score : series.player1_score) ?? 0;
  const text = record(my, theirs) ?? `${my} – ${theirs}`;
  const word = my > theirs ? 'Won' : my < theirs ? 'Lost' : 'Drew';
  return { text, won: my > theirs, lost: my < theirs, label: `${word} ${text}` };
};

/** A captain's fixtures, split by where Home offers them: every fixture of his team in the current
 *  season goes on its round in My Season, and the next fixture to draft of every other event goes
 *  in Upcoming Series, naming its event. A backend that answers no list yet gives the one fixture.
 *  @param {any[]} [events] the GET /me/events rows @param {number|null} [seasonId] the current season */
export const seasonFixtures = (events = [], seasonId = null) => {
  const own = seasonId == null ? null : (events.find((row) => Number(row.id) === Number(seasonId)) ?? null);
  return {
    matches: own?.captain_matches ?? (own?.captain_fixture ? [own.captain_fixture] : []),
    others: events.filter((row) => row.captain_fixture && row !== own).map((row) => ({ ...row.captain_fixture, event: row.name })),
  };
};

/** One round's fixture of the captain's team as My Season shows it: the team it meets, how far its
 *  series are, and the match page, which opens on the plan while the round has places left.
 *  @param {any} fixture a captain_matches row @param {number|null} [teamId] the team his seat names */
export const teamMatch = (fixture, teamId = null) => {
  if (!fixture) return null;
  const { published = 0, drafted = 0, played = 0, series_per_round: places } = fixture;
  const parts = [published ? `${published} of ${places} published` : 'No series published yet'];
  if (drafted) parts.push(`${drafted} in draft`);
  if (published) parts.push(played >= published ? 'all played' : `${played} played`);
  const side = (team) => teamId != null && Number(team?.id) === Number(teamId);
  return {
    opponent: side(fixture.team1) ? fixture.team2 : side(fixture.team2) ? fixture.team1 : null,
    status: parts.join(' · '),
    to: `/match/${fixture.match_id}`,
  };
};

/** The fixture row a captain still has to draft: when its round runs, how much of it is drafted,
 *  and the page that drafts it. Null for an event that hands in no fixture.
 *  @param {any} fixture the captain_fixture of a GET /me/events row @param {*} [today] */
export const captainRow = (fixture, today = DateTime.now()) => {
  if (!fixture) return null;
  const start = fixture.round_start ? DateTime.fromISO(fixture.round_start) : null;
  const ahead = start?.isValid && start.startOf('day') > today.startOf('day');
  const drafted = fixture.drafted ?? 0;
  return {
    when: ahead ? `Round ${fixture.playday} opens ${start.toFormat('ccc d LLL')}` : `Round ${fixture.playday}`,
    drafted: drafted ? `${drafted} of ${fixture.series_per_round} pairings drafted` : 'No pairing drafted yet',
    to: `/match/${fixture.match_id}`,
  };
};

/** Where a GET /home/series row sits: "GNL · Season 19 · Group stage · Round 3". It takes the middle
 *  dot of eventLabel, so one hub screen names an event one way. A part the row leaves out takes no
 *  separator, and an event name that opens with its league says it once.
 *  @param {any} row */
export const rowContext = (row) => {
  const event = String(row?.event ?? '');
  const league = row?.league && !event.toLowerCase().startsWith(String(row.league).toLowerCase()) ? row.league : null;
  return [league, row?.event, row?.stage, row?.round].filter(Boolean).join(' · ');
};
