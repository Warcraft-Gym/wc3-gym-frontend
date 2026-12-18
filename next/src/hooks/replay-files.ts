"use client";
import { useRef, useState } from "react";
import { useSeriesStore } from "@/stores";

export type Replay = { game_no: number; url: string };

/** The replay files of one series as a caller asks for them: the read, and whether the last read failed. */
export type ReplayFiles = { read: () => Promise<Replay[] | null>; failed: boolean };

/** The replay files of one series, read once on the first ask and shared by every later ask; a failed read is
 *  forgotten, so the next ask reads again. The read answers the files, or null when it failed. */
export function useReplayFiles(seriesId: number): ReplayFiles {
  const seriesStore = useSeriesStore();
  const [failed, setFailed] = useState(false);
  const files = useRef<Promise<Replay[] | null> | null>(null);

  const read = () => {
    if (!files.current) {
      setFailed(false);
      files.current = seriesStore.seriesReplays(seriesId).then(
        (rows: Replay[] | null) => rows ?? [],
        () => {
          files.current = null;
          setFailed(true);
          return null;
        },
      );
    }
    return files.current;
  };

  return { read, failed };
}
