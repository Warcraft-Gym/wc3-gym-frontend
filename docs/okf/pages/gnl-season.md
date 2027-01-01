---
type: Page
title: The GNL season
description: The seasons list, one season with its rounds and matches, the draft, the season maps and the achievement rules.
resource: ../../../next/src/app/(app)/seasons/SeasonsView.tsx
tags: [pages, events]
generated: { by: claude-code/claude-opus-5-6, at: 2027-01-01T20:00:00Z }
sources:
  - id: seasons
    resource: ../../../next/src/app/(app)/seasons/SeasonsView.tsx
    title: The seasons list
  - id: wizard
    resource: ../../../next/src/app/(app)/seasons/_wizard/SeasonWizardDialog.tsx
    title: The season wizard
  - id: season
    resource: ../../../next/src/app/(app)/seasons/[id]/SeasonDetailsView.tsx
    title: One season
  - id: assign
    resource: ../../../next/src/app/(app)/seasons/[id]/assign/SeasonTeamAssignView.tsx
    title: The draft
  - id: maps
    resource: ../../../next/src/app/(app)/seasons/[id]/maps/SeasonMapsView.tsx
    title: The season maps
  - id: achievements
    resource: ../../../next/src/app/(app)/seasons/[id]/achievements/SeasonAchievementsView.tsx
    title: The achievement rules
  - id: store
    resource: ../../../next/src/stores/season.ts
    title: Every season write
  - id: event-store
    resource: ../../../next/src/stores/event.ts
    title: The event read and the stage write the season dialog makes
---

# Routes

| Path | Lowest role | View |
|---|---|---|
| `/seasons` | admin | `SeasonsView` |
| `/seasons/:id` | member | `SeasonDetailsView` |
| `/seasons/:id/assign` | captain (every write is admin) | `SeasonTeamAssignView` |
| `/seasons/:id/maps` | admin | `SeasonMapsView` |
| `/seasons/:id/achievements` | admin | `SeasonAchievementsView` |

`:id` is the season slug; a bare id still resolves.

# What it does

A GNL season is the GNL-kind event of the GNL league. It keeps these pages of its own; the event page links to them.

**Seasons (`/seasons`).** One row per season: name, rounds, pick and ban order, series per fixture, and the phase (open, commenced, overdue, complete), with a warning mark on an overdue season and a chip that counts the series with no result, which opens the season with that list. A row opens the season. An admin creates a season in the season wizard, see below, and edits one with the pencil button on its row, which opens the same wizard. The row menu closes the season, exports it as a spreadsheet and deletes it. Only the close completes a season: one with every series scored stays commenced, and one past its end date reads overdue. "Close Season" asks first, names the count of series with no result when there is one, and writes `POST /events/{id}/finish`. On a complete season the same place reads "Reopen Season" and writes `POST /events/{id}/reopen`. A panel imports a season from a spreadsheet, by season name or id.

**The season wizard.** "Add New Season" and the row's pencil open one wizard, a large dialog that fills a phone screen (Full). Its steps are General, Teams, Captains & rosters, Matchups, Maps and Round maps; the Round maps step shows only while the season's map rules use the fixed map, and a season with no rules does. A step opens once every step before it is answered, so an edit can go straight to any step. Nothing of the season is written before a save button, and every step has one: "Create season" for a new season, "Save changes" for an edit. A new season saved before its last step is finished in the edit. A save opens the first step that still blocks and names its problem. Closing a wizard with changes asks first.

