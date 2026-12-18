"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { DateTime } from "luxon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/Icon";
import { PlayerName } from "@/components/PlayerName";
import { TeamName } from "@/components/TeamName";
import { HomePanel, Quiet, ROW, SkeletonRows } from "@/components/home/HomePanel";
import { PLATFORM_ICONS, onNow, platformOf } from "@/helpers/casts.mjs";
import { captainRow, playedDay, rowContext, seriesGroups, seriesWhen } from "@/helpers/home-hub.mjs";
import { gmt } from "@/helpers/timezone.mjs";
import { cn } from "@/lib/utils";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

// A group's label, the quiet sub-heading of a card
const LABEL = "mt-3 block text-xs font-medium text-muted-foreground first:mt-0";
// The clock moves the "on now" window, so a chip reads it again every minute
const TICK = 60 * 1000;

/** The two sides of a home series row: the players, the teams that field them, or "To be decided". */
export function Versus({ row }: { row: Row }) {
  const side = (index: 1 | 2) => {
    const player = row[`player${index}`];
    const team = row[`team${index}`];
    if (player) return <PlayerName player={player} race={player.race ?? undefined} mmr={player.mmr ?? null} />;
    // a fixture names both teams on the line above, so a side of one reads what is still to fill
    if (team && !(row.team1 && row.team2)) return <TeamName team={team} />;
    return <span className="text-muted-foreground">To be decided</span>;
  };
  return (
    <div className="mt-1 grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-0.5 min-[600px]:flex min-[600px]:flex-wrap min-[600px]:gap-x-2.5">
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
      {row.cast.name}
      {live ? " · on now" : null}
    </Badge>
  );
}

/** One series: its time and its caster, where it sits and its teams, then its two sides; Home's row unless a caller passes its own time and chip. */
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
        {chip}
      </div>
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
      <Versus row={row} />
    </div>
  );
}

/** One recorded series: the day it was played, its two sides and its VOD, and never its result. */
function VodRow({ row }: { row: Row }) {
  return (
    <div className={ROW}>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/series/${row.id}`} className="tnum font-bold text-inherit no-underline hover:underline">
          {playedDay(row)}
        </Link>
        <CastChip row={row} vod className="ml-auto" />
      </div>
      <Versus row={row} />
    </div>
  );
}

/** The next series of the whole app, the cast ones first, then the newest recordings; for a captain, first the
 *  fixtures of other events he still has to draft; the current season's fixtures sit on their rounds in My Season. */
export function NextMatches({
  rows,
  casts,
  vods,
  fixtures,
  loading,
  failed,
  order,
}: {
  rows: Row[];
  casts: Row[];
  vods: Row[];
  fixtures: Row[];
  loading: boolean;
  failed?: boolean;
  order: number;
}) {
  const groups = seriesGroups(rows, casts, vods);
  // the rows that print a time; a recording prints its day
  const timed = groups.casts.length + groups.next.length;
  return (
    <HomePanel
      icon="mdi-clock-outline"
      title="GNL Upcoming Series"
      order={order}
      action={loading ? null : <Link href="/upcoming" className="text-on-banner underline">All upcoming</Link>}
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
          {groups.vods.length ? <span className={LABEL}>Recent VODs</span> : null}
          {groups.vods.map((row) => (
            <VodRow key={row.id} row={row} />
          ))}
          {timed || groups.vods.length || fixtures.length ? null : failed ? (
            <Quiet>Could not be loaded.</Quiet>
          ) : (
            <p className="text-sm">No series is booked. A booked time shows here as soon as two players agree one.</p>
          )}
          {timed ? <Quiet>Times in your zone, {gmt(DateTime.local().offset)}</Quiet> : null}
        </>
      )}
    </HomePanel>
  );
}
