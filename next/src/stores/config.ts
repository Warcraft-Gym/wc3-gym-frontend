/* eslint-disable @typescript-eslint/no-explicit-any */
import { backendUrl, fetchWrapper } from "@/helpers";

const store = {
  async fetchSettings() {
    const response = await fetchWrapper.get(`${backendUrl}/config/settings`);
    return response.settings || [];
  },
  async fetchW3cConfig() {
    return await fetchWrapper.get(`${backendUrl}/config/w3c`);
  },
  async fetchSetting(key: string) {
    return await fetchWrapper.get(`${backendUrl}/config/settings/${key}`);
  },
  async updateSettings(settingsObj: any) {
    return await fetchWrapper.put(`${backendUrl}/config/settings`, { settings: settingsObj });
  },
  async fetchKothNightbotToken() {
    return await fetchWrapper.get(`${backendUrl}/config/koth/nightbot-token`);
  },
  // Every rule a season can have, and who a sync of each gives the role, takes it from or cannot reach
  async fetchDiscordSeasonRoles(seasonId: number) {
    return await fetchWrapper.get(`${backendUrl}/config/discord-roles?season_id=${seasonId}`);
  },
  // Without bindingIds every rule of the season that has a role
  async syncDiscordSeasonRoles(seasonId: number, bindingIds?: number[]) {
    return await fetchWrapper.post(`${backendUrl}/config/discord-roles/sync`, { season_id: seasonId, binding_ids: bindingIds ?? null });
  },
  // The one season automatic sync follows; null turns it off
  async setDiscordSyncSeason(seasonId: number | null) {
    return await fetchWrapper.put(`${backendUrl}/config/settings`, { settings: { discord_role_sync_season: seasonId === null ? "" : String(seasonId) } });
  },
  async fetchAdmins() {
    return await fetchWrapper.get(`${backendUrl}/config/admins`);
  },
  async addAdmin({ discord_id, name }: { discord_id: string; name: string }) {
    return await fetchWrapper.post(`${backendUrl}/config/admins`, { discord_id, name });
  },
  async removeAdmin(discord_id: string) {
    await fetchWrapper.delete(`${backendUrl}/config/admins/${discord_id}`);
  },
  // Organizers create cups and run the ones they hold a row of; members ask, an admin answers
  async fetchOrganizers() {
    return await fetchWrapper.get(`${backendUrl}/organizers`);
  },
  // The players an admin may grant: a name or Discord tag holding the text, ten at most
  async organizerCandidates(q: string) {
    return await fetchWrapper.get(`${backendUrl}/organizers/candidates?q=${encodeURIComponent(q)}`);
  },
  async addOrganizer({ discord_id, name }: { discord_id: string; name: string }) {
    return await fetchWrapper.post(`${backendUrl}/organizers`, { discord_id, name });
  },
  async removeOrganizer(discord_id: string) {
    await fetchWrapper.delete(`${backendUrl}/organizers/${discord_id}`);
  },
  async fetchOrganizerRequests() {
    return await fetchWrapper.get(`${backendUrl}/organizers/requests`);
  },
  async approveOrganizer(discord_id: string) {
    return await fetchWrapper.post(`${backendUrl}/organizers/requests/${discord_id}/approve`);
  },
  async declineOrganizer(discord_id: string) {
    await fetchWrapper.post(`${backendUrl}/organizers/requests/${discord_id}/decline`);
  },
  async fetchDiscordGuildRoles() {
    return await fetchWrapper.get(`${backendUrl}/config/discord-guild-roles`);
  },
  // A rule of one season: kind, season_id, team_id for a team rule, and the role
  async createDiscordRoleBinding(binding: { kind: string; season_id: number; team_id: number | null; discord_role: string }) {
    return await fetchWrapper.post(`${backendUrl}/config/discord-role-bindings`, binding);
  },
  // A rule keeps its season, kind and team; only its role changes
  async updateDiscordRoleBinding(id: number, discord_role: string) {
    return await fetchWrapper.put(`${backendUrl}/config/discord-role-bindings/${id}`, { discord_role });
  },
  async deleteDiscordRoleBinding(id: number) {
    await fetchWrapper.delete(`${backendUrl}/config/discord-role-bindings/${id}`);
  },
  async generateKothNightbotToken() {
    return await fetchWrapper.post(`${backendUrl}/config/koth/nightbot-token`, {});
  },
};

export const useConfigStore = () => store;
