"use client";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Icon } from "@/components/ui/Icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PlayerName } from "@/components/PlayerName";
import { TeamName } from "@/components/TeamName";
import { HomePanel, Quiet, ROW, SkeletonRows } from "@/components/home/HomePanel";
import { PLATFORM_ICONS, onNow, platformOf } from "@/helpers/casts.mjs";
import { captainRow, gameFile, recentGroups, recentRow, rowContext, seriesGroups, seriesWhen, seriesZone } from "@/helpers/home-hub.mjs";
import { useReplayFiles, type ReplayFiles } from "@/hooks/replay-files";
import { cn } from "@/lib/utils";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

// A group's label, the quiet sub-heading of a card
const LABEL = "mt-3 block text-xs font-medium text-muted-foreground first:mt-0";
// The clock moves the "on now" window, so a chip reads it again every minute
const TICK = 60 * 1000;

/** The two sides of a home series row: the players, the teams that field them, or "To be decided". */
export function Versus({ row, className }: { row: Row; className?: string }) {
  const side = (index: 1 | 2) => {
    const player = row[`player${index}`];
    const team = row[`team${index}`];
    if (player) return <PlayerName player={player} race={player.race ?? undefined} mmr={player.mmr ?? null} />;
    // a fixture names both teams on the line above, so a side of one reads what is still to fill
    if (team && !(row.team1 && row.team2)) return <TeamName team={team} />;
    return <span className="text-muted-foreground">To be decided</span>;
  };
  return (
    <div className={cn("mt-1 grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-0.5 min-[600px]:flex min-[600px]:flex-wrap min-[600px]:gap-x-2.5", className)}>
      <span className="col-start-2 min-w-0">{side(1)}</span>
      <span className="col-start-1 text-xs text-muted-foreground">vs</span>
      <span className="col-start-2 min-w-0">{side(2)}</span>
    </div>
  );
}

// The platform of a cast is read off its link, the way the series pages read it
type Platform = keyof typeof PLATFORM_ICONS;
const castIcon = (url: string | null | undefined) => PLATFORM_ICONS[platformOf(url) as Platform] || "mdi-video-outline";

/** The caster of a row as a chip that opens the stream, or the VOD behind a play icon; red while the series is on now. */
function CastChip({ row, vod = false, className }: { row: Row; vod?: boolean; className?: string }) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    const read = () => setLive(onNow({ ...row, casts: [row.cast] }));
    read();
    const timer = setInterval(read, TICK);
    return () => clearInterval(timer);
  }, [row]);
  return (
    <Badge
      render={<a href={row.cast.url} target="_blank" rel="noopener noreferrer" />}
      className={cn("no-underline", live ? "bg-error text-on-error" : "bg-primary/15 text-primary-text", className)}
    >
      {vod ? <Icon name="mdi-play" /> : null}
      <Icon name={castIcon(row.cast.url)} />
      {/* a chip squeezed by its row truncates the name, and the title carries it whole */}
      <span className="truncate" title={row.cast.name}>
        {row.cast.name}
      </span>
      {live ? " · on now" : null}
    </Badge>
  );
}

/** Where a series sits and, for a fixture, its two teams: the second line of a home series row. */
function RowContext({ row }: { row: Row }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      <span>{rowContext(row)}</span>
      {row.team1 && row.team2 ? (
        <span className="flex min-w-0 items-center gap-2">
          <TeamName team={row.team1} />
          <span>vs</span>
          <TeamName team={row.team2} />
        </span>
      ) : null}
    </div>
  );
}

/** The zone a series time reads in, set quietly right after the time; nothing for a row with no time. */
export function Zone({ row }: { row: Row }) {
  const zone = seriesZone(row);
  return zone ? <span className="tnum text-xs text-muted-foreground">{zone}</span> : null;
}

