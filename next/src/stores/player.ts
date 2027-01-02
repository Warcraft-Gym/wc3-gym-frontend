/* eslint-disable @typescript-eslint/no-explicit-any */
import { backendUrl, fetchWrapper } from "@/helpers";
import { bnetBack } from "@/helpers/tags.mjs";
import { kept } from "@/helpers/kept.mjs";
import { sharedReadBy } from "@/helpers/shared-read.mjs";

// One row of UserPublic.tags
export type PlayerTag = { id: number; tag: string; verified: boolean; active: boolean; source: string | null; first_seen: string | null; last_seen: string | null };
// An open prompt on the owner's profile: a suggested earlier player, or a tag another login verified
export type LinkPrompt = { id: number; kind: "suggest" | "taken"; tag: string | null; person_id: number | null; name: string | null; seasons: string[] };
// What a merge check answers, each line in plain words
export type MergePreview = { stops: string[]; removes: string[]; moves: string[] };

// The last player row each key answered (a player takes up to three keys) and the last history of each player,
// so a return visit draws at once
const keptPlayers = kept<string, any>(60);
const keptHistories = kept<number, any>(20);

// Every event this player took part in, of every kind, and every opponent they met
const readHistory = (player_id: number) =>
  fetchWrapper.get(`${backendUrl}/users/${player_id}/history`).then((history: any) => {
    keptHistories.set(player_id, history);
    return history;
  });

// The kept answers, read without a request; the reads themselves still ask the backend every time
export const keptPlayer = (key: number | string) => keptPlayers.get(String(key));
export const keptPlayerHistory = (player_id: number) => keptHistories.get(player_id);

const store = {
  async fetchPlayers() {
    return await fetchWrapper.getAll(`${backendUrl}/users`);
  },
  // The users one list filter selects, e.g. "no_discord=true"
  async fetchFilteredPlayers(query: string) {
    return await fetchWrapper.getAll(`${backendUrl}/users?${query}`);
  },
  // The row is kept under the key asked, its id and its battle tag, the keys a profile address holds
  async getPlayer(player_id: number | string) {
    const row = await fetchWrapper.get(`${backendUrl}/users/${encodeURIComponent(player_id)}`);
    for (const key of [player_id, row?.id, row?.battleTag]) if (key != null && key !== "") keptPlayers.set(String(key), row);
    return row;
  },
  // Reads again on every call, which a card needs after a write
  playerHistory: readHistory,
  // The events card and the head to head of one profile open together and share the read that is out
  sharedPlayerHistory: sharedReadBy(readHistory),
  async updatePlayer(player: any) {
    await fetchWrapper.put(`${backendUrl}/users/${player.id}`, player);
  },
  // One request for the whole allocation: the cuts and {player_id: tier}, unlisted players lose theirs
  async updateFantasyTiers(seasonId: number, cuts: any, tiers: any) {
    await fetchWrapper.put(`${backendUrl}/events/${seasonId}/fantasy/tiers`, { cuts, tiers });
  },
  async createPlayer(player: any) {
    await fetchWrapper.post(`${backendUrl}/users`, player);
  },
  // The ban warns on every entrant row of every event; it refuses no signup
  async banPlayer(player_id: number) {
    await fetchWrapper.put(`${backendUrl}/users/${player_id}/ban`);
  },
  async deletePlayer(player_id: number) {
    await fetchWrapper.delete(`${backendUrl}/users/${player_id}`);
  },
  async syncW3CPlayer(player_id: number) {
    return await fetchWrapper.post(`${backendUrl}/users/${player_id}/w3c-sync`);
  },
  // The synced row replaces the one the page holds, or joins the end when the page never read it
  patchPlayers(players: any[], updated: any) {
    const i = players.findIndex((p) => p.id === updated.id);
    return i === -1 ? [...players, updated] : players.map((p) => (p.id === updated.id ? updated : p));
  },
  // The signed-in person's own tags; each answers the whole UserPublic
  async addMyTag(tag: string) {
    return await fetchWrapper.post(`${backendUrl}/users/me/tags`, { tag });
  },
  async makeMyTagActive(tagId: number) {
    return await fetchWrapper.put(`${backendUrl}/users/me/tags/${tagId}/active`);
  },
  async removeMyTag(tagId: number) {
    return await fetchWrapper.delete(`${backendUrl}/users/me/tags/${tagId}`);
  },
  // The owner's open prompts; an answer closes one and answers UserPublic
  async myPrompts() {
    return await fetchWrapper.get(`${backendUrl}/users/me/prompts`);
  },
  async answerPrompt(promptId: number, accept: boolean) {
    return await fetchWrapper.post(`${backendUrl}/users/me/prompts/${promptId}`, { accept });
  },
  // The Blizzard sign-in address that links a Battle.net account; Blizzard comes back to `back`,
  // this page by default. Answers {url}
  async startBnetLink(back: string = bnetBack(window.location.pathname, window.location.search)) {
    return await fetchWrapper.get(`${backendUrl}/users/me/bnet/start?back=${encodeURIComponent(back)}`);
  },
  // Links the Battle.net account the return token names to the signed-in person; answers UserPublic
  async finishBnetLink(token: string) {
    return await fetchWrapper.post(`${backendUrl}/users/me/bnet/finish`, { token });
  },
  // Admin: one tag row to another person, and one person folded into another
  async moveTag(userId: number, tagId: number, toUserId: number) {
    return await fetchWrapper.post(`${backendUrl}/users/${userId}/tags/${tagId}/move`, { to_user_id: toUserId });
  },
  async mergePlayer(userId: number, intoUserId: number, dryRun: boolean) {
    return await fetchWrapper.post(`${backendUrl}/users/${userId}/merge`, { into_user_id: intoUserId, dry_run: dryRun });
  },
  async searchByDiscordId(discordId: string) {
    return await fetchWrapper.post(`${backendUrl}/users/search?query=discordId == ${discordId}`);
  },
};

export const usePlayerStore = () => store;
