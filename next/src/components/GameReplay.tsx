"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/Icon";
import { gameFile } from "@/helpers/home-hub.mjs";
import type { ReplayFiles } from "@/hooks/replay-files";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

// A file starts through a temporary link; the stored file names itself an attachment, so the page stays
const startDownload = (url: string) => {
  const link = document.createElement("a");
  link.href = url;
  link.download = "";
  document.body.appendChild(link);
  link.click();
  link.remove();
};

/** One game of a series as a button that reads alike whether or not it has a file, because a count of files
 *  tells the score; a click downloads the file, or puts the Discord card's words for a missing one in its place. */
export function GameReplay({ row, game, files, buttonRef }: { row: Row; game: number; files: ReplayFiles; buttonRef?: React.Ref<HTMLButtonElement> }) {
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

export default GameReplay;