- **General** takes the name, the number of rounds, the start and end date, the series per fixture, the score system (standard or helpstone), the Discord role id, the round end zone, the signups switch, the availability tools switch, the recent games floor with how many of the newest W3C seasons it counts over, the check-in settings, the largest MMR difference of each captain draft stage, and the fantasy grind pick. A season has 1 round or more; each round is one week from the start date. The round end zone is an IANA name, and a blank one reads "No zone (rounds end at 00:00 UTC)"; the server and the round cards end a round of a season that names none at midnight UTC. The check-in settings are the block [event management](event-management.md) names: a "Check-in" switch and one line, "Opens 3 days before a round, closes when the round ends (late check-in).", with "Early check-in is on." after it while early check-in is on; "Advanced", closed when the step opens, holds "Opens" (a number with minutes, hours or days, "before a round", blank to open it at sign-up, sent as `checkin_opens_minutes`), "Closes" ("When the round ends (late check-in)", or "M minutes before a round", sent as `checkin_closes_minutes`, with the hint "Leaves time to set up the round before it starts.") and "Early check-in" ("Players may check in at any time before it opens."). Off, the round check-in asks nobody. The close is fewer minutes than the opening, or the step blocks. A new season starts with check-in on, opening 3 days before a round, closing when the round ends, early check-in on, and a floor of 20 games over the last 2 W3C seasons. A largest MMR difference is 1 or more and belongs to a captain draft stage alone; a blank one reads as the default of 100. A games count is over one W3C season or more, and a blank one counts every synced season.
- **Teams** is a grid of team cards with their icons, each with a checkbox, a search and "Select all shown". "New team" creates a GNL team with its icon in place and ticks it. On an edit, the step names the teams an untick takes out of the season on save.
- **Captains & rosters** lists every ticked team with two pickers, each a search that adds a player and a chip per player that takes one out. Captains are any number of players. Players come from the season's signups, and a player on one team's roster is not offered to another. A season with no signups yet, such as a new one, sets captains only and says the players join once they sign up, here or in the draft. Unticking a team drops its captains and players from the step. The player list is read once, when the step first opens.
- **Matchups** is optional. Its switch "Draw the matchups at random" draws a single round robin: every ticked team meets every other team once, and each team plays at most one match a round. An even number of teams needs one round fewer than it has teams; an odd number needs as many rounds as teams, and each round names the team with no match. The draw shows round by round with the week and both teams of each match; "Draw again" draws anew, and a change to the ticked teams draws again too. A season with fewer rounds than the draw needs blocks the step and offers "Set the season to n rounds"; the rounds after the draw stay empty. A season that stores matches already gets no draw and points to the season page.
- **Maps** is the same grid with the map pictures. "New map" creates a map with its picture, and "Import W3C map pool" imports the W3Champions 1v1 pool into the map list; both tick the maps they add. The pool keeps the order the maps were ticked in; the season maps page reorders it. Under the pool, `PickBanBuilder` builds the pick and ban order; a new season starts on `Ban_A|Ban_B|Ban_B|Ban_A|Ban_A|Ban_B|Pick_A|Pick_B`, and "Use default" puts it back. The step is empty or complete. With no map ticked, neither the pool nor the order is saved, and a season that stores neither offers the default again. With maps ticked, the order must fit them as the backend counts it, or the step blocks.
- **Round maps** lists every round with its week and the ticked maps as a strip of pictures; a click picks the map game 1 of that round is played on, or no fixed map. "Fill in pool order" gives every round with no map the pool's maps in turn. Unticking a map clears it from the rounds that used it.

An edit reads the season with `GET /events/{id}` for its stages, its rounds and its pool, the season's teams with their rosters and captains (`GET /events/{id}/teams`), and its signups, because the list read carries none of them. The save writes, in this order: the season (`POST /events` or `PUT /events/{id}`), then `PUT /events/{id}/stages` when a largest MMR difference was typed, the teams added, then per ticked team whose crew changed its captains (`PUT /events/{id}/teams/{team}/captains`, the whole list) and the players added and removed, then the teams removed, each drawn matchup in round order (`POST /matches`), the maps added, each round whose map changed, the pick and ban order when it changed (`PUT /events/{id}` with `pick_ban` alone), and last the maps removed, because a round map must be in the pool. The season write leaves the order out, because the backend checks an order against the pool it stores: written after the maps added, the order is checked against every map the pool will hold. An emptied pool writes no order before its last map leaves. The stage write replaces every field of every stage, so each stage goes back as it was read. A write that fails stops the save and says which step failed; what was written stays, and the next press writes only what is still missing, so a new season is never created twice.

**One season (`/seasons/:id`).** The event header with the round and team counts, and a season pick that lists every GNL season, newest first, and opens the one picked, so a captain reaches the older seasons from the current one. One tab per round; the page opens on the current round. Each match of the round is a card with the two teams, the scores and the round dates, and the fixed map of the round when the season's rules use one; a round with no fixed map warns until the match is played. A member reads the matches and the teams of the season. An admin gets the links to the season maps and the achievements, "Add match" (two teams in the selected round), and the edit and delete of a match. The teams panel shows each team's points; an admin adds teams to the season, and a captain or an admin opens the draft. Opened with `?unscored=1`, the page leads with the series that carry no result, grouped by round.

