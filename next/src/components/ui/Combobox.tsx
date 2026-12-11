"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";

// keywords: more text the search matches, such as a player's battle tags
export type ComboboxItem = { value: string; title: string; keywords?: string[] };

// The button is one line tall, so a row that stacks two lines in the list lies flat in it: the
// second line goes beside the first, and the end of it gives way to an ellipsis
const CHOSEN =
  "flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap [&_.flex-col]:min-w-0 [&_.flex-col]:flex-row [&_.flex-col]:items-baseline [&_.flex-col]:gap-2 [&_.flex-col>*:last-child]:truncate";

/** The port of `v-autocomplete`: a Command inside a Popover. `row` draws an item the way
 *  the Vue item slot did, so a row can carry a race icon, a flag or a PlayerName.
 *  With `onSearch` the list is the server's answer: each keystroke reaches the caller,
 *  which passes the matching items back, and the Command filters nothing itself. */
export function Combobox<T extends ComboboxItem>({
  items,
  value,
  onChange,
  label,
  placeholder = "Search",
  empty = "No match",
  row,
  className,
  id,
  disabled,
  onSearch,
}: {
  items: T[];
  value: string | null;
  onChange: (value: string | null) => void;
  label?: string;
  placeholder?: string;
  empty?: string;
  row?: (item: T) => React.ReactNode;
  className?: string;
  id?: string;
  disabled?: boolean;
  onSearch?: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const chosen = items.find((i) => i.value === value) ?? null;
  // the list opens on the chosen row, as a select does; the key is the one its CommandItem carries, trimmed as cmdk trims it
  const opensOn = chosen ? (onSearch ? chosen.value : chosen.title).trim() : undefined;
  // each open mounts a new list; cmdk calls its ref on every render, so the list centres once, on the first call
  const centred = useRef<HTMLDivElement | null>(null);
  const centreChosen = (list: HTMLDivElement | null) => {
    if (!list || list === centred.current) return;
    centred.current = list;
    const row = [...list.querySelectorAll<HTMLElement>("[cmdk-item]")].find((el) => el.dataset.value === opensOn);
    // the chosen row sits in the middle, so the rows on both sides show; only the list scrolls, never the page
    if (row) list.scrollTop = row.offsetTop - list.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {/* an id names the Field label that titles this control, so the aria-label stays for the rest */}
      <PopoverTrigger
        render={
          <Button id={id} variant="outline" role="combobox" aria-label={id ? undefined : label} disabled={disabled} className={cn("w-full justify-between font-normal", className)}>
            <span className={CHOSEN}>{chosen ? (row ? row(chosen) : chosen.title) : (label ?? placeholder)}</span>
            <Icon name="mdi-chevron-down" className="opacity-60" />
          </Button>
        }
      />
      <PopoverContent className="w-(--anchor-width) p-0" align="start">
        <Command shouldFilter={!onSearch} defaultValue={opensOn}>
          {onSearch ? (
            <CommandInput
              placeholder={placeholder}
              value={text}
              onValueChange={(next) => {
                setText(next);
                onSearch(next);
              }}
            />
          ) : (
            <CommandInput placeholder={placeholder} />
          )}
          <CommandList ref={centreChosen}>
            <CommandEmpty>{empty}</CommandEmpty>
            {items.map((item) => (
              <CommandItem
                key={item.value}
                // the Command matches on the title; a server list keys on the value, so two equal names stay apart
                value={onSearch ? item.value : item.title}
                keywords={item.keywords}
                onSelect={() => {
                  onChange(item.value);
                  setOpen(false);
                }}
              >
                {row ? row(item) : item.title}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
