/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SortingState } from "@tanstack/react-table";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable } from "@/components/ui/DataTable";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { BulkSeasonSignupDialog, type BulkSeasonSignupDialogHandle } from "@/components/BulkSeasonSignupDialog";
import { CareerStatsDialog, type CareerStatsDialogHandle } from "@/components/CareerStatsDialog";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { CountrySelect } from "@/components/CountrySelect";
import { EditPlayerDialog, type EditPlayerDialogHandle } from "@/components/EditPlayerDialog";
import { FilterPanel } from "@/components/FilterPanel";
import { PageHeader } from "@/components/PageHeader";
import { PlayerName, type Player } from "@/components/PlayerName";
import { RaceMmrChips } from "@/components/RaceMmrChips";
import { RaceSelect } from "@/components/RaceSelect";
import { RowActions } from "@/components/RowActions";
import { SeasonSignupDialog, type SeasonSignupDialogHandle } from "@/components/SeasonSignupDialog";
import { StatusAlert } from "@/components/StatusAlert";
import { W3CMmr } from "@/components/W3CMmr";
import { MergePlayerDialog, MoveTagDialog } from "./PersonTagDialogs";
import { PlayerDetail } from "./PlayerDetail";
import { PHONE_BAR_SPACE, PlayerBulkBar, type BulkBusy } from "./PlayerBulkBar";
import { useDeleteDialog } from "@/hooks/delete-dialog";
import { MD_AND_UP, useBreakpoint } from "@/hooks/breakpoint";
import { resolveCurrentSeasonId } from "@/helpers/current-season.js";
import { record as recordFigure } from "@/helpers/figures.mjs";
import { findSeason } from "@/helpers/season-slug.mjs";
import { filterByMmrRange, gnlSeasonsOf, matchesPlayerSearch, playersWithCareers, runEach, sortPlayers, toggleIds } from "@/helpers/players.mjs";
import { isListFilter, listFilterQuery, tagsActiveFirst } from "@/helpers/tags.mjs";
import { getAllRaceStats, hasLowGamesTwoSeasons, hasW3CStatsTwoSeasons } from "@/helpers/w3c-stats.js";
import { cn } from "@/lib/utils";
import { useAuth, usePlayerCareerStatsStore, usePlayerStore, useSeason } from "@/stores";

type Row = Record<string, any>;
type Flag = "no_stats" | "low_games" | "unlinked" | "no_discord" | "claimed";
// The name takes the width the other columns leave and cuts a long name, so the table never scrolls sideways for it;
// only the name shrinks, so the games slot and the flag keep their place over the Discord line.
const NAME = "w-full max-w-0 [&_.player-name]:max-w-full [&_.player-name>*]:shrink-0 [&_.player-name>.name]:shrink [&_.name]:truncate";
// A line under the cell's first line: a count or the Discord name.
const SECOND = "truncate text-xs text-muted-foreground";
const PAGE_SIZE = 25;

// ponytail: the last answer lives in the module until a full page load; a shared read cache replaces it when the app gets one.
const kept: { role?: string; players?: Row[]; careers?: Row[]; currentSeasonId?: number | null } = {};

const emptyPlayer = () => ({ name: "", battleTag: "", country: "", discordTag: "", discordId: "", mmr: 0, race: "" });
const bestMmr = (player: Row) => Math.max(0, ...getAllRaceStats(player).filter((stat: Row) => !stat.stale && (stat.games || 0) > 0).map((stat: Row) => stat.mmr || 0));
// the column title names what the figure counts, so the cell is the record alone
const record = (won?: number | null, lost?: number | null) => (won == null || lost == null ? "—" : recordFigure(won, lost) ?? "—");
const more = (count: number, noun: string) => `+${count} ${noun}${count === 1 ? "" : "s"}`;
// A click on a control inside a cell is its own, so it does not open the detail row.
const ownClick = (event: React.MouseEvent) => {
  if ((event.target as Element).closest('a, button, [role="checkbox"], [data-slot="tooltip-trigger"]')) event.stopPropagation();
};

