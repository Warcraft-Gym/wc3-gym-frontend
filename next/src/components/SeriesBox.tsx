"use client";
import { useState } from "react";
import { PlayerName } from "@/components/PlayerName";
import { Icon } from "@/components/ui/Icon";
import { TeamName } from "@/components/TeamName";
import { CupTeamName } from "@/components/CupTeamName";
import { useHideResults } from "@/components/hide-results";
import { sideRoster } from "@/helpers/fixture.mjs";
import { teamLabel } from "@/helpers/teams.mjs";
import { emptyLabel, hostOf, isLobby, lobbySeats, seriesState, shownPlayer, shownTeam, sideSeed, standsOn, winnerSide } from "@/helpers/stage-view.mjs";
import { cn } from "@/lib/utils";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const STATE_WORD: Record<string, string> = {
  pending: "Waiting for both sides",
  open: "To play",
  played: "Played",
  walkover: "Walkover",
  forfeit: "Forfeit",
};

// The result is a mark beside the name, never coloured text
export const MARK = "shrink-0 w-[3px] self-stretch rounded-[2px]";
export const SIDE = "flex items-center gap-1.5 px-2 py-[3px] min-h-[26px]";
// A side of the draw holds no MMR and a narrow box, so a name longer than the room ends in an
// ellipsis instead of running past the score
const UNRATED = "[&_.player-name]:min-w-0 [&_.name]:truncate";
// The label row leaves the buttons in the box's corner their room, by how many stand there
const CORNER_ROOM = ["", "pr-16", "pr-34", "pr-52"];

/** One series of a stage: a side per row with its race, the score, and the state as a word.
 *  A team side reads as the team name over the roster it fields. A free for all lobby reads
 *  one row a seat with its place, or "Left" for a seat whose entrant withdrew. The winning side
 *  wears the win token; a click opens the series. */
