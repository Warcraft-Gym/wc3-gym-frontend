/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useEffect, useMemo, useState } from "react";
import type { SortingState } from "@tanstack/react-table";
import { useRouter } from "next/navigation";
import { AchievementChip } from "@/components/AchievementChip";
import { ColumnNote } from "@/components/ColumnNote";
import { FilterPanel } from "@/components/FilterPanel";
import { GroupedTable } from "@/components/GroupedTable";
import { PageHeader } from "@/components/PageHeader";
import { PlayerName } from "@/components/PlayerName";
import { RaceIcon } from "@/components/RaceIcon";
import { SeasonSelect } from "@/components/SeasonSelect";
import { StatusAlert } from "@/components/StatusAlert";
import { SyncProgress } from "@/components/SyncProgress";
import { W3CIcon } from "@/components/W3CIcon";
import { W3CMmr } from "@/components/W3CMmr";
import { W3CSyncResultDialog, type SyncEntry } from "@/components/W3CSyncResultDialog";
import { BadgeRarity } from "@/components/ladder/BadgeRarity";
import { LadderLeaderboards } from "@/components/ladder/LadderLeaderboards";
import { PlayerLadderTab } from "@/components/ladder/PlayerLadderTab";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableCell } from "@/components/ui/table";
import { TapTooltip } from "@/components/ui/TapTooltip";
import { MD_AND_UP, useBreakpoint } from "@/hooks/breakpoint";
import { useTheme } from "@/hooks/theme";
import { useAuth, useLadderStore, usePlayerStore, useSeason } from "@/stores";
import w3cLogo from "@/assets/media/w3c-logo.png";
import w3cLogoWhite from "@/assets/media/w3c-logo-white.png";
import { ACHIEVEMENTS_NOTE, LADDER_NOTE, SCORED_NOTE, TEAM_BADGES_NOTE, achievementPoints } from "@/helpers/achievements.js";
import { playerPath } from "@/helpers/players.mjs";
import { roundLabel } from "@/helpers/rounds.mjs";
import { TeamName } from "@/components/TeamName";
import { teamLabel } from "@/helpers/teams.mjs";
import { agoFromIso, localFromIso } from "@/helpers/w3c-stats.js";
import { cn } from "@/lib/utils";

type Row = Record<string, any>;
// A standings column the grouped table drops on a phone; the cells take its header's class
const SM = "hidden min-[960px]:table-cell";
const standingColumns = [
  { key: "team", title: "Team" },
  { key: "points", align: "right" as const },
  { key: "badges", align: "right" as const, phone: false },
  { key: "games", title: "Games", align: "right" as const },
  { key: "players", title: "Players", align: "right" as const, phone: false },
  { key: "teamBadges", title: "Team badges", phone: false },
];

// The roster's badge points plus the team badges; the standing column and the season total
const teamBadgePoints = (team: Row) => team.points - team.ladder_points + achievementPoints(team.achievements);

