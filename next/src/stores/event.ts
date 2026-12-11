/* eslint-disable @typescript-eslint/no-explicit-any */
import { backendUrl, fetchWrapper } from "@/helpers";
import { checkInFor } from "@/helpers/events.mjs";
import { availabilityStore } from "./availability";

// The leagues and their events. A league is what repeats, an event is one run of it,
// and a GNL season is the gnl-kind event of the GNL league. Reads are open, writes admin.
// A read that must not come from a cache: a query no cache holds, and no browser cache either
const freshQuery = (fresh: boolean) => (fresh ? `?t=${Date.now()}` : "");
const freshOptions = (fresh: boolean) => (fresh ? { cache: "no-store" as RequestCache } : undefined);

const store = {
  async fetchLeagues() {
    return await fetchWrapper.get(`${backendUrl}/leagues`);
  },
  // One league answers its own events, newest first, archived KOTH nights left out
  async fetchLeague(league_id: number) {
    return await fetchWrapper.get(`${backendUrl}/leagues/${league_id}?archived=false`);
  },
  async createLeague(league: any) {
    return await fetchWrapper.post(`${backendUrl}/leagues`, league);
  },
  async updateLeague(league_id: number, league: any) {
    return await fetchWrapper.put(`${backendUrl}/leagues/${league_id}`, league);
  },
  // Archived KOTH nights are left out; the KOTH page pages through them with fetchEventsPage
  async fetchEvents(league_id: number | null = null, kind: string | null = null) {
    const filters = ["archived=false", league_id && `league_id=${league_id}`, kind && `kind=${kind}`].filter(Boolean);
    return await fetchWrapper.get(`${backendUrl}/events?${filters.join("&")}`);
  },
  // One page of one kind's events, newest first, with the count of all of them
  async fetchEventsPage(kind: string, limit: number, offset: number) {
    return await fetchWrapper.getPage(`${backendUrl}/events?kind=${kind}&limit=${limit}&offset=${offset}`);
  },
  // `fresh` reads past the edge cache, as a page does right after its own write
  async fetchEvent(event_id: number, fresh = false) {
    return await fetchWrapper.get(`${backendUrl}/events/${event_id}${fresh ? `?t=${Date.now()}` : ""}`);
  },
  async createEvent(event: any) {
    return await fetchWrapper.post(`${backendUrl}/events`, event);
  },
  async updateEvent(event_id: number, event: any) {
    return await fetchWrapper.put(`${backendUrl}/events/${event_id}`, event);
  },
  async deleteEvent(event_id: number) {
    return await fetchWrapper.delete(`${backendUrl}/events/${event_id}`);
  },
  // The stages are written for the whole event at once: their positions must stay 1..n
  async setStages(event_id: number, stages: any) {
    return await fetchWrapper.put(`${backendUrl}/events/${event_id}/stages`, stages);
  },
  // The divisions are written for the whole event at once, in position order
  async setDivisions(event_id: number, divisions: any) {
    return await fetchWrapper.put(`${backendUrl}/events/${event_id}/divisions`, divisions);
  },
  // Cut the entrants into the stored divisions from the MMR of their signup race
  async assignDivisions(event_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/divisions/assign`);
  },
  // the browser keeps this read too, so a read right after a write asks fresh
  async fetchEntrants(event_id: number, fresh = false) {
    return await fetchWrapper.get(`${backendUrl}/events/${event_id}/entrants${freshQuery(fresh)}`, undefined, freshOptions(fresh));
  },
  // Every published event with the caller's own entrant, check-in window and one action
  async myEvents() {
    return await fetchWrapper.get(`${backendUrl}/me/events`);
  },
  // The caller enters the event; the answer carries the eligibility warnings, which never block
  async signUp(event_id: number, body: any) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/entrants`, body);
  },
  // The caller's own rows stay and read withdrawn; a race names one row of a
  // player who entered on more than one
  async withdraw(event_id: number, race: string | null = null) {
    const query = race ? `?race=${encodeURIComponent(race)}` : "";
    return await fetchWrapper.delete(`${backendUrl}/events/${event_id}/entrants/me${query}`);
  },
  // An admin enters any player or team, whether the signups stand open or not
  async addEntrant(event_id: number, entrant: any) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/entrants/admin`, entrant);
  },
  // Another player takes the place, the seed and the series of one who has not played
  async replaceEntrant(event_id: number, entrant_id: number, entrant: any) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/entrants/${entrant_id}/replace`, entrant);
  },
  async removeEntrant(event_id: number, entrant_id: number) {
    return await fetchWrapper.delete(`${backendUrl}/events/${event_id}/entrants/${entrant_id}`);
  },
  // A runner lets a signup in off a cup's waitlist, before the draw
  async admitEntrant(event_id: number, entrant_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/entrants/${entrant_id}/admit`);
  },
  // A runner withdraws one entrant after the draw; on a cup it forfeits every match it still has
  async withdrawEntrant(event_id: number, entrant_id: number) {
    await fetchWrapper.post(`${backendUrl}/events/${event_id}/entrants/${entrant_id}/withdraw`);
  },
  // The caller's own row, or any row for an admin
  // A team cup: a captain signs a team up and invites the rest; each answers their invite
  async signUpTeam(event_id: number, name: string, member_ids: number[]) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/cup-teams`, { name, member_ids });
  },
  async addTeam(event_id: number, name: string, captain_id: number, member_ids: number[]) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/cup-teams/admin`, { name, captain_id, member_ids });
  },
  async acceptInvite(event_id: number, team_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/cup-teams/${team_id}/accept`);
  },
  async declineInvite(event_id: number, team_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/cup-teams/${team_id}/decline`);
  },
  async inviteToTeam(event_id: number, team_id: number, user_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/cup-teams/${team_id}/invites`, { user_id });
  },
  async takeBackInvite(event_id: number, team_id: number, user_id: number) {
    return await fetchWrapper.delete(`${backendUrl}/events/${event_id}/cup-teams/${team_id}/invites/${user_id}`);
  },
  async leaveTeam(event_id: number, team_id: number) {
    return await fetchWrapper.delete(`${backendUrl}/events/${event_id}/cup-teams/${team_id}/members/me`);
  },
  async withdrawTeam(event_id: number, team_id: number) {
    return await fetchWrapper.delete(`${backendUrl}/events/${event_id}/cup-teams/${team_id}`);
  },
  async replaceTeamMember(event_id: number, team_id: number, user_id: number, new_user_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/cup-teams/${team_id}/members/${user_id}/replace`, { user_id: new_user_id });
  },
  // Whether Home offers the cup announcement switch, and where it stands
  async myAnnouncements() {
    return await fetchWrapper.get(`${backendUrl}/me/announcements`);
  },
  // Take or leave the cup announcement role in the guild
  async setMyAnnouncements(subscribed: boolean) {
    return await fetchWrapper.put(`${backendUrl}/me/announcements`, { subscribed });
  },
  // The cup series and lobbies the caller still plays, each with its cup, stage and round
  async myCupSeries() {
    return await fetchWrapper.get(`${backendUrl}/me/cup-series`);
  },
  async myTeamInvites() {
    return await fetchWrapper.get(`${backendUrl}/me/team-invites`);
  },
  // A runner checks every entrant of a cup in at once; a team short of players stays out
  async checkInEveryone(event_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/entrants/checkin-everyone`);
  },
  async checkIn(event_id: number, entrant_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/entrants/${entrant_id}/checkin`);
  },
  // A runner closes the cup's check-in to players by hand, or reopens it; it answers the event
  async closeCheckin(event_id: number, closed: boolean) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/checkin/${closed ? "close" : "reopen"}`);
  },
  // The caller checks in the way the event asks: the event shape posts the entrant row,
  // the round shape answers the next round's availability
  async checkInRow(row: any) {
    const call = checkInFor(row);
    return call.shape === "round" ? await store.answerRound(row, true) : await store.checkIn(call.event_id, call.entrant_id);
  },
  // The caller answers the next round: the check-in says yes, the blocks hint says no
  async answerRound(row: any, available: boolean) {
    return await availabilityStore.setPlayerAvailability({ ...checkInFor(row).answer, available });
  },
  // Move one entrant into a division and mark it placed by hand, so a reassign leaves it
  async placeEntrant(event_id: number, entrant_id: number, placement: any) {
    return await fetchWrapper.put(`${backendUrl}/events/${event_id}/entrants/${entrant_id}`, placement);
  },
  // A cup player's pins: its division, placed by hand, and its seed, which a reshuffle keeps
  async pinEntrant(event_id: number, entrant_id: number, pins: { division_pinned?: boolean; seed_pinned?: boolean }) {
    return await fetchWrapper.put(`${backendUrl}/events/${event_id}/entrants/${entrant_id}/pins`, pins);
  },
  // A cup played over rounds: check a player in for one round, or out again; a runner names the entry
  async checkInLeg(event_id: number, leg_id: number, entrant_id: number | null = null) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/legs/${leg_id}/checkins`, { entrant_id });
  },
  async checkOutLeg(event_id: number, leg_id: number, entrant_id: number | null = null) {
    const query = entrant_id ? `?entrant_id=${entrant_id}` : "";
    return await fetchWrapper.delete(`${backendUrl}/events/${event_id}/legs/${leg_id}/checkins${query}`);
  },
  async checkEveryoneInLeg(event_id: number, leg_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/legs/${leg_id}/checkins/everyone`);
  },
  // The same for one round of a cup over rounds; it answers every round
  async closeLegCheckin(event_id: number, leg_id: number, closed: boolean) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/legs/${leg_id}/checkin/${closed ? "close" : "reopen"}`);
  },
  // A cup's rounds after creation: rename or move one, add one after the last, remove one not drawn
  async updateLeg(event_id: number, leg_id: number, changes: { name?: string | null; starts_at?: string | null }) {
    return await fetchWrapper.put(`${backendUrl}/events/${event_id}/legs/${leg_id}`, changes);
  },
  async addLeg(event_id: number, leg: { name?: string | null; starts_at?: string | null }) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/legs`, leg);
  },
  async removeLeg(event_id: number, leg_id: number) {
    return await fetchWrapper.delete(`${backendUrl}/events/${event_id}/legs/${leg_id}`);
  },
  // Finishing a round counts its places in the overall table; the reopen takes that back
  async finishLeg(event_id: number, leg_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/legs/${leg_id}/finish`);
  },
  async reopenLeg(event_id: number, leg_id: number) {
    return await fetchWrapper.delete(`${backendUrl}/events/${event_id}/legs/${leg_id}/finish`);
  },
  async fetchOverall(event_id: number, fresh = false) {
    return await fetchWrapper.get(`${backendUrl}/events/${event_id}/overall${freshQuery(fresh)}`, undefined, freshOptions(fresh));
  },
  // A cup that repeats on a rule: set it up from a cup, read it, make the cup of a coming day
  async repeatCup(event_id: number, rule: any) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/recurrence`, rule);
  },
  async fetchRecurrences(fresh = false) {
    return await fetchWrapper.get(`${backendUrl}/cup-recurrences${freshQuery(fresh)}`, undefined, freshOptions(fresh));
  },
  async fetchRecurrence(recurrence_id: number, fresh = false) {
    return await fetchWrapper.get(`${backendUrl}/cup-recurrences/${recurrence_id}${freshQuery(fresh)}`, undefined, freshOptions(fresh));
  },
  async updateRecurrence(recurrence_id: number, changes: any) {
    return await fetchWrapper.put(`${backendUrl}/cup-recurrences/${recurrence_id}`, changes);
  },
  async deleteRecurrence(recurrence_id: number) {
    return await fetchWrapper.delete(`${backendUrl}/cup-recurrences/${recurrence_id}`);
  },
  async createOccurrence(recurrence_id: number, on: string) {
    return await fetchWrapper.post(`${backendUrl}/cup-recurrences/${recurrence_id}/occurrences`, { on });
  },
  // The seeds of one stage: mmr, random, or an order of entrant ids for manual
  async setSeeds(event_id: number, stage_id: number, seeds: any) {
    return await fetchWrapper.put(`${backendUrl}/events/${event_id}/stages/${stage_id}/seeds`, seeds);
  },
  // A cup's seeds after its draw: the stage is drawn again from them in the same write; a stage
  // whose series hold results answers 409 until the call confirms
  async redrawSeeds(event_id: number, stage_id: number, seeds: any, confirm = false) {
    return await fetchWrapper.put(`${backendUrl}/events/${event_id}/stages/${stage_id}/seeds/redraw${confirm ? "?confirm=true" : ""}`, seeds);
  },
  async lockSeeds(event_id: number, stage_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/stages/${stage_id}/seeds/lock`);
  },
  // A stage that holds series refuses the unlock until its draw is taken back
  async unlockSeeds(event_id: number, stage_id: number) {
    return await fetchWrapper.delete(`${backendUrl}/events/${event_id}/stages/${stage_id}/seeds/lock`);
  },
  // The rounds and the series of one stage, with the feeder graph the bracket draws. These open
  // reads are cached by the edge and by the browser, so a read right after a write asks fresh:
  // the `t` misses both caches and keeps the bearer, which the edge never caches
  async fetchStage(event_id: number, stage_id: number, fresh = false) {
    return await fetchWrapper.get(`${backendUrl}/events/${event_id}/stages/${stage_id}/series${freshQuery(fresh)}`, undefined, freshOptions(fresh));
  },
  async fetchStandings(event_id: number, stage_id: number, fresh = false) {
    return await fetchWrapper.get(`${backendUrl}/events/${event_id}/stages/${stage_id}/standings${freshQuery(fresh)}`, undefined, freshOptions(fresh));
  },
  // Takes the stage's draw back so the field may change; results answer 409 until the call confirms
  async undrawStage(event_id: number, stage_id: number, confirm = false) {
    return await fetchWrapper.delete(`${backendUrl}/events/${event_id}/stages/${stage_id}/series${confirm ? "?confirm=true" : ""}`);
  },
  // Writes every series of the stage from its seeds, per division
  async generateStage(event_id: number, stage_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/stages/${stage_id}/generate`);
  },
  // Pairs one more round of a stage that draws round by round, per division
  async drawNextRound(event_id: number, stage_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/stages/${stage_id}/rounds`);
  },
  // A KOTH night is an event, so the module owns only these writes
  async openNight(night: any) {
    return await fetchWrapper.post(`${backendUrl}/koth/nights`, night);
  },
  // Deletes the series nobody played, so every series left carries a result
  async closeNight(event_id: number) {
    return await fetchWrapper.post(`${backendUrl}/koth/nights/${event_id}/close`);
  },
  // no id reads the night that takes signups (404 while none is open); fresh adds a query the edge cache pattern misses
  async fetchBoard(night_id: number | null = null, fresh = false) {
    const path = night_id ? `nights/${night_id}/board` : "board";
    return await fetchWrapper.get(`${backendUrl}/koth/${path}${fresh ? `?t=${Date.now()}` : ""}`);
  },
  // Every write below answers the whole board again, so a page never re-reads after one
  async startKothSeries(night_id: number, entrant1_id: number, entrant2_id: number) {
    return await fetchWrapper.post(`${backendUrl}/koth/nights/${night_id}/series`, { entrant1_id, entrant2_id });
  },
  // Every series of the night goes, played or on the table, and every throne empties; signups and the line stay
  async clearKothSeries(night_id: number) {
    return await fetchWrapper.delete(`${backendUrl}/koth/nights/${night_id}/series`);
  },
  // A series already played, winner beat loser, as the newest result; nobody moves in the line. A friendly is not for the crown
  async addKothResult(night_id: number, winner_id: number, loser_id: number, preview = false, friendly = false) {
    return await fetchWrapper.post(`${backendUrl}/koth/nights/${night_id}/results${preview ? "?preview=true" : ""}`, { winner_id, loser_id, friendly });
  },
  // Take a series off the table or remove a played one; a preview answers the board it would give and saves nothing
  async cancelKothSeries(night_id: number, series_id: number, preview = false) {
    return await fetchWrapper.delete(`${backendUrl}/koth/nights/${night_id}/series/${series_id}${preview ? "?preview=true" : ""}`);
  },
  // Enter or change the winner; the crown and the line follow it, and a preview saves nothing
  async setKothWinner(night_id: number, series_id: number, winner: 1 | 2, preview = false) {
    return await fetchWrapper.put(`${backendUrl}/koth/nights/${night_id}/series/${series_id}/result${preview ? "?preview=true" : ""}`, { winner });
  },
  // Moves the MMR band of each bracket and each placed player by the rating he was placed with; a series or a hand placement keeps him
  async setKothBounds(night_id: number, bounds: { division_id: number; lower_bound: number }[]) {
    return await fetchWrapper.put(`${backendUrl}/koth/nights/${night_id}/bounds`, { bounds });
  },
  async setKothQueue(night_id: number, division_id: number, entrant_ids: number[]) {
    return await fetchWrapper.put(`${backendUrl}/koth/nights/${night_id}/brackets/${division_id}/queue`, { entrant_ids });
  },
  // Pass the crown on, or step down with null, which leaves the throne empty
  async setKothCrown(night_id: number, division_id: number, entrant_id: number | null) {
    return await fetchWrapper.put(`${backendUrl}/koth/nights/${night_id}/brackets/${division_id}/crown`, { entrant_id });
  },
  async removeKothEntrant(night_id: number, entrant_id: number) {
    return await fetchWrapper.delete(`${backendUrl}/koth/nights/${night_id}/entrants/${entrant_id}`);
  },
  // Back at the end of the line, without the crown
  async restoreKothEntrant(night_id: number, entrant_id: number) {
    return await fetchWrapper.post(`${backendUrl}/koth/nights/${night_id}/entrants/${entrant_id}/restore`);
  },
  // Takes the row off the record of the night; a row that is a side of a series stays
  async eraseKothEntrant(night_id: number, entrant_id: number) {
    return await fetchWrapper.post(`${backendUrl}/koth/nights/${night_id}/entrants/${entrant_id}/erase`);
  },
  // One race row to another bracket by hand; it stands last there
  async moveKothEntrant(night_id: number, entrant_id: number, division_id: number) {
    return await fetchWrapper.put(`${backendUrl}/koth/nights/${night_id}/entrants/${entrant_id}/bracket`, { division_id });
  },
  // Moves the top entrants of a finished stage into the next stage
  async advanceStage(event_id: number, stage_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/stages/${stage_id}/advance`);
  },
  // A runner writes a cup series' result; a cleared score reopens the bracket below, and force allows it past a later result
  async scoreSeries(series_id: number, scores: any, force = false) {
    const query = force ? "?force=true" : "";
    return await fetchWrapper.put(`${backendUrl}/cup-series/${series_id}${query}`, scores);
  },
  // Where every seat of a free for all lobby finished; a lobby plays one game
  async setPlaces(series_id: number, places: any) {
    return await fetchWrapper.put(`${backendUrl}/cup-series/${series_id}/places`, { places });
  },
  // A runner plays a lobby on another map of the pool, or takes its places back with the seats they sent on
  async setLobbyMap(series_id: number, map_id: number) {
    return await fetchWrapper.put(`${backendUrl}/cup-series/${series_id}/lobby-map`, { map_id });
  },
  async clearLobby(series_id: number) {
    return await fetchWrapper.delete(`${backendUrl}/cup-series/${series_id}/result`);
  },
  // Moves one entrant to another unplayed lobby of the round in one write; answers both lobbies
  async moveSeat(series_id: number, entrant_id: number, to_series_id: number) {
    return await fetchWrapper.post(`${backendUrl}/cup-series/${series_id}/move`, { entrant_id, to_series_id });
  },
  // Closes the event: the table of its last stage becomes the places it awards
  async finishEvent(event_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/finish`);
  },
  // Takes the close back: the event reads by its series again and its places go
  async reopenEvent(event_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/reopen`);
  },
  // The series one fixture holds, with the event that runs it. A fixture plays one
  // stage, so the first stage that answers it is the one it belongs to. A GNL season
  // draws its fixtures on its own pages and answers no rows here.
  async fetchFixture(event_id: number, match_id: number) {
    const event = await fetchWrapper.get(`${backendUrl}/events/${event_id}`);
    if (event.kind === "gnl") return { event, series: [] };
    for (const stage of event.stages || []) {
      const drawn = await store.fetchStage(event.id, stage.id).catch(() => null);
      const rows = (drawn?.series || []).filter((row: any) => row.match_id === match_id);
      if (rows.length) return { event, stage, series: rows };
    }
    return { event, series: [] };
  },
  // The maps an event's series veto from, in order; the whole pool is written at once
  async setEventPool(event_id: number, map_ids: number[]) {
    return await fetchWrapper.put(`${backendUrl}/events/${event_id}/maps`, { map_ids });
  },
  // The events the caller runs, newest first, drafts included
  async myOrganizedEvents() {
    return await fetchWrapper.get(`${backendUrl}/me/organized-events`);
  },
  // A member asks to become an organizer; an admin answers on the access page
  async requestOrganizer(note: string | null) {
    return await fetchWrapper.post(`${backendUrl}/organizers/requests`, { note: note || null });
  },
  // Who runs one event; an open read, so the event page names its organizers
  async fetchEventOrganizers(event_id: number) {
    return await fetchWrapper.get(`${backendUrl}/events/${event_id}/organizers`);
  },
  // The players a runner may add: a name or Discord tag holding the text, ten at most; a guarded read
  async organizerCandidates(event_id: number, q: string) {
    return await fetchWrapper.get(`${backendUrl}/events/${event_id}/organizer-candidates?q=${encodeURIComponent(q)}`);
  },
  async addEventOrganizer(event_id: number, discord_id: string, name = "") {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/organizers`, { discord_id, name });
  },
  async removeEventOrganizer(event_id: number, discord_id: string) {
    return await fetchWrapper.delete(`${backendUrl}/events/${event_id}/organizers/${discord_id}`);
  },
  // Calls the event off: it reads finished and pays no place; a reopen takes it back
  async cancelEvent(event_id: number) {
    return await fetchWrapper.post(`${backendUrl}/events/${event_id}/cancel`);
  },
  // A series no game was played for: a walkover or a forfeit, with the side that takes it
  async awardSeries(series_id: number, result_kind: string, winner: any) {
    return await fetchWrapper.put(`${backendUrl}/series/${series_id}/result-kind`, { result_kind, winner });
  },
  // The same for a cup's series, which its runners record on the cup's own route
  async awardCupSeries(series_id: number, result_kind: string, winner: any) {
    return await fetchWrapper.put(`${backendUrl}/cup-series/${series_id}/result-kind`, { result_kind, winner });
  },
};

export const useEventStore = () => store;
