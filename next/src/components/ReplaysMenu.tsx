"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/Icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useSeriesStore } from "@/stores";

type Replay = { game_no: number; url: string };

/** The replay files of one series as a caller draws them: the files, the line that stands in their place, and the read. */
export type ReplayFiles = { replays: Replay[]; note: string | null; read: () => void };

/** The replay files of one series, read on the first ask; a failed read leaves them unread, so the next ask reads again. */
export function useReplayFiles(seriesId: number): ReplayFiles {
  const seriesStore = useSeriesStore();
  const [replays, setReplays] = useState<Replay[] | null>(null); // null until a read answers
  const [failed, setFailed] = useState(false);
  const reading = useRef(false);

  const read = async () => {
    if (replays || reading.current) return;
    reading.current = true;
    setFailed(false);
    try {
      const rows: Replay[] = (await seriesStore.seriesReplays(seriesId)) ?? [];
      setReplays([...rows].sort((a, b) => a.game_no - b.game_no));
    } catch {
      setFailed(true);
    } finally {
      reading.current = false;
    }
  };

  // the line in place of the files: a failed read, a read still running, or no file stored
  const note = failed ? "Could not be loaded." : !replays ? "Loading" : replays.length ? null : "No replay stored";
  return {
    replays: replays ?? [],
    note,
    read: () => {
      read();
    },
  };
}

// A line in place of the games wears the solid muted ink, never an opacity
const NOTE = "text-muted-foreground data-disabled:opacity-100";

/** The replay files of one series behind a download icon, one item a game; the files are read when the menu first opens. */
export function ReplaysMenu({ seriesId }: { seriesId: number }) {
  const { replays, note, read } = useReplayFiles(seriesId);
  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) read();
      }}
    >
      <Tooltip>
        <TooltipTrigger render={<DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" aria-label="Download replays" />} />}>
          <Icon name="mdi-download" />
        </TooltipTrigger>
        <TooltipContent>Download replays</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-auto whitespace-nowrap">
        {note ? (
          <DropdownMenuItem disabled className={NOTE}>
            {note}
          </DropdownMenuItem>
        ) : (
          replays.map((replay) => (
            <DropdownMenuItem key={replay.game_no} render={<a href={replay.url} download />}>
              <Icon name="mdi-download" />
              Game {replay.game_no}
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The replay files a caller read with `useReplayFiles`, as one small download link a game. */
export function ReplayLinks({ files }: { files: ReplayFiles }) {
  if (files.note) return <span className="text-muted-foreground">{files.note}</span>;
  return (
    <>
      {files.replays.map((replay) => (
        <a key={replay.game_no} href={replay.url} download className="inline-flex items-center gap-1">
          <Icon name="mdi-download" />
          Game {replay.game_no}
        </a>
      ))}
    </>
  );
}

export default ReplaysMenu;
