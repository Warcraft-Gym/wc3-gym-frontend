"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/Icon";
import { Skeleton } from "@/components/ui/skeleton";
import { EditPlayerDialog, type EditPlayerDialogHandle } from "@/components/EditPlayerDialog";
import { SkeletonRows } from "@/components/home/HomePanel";
import { HeadToHead } from "@/components/player/HeadToHead";
import { MyAccounts } from "@/components/player/MyAccounts";
import { PlayerCasts } from "@/components/player/PlayerCasts";
import { PlayerHeader } from "@/components/player/PlayerHeader";
import { PlayerSeasons } from "@/components/player/PlayerSeasons";
import { RoundCards } from "@/components/player/RoundCards";
import { ScheduleDialog, type ScheduleDialogHandle } from "@/components/player/ScheduleDialog";
import { SitOutRestDialog } from "@/components/player/SitOutRestDialog";
import { ReportResultDialog, type ReportResultDialogHandle } from "@/components/ReportResultDialog";
import { RoundAnswer } from "@/components/RoundAnswer";
import { SeriesActionBar } from "@/components/SeriesActionBar";
import { StatusAlert } from "@/components/StatusAlert";
import { usePanelLinks } from "@/hooks/player-panel";
import { useAuth, useAvailabilityStore, useBlockedTimes, useEventStore, usePlayerStore, useSeason, useSeasonStore } from "@/stores";
import { keptPlayer } from "@/stores/player";
import { backendUrl, fetchWrapper } from "@/helpers";
import { myNight, myRaces } from "@/helpers/koth.mjs";
import { roundCards, sitOutUndo, waitingLines } from "@/helpers/rounds.mjs";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

// One job still open: the bronze edge marks it as the player's own to do.
const WAITING = "flex flex-wrap items-center gap-3 rounded-r-md border-l-[3px] border-primary bg-primary/8 px-3.5 py-2.5";

const weekKey = (seasonId: number | string, week: number) => `${seasonId}-${week}`;

/** One player: who he is, what waits for him, every event he entered with the rounds
 *  of the ones running, the lifetime head to head and the series he cast. The page at /player/:id and
 *  the panel that opens over any other page both render this; the owner reads his
 *  own page with the actions on it, and every visitor reads the same facts. */