export function SeriesBox({
  series,
  label = "", // the grand final and the third place name themselves
  round = "", // the column the box sits in, so a screen reader hears it per box
  flat, // inside a list, the card around it draws the border
  readonly, // the series page opens nothing, so its names link
  named = false, // the page of this one series: both sides keep their names and seeds while results are hidden
  rosters = {}, // the players of each team entrant, by entrant id
  fed, // a lobby seated by the round before it, not by the seeds
  onOpen,
  className,
  rated = true, // false where the draw leaves the MMR out, so the names keep the room
  report = null, // "report" or "edit" when the viewer reports this series from the draw
  me = null, // the viewer, whose own seat of a lobby is lit
  cup = false, // a cup's draw: its teams are cup teams, with no logo and no team page
  onVeto, // a side of a cup series vetoes from the draw, from a button beside the report one
  stateless = false, // the draw: no state word, a played box reads as done by its look
  onReport,
  focus = null, // the entrant whose way through the bracket is lit
  onFocus, // a pointer over a side follows that entrant
}: {
  series: Row;
  label?: string;
  round?: string;
  flat?: boolean;
  readonly?: boolean;
  named?: boolean;
  rosters?: Record<string, Row[]>;
  fed?: boolean;
  onOpen?: (series: Row) => void;
  className?: string;
  rated?: boolean;
  report?: "report" | "edit" | null;
  // the viewer, whose own seat of a lobby is lit
  me?: number | null;
  cup?: boolean;
  onVeto?: ((series: Row) => void) | null;
  stateless?: boolean;
  onReport?: (series: Row) => void;
  focus?: number | null;
  onFocus?: (entrant: number | null) => void;
}) {
  // The spoiler switch of the page around this box; a page with no switch shows every result
  const hidden = useHideResults();

  const state = seriesState(series);
  // A lobby seats more than two, so its seats replace the two side rows. A fixture series
  // writes the same rows for its side rosters, and those read under the team name instead.
  const seats: Row[] = isLobby(series) ? lobbySeats(series, hidden, fed) : [];
  // A lobby fills from the round before it, so it never waits for "both sides"
  const stateWord = seats.length && state === "pending" ? "Waiting for the round before" : STATE_WORD[state];
  const winner = hidden ? null : winnerSide(series);

  // a side a feeder filled is blank while hidden, except on the page of this one series, whose header names both
  const masked = hidden && !named;
  const player = (side: number) => shownPlayer(series, side, masked);
  const team = (side: number) => shownTeam(series, side, masked);
  const race = (side: number) => series[`player${side}_race`] || undefined;
  // The stage row carries the rating of the race it names; a row without the field lets the line read its own
  const mmr = (side: number) => series[`player${side}_mmr`];
  const score = (side: number) => (hidden ? "" : series[`player${side}_score`] ?? "");
  // The stage series read names each side's seed, and none where the event hides seeds
  const seed = (side: number) => sideSeed(series, side, masked);
  // One seed gutter for both sides, so the two names start at the same edge
  const seeded = seed(1) != null || seed(2) != null;
  // An empty side reads "Bye", the series that feeds it, or "To be decided"
  const empty = (side: number) => emptyLabel(series, side);
  // Who a team side fields: the players the series names, else the one player it drafted,
  // else every member the team is rostered with. A series that names its own pick rule
  // fields the players it names alone, so a side nobody has named yet reads empty.
  const roster = (side: number): Row[] => {
    if (!team(side)) return [];
    const fielded = sideRoster(series, side);
    if (fielded.length) return fielded.map((one: Row) => ({ player: one, race: one.signup_race }));
    const drafted = player(side);
    if (drafted) return [{ player: drafted, race: race(side), mmr: mmr(side) }];
    if (series.pick_rule) return [];
    return rosters[series[`entrant${side}_id`]] || [];
  };

  // What a screen reader hears for the box: where it sits, who plays, and the state
  const sideName = (side: number) => (team(side) ? teamLabel(team(side)) : player(side)?.name) || empty(side);
  // a grand final whose upper-bracket winner starts ahead says so until its result stands
  const lead = Number(series.head_start) || 0;
  // a cup series set and unplayed marks its host and copies its game name, as its Discord
  // message names them
  const host = cup ? hostOf(series, hidden) : null;
  const tag = [label, lead && series.player1_score == null ? `starts ${lead}–0` : null].filter(Boolean).join(" · ");
  const where = [round, tag].filter(Boolean).join(", ");
  const who = seats.length ? `${seats.length} seats` : `${sideName(1)} vs ${sideName(2)}`;
  const name = `${where ? `${where}: ` : ""}${who}, ${stateWord}`;

  const sideClass = (side: number) => (winner === side ? "won" : winner !== null ? "lost" : "");
  // a box of the draw that carries a result reads as done: a quiet success frame and tint, a
  // check in its corner, and the beaten side dimmed, so no word has to say it
  const done = stateless && ["played", "walkover", "forfeit"].includes(state);
  const markClass = (result: string) => (result === "won" ? "bg-win" : result === "lost" ? "bg-loss" : "bg-draw");

  const rows = seats.length
    ? seats.map((seat, index) => (
        <div
          key={seat.key}
          className={cn(
            SIDE,
            index && "border-t",
            seat.result === "won" && "font-bold",
            seat.left && "opacity-(--v-medium-emphasis-opacity)",
            me != null && (seat.user?.id === me || (seat.players || []).some((one: Row) => one.id === me)) && "bg-primary/15",
          )}
        >
          <span className={cn(MARK, markClass(seat.result))} />
          {seat.team ? (
            <div className="flex min-w-0 flex-col gap-px">
              {cup ? <CupTeamName team={seat.team} /> : <TeamName team={seat.team} plain={!readonly} />}
              {(seat.players || []).length ? (
                <span className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs font-normal">
                  {(seat.players as Row[]).map((one) => (
                    <PlayerName key={one.id} player={one} plain={!readonly} />
                  ))}
                </span>
              ) : null}
            </div>
          ) : seat.user ? (
            <PlayerName player={seat.user} plain={!readonly} />
          ) : (
            <span className="text-xs text-muted-foreground">{fed ? "To be decided" : "Empty seat"}</span>
          )}
          {host === seat.side_no ? <Icon name="mdi-home-variant-outline" size={14} className="shrink-0 text-primary-text" title="Hosts the game" /> : null}
          {seat.left ? <span className="ml-auto text-xs">Left</span> : <span className="tnum ml-auto font-bold">{seat.place ?? ""}</span>}
        </div>
      ))
    : [1, 2].map((side, index) => (
        <div
          key={side}
          className={cn(SIDE, !rated && UNRATED, index && "border-t", sideClass(side) === "won" && "font-bold", done && sideClass(side) === "lost" && "text-muted-foreground", focus != null && standsOn(series, side) === focus && "bg-primary/15")}
          onMouseEnter={onFocus ? () => onFocus(standsOn(series, side)) : undefined}
        >
          <span className={cn(MARK, markClass(sideClass(side)))} />
          {seeded ? (
            <span className="tnum w-4 shrink-0 text-right text-xs font-normal text-muted-foreground" title={seed(side) != null ? `Seed ${seed(side)}` : undefined}>{seed(side) ?? ""}</span>
          ) : null}
          {team(side) ? (
            <div className="flex min-w-0 flex-col gap-px">
              {cup ? <CupTeamName team={team(side)} /> : <TeamName team={team(side)} plain={!readonly} />}
              {roster(side).length ? (
                <span className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs font-normal">
                  {roster(side).map((seat) => (
                    <PlayerName key={seat.player.id} player={seat.player} race={seat.race || undefined} mmr={rated ? seat.mmr : false} plain={!readonly} />
                  ))}
                </span>
              ) : series.pick_rule ? (
                <span className="flex text-xs font-normal text-muted-foreground">Roster not named</span>
              ) : null}
            </div>
          ) : player(side) ? (
            <PlayerName player={player(side)} race={race(side)} mmr={rated ? mmr(side) : false} plain={!readonly} />
          ) : (
            <span className="min-w-0 truncate text-xs font-normal text-muted-foreground" title={empty(side)}>{empty(side)}</span>
          )}
          {/* the host creates the game; a small mark, so the name keeps its room in a narrow box */}
          {host === side ? <Icon name="mdi-home-variant-outline" size={14} className="shrink-0 text-primary-text" title="Hosts the game" /> : null}
          <span className="tnum ml-auto font-bold">{score(side)}</span>
        </div>
      ));

  // the viewer reports this series in place, from a button in the box's corner
  const reporting = !!(report && onReport);
  const vetoing = !!onVeto;
  const corner = "inline-flex h-6 items-center gap-1 rounded px-2 text-xs font-bold focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-1";
  const vetoButton = vetoing ? (
    <button
      type="button"
      onClick={() => onVeto?.(series)}
      aria-label={`Map veto of ${who}`}
      className={cn(corner, "border border-primary bg-surface text-primary-text hover:bg-primary/15")}
    >
      <Icon name="mdi-map-outline" />
      Veto
    </button>
  ) : null;
  const reportButton = reporting ? (
    <button
      type="button"
      onClick={() => onReport?.(series)}
      aria-label={`${report === "edit" ? "Edit the result of" : "Report the result of"} ${who}`}
      className={cn(corner, "bg-primary text-on-primary hover:bg-primary-darken-1")}
    >
      <Icon name={report === "edit" ? "mdi-pencil" : "mdi-clipboard-check-outline"} />
      {report === "edit" ? "Edit result" : "Report"}
    </button>
  ) : null;
  const gameButton = host != null && series.game_name ? <GameNameButton name={series.game_name} className={corner} /> : null;
  const cornerCount = [gameButton, vetoButton, reportButton].filter(Boolean).length;

  const body = (
    <>
      {rows}
      {stateless ? (
        // the draw names no state: the corner holds the buttons, the label rides on the left
        <div className={cn("flex min-h-5 items-center gap-1.5 px-2 pt-0.5 pb-1 text-xs leading-tight text-muted-foreground", cornerCount && cn("min-h-7", CORNER_ROOM[cornerCount]))}>
          {done ? <Icon name="mdi-check-circle" size={14} className="text-success" title={stateWord} /> : null}
          <span className="min-w-0 truncate" title={tag || undefined}>{tag}</span>
        </div>
      ) : (
        <div className={cn("flex justify-between gap-2 px-2 pt-0.5 pb-1 text-xs leading-tight text-muted-foreground", cornerCount && cn("min-h-7 items-center", CORNER_ROOM[cornerCount]))}>
          {/* the report button takes the corner, so the label rides beside the state */}
          <span>{reporting && tag ? `${stateWord} · ${tag}` : stateWord}</span>
          {tag && !reporting ? <span>{tag}</span> : null}
        </div>
      )}
    </>
  );

  const shell = cn(
    "block w-full overflow-hidden rounded text-left",
    flat ? cn("rounded-none border-0", done ? "bg-success/5" : "bg-transparent") : done ? "border border-success/60 bg-success/5" : "border bg-surface",
    !readonly && onOpen && "hover:border-primary focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-1",
    className,
  );

  // a box with nothing to open is no button: the draw of the event page opens no series page
  const box = readonly || !onOpen ? (
    <div role="group" id={`series-${series.id}`} aria-label={name} className={shell}>
      {body}
    </div>
  ) : (
    <button type="button" id={`series-${series.id}`} aria-label={name} className={shell} onClick={() => onOpen?.(series)}>
      {body}
    </button>
  );
  // a button holds no button, so the corner's buttons sit beside the box, over its corner
  return cornerCount ? (
    <div className="relative">
      {box}
      <div className="absolute right-1 bottom-1 flex gap-1">
        {gameButton}
        {vetoButton}
        {reportButton}
      </div>
    </div>
  ) : (
    box
  );
}

/** "GN:" and a copy mark: copies the name the series' game is hosted under, as its Discord
 *  line names it. A browser that refuses the copy shows the name instead, which one tap marks. */
function GameNameButton({ name, className }: { name: string; className: string }) {
  const [copied, setCopied] = useState(false);
  const [refused, setRefused] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(name);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setRefused(true);
    }
  };

  if (refused) return <span className={cn(className, "border bg-surface px-1 font-normal text-foreground select-all")}>{name}</span>;
  return (
    <button
      type="button"
      onClick={copy}
      title={`Copy the game name ${name}`}
      aria-label={copied ? `Game name ${name} copied` : `Copy the game name ${name}`}
      // narrower than its neighbours, so GN, Veto and Report fit the 204px box of the draw
      className={cn(className, "gap-0.5 border bg-surface px-1 text-muted-foreground hover:bg-primary/15 hover:text-foreground")}
    >
      GN:
      <Icon name={copied ? "mdi-check" : "mdi-content-copy"} />
    </button>
  );
}

export default SeriesBox;