export function PlayersView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const playerStore = usePlayerStore();
  const careerStore = usePlayerCareerStatsStore();
  const seasonStore = useSeason();
  const { isAdmin, isCaptain } = useAuth();
  // two MMR tracks from the md breakpoint, one on a phone
  const wide = useBreakpoint(MD_AND_UP);
  const editDialog = useRef<EditPlayerDialogHandle>(null);
  const signupDialog = useRef<SeasonSignupDialogHandle>(null);
  const careerDialog = useRef<CareerStatsDialogHandle>(null);
  const bulkSignupDialog = useRef<BulkSeasonSignupDialogHandle>(null);

  // the list answers by role, so an answer kept for another role is never shown
  const role = `${isAdmin}:${isCaptain}`;
  const [first] = useState<typeof kept>(() => (kept.role === role ? { ...kept } : {}));
  const [players, setPlayers] = useState<Row[]>(first.players ?? []);
  const [careers, setCareers] = useState<Row[]>(first.careers ?? []);
  const [currentSeasonId, setCurrentSeasonId] = useState<number | null>(first.currentSeasonId ?? null);
  // which of the three reads have answered once; the rows wait for all of them
  const [listsRead, setListsRead] = useState(first.players !== undefined);
  const [currentRead, setCurrentRead] = useState(first.currentSeasonId !== undefined);
  const [seasonsRead, setSeasonsRead] = useState(() => seasonStore.seasons.length > 0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [race, setRace] = useState<string | null>(null);
  const [range, setRange] = useState<number[]>([0, 3000]);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [sorting, setSorting] = useState<SortingState>([{ id: "rating", desc: true }]);
  const [page, setPage] = useState(0);
  const [newOpen, setNewOpen] = useState(false);
  const [newPlayer, setNewPlayer] = useState<Row>(emptyPlayer);
  const [creating, setCreating] = useState(false);
  const [creationError, setCreationError] = useState<string | null>(null);
  const [sync, setSync] = useState<Record<number, "loading" | "success" | "error">>({});
  const deletion = useDeleteDialog();
  const [moving, setMoving] = useState<Row | null>(null);
  const [merging, setMerging] = useState<Row | null>(null);
  // the ticked players an admin runs one action on; a filter change clears them, so none is out of view
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkBusy, setBulkBusy] = useState<BulkBusy>(null);
  const [bulkNotice, setBulkNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  // the signup one ask is about; it stays while the dialog fades, so the text never blanks
  const [removal, setRemoval] = useState<{ player: Row; season: Row } | null>(null);
  const [removalOpen, setRemovalOpen] = useState(false);
  // the ids each server-side "Show only" entry selects; the full list stays loaded for the person search
  const [listed, setListed] = useState<Partial<Record<Flag, Set<number>>>>({});

  // one read per server-side entry, so the entries combine the way the others do
  const serverFlags = flags.filter(isListFilter);
  const serverKey = serverFlags.join(",");
  useEffect(() => {
    let live = true;
    Promise.all(serverFlags.map(async (flag) => [flag, new Set<number>((await playerStore.fetchFilteredPlayers(listFilterQuery(flag)!)).map((row: Row) => row.id))] as const))
      .then((pairs) => { if (live) setListed(Object.fromEntries(pairs)); })
      .catch((e) => { if (live) setError((e as Error).message); });
    return () => { live = false; };
    // the store's members are rebuilt every render, so the chosen entries drive the read
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverKey]);

  const refilter = () => { setPage(0); setSelected(new Set()); };

  // the player list and the career list; rows already on screen stay while it runs
  const read = () => Promise.all([playerStore.fetchPlayers(), careerStore.fetchAll()])
    .then(([playerRows, careerRows]) => {
      kept.players = playerRows || []; kept.careers = careerRows || [];
      setPlayers(playerRows || []); setCareers(careerRows || []); setListsRead(true);
    })
    .catch((e) => { console.error("Failed to load players:", e); setError("Failed to load players. Please try again later."); })
    .finally(() => setLoading(false));
  // the same read after a save or a retry
  const load = () => { setLoading(true); setError(null); return read(); };

  // the three reads start together; none waits for another
  useEffect(() => {
    if (kept.role !== role) Object.assign(kept, { role, players: undefined, careers: undefined, currentSeasonId: undefined });
    seasonStore.sharedSeasons().catch((e) => console.error("Failed to fetch seasons:", e)).finally(() => setSeasonsRead(true));
    resolveCurrentSeasonId().then((id) => { kept.currentSeasonId = id; setCurrentSeasonId(id); setCurrentRead(true); });
    read();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const ready = listsRead && currentRead && seasonsRead;

  // No ?season opens the current season; ?season=all lists every player
  const seasonParam = searchParams.get("season");
  const seasonId = seasonParam === "all" ? null : seasonParam ? findSeason(seasonStore.seasons, seasonParam)?.id ?? null : currentSeasonId;

  const chooseSeason = (id: number | null) => {
    refilter();
    const query = new URLSearchParams(searchParams.toString());
    query.set("season", id ? seasonStore.slugOf(id) : "all");
    router.replace(`/players?${query}`, { scroll: false });
  };

  // one row per player and per unclaimed career row, with the figures the cells and the sort read
  const gnlSeasons = seasonStore.seasons;
  const joined: Row[] = useMemo(() => playersWithCareers(players, careers).map((row: Row) => {
    const seasons = gnlSeasonsOf(row, gnlSeasons);
    return { ...row, best_mmr: row.id != null ? bestMmr(row) || null : null, gnl_seasons: seasons, season_count: seasons.length || null };
  }), [players, careers, gnlSeasons]);
  const { base, filtered } = useMemo(() => {
    const base = flags.includes("unlinked") ? joined : joined.filter((row) => row.id != null);
    let list = base.filter((row) => !name.trim() || matchesPlayerSearch(row, name));
    if (race) list = list.filter((row) => row.race === race);
    if (seasonId) list = list.filter((row) => (row.signup_seasons || []).some((season: Row) => season.id === seasonId));
    list = filterByMmrRange(list, range, (row: Row) => row.best_mmr ?? 0);
    if (flags.length) list = list.filter((row) => flags.some((flag) => isListFilter(flag) ? row.id != null && !!listed[flag]?.has(row.id) : flag === "unlinked" ? row.id == null && row.career?.id != null : flag === "no_stats" ? row.id != null && !hasW3CStatsTwoSeasons(row, row.race) : row.id != null && hasLowGamesTwoSeasons(row, row.race)));
    return { base, filtered: list };
  }, [joined, name, race, seasonId, range, flags, listed]);
  const sort = sorting[0] ?? { id: "rating", desc: true };
  const sortKey = sort.id === "seasons" ? "season_count" : sort.id;
  const sorted: Row[] = useMemo(() => sortPlayers(filtered, sortKey, sort.desc), [filtered, sortKey, sort.desc]);
  const pageIndex = Math.min(page, Math.max(0, Math.ceil(sorted.length / PAGE_SIZE) - 1));
  const shown = useMemo(() => (ready ? sorted.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE) : []), [ready, sorted, pageIndex]);
  const count = filtered.length === base.length ? `${base.length} players` : `${filtered.length} of ${base.length} players`;

  const clear = () => { setName(""); setRace(null); chooseSeason(null); setRange([0, 3000]); setFlags([]); refilter(); };
  const toggleFlag = (flag: Flag) => { setFlags((old) => old.includes(flag) ? old.filter((item) => item !== flag) : [...old, flag]); refilter(); };
  const setNew = (key: string, value: unknown) => setNewPlayer((old) => ({ ...old, [key]: value }));
  const create = async () => {
    setCreating(true); setCreationError(null);
    try { await playerStore.createPlayer(newPlayer); await load(); setNewOpen(false); }
    catch (e) { setCreationError("Error creating user: " + (e as Error).message); }
    finally { setCreating(false); }
  };
  const remove = async (id?: number | string) => { try { await playerStore.deletePlayer(Number(id)); await load(); } catch (e) { console.error("Error deleting player:", e); } };
  // the player's signup for the season the page shows, or for the current one when it shows them all
  const shownSignup = (row: Row): Row | undefined => (row.signup_seasons || []).find((season: Row) => season.id === (seasonId ?? currentSeasonId));
  const removeSignup = async () => {
    setRemovalOpen(false); setBulkNotice(null);
    const { player, season } = removal!;
    try {
      await seasonStore.removeUserSignup(season.id, [player.id]);
      setSelected((old) => toggleIds(old, [player.id], false));
      setBulkNotice({ type: "success", text: `${player.name} removed from ${season.name}` });
      await load();
    } catch (e) { console.error("Error removing signup:", e); setBulkNotice({ type: "error", text: (e as Error).message }); }
  };
  const syncPlayer = async (id: number) => {
    setSync((old) => ({ ...old, [id]: "loading" }));
    try { const updated = await playerStore.syncW3CPlayer(id); if (updated) setPlayers((old) => playerStore.patchPlayers(old, updated)); setSync((old) => ({ ...old, [id]: "success" })); }
    catch (e) { console.error("Error syncing player:", id, e); setSync((old) => ({ ...old, [id]: "error" })); }
  };

  // the ticked players, in the order the table shows them
  const chosen = sorted.filter((row) => row.id != null && selected.has(row.id));
  const names = (rows: Row[]) => rows.map((row) => row.name).join(", ");
  const plural = (count: number) => `${count} ${count === 1 ? "player" : "players"}`;
  const pageIds = shown.filter((row) => row.id != null).map((row) => row.id as number);
  const pageTicked = pageIds.filter((id) => selected.has(id)).length;
  // the players that failed stay ticked, so a second click retries only them
  const bulkDone = (done: unknown[], failed: { item: Row }[], did: string, failedText: string) => {
    setBulkBusy(null);
    setSelected(new Set(failed.map(({ item }) => item.id)));
    const text = `${plural(done.length)} ${did}`;
    setBulkNotice(failed.length ? { type: "error", text: `${text}, ${failed.length} ${failedText}: ${names(failed.map(({ item }) => item))}` } : { type: "success", text });
  };
  const bulkSync = async () => {
    setBulkNotice(null);
    const { done, failed } = await runEach(chosen, async (row: Row) => {
      setSync((old) => ({ ...old, [row.id]: "loading" }));
      try { const updated = await playerStore.syncW3CPlayer(row.id); if (updated) setPlayers((old) => playerStore.patchPlayers(old, updated)); setSync((old) => ({ ...old, [row.id]: "success" })); }
      catch (e) { setSync((old) => ({ ...old, [row.id]: "error" })); throw e; }
    }, (step) => setBulkBusy({ action: "sync", step, total: chosen.length }));
    bulkDone(done, failed, "synced", "failed");
  };
  const bulkDelete = async () => {
    setBulkDeleteOpen(false); setBulkNotice(null);
    const { done, failed } = await runEach(chosen, (row: Row) => playerStore.deletePlayer(row.id), (step) => setBulkBusy({ action: "delete", step, total: chosen.length }));
    bulkDone(done, failed, "deleted", "could not be deleted");
    await load();
  };
  // a race group that failed keeps the ticks and the dialog open; the list reloads either way
  const bulkSignedUp = (complete: boolean) => { if (complete) setSelected(new Set()); load(); };
  const rowActions = (row: Row) => row.id == null ? [{ icon: "mdi-history", label: "Career stats", onClick: () => careerDialog.current?.open(row.career) }] : [
    { icon: "mdi-pencil", label: "Edit", onClick: () => editDialog.current?.open(row) }, { icon: "mdi-account-check", label: "Add to season", onClick: () => signupDialog.current?.open({ player: row }) },
    ...(shownSignup(row) ? [{ icon: "mdi-account-remove", label: "Remove from season", color: "error", onClick: () => { setRemoval({ player: row, season: shownSignup(row)! }); setRemovalOpen(true); } }] : []),
    { icon: sync[row.id] === "success" ? "mdi-check-circle" : sync[row.id] === "error" ? "mdi-alert-circle" : "mdi-sync", label: sync[row.id] === "success" ? "Synced" : sync[row.id] === "error" ? "Retry sync" : "Sync W3C", color: sync[row.id] === "success" ? "success" : sync[row.id] === "error" ? "error" : undefined, loading: sync[row.id] === "loading", onClick: () => syncPlayer(row.id) },
    ...(row.tags?.length ? [{ icon: "mdi-account-arrow-right", label: "Move tag", onClick: () => setMoving(row) }] : []), { icon: "mdi-call-merge", label: "Merge into", onClick: () => setMerging(row) },
    ...(row.career?.id != null ? [{ icon: "mdi-history", label: "Career stats", onClick: () => careerDialog.current?.open(row.career) }] : []), { icon: "mdi-delete", label: "Delete", color: "error", onClick: () => deletion.openDeleteDialog(row.id, remove) },
  ];

  return <div className="p-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><PageHeader title={<span className="inline-flex items-center gap-2"><Icon name="mdi-account-group" />Players</span>} />{isAdmin ? <Button onClick={() => { setNewPlayer(emptyPlayer()); setCreationError(null); setNewOpen(true); }}><Icon name="mdi-plus" />Add player</Button> : null}</div>
    <FilterPanel
      seasons={seasonStore.seasons as { id: number; name: string }[]} searchName={name} onSearchNameChange={(value) => { setName(value); refilter(); }} searchRace={race} onSearchRaceChange={(value) => { setRace(value); refilter(); }}
      selectedSeasonFilter={seasonId} onSelectedSeasonFilterChange={chooseSeason} seasonLoading={!seasonsRead || !currentRead} rangeValues={range} onRangeValuesChange={(value) => { setRange(value); refilter(); }} extraActive={flags.length} onReset={clear}
      summary={ready ? <span className="text-sm text-muted-foreground">{count}</span> : <Skeleton className="skeleton h-4 w-28" />}
      after={<DropdownMenu><DropdownMenuTrigger render={<Button variant="outline" className="min-w-40 justify-between" />}><span className="inline-flex items-center gap-2"><Icon name="mdi-alert-outline" />{flags.length ? `${flags.length} selected` : "Show only"}</span><Icon name="mdi-chevron-down" /></DropdownMenuTrigger><DropdownMenuContent align="start">
        {([["no_stats", "No W3C stats"], ["low_games", "Less than 20 games"], ...(isAdmin ? [["unlinked", "Unlinked players"], ["no_discord", "No Discord"], ["claimed", "Claimed tags"]] : [])] as [Flag, string][]).map(([value, label]) => <DropdownMenuItem key={value} onClick={(event) => { event.preventDefault(); toggleFlag(value); }}><Icon name={flags.includes(value) ? "mdi-checkbox-marked" : "mdi-checkbox-blank-outline"} />{label}</DropdownMenuItem>)}
      </DropdownMenuContent></DropdownMenu>}
    />
    {/* the card lays its columns out by its own width, because the admin sidebar takes part of the screen */}
    <Card className="card @container/players gap-0 py-0">
      {ready && loading ? <Progress value={null} /> : null}
      {isAdmin && selected.size ? <PlayerBulkBar count={selected.size} busy={bulkBusy} onSignup={() => bulkSignupDialog.current?.open({ players: chosen as never, seasonId })} onSync={bulkSync} onDelete={() => setBulkDeleteOpen(true)} onClear={() => setSelected(new Set())} /> : null}
      <StatusAlert modelValue={bulkNotice?.text} type={bulkNotice?.type} className="m-4 mb-0" onClose={() => setBulkNotice(null)} />
      <StatusAlert modelValue={error} className="m-4" retry={load} onClose={() => setError(null)} />
      {!error || shown.length ? <DataTable
        className="tnum"
        data={shown}
        rowCount={ready ? sorted.length : 0}
        page={pageIndex}
        onPageChange={setPage}
        pageSize={PAGE_SIZE}
        sorting={sorting}
        onSortingChange={(next) => { if (next.length) setSorting(next); setPage(0); }}
        mustSort
        rowId={(row) => row.key}
        rowClassName={(row) => cn("h-14", row.id != null && selected.has(row.id) && "bg-muted")}
        loading={!ready || loading}
        skeletonClassName="h-14"
        empty="No players match these filters"
        columnVisibility={{ select: isAdmin, tag: isAdmin, actions: isAdmin }}
        expandLabel="Show player details"
        expand={(row) => <PlayerDetail row={row} isAdmin={isAdmin} />}
        columns={[
          {
            id: "select",
            enableSorting: false,
            header: () => <Checkbox aria-label="Select the players on this page" checked={pageIds.length > 0 && pageTicked === pageIds.length} indeterminate={pageTicked > 0 && pageTicked < pageIds.length} disabled={!pageIds.length || !!bulkBusy} onCheckedChange={(on) => setSelected((old) => toggleIds(old, pageIds, on))} />,
            cell: ({ row: { original: row } }) => row.id != null ? <span className="inline-flex" onClick={ownClick}><Checkbox aria-label={`Select ${row.name}`} checked={selected.has(row.id)} disabled={!!bulkBusy} onCheckedChange={(on) => setSelected((old) => toggleIds(old, [row.id], on))} /></span> : null,
          },
          {
            id: "name",
            accessorKey: "name",
            header: "Name",
            // no vertical padding: the games mark makes line 1 23 px tall, and the row keeps its 56 px
            meta: { className: cn(NAME, "py-0") },
            cell: ({ row: { original: row } }) => <div onClick={ownClick}>
              {/* a flex line, so the name line adds no inline gap and a two-line row keeps the row height */}
              <div className="flex">{row.id != null ? <PlayerName player={row} mmr={false} games /> : <span className="text-muted-foreground">{row.name}</span>}</div>
              {/* the Discord name starts under the flag: past the 16 px games slot and its 6 px gap */}
              {isCaptain && row.discordTag ? <div className={cn(SECOND, "pl-5.5")}>{row.discordTag}</div> : null}
            </div>,
          },
          {
            id: "tag",
            header: "Tag",
            enableSorting: false,
            meta: { className: "hidden @5xl/players:table-cell" },
            cell: ({ row: { original: row } }) => {
              const tags: Row[] = tagsActiveFirst(row.tags ?? []);
              if (!tags.length) return "—";
              return <>{tags[0].tag}{tags.length > 1 ? <div className={SECOND}>{more(tags.length - 1, "tag")}</div> : null}</>;
            },
          },
          {
            id: "best_mmr",
            accessorKey: "best_mmr",
            header: () => <W3CMmr />,
            // room for the tracks and the fold at both widths, so the column holds its place from the skeleton on
            meta: { label: "W3C MMR", className: "min-w-[5.75rem] min-[960px]:min-w-[10.5rem]" },
            cell: ({ row: { original: row } }) => row.id != null ? <span onClick={ownClick}><RaceMmrChips player={row} max={wide ? 2 : 1} plain /></span> : null,
          },
          {
            id: "rating",
            accessorKey: "rating",
            header: "GNL rating",
            meta: { className: "hidden @2xl/players:table-cell text-right" },
            cell: ({ row: { original: row } }) => row.rating ?? "—",
          },
          {
            id: "series_winrate",
            accessorKey: "series_winrate",
            header: "GNL series record",
            meta: { className: "hidden @3xl/players:table-cell text-right" },
            cell: ({ row: { original: row } }) => record(row.career?.series_won, row.career?.series_lost),
          },
          {
            id: "games_winrate",
            accessorKey: "games_winrate",
            header: "GNL games record",
            meta: { className: "hidden @6xl/players:table-cell text-right" },
            cell: ({ row: { original: row } }) => record(row.career?.games_won, row.career?.games_lost),
          },
          {
            id: "seasons",
            accessorKey: "season_count",
            header: "Seasons",
            meta: { className: "hidden @4xl/players:table-cell" },
            cell: ({ row: { original: row } }) => {
              const seasons: Row[] = row.gnl_seasons;
              if (!seasons.length) return "—";
              return <><div className="max-w-[140px] truncate" title={seasons[0].name}>{seasons[0].name}</div>{seasons.length > 1 ? <div className={SECOND}>{more(seasons.length - 1, "season")}</div> : null}</>;
            },
          },
          {
            id: "actions",
            enableSorting: false,
            // the width of one row-menu button, so the column holds its place from the skeleton on
            meta: { className: "min-w-11 text-right" },
            cell: ({ row: { original: row } }) => <RowActions actions={rowActions(row)} />,
          },
        ]}
      /> : null}
    </Card>

    <Dialog open={newOpen} onOpenChange={setNewOpen}><DialogContent showCloseButton={false} size="md" className="gap-0 p-0"><DialogTitle className="flex items-center gap-2 banner bg-banner px-4 py-3 text-primary"><Icon name="mdi-account-plus" />Add new player</DialogTitle><div className="p-4 pb-0"><StatusAlert modelValue={creationError} onClose={() => setCreationError(null)} /></div><div className="grid gap-4 p-4 md:grid-cols-2"><Field label="Player name" htmlFor="new-player-name"><Input id="new-player-name" value={newPlayer.name} onChange={(e) => setNew("name", e.target.value)} /></Field><Field label="BattleTag" htmlFor="new-player-battle-tag"><Input id="new-player-battle-tag" value={newPlayer.battleTag} onChange={(e) => setNew("battleTag", e.target.value)} /></Field><CountrySelect value={newPlayer.country || null} onChange={(value) => setNew("country", value || "")} /><Field label="Discord tag" htmlFor="new-player-discord-tag"><Input id="new-player-discord-tag" value={newPlayer.discordTag} onChange={(e) => setNew("discordTag", e.target.value)} /></Field><Field label="Discord ID" htmlFor="new-player-discord-id" hint="Numeric Discord user ID (required)"><Input id="new-player-discord-id" value={newPlayer.discordId} onChange={(e) => setNew("discordId", e.target.value)} /></Field><RaceSelect value={newPlayer.race || null} onChange={(value) => setNew("race", value || "")} /></div><div className="flex justify-end gap-2 p-4 pt-0"><Button variant="ghost" onClick={() => setNewOpen(false)}>Cancel</Button>{isAdmin ? <Button disabled={creating} onClick={create}><Icon name={creating ? "mdi-loading mdi-spin" : "mdi-plus"} />Add player</Button> : null}</div></DialogContent></Dialog>
    <EditPlayerDialog ref={editDialog} canSave={isAdmin} refresh={load} />
    <SeasonSignupDialog ref={signupDialog} players={players as Player[]} onAdded={load} />
    {isAdmin ? <BulkSeasonSignupDialog ref={bulkSignupDialog} onAdded={bulkSignedUp} /> : null}
    {isAdmin ? <ConfirmDeleteDialog modelValue={bulkDeleteOpen} message={`Delete ${plural(chosen.length)}? ${names(chosen)}. This cannot be undone.`} deleteIcon="mdi-delete" onConfirm={bulkDelete} onCancel={() => setBulkDeleteOpen(false)} onUpdateModelValue={(open) => !open && setBulkDeleteOpen(false)} /> : null}
    {isAdmin ? <ConfirmDeleteDialog modelValue={removalOpen} title="Remove from season" message={`Remove ${removal?.player.name}'s signup for ${removal?.season.name}? The profile stays.`} confirmLabel="Remove" deleteIcon="mdi-account-remove" onConfirm={removeSignup} onCancel={() => setRemovalOpen(false)} onUpdateModelValue={setRemovalOpen} /> : null}
    {isAdmin && selected.size ? <div className={PHONE_BAR_SPACE} aria-hidden /> : null}
    {isAdmin ? <MoveTagDialog key={`move-${moving?.id}`} source={moving} players={players} onClose={() => setMoving(null)} onDone={load} /> : null}
    {isAdmin ? <MergePlayerDialog key={`merge-${merging?.id}`} source={merging} players={players} onClose={() => setMerging(null)} onDone={load} /> : null}
    {isAdmin ? <CareerStatsDialog ref={careerDialog} players={players} onChanged={load} /> : null}
    <ConfirmDeleteDialog modelValue={deletion.showDeleteDialog} message="Are you sure you want to delete this player? This action cannot be undone." deleteIcon="mdi-delete" canDelete={isAdmin} onConfirm={deletion.confirmDelete} onCancel={deletion.cancelDeleteDialog} onUpdateModelValue={(open) => !open && deletion.cancelDeleteDialog()} />
  </div>;
}

export default PlayersView;
