---
type: Page
title: Site admin
description: The settings, the Discord role bindings, the admin list, the map catalogue and the user guide.
resource: ../../../next/src/app/(app)/config/ConfigView.tsx
tags: [pages]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-27T16:30:00Z }
sources:
  - id: config
    resource: ../../../next/src/app/(app)/config/ConfigView.tsx
    title: The settings
  - id: roles
    resource: ../../../next/src/app/(app)/config/discord-roles/DiscordRolesView.tsx
    title: The Discord role bindings
  - id: access
    resource: ../../../next/src/app/(app)/config/access/AccessView.tsx
    title: The admin list
  - id: maps
    resource: ../../../next/src/app/(app)/maps/MapsView.tsx
    title: The map catalogue
  - id: guide
    resource: ../../../next/src/app/(app)/user-guide/UserGuideView.tsx
    title: The user guide page
  - id: store
    resource: ../../../next/src/stores/config.ts
    title: Every config write
---

# Routes

| Path | Lowest role | View |
|---|---|---|
| `/config` | admin | `ConfigView` |
| `/config/discord-roles` | admin | `DiscordRolesView` |
| `/config/access` | admin | `AccessView` |
| `/maps` | admin | `MapsView` |
| `/user-guide` | admin | `UserGuideView` |

# What it does

**Settings (`/config`).** One form over the settings the backend stores, in groups: the W3Champions season and API URL; the current GNL season; whether fantasy team creation is enabled; the fantasy bet points (fixed or a minimum and a maximum); the Discord invite URL and the bot's channel ids (results, content); the cup announcement channel id and the announcement role id, which members take on Home; and the KOTH Nightbot token, which the server makes: with no token the section says so and offers "Generate token"; with one it shows the token hidden as text, never as a field, copied with one button and replaced with another. Under it the chat command block says what players type, `!kothsignup` then a battle tag and an optional race, and how to install it: copy the message, add the custom command `!kothsignup` with it in the Nightbot dashboard or edit the one already there, and paste the new message into that command after a new token, never into chat, because the message holds the token. The message box masks the token until the eye shows it, and "Copy message" copies it with the real token. Save writes the changed settings.

**Discord roles (`/config/discord-roles`).** One season's role rules, read from `GET /config/discord-roles?season_id=`. The season picker opens on the season automatic sync follows, else the current GNL season. The rules come in three sections: the season role, one row per team of the season, and the fantasy league. A row holds its role picker, a type-ahead list of the roles the bot can manage that marks a role another rule of the season uses and offers "No role" to take the rule away, and chips for who gets the role, who loses it and who can't be reached, or "In sync". The rule's name or its chips open a dialog with everyone the rule concerns, one row each with who gets the role, who loses it and why, who has it already and who can't be reached and why, a search on the name or Discord id, a filter chip per status with its count, and "Sync this rule". "Sync all" opens the season's overview, a table of each rule's gets and loses with the totals, and "Apply" sends one sync per rule with a change, showing which rule it is on, then the changes made and any Discord refused. The automatic sync switch writes the `discord_role_sync_season` setting: on for the open season, which turns it off for any other, or off. Without a bot token the page says Discord is not connected and the sync buttons are off. The page works on a phone: the rows wrap and the dialogs fill the screen.

**Access (`/config/access`).** The gym admins: the player, when granted, and the source, app or environment. "Add admin" takes a player from the list or a Discord id. An app-granted admin can be removed; an admin cannot remove their own row. Under the admins, "Event Organizers": the requests members sent, each with its note and whether the account has a player profile, answered with "Approve" (`POST /organizers/requests/{discord_id}/approve`) or "Decline"; then every organizer with the date of the grant and the count of cups they run, and "Revoke" (`DELETE /organizers/{discord_id}`). "Add organizer" takes a player through `OrganizerPicker`, which searches the player base by name or Discord tag (`GET /organizers/candidates?q=`, ten at most, past the accounts holding a grant), and writes `POST /organizers`.

**Maps (`/maps`).** Every map as a card with its picture, its short name and the modes it is played as ("1v1 · 2v2", or "No mode set"). Add a map (name, short name, "Played as" 1v1 to 8v8 and FFA, picture), edit one, delete one, and import the W3Champions ladder pool, which names the mode of its ladder and says when a map site could not be reached. "Import from a map site" opens `MapSourceImportDialog`: pick a site (it opens on the first the backend lists), search it or narrow it with "Played as", which offers the modes its rows hold, tick maps, and set what each is played as, prefilled from what the site suggests. A row says when the map is already in the app, picked rows stay picked and in sight across searches and filters, and the dialog ends on the credit the site asks for. "Import N maps" sends 10 maps per call with a progress bar, and what is already in stays out of a retry. A site that lists no pictures says they come in with the import. A map that came in without a picture is named in a note, and the dialog stays open on it.

**User guide (`/user-guide`).** The admin guide `ADMIN_UI_USER_GUIDE.md`, rendered from the repository file.

# Writes

| Store action | Route |
|---|---|
| `config.updateSettings` | `PUT /config/settings` |
| `config.generateKothNightbotToken` | `POST /config/koth/nightbot-token` |
| `config.syncDiscordSeasonRoles` | `POST /config/discord-roles/sync` with `season_id`, and `binding_ids` for one rule |
| `config.setDiscordSyncSeason` | `PUT /config/settings` with `discord_role_sync_season`, a season id or empty for off |
| `config.createDiscordRoleBinding` | `POST /config/discord-role-bindings` with `kind`, `season_id`, `team_id` and `discord_role` |
| `config.updateDiscordRoleBinding` | `PUT /config/discord-role-bindings/{id}` with `discord_role` |
| `config.deleteDiscordRoleBinding` | `DELETE /config/discord-role-bindings/{id}` |
| `config.addAdmin` | `POST /config/admins` |
| `config.removeAdmin` | `DELETE /config/admins/{discord_id}` |
| `config.fetchOrganizers` | `GET /organizers` |
| `config.organizerCandidates` | `GET /organizers/candidates?q=` |
| `config.addOrganizer` | `POST /organizers` |
| `config.removeOrganizer` | `DELETE /organizers/{discord_id}` |
| `config.fetchOrganizerRequests` | `GET /organizers/requests` |
| `config.approveOrganizer` | `POST /organizers/requests/{discord_id}/approve` |
| `config.declineOrganizer` | `POST /organizers/requests/{discord_id}/decline` |
| `map.createMap` | `POST /maps` |
| `map.updateMap` | `PUT /maps/{id}` |
| `map.uploadMapImage` | `POST /maps/{id}/image` |
| `map.deleteMap` | `DELETE /maps/{id}` |
| `map.importLadderMaps` | `POST /maps/ladder-import` |
| `map.fetchMapSources` | `GET /maps/sources` |
| `map.fetchSourceMaps` | `GET /maps/sources/{key}?q=` |
| `map.importSourceMaps` | `POST /maps/sources/{key}` |

# Rules

- The settings keys and the roles are the backend's: [the backend contract](../concepts/backend-contract.md).
- An admin may view the app as a lower role from the app bar: [session and auth](../concepts/session-and-auth.md).
- A dialog that deletes something wears the error colour; every colour is a token: [colours are tokens, in one file](../decisions/design-tokens-only.md).
