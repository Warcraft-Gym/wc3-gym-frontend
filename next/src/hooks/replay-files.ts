"use client";
import { useRef, useState } from "react";
import { useSeriesStore } from "@/stores";

export type Replay = { game_no: number; url: string };

/** The replay files of one series as a caller asks for them: the read, and whether the last read failed. */
export type ReplayFiles = { read: () => Promise<Replay[] | null>; failed: boolean };

/** The replay files of one series, read once on the first ask and shared by every later ask; a failed read is
 *  forgotten, so the next ask reads again. The read answers the files, or null when it failed. A page that moves
 *  on to another series reads that series' files. */
export function useReplayFiles(seriesId: number): ReplayFiles {
  const seriesStore = useSeriesStore();
  const [failedFor, setFailedFor] = useState<number | null>(null);
  const files = useRef<{ id: number; answer: Promise<Replay[] | null> } | null>(null);

  const read = () => {
    if (files.current?.id !== seriesId) {
      setFailedFor(null);
      const answer: Promise<Replay[] | null> = seriesStore.seriesReplays(seriesId).then(
        (rows: Replay[] | null) => rows ?? [],
        () => {
          if (files.current?.answer === answer) files.current = null;
          setFailedFor(seriesId);
          return null;
        },
      );
      files.current = { id: seriesId, answer };
    }
    return files.current.answer;
  };

  return { read, failed: failedFor === seriesId };
}