**The draft (`/seasons/:id/assign`).** The signups no team holds yet, in pick order: MMR of the signup race ascending, ties by name, and no excluded player. One pick set is one player for each team, and the one table pages by set: it opens on the first page, the next pick set, and the pager steps through the later sets. The name, race and MMR filters narrow the whole table, so while one is set the pages are no longer the sets. The table goes back to the first page after an assign and when a filter changes. An admin's "Sync W3C" and "Add signup" sit at the end of the search row, with the sync progress bar beside them while a sync runs. A row shows the name with a warning when W3Champions holds no stats or under twenty games for the signup race, the MMR and when it was read, the race as an icon, and the day the player signed up, with the time on hover or tap; "N/A" marks a signup with no stored time. After the draft the day tells a late signup from a player no team took. A captain reads it. An admin gives a player a draft MMR, which the order reads in place of the live MMR, so the player moves to an earlier or a later set; the row shows the live MMR struck through beside it, with a reset. A draft MMR lives in the admin's page only and a reload drops it. The race is changed in the edit dialog. An admin also takes a player out of the pick list and back, edits the player, removes the signup, adds a signup, and syncs every signup from W3Champions. Each row picks its team with one chip per team, the logo and the short name; a second click takes the pick back, and a chip counts the other pending picks its team holds in the next set. "Assign n players to teams" writes the picks. Taking a player out of the pick list, removing their signup, or setting or resetting their draft MMR clears the team ticked for them. Each team card lists its players, and its head gives the player count and the average live MMR of their signup races, a player with no MMR left out, so the gaps between teams show while the admins balance them. An admin removes a player from a card, or moves them to another team by dragging them onto that team's card; a dragged player rings the card under the pointer, and their own card takes no drop. A move removes the player from the old team and then adds them to the new one, so a failed add never leaves them on two teams: the page puts them back on the old team and names the failure, and a player it cannot put back waits in the available list. After an assign or a remove the rosters change on the page at once, and the page then reads the teams again with `?t=`, so no cached copy answers. A player name on this page opens the side panel, so the picks are not lost.

**Season maps (`/seasons/:id/maps`).** The map pool of the season: add from every map, import the W3Champions ladder pool, make a new map with its picture, reorder, remove. The map rule per game of the best-of. The rounds, each with its start and end date and, when a rule is the fixed map, the map of the round. The pick and ban order, built with `PickBanBuilder` and the counts of bans and picks the pool allows, and a list of what fills each game. The rules and the order save together; the page asks before leaving with them unsaved.

**Achievements (`/seasons/:id/achievements`).** The player rules and the team rules of the season, each with its points and its parameters. Rules come from the catalogue, or the whole list is imported from the catalogue defaults or from another season, then edited. The list saves as a whole.

**Standings.** The app has no standings page. The public website shows the standings of every season, and a player reads them there.

# Writes

| Store action | Route |
|---|---|
| `season.createSeason` | `POST /events`, with the GNL league id |
| `season.updateSeason` | `PUT /events/{id}` |
| `event.fetchEvent`, `event.setStages` | `GET /events/{id}`, `PUT /events/{id}/stages` |
| `season.deleteSeason` | `DELETE /events/{id}` |
| `season.closeSeason` | `POST /events/{id}/finish` |
| `season.reopenSeason` | `POST /events/{id}/reopen` |
| `team.setCaptains` | `PUT /events/{id}/teams/{team}/captains` |
| `season.addMapsToSeason` | `POST /events/{id}/maps` |
| `season.removeMapsFromSeason` | `DELETE /events/{id}/maps` |
| `season.setSeasonMapOrder` | `PUT /events/{id}/maps/order` |
| `season.setSeasonRound` | `PUT /events/{id}/rounds` |
| `season.importLadderMaps` | `POST /events/{id}/maps/ladder-import` |
| `season.saveSeasonAchievements` | `PUT /events/{id}/achievements` |
| `season.addUserSignup` | `POST /events/{id}/signups` |
| `season.removeUserSignup` | `DELETE /events/{id}/signups` |
| `season.updateSeasonSignup` | `PUT /events/{id}/signups/{user_id}` |
| `season.addTeamsToSeason` | `POST /events/{id}/teams` |
| `season.removeTeamsFromSeason` | `DELETE /events/{id}/teams` |
| `season.uploadSeasonFile` | `POST /import` |
| `season.exportSeason` | `POST /export` |
| `match.createMatch` | `POST /matches` |
| `match.updateMatch` | `PUT /matches/{id}` |
| `match.deleteMatch` | `DELETE /matches/{id}` |
| `team.addPlayersToTeamForSeason` | `POST /events/{season_id}/teams/{id}/players` |
| `team.removePlayersFromTeamForSeason` | `DELETE /events/{season_id}/teams/{id}/players` |
| `ladder.syncSeason` | `POST /events/{id}/ladder-sync`, one chunk of players per request |
| `map.createMap`, `map.uploadMapImage` | `POST /maps`, `POST /maps/{id}/image` |
| `map.importLadderMaps` | `POST /maps/ladder-import` |
| `team.createTeam`, `team.uploadTeamImage` | `POST /leagues/{id}/teams`, `POST /leagues/{id}/teams/{team_id}/image` |
| `player.updatePlayer` | `PUT /users/{id}` |

# Rules

- The draft page opens names in the side panel: [the player panel opens only on drafting pages](../decisions/player-panel-drafting-only.md).
- The race on a season page is the signup race: [a race icon needs a race for the row](../pitfalls/race-icon-context.md).
- The unscored list is a grouped table: [one grouped table component](../decisions/grouped-table.md).
- The season slug in the path: [app shell and routing](../concepts/app-shell-and-routing.md).
- The phases and the season payload fields: [the backend contract](../concepts/backend-contract.md).
