"use client";
import { RaceIcon } from "@/components/RaceIcon";
import { Badge } from "@/components/ui/badge";
import { TapTooltip } from "@/components/ui/TapTooltip";
import { raceWrapper } from "@/helpers/races.js";
import { getAllRaceStats } from "@/helpers/w3c-stats.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
type RaceStat = { race: string; mmr?: number; wins?: number; losses?: number; games?: number; wc3_season?: number; stale?: boolean };

const raceName = (race: string) => raceWrapper.getRaceObject(race)?.name || race;

/** One chip per race the player has ladder games on: race icon + that race's MMR.
 *  A player is not one race, so every raced MMR shows; races without games stay hidden.
 *  `max` keeps the best ones as chips and folds the rest into a "+n" chip.
 *  `plain` draws each race as a fixed track of icon and number, so a table column lines them up. */
export function RaceMmrChips({
  player,
  max = Infinity,
  plain,
}: {
  player: Record<string, any>; // needs race_mmrs; a stale race names its own season
  max?: number;
  plain?: boolean;
}) {
  // the summary lists the window races by MMR, then the stale ones
  const raceStats: RaceStat[] = getAllRaceStats(player).filter((stat: RaceStat) => (stat.games || 0) > 0);
  const folded =
    raceStats.length > max ? (
      <div>
        {raceStats.slice(max).map((stat) => (
          <div key={stat.race}>
            {raceName(stat.race)} {stat.mmr}
            {stat.stale ? ` (S${stat.wc3_season})` : ""}
          </div>
        ))}
      </div>
    ) : null;
  if (plain) {
    return (
      <span className="inline-flex items-center gap-3">
        {raceStats.slice(0, max).map((stat) => (
          <TapTooltip
            key={stat.race}
            className="inline-flex items-center gap-1"
            content={`${raceName(stat.race)}: ${stat.wins || 0} wins, ${stat.losses || 0} losses in season ${stat.wc3_season}`}
          >
            <RaceIcon raceIdentifier={stat.race} />
            <span className="tnum w-[4ch] text-right">{stat.mmr}</span>
            {stat.stale ? <span className="text-xs text-muted-foreground">S{stat.wc3_season}</span> : null}
          </TapTooltip>
        ))}
        {folded ? (
          <TapTooltip className="text-xs text-muted-foreground" content={folded}>
            +{raceStats.length - max}
          </TapTooltip>
        ) : null}
        {!raceStats.length ? <span className="text-xs leading-tight whitespace-normal text-muted-foreground">No ladder games</span> : null}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      {raceStats.slice(0, max).map((stat) => (
        <TapTooltip
          key={stat.race}
          content={`${raceName(stat.race)}: ${stat.wins || 0} wins, ${stat.losses || 0} losses in season ${stat.wc3_season}`}
        >
          <Badge variant="secondary">
            <RaceIcon raceIdentifier={stat.race} />
            {stat.mmr}
            {stat.stale ? <span className="ml-1 text-xs text-muted-foreground">S{stat.wc3_season}</span> : null}
          </Badge>
        </TapTooltip>
      ))}
      {folded ? (
        <TapTooltip content={folded}>
          <Badge variant="secondary">+{raceStats.length - max}</Badge>
        </TapTooltip>
      ) : null}
      {!raceStats.length ? <span className="text-xs text-muted-foreground">no ladder games</span> : null}
    </span>
  );
}

export default RaceMmrChips;