export function LadderView() {
  const router = useRouter();
  const ladderStore = useLadderStore();
  const playerStore = usePlayerStore();
  const { isAdmin } = useAuth();
  const { seasons, selectedSeasonId, slugOf } = useSeason();
  const { activeTheme } = useTheme();
  // The wide columns show from the md breakpoint
  const mdAndUp = useBreakpoint(MD_AND_UP);
  // The Sync button is a primary fill, so its mark follows on-primary: the inverse of the surface rule
  const syncMark = activeTheme === "dark" ? w3cLogo : w3cLogoWhite;

  const [ladder, setLadder] = useState<Row | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchName, setSearchName] = useState("");
  const [searchRace, setSearchRace] = useState<string | null>(null);
  const [searchTeam, setSearchTeam] = useState<number | null>(null);

  const [syncDialog, setSyncDialog] = useState(false);
  const [syncEntries, setSyncEntries] = useState<SyncEntry[]>([]);
  const [fullPlayers, setFullPlayers] = useState<Record<number, Row>>({});
  const [reloads, setReloads] = useState(0); // the DataTable's key, so a read closes every open row with its dropped player
  const [sorting, setSorting] = useState<SortingState>([{ id: "points", desc: true }]);

  const loadLadder = async (seasonId: number) => {
    setIsLoading(true);
    setErrorMessage(null);
    setFullPlayers({});
    setReloads((count) => count + 1);
    try {
      setLadder(await ladderStore.seasonLadder(seasonId));
    } catch (error) {
      setLadder(null);
      setErrorMessage((error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedSeasonId) return;
    // the loader sets state, so it runs just outside the effect body (react-hooks/set-state-in-effect)
    queueMicrotask(() => loadLadder(selectedSeasonId));
    // the store's members are rebuilt every render, so the season drives the read
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSeasonId]);

  // The ladder row carries no gnl_stats, so an expanding row reads the full player once
  const openRow = async (row: Row) => {
    if (fullPlayers[row.id]) return;
    try {
      const player = await playerStore.getPlayer(row.id);
      setFullPlayers((old) => ({ ...old, [row.id]: player }));
    } catch (error) {
      setErrorMessage((error as Error).message);
    }
  };

  const seasonName = seasons.find((season: Row) => season.id === selectedSeasonId)?.name ?? "";
  // The round label formats a start/end pair exactly as every other date on the page reads
  const season = ladder?.season;
  const seasonDates = season?.start_date && season?.end_date ? roundLabel(season) : "";
  // The ladder read names icon_url per team, so the logo costs no request of its own
  const teams: Row[] = useMemo(() => (ladder?.teams ?? []) as Row[], [ladder]);
  const seasonPoints = teams.reduce((sum, team) => sum + team.points, 0);
  const seasonBadgePoints = teams.reduce((sum, team) => sum + teamBadgePoints(team), 0);
  const seasonPlayers = teams.reduce((sum, team) => sum + team.players.length, 0);
  const teamOptions = teams.map((team) => ({ id: team.id, name: team.name }));

  // One row per player of the season, carrying the team he plays for; one array per ladder read
  const allPlayers: Row[] = useMemo(
    () =>
      teams.flatMap((team) =>
        team.players.map((player: Row) => ({
          ...player,
          teamId: team.id,
          team,
          // the sort key reads what the Team column draws, so the order follows the names on screen
          teamName: teamLabel(team),
          badgePoints: player.points - player.ladder_points,
          mmr: player.mmr?.current ?? null,
          // A player still in his placement games has no MMR, so there is no span to subtract
          mmrDiff: player.mmr?.current != null && player.mmr?.start != null ? player.mmr.current - player.mmr.start : null,
        })),
      ),
    [teams],
  );

  // The backend leaves the season stamp null until every signup is stamped, so the
  // newest player stamp is what the caption and its tooltip read
  const newestSync = allPlayers.map((player) => player.synced_at).filter(Boolean).sort().at(-1) ?? null;
  // A season counts as synced only while every player of it carries a stamp
  const synced = allPlayers.filter((player) => player.synced_at).length;
  const syncCaption = !synced
    ? "never synced"
    : synced < allPlayers.length
      ? `partly synced · ${synced} of ${allPlayers.length} players`
      : `synced ${agoFromIso(newestSync)}`;

  // The table's `data` keeps one reference until a filter changes, so an opening row holds the page
  const filtered = useMemo(() => {
    const term = searchName.trim().toLowerCase();
    let list = allPlayers;
    if (term) list = list.filter((p) => (p.name || "").toLowerCase().includes(term) || (p.battleTag || "").toLowerCase().includes(term));
    if (searchRace) list = list.filter((p) => p.race === searchRace);
    if (searchTeam) list = list.filter((p) => p.teamId === searchTeam);
    return list;
  }, [allPlayers, searchName, searchRace, searchTeam]);
  // The standings group rows keep every team; their detail rows take the filtered players, most points first
  const teamGroups = useMemo(() => teams.map((team): Row & { key: number; label: string } => ({ ...team, key: team.id, label: teamLabel(team) })), [teams]);
  const playersByTeam = useMemo(() => {
    const byTeam = new Map<number, Row[]>();
    for (const player of [...filtered].sort((a, b) => b.points - a.points)) byTeam.set(player.teamId, [...(byTeam.get(player.teamId) ?? []), player]);
    return byTeam;
  }, [filtered]);
  const resetFilters = () => {
    setSearchName("");
    setSearchRace(null);
    setSearchTeam(null);
  };

  const syncLadder = async () => {
    setIsSyncing(true);
    setErrorMessage(null);
    try {
      const result = await ladderStore.syncSeason(selectedSeasonId as number);
      setSyncEntries([{ title: seasonName, result }]);
      setSyncDialog(true);
      await loadLadder(selectedSeasonId as number);
    } catch (error) {
      setErrorMessage((error as Error).message);
    } finally {
      setIsSyncing(false);
    }
  };

  const goToPlayer = (player: Row) => router.push(playerPath(player));

  const syncButton = (
    <Button disabled={isSyncing || !selectedSeasonId} onClick={syncLadder}>
      <TapTooltip content="MMR and ladder matches" className="inline-flex items-baseline">
        <Icon name={isSyncing ? "mdi-loading mdi-spin" : "mdi-sync"} className="mr-1" />
        Sync
        <img src={syncMark.src} alt="W3C" className="ml-1 h-[1.4em] translate-y-[3%]" />
      </TapTooltip>
    </Button>
  );

  return (
    <div className="relative p-4">
      {/* The overlay covers the page area only */}
      {isLoading ? (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/60">
          <Icon name="mdi-loading mdi-spin" size={64} className="text-primary-text" />
        </div>
      ) : null}

      <PageHeader title="Gym Newbie League Ladder Grind" lead="Ladder grind and achievements for the selected GNL season" />

      {/* Season picker and the sync of that season */}
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-[240px]"><SeasonSelect /></div>
        <div className="ms-auto min-w-[240px] text-right"><SyncProgress caption={syncCaption} stamp={localFromIso(newestSync)} /></div>
        {isAdmin ? syncButton : null}
      </div>

      {/* Filters: the name, race and team pick the player rows of both tables */}
      {ladder && ladder.total_games ? (
        <FilterPanel
          searchName={searchName}
          onSearchNameChange={setSearchName}
          searchRace={searchRace}
          onSearchRaceChange={setSearchRace}
          showSeason={false}
          showMMR={false}
          extraActive={searchTeam ? 1 : 0}
          onReset={resetFilters}
          after={
            <Select items={teamOptions.map((team) => ({ value: team.id, label: team.name }))} value={searchTeam} onValueChange={(value) => setSearchTeam(value as number | null)}>
              <SelectTrigger aria-label="Team" className="w-full md:w-[220px]">
                <Icon name="mdi-shield-account" className="text-muted-foreground" />
                <SelectValue placeholder="Team" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={null}>All teams</SelectItem>
                {teamOptions.map((team) => (
                  <SelectItem key={team.id} value={team.id}>{team.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
      ) : null}

      <StatusAlert modelValue={errorMessage} onClose={() => setErrorMessage(null)} />

      {/* Empty state */}
      {ladder && !ladder.total_games ? (
        <Card className="card">
          <CardContent className="p-8 text-center">
            <W3CIcon size={64} className="mx-auto opacity-35" />
            <div className="mt-4 mb-2 text-xl text-muted-foreground">No ladder games synced for {seasonName}</div>
            <p className="mb-4 text-muted-foreground">
              {isAdmin ? "Sync the season to fetch its W3Champions matches" : "An admin syncs the season from W3Champions."}
            </p>
            {isAdmin ? syncButton : null}
            <div className="mx-auto mt-4 max-w-[320px]"><SyncProgress /></div>
          </CardContent>
        </Card>
      ) : null}

      {ladder && ladder.total_games ? (
        <>
          {/* Team standings */}
          <Card className="card mb-4 gap-0 py-0">
            <CardTitle className="flex items-center gap-2 banner bg-banner p-4 text-primary">
              <Icon name="mdi-trophy" />
              <span>Team Standings</span>
            </CardTitle>
            <div className="p-2 text-xs text-muted-foreground">{seasonDates}</div>
            {/* One group per team; its detail rows are the team's players that pass the filters */}
            <GroupedTable
              className="tnum"
              columns={standingColumns}
              groups={teamGroups}
              empty="No team plays this season"
              head={{
                points: <ColumnNote title="Total points" note={SCORED_NOTE} />,
                badges: <ColumnNote title="Achievement points" note={TEAM_BADGES_NOTE} />,
              }}
              group={({ group: team }) => {
                // The leading team keeps its tint over the group row's own
                const lead = team.key === teams[0]?.id ? "bg-primary/6!" : "";
                return (
                  <>
                    <TableCell className={lead}><TeamName team={team} seasonKey={slugOf(selectedSeasonId as number)} /></TableCell>
                    <TableCell className={cn(lead, "text-right font-bold")}>{team.points}</TableCell>
                    <TableCell className={cn(lead, SM, "text-right")}>{teamBadgePoints(team)}</TableCell>
                    <TableCell className={cn(lead, "text-right")}>{team.games}</TableCell>
                    <TableCell className={cn(lead, SM, "text-right")}>{team.players.length}</TableCell>
                    <TableCell className={cn(lead, SM)}><AchievementChip badges={team.achievements} showPoints={false} /></TableCell>
                  </>
                );
              }}
              rows={({ group: team }) =>
                (playersByTeam.get(team.key) ?? []).map((player) => (
                  <tr key={player.id} className="detail-row border-b">
                    <TableCell />
                    <TableCell><PlayerName player={player} /></TableCell>
                    <TableCell className="text-right">{player.points}</TableCell>
                    <TableCell className={cn(SM, "text-right")}>{player.badgePoints}</TableCell>
                    <TableCell className="text-right">{player.wins + player.losses}</TableCell>
                    <TableCell className={SM} />
                    <TableCell className={SM}><AchievementChip badges={player.achievements} showPoints={false} /></TableCell>
                  </tr>
                ))
              }
            />
            {/* The season totals */}
            <div className="p-2 text-xs text-muted-foreground">
              {teams.length} teams · {seasonPoints} total points · {seasonBadgePoints} achievement points · {ladder.total_games} games · {seasonPlayers} players
            </div>
          </Card>

          <LadderLeaderboards players={allPlayers} onOpenPlayer={goToPlayer} />
          <BadgeRarity rules={ladder.achievement_rules} teamRules={ladder.team_achievement_rules} players={allPlayers} teams={teams} />

          {/* Players */}
          <Card className="card gap-0 py-0">
            <CardTitle className="flex items-center gap-2 banner bg-banner p-4 text-primary">
              <Icon name="mdi-account-group" />
              <span>Players</span>
            </CardTitle>
            {/* Every read remounts the table, so no row of the read before stays open */}
            <DataTable
              key={reloads}
              className="tnum"
              data={filtered}
              pageSize={10}
              sorting={sorting}
              onSortingChange={setSorting}
              rowId={(row) => String(row.id)}
              columnVisibility={{
                race: mdAndUp,
                teamName: mdAndUp,
                ladder_points: mdAndUp,
                badgePoints: mdAndUp,
                wins: mdAndUp,
                losses: mdAndUp,
                mmr: mdAndUp,
                mmrDiff: mdAndUp,
              }}
              expandLabel="Show ladder record"
              onExpand={openRow}
              expand={(row) => (
                /* sticky: stays in view when the summary row scrolls sideways on a narrow window */
                <div className="sticky left-0 max-w-[calc(100vw-48px)] p-4">
                  {!fullPlayers[row.id] ? (
                    <div className="p-4 text-center"><Icon name="mdi-loading mdi-spin" size={32} className="text-primary-text" /></div>
                  ) : (
                    <PlayerLadderTab player={fullPlayers[row.id]} seasonId={selectedSeasonId as number} />
                  )}
                </div>
              )}
              columns={[
                {
                  id: "name",
                  accessorKey: "name",
                  header: "Name",
                  cell: ({ row }) => (
                    <PlayerName player={row.original} mmr={false}>
                      {!row.original.synced_at ? (
                        <TapTooltip content="not fully synced" className="inline-flex">
                          <Icon name="mdi-sync-alert" size={12} className="text-warning" />
                        </TapTooltip>
                      ) : null}
                    </PlayerName>
                  ),
                },
                {
                  id: "race",
                  accessorKey: "race",
                  header: "Race",
                  cell: ({ row }) => (row.original.race ? <RaceIcon raceIdentifier={row.original.race} /> : null),
                },
                {
                  id: "teamName",
                  accessorKey: "teamName",
                  header: "Team",
                  cell: ({ row }) => (
                    <TeamName team={row.original.team} seasonKey={slugOf(selectedSeasonId as number)} />
                  ),
                },
                {
                  id: "ladder_points",
                  accessorKey: "ladder_points",
                  header: () => <ColumnNote title="Ladder points" note={LADDER_NOTE} />,
                  meta: { className: "text-right" },
                },
                {
                  id: "badgePoints",
                  accessorKey: "badgePoints",
                  header: () => <ColumnNote title="Achievements" note={ACHIEVEMENTS_NOTE} />,
                  cell: ({ row }) => <AchievementChip badges={row.original.achievements} />,
                },
                {
                  id: "points",
                  accessorKey: "points",
                  header: () => <ColumnNote title="Total points" note={SCORED_NOTE} />,
                  meta: { className: "text-right" },
                  cell: ({ row }) => <span className="font-bold">{row.original.points}</span>,
                },
                { id: "wins", accessorKey: "wins", header: "Wins", meta: { className: "text-right" } },
                { id: "losses", accessorKey: "losses", header: "Losses", meta: { className: "text-right" } },
                {
                  id: "mmr",
                  accessorKey: "mmr",
                  header: () => <W3CMmr />,
                  meta: { className: "text-right" },
                  cell: ({ row }) => row.original.mmr ?? "—",
                },
                {
                  id: "mmrDiff",
                  accessorKey: "mmrDiff",
                  header: () => <W3CMmr suffix=" +/-" />,
                  meta: { className: "text-right" },
                  cell: ({ row }) => (row.original.mmrDiff == null ? "—" : row.original.mmrDiff > 0 ? `+${row.original.mmrDiff}` : row.original.mmrDiff),
                },
              ]}
            />
          </Card>
        </>
      ) : null}

      <W3CSyncResultDialog modelValue={syncDialog} entries={syncEntries} onUpdateModelValue={setSyncDialog} />
    </div>
  );
}

export default LadderView;
