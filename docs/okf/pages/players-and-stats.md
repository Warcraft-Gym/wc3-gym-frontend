---
type: Page
title: Players and stats
description: The players list with the admin's tag controls, one player's page with his tags and the owner's actions, the season ladder and the Random stats helper.
resource: ../../../next/src/app/(app)/players/PlayersView.tsx
tags: [pages, players]
generated: { by: claude-code/claude-opus-5-5, at: 2027-01-02T12:00:00Z }
sources:
  - id: players
    resource: ../../../next/src/app/(app)/players/PlayersView.tsx
    title: The players list
  - id: next-players
    resource: ../../../next/src/app/(app)/players/PlayersView.tsx
    title: The Next.js players list
  - id: next-detail
    resource: ../../../next/src/app/(app)/players/PlayerDetail.tsx
    title: The detail row of the players list
  - id: next-career
    resource: ../../../next/src/components/CareerStatsDialog.tsx
    title: The Next.js career stats editor
  - id: player
    resource: ../../../next/src/app/(app)/player/[id]/PlayerView.tsx
    title: The player page
  - id: profile
    resource: ../../../next/src/components/player/PlayerProfile.tsx
    title: The profile the page and the panel render
  - id: accounts
    resource: ../../../next/src/components/player/MyAccounts.tsx
    title: The owner's My Accounts card
  - id: bulk-bar
    resource: ../../../next/src/app/(app)/players/PlayerBulkBar.tsx
    title: The bar of actions on the ticked players
  - id: bulk-signup
    resource: ../../../next/src/components/BulkSeasonSignupDialog.tsx
    title: The dialog that signs the ticked players up for a season
  - id: tag-dialogs
    resource: ../../../next/src/app/(app)/players/PersonTagDialogs.tsx
    title: The Move tag and Merge into dialogs
  - id: tags
    resource: ../../../next/src/helpers/tags.mjs
    title: The tag rules
  - id: edit
    resource: ../../../next/src/components/EditPlayerDialog.tsx
    title: The edit dialog
  - id: ladder
    resource: ../../../next/src/app/(app)/ladder/LadderView.tsx
    title: The season ladder
  - id: random
    resource: ../../../next/src/app/(app)/random-stats/RandomStatsView.tsx
    title: The Random stats helper
---

# Routes

| Path | Lowest role | View |
|---|---|---|
| `/players` | captain | `PlayersView` |
| `/player/:id` | member | `PlayerView` |
| `/ladder` | member | `LadderView` |
| `/random-stats` | public | `RandomStatsView` |

`/player-stats` redirects to `/players`. `/player/:id` takes the battle tag or the id; the page rewrites the address to the tag.

# What it does

The player page is mainly a page to look at: the player's record, seasons, trophies and ladder. Its owner keeps a few actions there, but a player's tasks for the week start on Home, where the current season takes its answers and its series steps.

**Players (`/players`).** Every player with their career row, in one card that holds the shared `DataTable`. Every cell is plain text or a plain figure, and every row is 56 px tall. The columns: the name, with a warning when W3Champions holds no stats or under twenty games for the main race, and under it the Discord name on a captain's and an admin's list, lined up with the flag; the W3C MMR of each ladder race as a race icon and a number in aligned tracks, two races on a wide screen and one on a phone, the rest folded into "+1" with the folded races in its tooltip; the GNL rating; the GNL series record and the GNL games record as "19 – 11 (63%)" from ten played up and "3 – 1" under ten; and the seasons: the newest GNL season the player signed up for, with "+4 seasons" under it. The columns hide by the width of the card, not of the screen, because the admin sidebar takes part of it: as the card narrows, the games record goes first, then the tag, the seasons, the series record and the rating. The list opens sorted by rating, highest first. Every column but the tag sorts, the seasons by their count, and a row with no value sorts last both ways. A click on a row opens a detail row under it with every fact of the player, from the data the list already holds: the name in full, because the row cuts a long one, and the Discord name; each ladder race with its MMR, its record and its W3Champions season, and the W3C data line; the rating and the two records; every GNL season, newest first; and on an admin's list every tag, with "Active" and "Claimed". A row with no player shows the rating and the records and "No player holds this career row." The name links to the player page. On a phone a row keeps the name with the Discord name under it, the MMR of the best race with "+N" for the others, and the row menu; a long name is cut. Filters: name, race, season (`?season=<slug>`), MMR range, and the "Show only" flags. The name search matches the name, the battle tag, every tag the player holds and, on a captain's and an admin's list, the Discord name. An admin adds a player (name, battle tag, country, Discord tag and id, race), edits one (the edit dialog reads `GET /users/{id}` on open for the two Discord fields), adds one to a season, removes one from a season, syncs one from W3Champions, edits or deletes the career row, and deletes the player. "Add to season" offers the list the page already holds and reads no list of its own.

