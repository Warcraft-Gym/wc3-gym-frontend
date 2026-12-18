"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/Icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useSeriesStore } from "@/stores";

type Replay = { game_no: number; url: string };

// A line in place of the games wears the solid muted ink, never an opacity
const NOTE = "text-muted-foreground data-disabled:opacity-100";

/** The replay files of one series behind a download icon, one item a game; the files are read when the menu first opens. */
export function ReplaysMenu({ seriesId }: { seriesId: number }) {
  const seriesStore = useSeriesStore();
  const [replays, setReplays] = useState<Replay[] | null>(null); // null until a read answers
  const [failed, setFailed] = useState(false);
  const reading = useRef(false);

  // A failed read leaves the list unread, so the next open reads again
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
        {failed ? (
          <DropdownMenuItem disabled className={NOTE}>
            Could not be loaded.
          </DropdownMenuItem>
        ) : !replays ? (
          <DropdownMenuItem disabled className={NOTE}>
            Loading
          </DropdownMenuItem>
        ) : replays.length ? (
          replays.map((replay) => (
            <DropdownMenuItem key={replay.game_no} render={<a href={replay.url} download />}>
              <Icon name="mdi-download" />
              Game {replay.game_no}
            </DropdownMenuItem>
          ))
        ) : (
          <DropdownMenuItem disabled className={NOTE}>
            No replay stored
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default ReplaysMenu;
