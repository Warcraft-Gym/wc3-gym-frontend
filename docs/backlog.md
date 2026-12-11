# Backlog

The open work for the app, frontend and backend, until the first production release. After that release the backlog moves to GitHub issues.

How to use it:
- Add an item under the right heading, with its acceptance criteria and the code it touches.
- Mark a decision still open as **Open:** so it is settled before the work starts.
- When an item ships, delete it here; the pull request and `docs/okf/log.md` keep the record.

## Bugs

None open.

## Stories

### Create the drafts from the selected matchups without a second click

As a captain planning a round, I want the matchups I selected to become drafts without a second click, so I don't lose a selection by going on.

Acceptance criteria:
- Going to the next step with matchups selected either creates their drafts, or asks first: "Create drafts from the N selected matchups?" with Create and Not now.
- Nothing selected goes on as today.

Notes:
- `next/src/app/(app)/match/[id]/plan/RoundPlanner.tsx` (its Next button) and `DraftList.tsx`.
- **Open:** create them on Next without asking, or ask each time.

### Publish a chosen set of drafts at once

As a captain, I want to pick the drafts to publish and publish them in one go, and only once the round has the right number of series.

Acceptance criteria:
- The draft table has a "To publish" section with one slot per series of the round (for example 1–9), and one "Publish all" button.
- A draft is moved into or out of the section, by dragging or with a button for touch screens.
- "Publish all" stays disabled until the section holds exactly the series the round needs, and says how many are missing.
- The drafts left out stay drafts.

Notes:
- `next/src/app/(app)/match/[id]/plan/DraftList.tsx` and `next/src/app/(app)/match/[id]/PublishDraftDialog.tsx`, which publishes one draft today and asks for its fantasy mark.
- **Open:** where the number of series a round needs comes from (the match's series count or the team size), how "Publish all" handles the fantasy mark, and whether drag alone is enough on a phone.

### Split the player page into a General tab and a GNL tab

As a player, I want to reach GNL on its own on the player page, apart from the other events, and study an opponent's series and replays.

Acceptance criteria:
- The player page has two tabs: General and GNL.
- GNL:
  - The current season with its matchups.
  - A "Series archive": every series the player played, with filters for the opponent's race and for "has a replay", and the replay download on each row. It loads only when opened, so the page never reads every past season.
- General:
  - Overall stats: a short overview of the player's GNL seasons, only if it needs no read of every past season.
  - An overview of the player's small events (cups).

Notes:
- `next/src/components/player/PlayerProfile.tsx`, `PlayerSeasons.tsx`, `RoundCards.tsx`, `HeadToHead.tsx`. A series archive needs a paged backend read of a player's series across seasons, with the two filters; state its rows per call and its cache time in the pull request.
- **Open:** whether the head-to-head section stays (it may not add enough for what it costs), and what the GNL seasons overview shows.

### Only admins and the players themselves check players in on production

As an admin, I want organizers to stop checking players in on production while they still can on staging, so a check-in on production means the player confirmed it and organizers can still test an evening on staging.

Acceptance criteria:
- On production, a runner who is not an admin gets 403 on `POST /events/{id}/entrants/checkin-everyone`, and on `POST /events/{id}/entrants/{entrant_id}/checkin` for another player's row.
- A player still checks themselves in, and an admin still checks anyone in.
- On staging and locally, organizers keep both actions.
- The run page hides "Check everyone in" and a row's check-in button when the viewer may not use them.
- Tests cover production and staging.

Notes:
- Backend and frontend. The backend tells production by `VERCEL_ENV == "production"`, as `app/services/egress_monitor.py` already does.
- Rather than the frontend reading its own environment, the event read says whether the caller may check others in (for example a `may_check_in_others` flag), so the buttons follow the backend's rule.
- Routes: `app/api/routes/events.py` (`check_everyone_in_to_cup`, `check_in`).
- Update the check-in concept in the backend bundle and the event-management page in the frontend bundle.