The page never covers itself while it loads. The header, the filters and the table card draw at once. Three reads start together: the season list, the current season and the two lists, `GET /users` and `GET /stats/career`, each read page by page. The table shows 25 skeleton rows and the count a skeleton until all of them have answered, so the rows never draw unfiltered first, and the season filter stays disabled until the season list and the current season are known. The page keeps the last answer, for the role that read it, until a full page load: a return visit draws the rows at once and reads again behind them. A read while rows are on screen, a return visit or the reload after a save, keeps the rows and shows a progress bar at the top of the table card. A failed read shows the error with a "Try again" button and no empty line.

The admin sees the same page with more on it. A Tag column shows the active tag with "+2 tags" under it when the player holds more; the detail row lists them all. "Show only" adds "Unlinked players", "No Discord" and "Claimed tags". The last two are server filters: each one reads `GET /users?no_discord=true` or `GET /users?tag_source=claim` once when it is picked, and the page keeps the full list for the person search. Like the other flags, two picked flags show a row that matches either. The row menu adds "Move tag" and "Merge into". "Move tag" picks one of the person's tags and a person to move it to. "Merge into" picks the person who stays, then runs the merge with `dry_run: true` and lists what stops the merge, what the merge removes and what it moves, in the backend's own words. The Merge button stays off while anything stops the merge. Both dialogs find a person by name or tag, and show his battle tag, tags and newest season so two people with one name read apart.

"Remove from season" stands in the row menu of a player signed up to the season the page shows, or to the current season while the page shows every season. It asks first, naming the player and the season, then takes the signup back; the profile stays. A player on a team of that season answers 409: the page shows the backend's sentence and the signup stays until the player is off the team.

**Actions on several players.** The admin's table opens with a checkbox column; a row with no player, a career row no one claims, has no checkbox. The header checkbox ticks or unticks the players on the page shown. Any number of players can be ticked, and the ticks stay while the admin pages or sorts; a change of the search, the race, the season, the MMR range or "Show only" clears them, so no ticked player is out of view. While a player is ticked, a bar names the count and offers "Add to season", "Sync W3C", "Delete" and "Clear"; above 960 px it sits over the table, and on a phone it is fixed above the tab bar, with room left under the list so the last row and the pager scroll clear of it. The page is Full on a phone.

- **Add to season** opens one dialog for all the ticked players. The season opens on the page's season filter, else the current season. Each player gets a race that opens on the race of their last signup, else their main ladder race; a player already in the season reads "Already signed up" and is left out. The button names what holds it back, a missing season or a missing race, and else "Add N players". The signup call takes one race for all its players, so the save sends one `POST /events/{id}/signups` per race; a signup already stored stays as it is, so a retry is safe. A failed call keeps the dialog open and the ticks.
- **Sync W3C** syncs the ticked players one after another with `POST /users/{id}/w3c-sync`, each row showing the sync icon of its row menu, and the bar counts "Syncing 2 of 5…".
- **Delete** asks first, naming every ticked player, then deletes them one after another and reads the list once.

