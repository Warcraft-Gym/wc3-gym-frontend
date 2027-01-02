/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { Fragment } from "react";
import { RaceIcon } from "@/components/RaceIcon";
import { SyncedLine } from "@/components/SyncedLine";
import { record } from "@/helpers/figures.mjs";
import { raceWrapper } from "@/helpers/races.js";
import { tagsActiveFirst } from "@/helpers/tags.mjs";
import { getAllRaceStats } from "@/helpers/w3c-stats.js";
import { cn } from "@/lib/utils";

type Row = Record<string, any>;

const raceName = (race: string) => raceWrapper.getRaceObject(race)?.name || race;

/** One short block of the detail: a caption over plain lines. */
function Block({ caption, className, children }: { caption: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-1 text-xs text-muted-foreground">{caption}</div>
      {children}
    </div>
  );
}

/** Every fact of one row of the players list, under the row; it reads nothing of its own. */
export function PlayerDetail({ row, isAdmin }: { row: Row; isAdmin: boolean }) {
  const races: Row[] = row.id != null ? getAllRaceStats(row).filter((stat: Row) => (stat.games || 0) > 0) : [];
  const seasons: Row[] = row.gnl_seasons ?? [];
  const tags: Row[] = isAdmin ? tagsActiveFirst(row.tags ?? []) : [];
  // the row cuts a long name, so the detail states it in full
  const identity: [string, React.ReactNode][] = [["Name", row.name], ...(row.discordTag ? [["Discord", row.discordTag] as [string, React.ReactNode]] : [])];
  const figures: [string, React.ReactNode][] = [
    ["Rating", row.rating ?? "—"],
    ["Series record", record(row.career?.series_won, row.career?.series_lost) ?? "—"],
    ["Games record", record(row.career?.games_won, row.career?.games_lost) ?? "—"],
  ];
  return (
    /* sticky: stays in view when the summary row scrolls sideways on a narrow window */
    <div className="sticky left-0 max-w-[calc(100vw-48px)] p-4">
      {/* each block is as wide as its lines, and the blocks wrap by the room the card gives them */}
      <div className="flex flex-wrap gap-x-10 gap-y-4 text-sm">
        <Block caption="Player">
          <div className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-1">
            {identity.map(([label, value]) => (
              <div key={label} className="contents">
                <span className="text-muted-foreground">{label}</span>
                <span className="break-all">{value}</span>
              </div>
            ))}
          </div>
        </Block>
        {row.id != null ? (
          <Block caption="W3C ladder">
            {races.length ? (
              <div className="grid grid-cols-[repeat(4,max-content)] items-center gap-x-1.5 gap-y-1">
                {races.map((stat) => (
                  <div key={stat.race} className="contents">
                    <RaceIcon raceIdentifier={stat.race} />
                    <span>{raceName(stat.race)}</span>
                    <span className="text-right font-medium">{stat.mmr}</span>
                    <span className="text-muted-foreground">
                      {record(stat.wins, stat.losses) ?? "—"} in season {stat.wc3_season}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-muted-foreground">No ladder games</div>
            )}
            <div className="mt-1">
              <SyncedLine player={row} />
            </div>
          </Block>
        ) : null}
        <Block caption="Gym Newbie League">
          <div className="grid grid-cols-[repeat(2,max-content)] gap-x-3 gap-y-1">
            {figures.map(([label, figure]) => (
              <div key={label} className="contents">
                <span className="text-muted-foreground">{label}</span>
                <span>{figure}</span>
              </div>
            ))}
          </div>
        </Block>
        {seasons.length ? (
          <Block caption="Seasons" className="max-w-[17rem]">
            {/* a line breaks between two names, never inside one */}
            <p>{seasons.map((season, index) => <Fragment key={season.id}>{index ? ", " : ""}<span className="whitespace-nowrap">{season.name}</span></Fragment>)}</p>
          </Block>
        ) : null}
        {tags.length ? (
          <Block caption="Tags">
            {tags.map((tag) => (
              <div key={tag.id} className="flex flex-wrap items-baseline gap-x-2">
                <span className="break-all">{tag.tag}</span>
                {tag.active ? <span className="text-muted-foreground">Active</span> : null}
                {tag.source === "claim" ? <span className="text-muted-foreground">Claimed</span> : null}
              </div>
            ))}
          </Block>
        ) : null}
        {row.id == null ? <div className="basis-full text-muted-foreground">No player holds this career row.</div> : null}
      </div>
    </div>
  );
}

export default PlayerDetail;