/** One series: its time and its zone and its caster, where it sits and its teams, then its two sides; Home's row unless a caller passes its own time and chip. */
export function SeriesRow({
  row,
  when = seriesWhen(row),
  chip = row.cast ? <CastChip row={row} /> : null,
}: {
  row: Row;
  when?: string;
  chip?: React.ReactNode;
}) {
  return (
    <div className={ROW}>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/series/${row.id}`} className="tnum font-bold text-inherit no-underline hover:underline">
          {when}
        </Link>
        <Zone row={row} />
        {chip}
      </div>
      <RowContext row={row} />
      <Versus row={row} />
    </div>
  );
}

// A file starts through a temporary link; the stored file names itself an attachment, so the page stays
const startDownload = (url: string) => {
  const link = document.createElement("a");
  link.href = url;
  link.download = "";
  document.body.appendChild(link);
  link.click();
  link.remove();
};

/** The result of a series behind a button, so a reader who opened the row for something else is not told it. */
function SealedResult({ reveal, result }: { reveal: string; result: string }) {
  const [shown, setShown] = useState(false);
  const text = useRef<HTMLSpanElement>(null);
  // the button leaves with the click, so the focus moves onto the result it showed
  useEffect(() => {
    if (shown) text.current?.focus();
  }, [shown]);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="text-muted-foreground">Result</span>
      {shown ? (
        <span ref={text} tabIndex={-1} className="tnum">
          {result}
        </span>
      ) : (
        <Button variant="outline" size="xs" aria-label={reveal} onClick={() => setShown(true)}>
          Show result
        </Button>
      )}
    </div>
  );
}

/** One game of the series as a button that reads alike whether or not it has a file, because a count of files
 *  tells the score; a click downloads the file, or puts the Discord card's words for a missing one in its place. */
function GameReplay({ row, game, files, buttonRef }: { row: Row; game: number; files: ReplayFiles; buttonRef?: React.Ref<HTMLButtonElement> }) {
  const [waiting, setWaiting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const noteRef = useRef<HTMLSpanElement>(null);
  // the button leaves when its game has no file, so the focus moves onto the words in its place
  useEffect(() => {
    if (note) noteRef.current?.focus();
  }, [note]);
  const pick = async () => {
    if (waiting) return;
    setWaiting(true);
    const replays = await files.read();
    setWaiting(false);
    if (!replays) return;
    const found = gameFile(row, game, replays);
    if (found.url) startDownload(found.url);
    else setNote(found.note);
  };
  if (note) {
    return (
      <span ref={noteRef} tabIndex={-1} className="text-xs text-muted-foreground">
        Game {game} · {note}
      </span>
    );
  }
  return (
    <Button ref={buttonRef} variant="outline" size="xs" aria-busy={waiting || undefined} onClick={pick}>
      {waiting ? (
        <span className="text-muted-foreground">Loading</span>
      ) : (
        <>
          <Icon name="mdi-download" />
          Game {game}
        </>
      )}
    </Button>
  );
}

/** One recent series as one line that drops down: the day and the two sides, a mark that it has replays, and the
 *  VOD; the open part holds where it sits, its sealed result, one button per game and its page. Nothing is stored. */
function RecentRow({ row }: { row: Row }) {
  const [open, setOpen] = useState(false);
  const files = useReplayFiles(row.id);
  const panelId = useId();
  const warnId = useId();
  const firstGame = useRef<HTMLButtonElement>(null);
  // the replay mark opened the row, so the first game takes the focus once it is drawn
  const toGames = useRef(false);
  useEffect(() => {
    if (!open || !toGames.current) return;
    toGames.current = false;
    firstGame.current?.focus();
  }, [open]);
  const showGames = () => {
    if (open) {
      firstGame.current?.focus();
      return;
    }
    toGames.current = true;
    setOpen(true);
  };
  const { day, label, reveal, result, games } = recentRow(row);
  return (
    <Collapsible className={ROW} open={open} onOpenChange={setOpen}>
      {/* a phone puts the sides on a line of their own; the caster's name gives way first on the day's line */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <CollapsibleTrigger
          aria-controls={panelId}
          aria-label={label}
          className="flex min-h-8 shrink-0 items-center gap-1 rounded-sm pr-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Icon name={open ? "mdi-chevron-down" : "mdi-chevron-right"} className="w-4 shrink-0 text-center text-muted-foreground" />
          <span className="tnum font-bold">{day}</span>
        </CollapsibleTrigger>
        <div className="order-last min-w-0 basis-full min-[600px]:order-none min-[600px]:flex-1">
          <Versus row={row} className="mt-0" />
        </div>
        {row.replays || row.cast ? (
          <span className="flex min-w-0 flex-1 items-center justify-end gap-2 min-[600px]:flex-initial">
            {row.replays ? (
              <Tooltip>
                <TooltipTrigger render={<Button variant="ghost" size="icon-xs" aria-label="Replays" aria-controls={panelId} onClick={showGames} />}>
                  <Icon name="mdi-download" />
                </TooltipTrigger>
                <TooltipContent>Replays</TooltipContent>
              </Tooltip>
            ) : null}
            {row.cast ? <CastChip row={row} vod className="min-w-0 shrink" /> : null}
          </span>
        ) : null}
      </div>
      {/* the panel stays in the page so the toggle always names it; its parts are drawn only while it is open */}
      <CollapsibleContent id={panelId} keepMounted className="pl-5">
        {open ? (
          <div className="mt-1 flex flex-col gap-1.5">
            <RowContext row={row} />
            {result ? <SealedResult reveal={reveal} result={result} /> : null}
            {row.replays ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-muted-foreground">Replays</span>
                {Array.from({ length: games }, (_, index) => (
                  <GameReplay key={index} row={row} game={index + 1} files={files} buttonRef={index ? undefined : firstGame} />
                ))}
                {files.failed ? <span className="text-xs text-muted-foreground">Could not be loaded.</span> : null}
              </div>
            ) : null}
            <div className="flex flex-wrap items-baseline gap-x-1.5">
              <Link href={`/series/${row.id}`} aria-describedby={warnId}>
                Open series
              </Link>
              <span className="text-xs text-muted-foreground">
                <span aria-hidden="true">· </span>
                <span id={warnId}>shows the result</span>
              </span>
            </div>
          </div>
        ) : null}
      </CollapsibleContent>
    </Collapsible>
  );
}

/** The newest played series, then the newest recordings they do not hold; a row shows its result only once it is opened. */
export function RecentSeries({ rows, vods, loading, order }: { rows: Row[]; vods: Row[]; loading: boolean; order: number }) {
  const groups = recentGroups(rows, vods);
  // a label parts two groups, so one group alone wears none
  const labelled = groups.completed.length > 0 && groups.vods.length > 0;
  if (!loading && !groups.completed.length && !groups.vods.length) return null;
  return (
    <HomePanel icon="mdi-flag-checkered" title="GNL Recent Series" order={order} fold="home:recent">
      {loading ? (
        <SkeletonRows rows={3} />
      ) : (
        <>
          {labelled ? <span className={LABEL}>Completed</span> : null}
          {groups.completed.map((row) => (
            <RecentRow key={row.id} row={row} />
          ))}
          {labelled ? <span className={LABEL}>Recent VODs</span> : null}
          {groups.vods.map((row) => (
            <RecentRow key={row.id} row={row} />
          ))}
        </>
      )}
    </HomePanel>
  );
}

/** The next series of the whole app, the cast ones first; for a captain, first the fixtures of other events
 *  they still have to draft; the current season's fixtures sit on their rounds in My Season. */
export function NextMatches({
  rows,
  casts,
  fixtures,
  loading,
  failed,
  order,
}: {
  rows: Row[];
  casts: Row[];
  fixtures: Row[];
  loading: boolean;
  failed?: boolean;
  order: number;
}) {
  const groups = seriesGroups(rows, casts);
  const timed = groups.casts.length + groups.next.length;
  return (
    <HomePanel
      icon="mdi-clock-outline"
      title="GNL Upcoming Series"
      order={order}
      fold="home:upcoming"
      action={loading ? null : (
          // a narrow phone shortens the link, so the title, its fold chevron and the link share one line
          <Link href="/upcoming" aria-label="All upcoming" className="text-on-banner underline">
            All<span className="max-[419px]:hidden"> upcoming</span>
          </Link>
        )}
    >
      {loading ? (
        <SkeletonRows rows={3} />
      ) : (
        <>
          {fixtures.map((fixture) => {
            const row = captainRow(fixture);
            if (!row) return null;
            return (
              <div key={fixture.match_id} className={ROW}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="tnum font-bold">{row.when}</span>
                  <Button size="sm" variant="outline" className="ml-auto" nativeButton={false} render={<Link href={row.to} />}>
                    <Icon name="mdi-sword-cross" />
                    Open match
                  </Button>
                </div>
                {fixture.event ? <div className="text-sm text-muted-foreground">{fixture.event}</div> : null}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                  {[fixture.team1, fixture.team2].filter(Boolean).map((team: Row, index: number) => (
                    <span key={team.id} className="flex min-w-0 items-center gap-2">
                      {index ? <span>vs</span> : null}
                      <TeamName team={team} />
                    </span>
                  ))}
                </div>
                <div className="text-sm text-muted-foreground">{row.drafted}</div>
              </div>
            );
          })}
          {groups.casts.length ? <span className={LABEL}>Casts</span> : null}
          {groups.casts.map((row) => (
            <SeriesRow key={row.id} row={row} />
          ))}
          {groups.casts.length && groups.next.length ? <span className={LABEL}>Next</span> : null}
          {groups.next.map((row) => (
            <SeriesRow key={row.id} row={row} />
          ))}
          {timed || fixtures.length ? null : failed ? (
            <Quiet>Could not be loaded.</Quiet>
          ) : (
            <p className="text-sm">No series is booked. A booked time shows here as soon as two players agree one.</p>
          )}        </>
      )}
    </HomePanel>
  );
}