After a sync or a delete a line over the table counts what went through and names the players that failed; they stay ticked, so a second click retries only them.

The list pages 25 rows at a time, and its country flags and race MMRs carry tap-accessible tooltips on a touch screen.

**One player (`/player/:id`).** The header with the flag, name, races, MMR and channels; the owner and an admin edit it, and the owner's "Play times" opens the [play-times dialog](member.md) over the page. The battle tag under the name is the active tag, linked to W3Champions, and the MMR is the active tag's. A person who holds more tags gets one "Also played as" line under it, each tag a W3Champions link.

The owner reads a "My Accounts" card under the header. Open prompts come first. "Is this you?" names an earlier player's tag (or name) and seasons: "That's me" joins that player to the owner, unverified; "Not me" closes it for good. A notice says another player verified one of the owner's tags, with "OK" to close it. Then their tags, the main one first. A tag Battle.net confirmed carries a tick and the word "Battle.net", with "Verified on Battle.net" in its tooltip; any other tag reads "Unverified". The main tag carries a "Main" badge; every other verified tag has a "Make main" button, because the main tag changes only through Battle.net. Each tag links to W3Champions. An unverified tag that is not main has a remove button. Under the list, "Verify with Battle.net" leaves for Blizzard, which comes back to this page, and "Add a tag" opens a field with Add and Cancel: the field shows "Checking W3Champions" while the request runs, and the card reads "Added TAG." when it lands, or "Verified TAG." after a Battle.net return. A 404 reads "Not found on W3Champions." under the field; a 409 prints the backend's sentence there. A tag an earlier player holds joins that player at once, unverified. Every write reads the profile and `/me` again, because the address and the header follow the main tag.

The Events card names the tag a season was played as, "as TAG" under the season name, when the signup row's `played_as` differs from the person's tag today. The owner also reads "Waiting for you", one line per open job under its context label: a series to take the next step on, a round to check in for. The Events card lists every event the player took part in, newest first, with the result; the running GNL season opens on its round cards, which name the opponent with his race and the rating the row names on it, carry the compact series action bar, and answer each round in the dropdown Home uses (`RoundAnswer`): "Available", "Out" or "No answer". Tonight's KOTH night joins the owner's list. The head-to-head card closes the page. The same profile opens as a side panel over a drafting page, without the owner's actions.

The round answer is taken on Home's My Season panel and on the owner's own round cards here, both through the same write, `PUT /player-availability`. Every round card carries one status chip — "Checked in", "Out", "Out (play times)" or "No answer" — and names who set an answer somebody else gave; on the owner's page a round that takes his answer shows the dropdown in the chip's place, so the state reads once. "Out (play times)" is derived by the backend from play times that leave no hour in the round; it is never stored, on the owner's page the chip opens the play-times dialog, and the dropdown still offers "Available" so the player can take the round back. Every task of the running season is also on Home's My Season, so the owner never needs this page for one. A round card reads its check-in window from the server, `checkin_opens_at` and `checkin_closes_at` on each round of `GET /player-series`, and works none out itself; a round of an event with no round end zone ends at midnight UTC, as the server ends it. A round still to end names its end on the event's clock and on the reader's, "Ends 27 Sep 00:00 UTC · 26 Sep 20:00 EDT your time", with the zone name in place of UTC when the event names one. A round whose check-in window is still ahead takes an answer only when the event switches early check-in on, and then names when its window opens on the reader's clock, with the zone named, under the buttons, "Check-in opens 24 Sep 2026, 02:00 CEST". A window that closes before the round ends names its close, "Check-in closes 26 Sep 2026, 22:00 CEST", and takes no answer after it, "Check-in closed 26 Sep 2026, 22:00 CEST". With early check-in on, and while the event runs the scheduling tools, the event also offers "Sit out all remaining rounds", which asks first, naming the rounds that change and the rounds that keep the series they already have. After the write an Undo line names how many rounds changed and puts the answer each of them held back, one round at a time. A round card names the end of the round on the event's own clock and on the reader's when the event sets a round end zone. The round cards of the open event group under the name of the stage they sit in: an event whose rounds all sit in one stage, or name none, draws no stage heading, so a league season reads as one run of rounds. The stage name comes from `GET /player-series`, the one read whose rounds carry it, and that read belongs to the owner's own page, so a visitor reads the same cards as one run. A round card says "You host and ban first" and "Your pick" on the owner's own page, and names the player to every other reader. Under the head to head a "Casts" card lists the series this member cast, newest first, from `GET /users/{id}/casts`, an open, edge-cached read, 20 at a time with "Show more". The card is drawn only when the member has a cast; a VOD added with no claim is a cast, and a channel on the profile alone is not. A row is Home's row: a series still to play shows its time and zone, a played one its day, and no score is printed. The chip names the platform, "Twitch" or "YouTube", because the page names the caster. A played cast with no VOD reads "No VOD", and its owner or an admin gets an "Add VOD" button in its place.

