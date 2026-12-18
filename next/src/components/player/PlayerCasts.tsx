"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/Icon";
import { CastChips } from "@/components/CastChips";
import { Quiet } from "@/components/home/HomePanel";
import { SeriesRow } from "@/components/home/SeriesPanels";
import { useSeriesStore } from "@/stores";
import { NO_CASTS, addCasts, castWhen, castsCount } from "@/helpers/player-casts.mjs";

type Shown = ReturnType<typeof addCasts>;

/** The series this member cast, newest first, each in Home's row with its platform chip; a played cast with no VOD
 *  reads "No VOD", or "Add VOD" to its owner. The card draws only once a read found a cast, because most players never cast. */
export function PlayerCasts({ playerId }: { playerId: number }) {
  const seriesStore = useSeriesStore();
  const [shown, setShown] = useState<Shown>(NO_CASTS);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  // A failed first read draws no card, because the page stands without it
  useEffect(() => {
    let live = true;
    seriesStore
      .playerCasts(playerId)
      .then(({ items, total }: { items: unknown[]; total: number | null }) => live && setShown(addCasts(NO_CASTS, items, total)))
      .catch(() => null);
    return () => {
      live = false;
    };
  }, [seriesStore, playerId]);

  const showMore = async () => {
    setLoading(true);
    setFailed(false);
    try {
      const { items, total } = await seriesStore.playerCasts(playerId, shown.offset);
      setShown((was) => addCasts(was, items, total));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  if (!shown.rows.length) return null;

  return (
    <Card className="card mt-6 gap-0 py-0">
      <CardTitle className="flex flex-wrap items-center gap-2 banner bg-banner px-4 py-3 text-primary">
        <Icon name="mdi-video" />
        <h2 className="contents">Casts</h2>
        <span className="ml-auto text-sm font-normal text-on-banner">{castsCount(shown)}</span>
      </CardTitle>
      <CardContent className="p-4">
        <div>
          {shown.rows.map((row) => (
            <SeriesRow
              key={row.id}
              row={row}
              when={castWhen(row)}
              chip={
                <div className="ml-auto">
                  <CastChips series={row} ofCaster={playerId} />
                </div>
              }
            />
          ))}
        </div>
        {shown.more ? (
          <Button variant="ghost" size="sm" className="mt-2 text-primary-text" disabled={loading} onClick={showMore}>
            <Icon name={loading ? "mdi-loading mdi-spin" : "mdi-chevron-down"} />
            Show more
          </Button>
        ) : null}
        {failed ? <Quiet>More casts could not be loaded.</Quiet> : null}
      </CardContent>
    </Card>
  );
}

export default PlayerCasts;