export function PlayerProfile({ playerKey, onLoaded }: { playerKey: string; onLoaded?: (player: Row) => void }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { me, isAdmin, fetchMe } = useAuth();
  const availabilityStore = useAvailabilityStore();
  const eventStore = useEventStore();
  const playerStore = usePlayerStore();
  const { seasons } = useSeason();
  const seasonStore = useSeasonStore();

  // A return visit draws the row this key answered last, and the read below replaces it
  const [player, setPlayer] = useState<Row | null>(() => keptPlayer(playerKey) ?? null);
  // The player read is out: with no kept row the page draws its skeleton until it answers or fails
  const [reading, setReading] = useState(true);
  // Counts the saves on this visit: each one reads the events card again
  const [revision, setRevision] = useState(0);
  const editDialog = useRef<EditPlayerDialogHandle>(null);
  const scheduleDialog = useRef<ScheduleDialogHandle>(null);
  const reportDialog = useRef<ReportResultDialogHandle>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // The side panel reads a profile over another page, so it never carries the owner's
  // actions: a click there would take his unsaved work with it.
  const inPanel = usePanelLinks();
  const owner = !inPanel && !!me?.user?.id && me.user.id === player?.id;

  // One read for the whole profile; the ladder card reads its own record.
  // the caller may rewrite the address to the tag, which lands here again
  const loaded = useRef<Row | null>(null);
  useEffect(() => {
    if (loaded.current && [String(loaded.current.id), loaded.current.battleTag].includes(playerKey)) return;
    let live = true;
    loaded.current = null;
    // a failed read leaves a kept row drawn under the error alert
    setPlayer(keptPlayer(playerKey) ?? null);
    setReading(true);
    setRevision(0);
    setErrorMessage(null);
    playerStore
      .getPlayer(playerKey)
      .then((row: Row) => {
        if (!live) return;
        loaded.current = row;
        setPlayer(row);
        onLoaded?.(row);
      })
      .catch((error: Error) => { if (live) setErrorMessage(error.message); })
      .finally(() => { if (live) setReading(false); });
    return () => { live = false; };
    // the store's members are rebuilt every render, so the key drives the read
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerKey]);

  // The owner's own seasons: /player-series answers the series, the rounds and his answers
  const [seasonData, setSeasonData] = useState<Row>({});
  const openSeasons: Row[] = (me?.seasons ?? []).filter((season: Row) => season.signed_up);
  const openSeasonId = owner ? Number(me?.season_id) || undefined : undefined;

  const loadSeasons = async () => {
    const answers = await Promise.all(openSeasons.map((season) =>
      fetchWrapper.get(`${backendUrl}/player-series?season_id=${season.id}`).catch(() => null)));
    setSeasonData(Object.fromEntries(
      openSeasons.map((season, i) => [season.id, answers[i]]).filter(([, answer]) => answer)));
  };

  // Tonight's KOTH night, an extra the page stands without: the member read names it and
  // its one action, the event read its start time, and the entrants read the races he
  // entered on. The events list folds it in.
  const [night, setNight] = useState<Row | null>(null);
  const [nightRaces, setNightRaces] = useState<string[]>([]);
  // The owner's events card waits for the night read to settle, so the night never joins a drawn list
  const [nightPending, setNightPending] = useState(owner);

  const loadNight = async () => {
    const row: Row | null = myNight(await eventStore.myEvents().catch(() => []));
    if (!row) return;
    const [event, entrants] = await Promise.all([
      eventStore.fetchEvent(row.id).catch(() => null),
      eventStore.fetchEntrants(row.id).catch(() => []),
    ]);
    setNight({ ...event, ...row });
    setNightRaces(myRaces(entrants, player?.id));
  };

  // a visitor's page must never read the last owner's series, so the cache drops first
  const [served, setServed] = useState(owner);
  if (served !== owner) {
    setServed(owner);
    setSeasonData({});
    setNight(null);
    setNightRaces([]);
    setNightPending(owner);
  }

  useEffect(() => {
    if (!owner) return;
    (async () => {
      await Promise.all([loadSeasons(), loadNight().finally(() => setNightPending(false))]);
    })();
    // the store's members are rebuilt every render, so the viewer's role drives the reads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner]);

  // A save in the blocked-times dialog changes the rounds the blocks cover, so the answers read again;
  // a save before the page opened is in its first read already
  const { changed: blocksChanged } = useBlockedTimes();
  const blocksSeen = useRef(blocksChanged);
  useEffect(() => {
    if (blocksSeen.current === blocksChanged) return;
    blocksSeen.current = blocksChanged;
    if (!owner) return;
    (async () => {
      await loadSeasons();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocksChanged]);

  const seriesOf = (row: Row) => seasonData[row.season.id]?.series ?? row.series;
  // Null until the season read lands, so the check-in draws no answer it has not read
  const answersOf = (seasonId: number | string): Row[] | null =>
    seasonData[seasonId] ? seasonData[seasonId].availability ?? [] : null;

  // The event row of the season list carries the check-in settings; the /me entry may not
  const fullSeason = (season: Row): Row => (seasons ?? []).find((row: Row) => row.id === season.id) ?? season;
  // True once the season list has settled, answered or failed, so the cards never read the /me entry alone
  const [seasonsSettled, setSeasonsSettled] = useState(seasons.length > 0);
  useEffect(() => {
    let live = true;
    seasonStore.ensureSeasons().catch(() => {}).then(() => { if (live) setSeasonsSettled(true); });
    return () => { live = false; };
    // the store's members are rebuilt every render, so the list is read once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The rounds of one season the player is in, or null while its read or the season list is out
  const seasonCards = (season: Row): Row[] | null => {
    const answer = seasonData[season.id];
    if (!answer || !seasonsSettled) return null;
    const full = fullSeason(season);
    return roundCards({
      rounds: answer.rounds ?? [],
      series: answer.series ?? [],
      answers: answer.availability ?? [],
      earlyCheckin: !!full.early_checkin,
      zone: full.round_end_zone ?? null,
    });
  };

  // What he still owes, over every season he is in
  const waiting: Row[] = waitingLines(
    openSeasons
      .map((season) => {
        const cards = seasonCards(season);
        return cards && { season, asks: fullSeason(season).scheduling_enabled !== false, cards };
      })
      .filter(Boolean),
    player?.id,
  );

  // The one viewer the action bar gates on, as the backend gates the writes
  const viewer = { id: me?.user?.id ?? null, isAdmin, seats: me?.seats ?? [] };

  // The check-in, from the waiting card and from the round cards alike
  const [savingWeek, setSavingWeek] = useState<string | null>(null);
  // The rounds the last bulk sit-out changed, with the answer each held before it, and the count the ask named
  const [undo, setUndo] = useState<{ seasonId: number | string; rounds: Row[]; count: number } | null>(null);

  // the answer picked for one week; no answer clears it
  const setWeek = async (seasonId: number | string, week: number, available: boolean | null) => {
    setSavingWeek(weekKey(seasonId, week));
    setErrorMessage(null);
    setUndo(null); // a hand-written answer is newer than the bulk write, so the way back closes
    try {
      const rows = await availabilityStore.setPlayerAvailability({
        season_id: Number(seasonId),
        playday: week,
        available,
      });
      setSeasonData((was) => ({ ...was, [seasonId]: { ...was[seasonId], availability: rows } }));
    } catch (error) {
      setErrorMessage((error as Error).message || "Error saving availability.");
    } finally {
      setSavingWeek(null);
    }
  };

  // One answer for every round of the event that has not ended
  const sitOutRest = async (season: Row) => {
    const seasonId = season.id;
    setErrorMessage(null);
    const before = answersOf(seasonId) ?? [];
    try {
      const rows = await availabilityStore.setAllPlayerAvailability({ season_id: Number(seasonId), available: false });
      setSeasonData((older) => ({ ...older, [seasonId]: { ...older[seasonId], availability: rows } }));
      setUndo({ seasonId, ...sitOutUndo(before, rows, seasonCards(season) ?? []) });
    } catch (error) {
      setErrorMessage((error as Error).message || "Error saving availability.");
    }
  };

  // Putting the answers back one round at a time, because the bulk write takes one answer for all
  const undoSitOut = async () => {
    if (!undo?.rounds.length) return;
    const { seasonId, rounds } = undo;
    setUndo(null);
    setErrorMessage(null);
    let rows: Row[] = [];
    try {
      for (const round of rounds) {
        rows = await availabilityStore.setPlayerAvailability({ season_id: Number(seasonId), playday: round.playday, available: round.available });
      }
    } catch (error) {
      setErrorMessage((error as Error).message || "Error saving availability.");
    } finally {
      // A write that fails part way still leaves the rounds it did restore on the page
      if (rows.length) setSeasonData((older) => ({ ...older, [seasonId]: { ...older[seasonId], availability: rows } }));
    }
  };

  // after a save the battle tag may have changed, and the tag is the address
  const reload = async () => {
    const row = await playerStore.getPlayer(String(player?.id));
    loaded.current = row;
    setPlayer(row);
    setRevision((count) => count + 1);
    onLoaded?.(row);
  };

  // the active tag is the address and the session's tag, so both read again
  const afterTagWrite = async () => {
    await Promise.all([reload(), fetchMe().catch(() => null)]);
  };

  const afterWrite = async (message: string) => {
    setSuccessMessage(message);
    await loadSeasons();
    await reload();
  };

  // the account menu used to ask for the dialog with ?edit=1; old links still open it
  const edit = searchParams.get("edit");
  useEffect(() => {
    if (!edit || !player || !(owner || isAdmin)) return;
    const query = new URLSearchParams(searchParams);
    query.delete("edit");
    router.replace(window.location.pathname + (query.size ? `?${query}` : ""));
    editDialog.current?.open(player);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit, player, owner, isAdmin]);

  return (
    <>
      <StatusAlert modelValue={errorMessage} onClose={() => setErrorMessage(null)} />
      <StatusAlert modelValue={successMessage} type="success" onClose={() => setSuccessMessage(null)} />

      {player ? (
        <>
          <Card className="card mb-6">
            <CardContent className="p-4">
              <PlayerHeader
                player={player}
                me={me}
                owner={owner}
                editable={owner || isAdmin}
                onEdit={() => editDialog.current?.open(player)}
              />
            </CardContent>
          </Card>

          {owner ? <MyAccounts player={player} onChanged={afterTagWrite} /> : null}

          {owner && waiting.length ? (
            <Card className="card mb-6">
              <CardContent className="p-4">
                <h2 className="mb-3 text-lg">Waiting for you</h2>
                <div className="flex flex-col gap-2">
                  {waiting.map((row) => (
                    <div key={row.key} className={WAITING}>
                      <div className="min-w-0 grow">{row.text}</div>
                      {row.kind === "series" ? (
                        <SeriesActionBar
                          series={row.series}
                          viewer={viewer}
                          onSchedule={() => scheduleDialog.current?.open(row.series)}
                          onReport={() => reportDialog.current?.open(row.series)}
                        />
                      ) : (
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-primary-text"
                            disabled={savingWeek !== null}
                            onClick={() => setWeek(row.seasonId, row.playday, true)}
                          >
                            {savingWeek === weekKey(row.seasonId, row.playday) ? <Icon name="mdi-loading mdi-spin" /> : null}
                            Check in
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-error"
                            disabled={savingWeek !== null}
                            onClick={() => setWeek(row.seasonId, row.playday, false)}
                          >
                            {savingWeek === weekKey(row.seasonId, row.playday) ? <Icon name="mdi-loading mdi-spin" /> : null}
                            Sit out
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}

          <Card className="card gap-0 py-0">
            <CardTitle className="flex items-center gap-2 banner bg-banner p-4 text-primary">
              <Icon name="mdi-calendar-account" />
              Events
            </CardTitle>
            {/* The event still running opens onto its rounds; the others onto their series */}
            <PlayerSeasons
              player={player}
              open={openSeasonId}
              night={night}
              nightRaces={nightRaces}
              pending={nightPending}
              revision={revision}
              current={(row) => (
                <>
                  {/* The write covers rounds whose own window is still shut, so only early check-in offers it */}
                  {owner && row.season?.early_checkin && row.season?.scheduling_enabled !== false ? (
                    <SitOutRestDialog label={row.label} cards={seasonCards(row.season) ?? []} onConfirm={() => sitOutRest(row.season)} />
                  ) : null}
                  {/* The way back from the bulk write: every round it changed takes its old answer again */}
                  {owner && undo && undo.seasonId === row.season?.id && undo.rounds.length ? (
                    <div role="status" className="mb-3 flex items-center gap-2 text-sm">
                      <span>{undo.count} {undo.count === 1 ? "round" : "rounds"} set to Out</span>
                      <Button variant="ghost" size="sm" onClick={undoSitOut}>Undo</Button>
                    </div>
                  ) : null}
                  <RoundCards
                    player={player}
                    season={row.season}
                    rounds={seasonData[row.season.id]?.rounds ?? null}
                    series={seriesOf(row)}
                    teamId={row.teamId}
                    answers={answersOf(row.season.id)}
                    seriesActions={owner ? (item) => (
                      <SeriesActionBar
                        className="mt-2"
                        variant="compact"
                        series={item}
                        viewer={viewer}
                        onSchedule={() => scheduleDialog.current?.open(item)}
                        onReport={() => reportDialog.current?.open(item)}
                      />
                  ) : undefined}
                  question={owner ? (card) => (
                    // A pending card has not read its answer, so the dropdown stays inert
                    <RoundAnswer
                      card={card}
                      saving={savingWeek === weekKey(row.season.id, card.playday)}
                      disabled={savingWeek !== null}
                      onAnswer={(available) => setWeek(row.season.id, card.playday, available)}
                    />
                  ) : undefined}
                />
                </>
              )}
            />
          </Card>

          <HeadToHead playerId={player.id} />

          <PlayerCasts key={player.id} playerId={player.id} />

          <EditPlayerDialog ref={editDialog} self={owner} canSave={owner || isAdmin} refresh={reload} />
          {owner ? (
            <>
              <ScheduleDialog ref={scheduleDialog} playerId={player.id} onSaved={afterWrite} />
              <ReportResultDialog ref={reportDialog} onSaved={afterWrite} />
            </>
          ) : null}
        </>
      ) : reading ? (
        // The first load draws the header and the events card in outline until the player read answers
        <>
          <Card className="card mb-6">
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <Skeleton className="skeleton size-16 shrink-0 rounded-full" />
                <div className="flex grow flex-col gap-2">
                  <Skeleton className="skeleton h-7 w-48 max-w-full" />
                  <Skeleton className="skeleton h-4 w-36 max-w-full" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="card gap-0 py-0">
            <CardTitle className="flex items-center gap-2 banner bg-banner p-4 text-primary">
              <Icon name="mdi-calendar-account" />
              Events
            </CardTitle>
            <SkeletonRows rows={3} className="p-4" />
          </Card>
        </>
      ) : null}
    </>
  );
}

export default PlayerProfile;
