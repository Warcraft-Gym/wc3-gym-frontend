"use client";
import Link from "next/link";
import { CastChips, type CastSeries } from "@/components/CastChips";
import { TeamName } from "@/components/TeamName";
import { ROW } from "@/components/home/HomePanel";
import { Versus } from "@/components/home/SeriesPanels";
import { rowContext } from "@/helpers/home-hub.mjs";

/** One series and who casts it: the time linked to the series, its label, the two teams, the two players
 *  and the cast chips. It prints no score, so a list of casts gives no result away. */
export function SeriesCastRow({ row, when, hideClaim }: { row: CastSeries; when: string; hideClaim?: boolean }) {
  return (
    <div className={ROW}>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/series/${row.id}`} className="tnum font-bold text-inherit no-underline hover:underline">
          {when}
        </Link>
        <span className="text-sm text-muted-foreground">{rowContext(row)}</span>
        <span className="ml-auto">
          <CastChips series={row} hideClaim={hideClaim} />
        </span>
      </div>
      {row.team1 && row.team2 ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <TeamName team={row.team1} />
          <span>vs</span>
          <TeamName team={row.team2} />
        </div>
      ) : null}
      <Versus row={row} />
    </div>
  );
}

export default SeriesCastRow;
