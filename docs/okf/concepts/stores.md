---
type: Domain Concept
title: Stores
description: One store module per area holds every call to the backend; three of them also hold state the pages share. Views never fetch on their own.
resource: ../../../next/src/stores/index.ts
tags: [stores]
generated: { by: claude-code/claude-opus-5-5, at: 2027-01-02T06:05:14Z }
sources:
  - id: index
    resource: ../../../next/src/stores/index.ts
    title: The stores, exported once
  - id: event
    resource: ../../../next/src/stores/event.ts
    title: A worked example
  - id: season
    resource: ../../../next/src/stores/season.ts
    title: The GNL event adapter
---

# Shape

`next/src/stores/index.ts` re-exports every store. A store is a plain module: `use<Area>Store()` returns the methods that call `fetchWrapper`, and each method returns the answer, so a view awaits it and keeps the rows in its own state. `use<Area>Store` is a plain function, not a React hook, so the fetch wrapper and the guard call it outside React. Four stores also hold state that several pages share, in a small `box` (`next/src/stores/box.ts`) that React reads through `useSyncExternalStore`: `useBlockedTimes()` for the open state of the play-times dialog and a counter that moves after a save, `useAuth()` for the session, `useSeason()` for the season list and the current season, `useLadder()` for the ladder reads and the sync progress. A store holds no derived numbers; the backend answers them.

| Store | Owns the calls for |
|---|---|
| `auth` | the session: `user` (the admin token), `me`, `viewAs`, `loginError` |
| `season` | the season list, the current season, its maps, rounds, signups, achievements, ladder |
| `event` | leagues, one league, events, one event, the entrants, stages, standings and nights |
| `player` | players, one player, the player's own series and history |
| `team` | teams, a team, a team's season page, the availability grid |
| `match` | fixtures, draft series and the replays of a fixture |
| `series` | series writes, casts, the Home series lists, an event's series, draft series, the round draft board and its state, the meetings of two players |
| `blocked-times` | no backend call: the open state of the shell's play-times dialog and a save counter |
| `availability` | the round answers, the soft blocks and the free time of a pair before a series exists |
| `map` | maps and the ladder import |
| `config` | settings, admins, Discord role bindings and the sync |
| `fantasy` | fantasy teams, bets, tiers, the breakdown |
| `ladder` | the season and player ladder reads |
| `player_career_stats` | career rows |

# Rules

- Most views call a store and most components receive props. Thirteen views and components call `fetchWrapper` themselves, among them Home, the series page, the KOTH run page, the veto board and the report and schedule dialogs; games, the veto, replays and free time are read there.
- `ensureSeasons()` loads the season list once; the guard calls it for routes that carry a slug. `ensureSeasons()` and `sharedSeasons()` share one read of the season list while it is out (`sharedRead` in `next/src/helpers/shared-read.mjs`), so the shell and Home read it once when they open together. `fetchSeasons()` always reads again, which a view needs after a write. The player store shares one player's history the same way, by player id (`sharedReadBy`): `sharedPlayerHistory()` is the read the cards of a profile share when they open together, and `playerHistory()` always reads again. The player store also keeps, in memory, the last row each profile address answered and the last history of each player (`keptPlayer()`, `keptPlayerHistory()`, built on `kept` in `next/src/helpers/kept.mjs`), which a return visit draws at once; a read still asks the backend every time.
- The season store selects the league whose kind is `gnl`, reads its rows through `/events`, and translates the common event phase into the four season-page lifecycle words.
- The team store uses that GNL league id for team identity routes and an event id for rosters, captains, availability and standings.
- `resolveCurrentSeasonId()` in `next/src/helpers/current-season.js` reads the `current_gnl_season` setting and falls back to the newest season, the same rule the backend applies.
- A store method that writes returns the backend's answer and lets the view refetch what it shows. A store makes no optimistic update.
- A read that the browser caches takes a third argument on `fetchWrapper`, the options `fetch` itself takes; the round draft reads pass `{ cache: "no-store" }` after a write.
- `next/src/stores/season-api.test.mjs` reads the store sources and fails when one calls a season route the event API replaced.