**Ladder (`/ladder`).** The season picker, then the team standings of the season's W3Champions ladder (points, achievement points, games, players, badges), the player leaderboards, the badge rarity, and the player table with filters. An admin syncs the season from W3Champions; the sync runs one chunk of players per request and shows its progress.

**Random stats (`/random-stats`).** Public. A battle tag and one or more W3Champions seasons; the page analyses the Random-race games of that tag and breaks them down by the race drawn against the opponent's race.

# Writes

| Store action | Route |
|---|---|
| `player.createPlayer` | `POST /users` |
| `player.updatePlayer` | `PUT /users/{id}` (an admin editing any player) |
| the edit dialog, no store | `PUT /user-info` (the owner editing their own row; the name and the battle tag show read-only, from Battle.net, and an admin's edit keeps both) |
| `player.deletePlayer` | `DELETE /users/{id}` |
| `player.syncW3CPlayer` | `POST /users/{id}/w3c-sync` |
| `player.addMyTag` | `POST /users/me/tags` with `{tag}` |
| `player.makeMyTagActive` | `PUT /users/me/tags/{tag_id}/active` |
| `player.removeMyTag` | `DELETE /users/me/tags/{tag_id}` |
| `player.moveTag` | `POST /users/{id}/tags/{tag_id}/move` with `{to_user_id}` |
| `player.mergePlayer` | `POST /users/{id}/merge` with `{into_user_id, dry_run}` |
| `season.addUserSignup` | `POST /events/{id}/signups` |
| `season.removeUserSignup` | `DELETE /events/{id}/signups` |
| `player_career_stats.update` | `PUT /stats/career/{id}` |
| `player_career_stats.delete` | `DELETE /stats/career/{id}` |
| `ladder.syncSeason` | `POST /events/{id}/ladder-sync` |
| `availability.setPlayerAvailability` | `PUT /player-availability` |
| `availability.setAllPlayerAvailability` | `PUT /player-availability/all` |
| the schedule and report dialogs | see [fixtures and series](fixtures-and-series.md) |

# Rules

- A player reads as flag, name, race, MMR, and the name links to this page: [one player name standard](../decisions/player-name-standard.md).
- "as TAG" shows only when `played_as` is set and differs from the current tag, compared without case; one helper, `playedAsTag`, decides it everywhere.
- The panel and the page render one profile; the panel carries no owner action: [the player panel opens only on drafting pages](../decisions/player-panel-drafting-only.md).
- The season ladder read is cached at the edge: [the edge-cached read must carry no bearer](../pitfalls/edge-cache-no-bearer.md).
- The race MMRs of the players list stand on ladder games, one per race the player has games on: [a race icon needs a race for the row](../pitfalls/race-icon-context.md).
