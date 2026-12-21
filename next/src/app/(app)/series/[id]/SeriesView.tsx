"use client";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/Icon";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { toneClass } from "@/components/ui/tone";
import { CastChips, type CastSeries } from "@/components/CastChips";
import { FixtureSeries } from "@/components/FixtureSeries";
import { GameReplay } from "@/components/GameReplay";
import { HIDE_RESULTS, useHideResultsSwitch } from "@/components/hide-results";
import { HideResultsSwitch } from "@/components/HideResultsSwitch";
import { SealedResult } from "@/components/SealedResult";
import { HeadToHeadCell } from "@/components/HeadToHeadCell";
import { PageHeader } from "@/components/PageHeader";
import { ScheduleDialog, type ScheduleDialogHandle } from "@/components/player/ScheduleDialog";
import { ReportResultDialog, SIDE_BUTTON, type ReportResultDialogHandle } from "@/components/ReportResultDialog";
import { SeriesActionBar } from "@/components/SeriesActionBar";
import { SeriesBox } from "@/components/SeriesBox";
import { StatusAlert } from "@/components/StatusAlert";
import { backendUrl, fetchWrapper } from "@/helpers";
import { moveMessage, moveTargets, replaysNeeded } from "@/helpers/best-of.mjs";
import { formatDateTime } from "@/helpers/datetime";
import { eventLabel, mapRuleTitle } from "@/helpers/event-labels.mjs";
import { record } from "@/helpers/figures.mjs";
import { fixtureRosters, modeLabel, pickLabel } from "@/helpers/fixture.mjs";
import { meetingRecord } from "@/helpers/head-to-head.mjs";
import { fixedMapOf, rulesOf } from "@/helpers/map-order.mjs";
import { hidesResultByDefault, seriesContext, seriesMapLine, seriesSteps, shownGameMap } from "@/helpers/series-actions.mjs";
import { isScored, sideName as nameOfSide } from "@/helpers/stage-view.mjs";
import { useReplayFiles } from "@/hooks/replay-files";
import { useAuth, useEventStore, useMapStore, useMatchStore, useSeriesStore, useTeamStore } from "@/stores";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const phoneOnly = "min-[600px]:hidden";
const wideOnly = "hidden min-[600px]:table-cell";
// The helper is plain JS, so its defaults type the parameters; the seam names the real shapes.
const rostersOf = fixtureRosters as unknown as (series: Row[], teams: Row[], eventId: number) => Record<string, Row[]>;

/** One series, whatever event it belongs to: the event it is played in, the two sides
 *  and the score (sealed until asked, except for its players), the rule and the map of every game,
 *  who casts it, and for a side or an admin the report action. A bracket box and the fixture page both open it. */
export function SeriesView({ id }: { id: string }) {
  const auth = useAuth();
  const eventStore = useEventStore();
  const mapStore = useMapStore();
  const matchStore = useMatchStore();
  const seriesStore = useSeriesStore();
  const teamStore = useTeamStore();

  const [series, setSeries] = useState<Row | null>(null);
  const [games, setGames] = useState<Row[]>([]);
  const [maps, setMaps] = useState<Row[]>([]);
  const [fixture, setFixture] = useState<Row[]>([]); // every series the fixture holds, in play order
  const [rounds, setRounds] = useState<Row[]>([]); // the event's rounds, which carry the fixed map of each round
  const [rosters, setRosters] = useState<Record<string, Row[]>>({}); // the roster each team entrant fields for the event, by entrant id
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replays, setReplays] = useState<Row[]>([]); // the uploaded replay of each game of this series
  const [moving, setMoving] = useState<number | null>(null); // the game whose replay is on the move
  const [moved, setMoved] = useState<string | null>(null);
  const [meetings, setMeetings] = useState<Row[]>([]); // every series the two players played, newest first
  const reportDialog = useRef<ReportResultDialogHandle>(null);
  const scheduleDialog = useRef<ScheduleDialogHandle>(null);
  const [awardOpen, setAwardOpen] = useState(false);
  const [awardSide, setAwardSide] = useState<number | null>(null);
  const [awardError, setAwardError] = useState<string | null>(null);
  const [awarding, setAwarding] = useState(false);

  // The event of a series inside a fixture is its season; a bracket series names none yet
  const event: Row | null = series?.match?.season || null;
  const title = event ? eventLabel(event) : "Series";
  const scored = isScored(series);
  const files = useReplayFiles(Number(id)); // the sealed game buttons read the files on their first click

  // One rule per game, so their count is the best-of
  const rules: string[] = rulesOf(series?.rules?.map_rules);
  const bestOfLine = `Best of ${series?.rules?.best_of || rules.length}`;

  // The stage row of this series carries what it plays and who fields it; GET /series/{id}
  // answers neither, so a series inside a fixture reads them off the fixture.
  const stageRow = fixture.find((row) => row.id === series?.id) || null;
  const box = stageRow || series;
  const mode = modeLabel(stageRow?.side_size);
  const pick = pickLabel(stageRow?.pick_rule);
  const sideName = (side: number) => nameOfSide(box, side) || `Side ${side}`;

  const mapName = (mapId?: number | null) => maps.find((row) => row.id === mapId)?.name;

  // The map a fixed game plays: the map of its round, else the map an import wrote on the fixture
  const fixedMapId: number | null = fixedMapOf(series?.rules?.map_rules, rounds.find((row) => row.playday === series?.match?.playday)) ?? series?.match?.fixed_map_id ?? null;

  // One row per game of the best-of: its rule, the map it was played on or the one the
  // rule offers, and the side that won it
  const gameRows = rules.map((rule, index) => {
    const game = games.find((row) => row.game_no === index + 1);
    return {
      game_no: index + 1,
      rule: mapRuleTitle(rule),
      ruleKey: rule,
      // a fixed game names its map before it is played; every other rule waits for the veto or the result
      map: mapName(game?.map_id ?? game?.offered_map_id ?? (rule === "fixed" ? fixedMapId : null)) || null,
      winner: game?.winner_side ? sideName(game.winner_side === "A" ? 1 : 2) : null,
    };
  });

  // The three facts under the title: the booked time, the next map, the head to head; a scored series plays no next game
  const mapLine = scored ? null : seriesMapLine(series?.rules?.map_rules, gameRows);
  const met = meetingRecord(meetings);
  const headToHead = record(met.wins, met.losses);

  // The stage row names the team entrants and the team behind each side, which the series
  // read does not carry, so the action bar gates on the two together
  const viewer = { id: auth.me?.user?.id ?? null, isAdmin: auth.isAdmin, seats: auth.me?.seats ?? [] };

  // A series with a result opens sealed for a reader with no choice of their own, unless they play in it and know it
  const hideDefault = hidesResultByDefault(series, viewer.id, stageRow);
  const [hideResults] = useHideResultsSwitch(hideDefault);
  // one click shows this series' result for this visit alone; the stored choice stays as it is
  const [revealed, setRevealed] = useState<string | null>(null);
  const sealed = scored && hideResults && revealed !== id;
  // the switch also stands on an unplayed series whose fixture holds a result, since it hides the fixture card
  const fixturePlayed = fixture.some((row) => isScored(row));
  // the "Show result" line leaves with its click, so the focus moves onto the card of the series box
  const boxCard = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (revealed === id) boxCard.current?.focus();
  }, [revealed, id]);
  const actionRow = series
    ? {
        ...series,
        entrant1_id: stageRow?.entrant1_id ?? null,
        entrant2_id: stageRow?.entrant2_id ?? null,
        team1: stageRow?.team1 ?? null,
        team2: stageRow?.team2 ?? null,
      }
    : null;
  const canReport = seriesSteps(actionRow, viewer).mayAct;

  // A replay moves inside the games the series played, so an unreported series moves none
  const playedGames = scored ? replaysNeeded(series?.player1_score || 0, series?.player2_score || 0) : 0;
  const replayOf = (game: number): Row | undefined => replays.find((row) => row.game_no === game);
  const hasReplay = (game: number) => !!replayOf(game);
  const canMove = playedGames > 1 && canReport;
  // Every reader downloads a stored replay; a viewer who may move one sees the column before any is stored
  const replayColumn = replays.length > 0 || canMove;

  // Every reader reads the replays of a series with a result
  const loadReplays = async (seriesId: number) => {
    const rows: Row[] = await seriesStore.seriesReplays(seriesId).catch(() => []);
    setReplays(rows || []);
  };

  // Move one game's replay to another game; the answer is every replay of the series
  const moveReplay = async (from: number, to: number) => {
    setMoving(from);
    setError(null);
    setMoved(null);
    try {
      const rows: Row[] = await matchStore.moveSeriesReplay(series!.id, from, to);
      setReplays(rows || []);
      // the answer tells the swap: after a plain move the game the file came from holds nothing
      setMoved(moveMessage(from, to, (rows || []).some((row) => row.game_no === from)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setMoving(null);
    }
  };

  // The fixture this series plays, once the event runs it through the events module: its
  // ordered series with their mode, their pick rule and the roster each side fields.
  const loadFixture = async (loaded: Row) => {
    const eventId = loaded.match?.season_id ?? loaded.match?.season?.id;
    if (!loaded.match_id || !eventId) return;
    const answer = await eventStore.fetchFixture(eventId, loaded.match_id).catch(() => null);
    // the same read answers the event, whose rounds name the fixed map of this round
    setRounds(answer?.event?.rounds || []);
    if (!answer?.series?.length) return;
    setFixture(answer.series);
    const teams = await teamStore.fetchTeamsBySeason(eventId).catch(() => []);
    setRosters(rostersOf(answer.series, teams, eventId));
  };

  const load = async () => {
    try {
      const loaded = await fetchWrapper.get(`${backendUrl}/series/${id}`);
      setSeries(loaded);
      setReplays([]); // the replays of the series the page leaves are not this one's
      setMoved(null); // and neither is its success line
      // A series nobody reported records no game, and the table shows its rules alone
      setGames(await fetchWrapper.get(`${backendUrl}/series/${id}/games`).catch(() => []));
      await loadFixture(loaded);
    } catch (e) {
      setError(`The series did not load: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    mapStore.fetchMaps().then((rows: Row[]) => setMaps(rows || [])).catch(() => {}); // names the map of each game
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const seriesId = series?.id;
    if (!scored || !seriesId) return;
    // the loader sets state, so it runs just outside the effect body (react-hooks/set-state-in-effect)
    queueMicrotask(() => loadReplays(seriesId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series]); // load() sets a new series row on every save, so the list is read again

  // The head to head of the two players, for a solo series and a signed-in reader alone.
  // This series is left out of its own line, so a scored one does not count itself.
  useEffect(() => {
    const [one, two] = [series?.player1_id, series?.player2_id];
    const self = series?.id;
    // the loader sets state, so it runs just outside the effect body (react-hooks/set-state-in-effect)
    queueMicrotask(() => {
      setMeetings([]); // the meetings of the series the page leaves are not this one's
      if (!one || !two || !auth.me) return; // the meetings route answers a member alone
      seriesStore.playerMeetings(one, two).then((rows: Row[]) => setMeetings((rows || []).filter((row: Row) => row.series_id !== self))).catch(() => {});
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series?.id, series?.player1_id, series?.player2_id, auth.me?.user?.id]); // one read per series: a save of this series cannot change a line it is left out of

  // A link from one series to the next keeps the page, so the read follows the route
  useEffect(() => {
    // the loader sets state, so it runs just outside the effect body (react-hooks/set-state-in-effect); a new series is sealed again
    queueMicrotask(() => {
      setRevealed(null);
      load();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const award = async (kind: string) => {
    setAwarding(true);
    setAwardError(null);
    try {
      await eventStore.awardSeries(series!.id, kind, awardSide);
      setAwardOpen(false);
      await load();
    } catch (e) {
      setAwardError((e as Error).message);
    } finally {
      setAwarding(false);
    }
  };

  return (
    <HIDE_RESULTS.Provider value={sealed}>
    <div className="p-4">
      <StatusAlert modelValue={error} onClose={() => setError(null)} />
      <StatusAlert modelValue={moved} type="success" onClose={() => setMoved(null)} />
      {loading ? <Progress value={null} /> : null}

      {series ? (
        <>
          {/* The title names the event, so the eyebrow says the round and the opponent alone */}
          <PageHeader kicker={seriesContext(series, { event: false, playerId: viewer.id }) || undefined} title={title}>
            <div className="flex w-full flex-col gap-1.5">
              {/* One fact per line at every width: the booked time, the next map, the head to head */}
              {series.date_time ? (
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Icon name="mdi-calendar" size={16} />
                  <span className="tnum">{formatDateTime(series.date_time)}</span>
                  <span>&middot; your time</span>
                </span>
              ) : null}
              {mapLine ? (
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Icon name="mdi-map-outline" size={16} />
                  {mapLine}
                </span>
              ) : null}
              {headToHead ? (
                <span className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                  <Icon name="mdi-sword-cross" size={16} />
                  Head to head
                  <HeadToHeadCell pair={{ wins: met.wins, losses: met.losses, last_event: met.lastEvent }} onMeetings={async () => meetings} />
                </span>
              ) : null}
              <SeriesActionBar
                className="mt-2"
                series={actionRow}
                viewer={viewer}
                dateFact={false}
                onSchedule={() => actionRow && scheduleDialog.current?.open(actionRow)}
                onReport={() => reportDialog.current?.open(series)}
              />
            </div>
          </PageHeader>

          <div className="grid gap-6 min-[960px]:grid-cols-12">
            <Card ref={boxCard} tabIndex={revealed === id ? -1 : undefined} className="card gap-0 self-start py-0 min-[960px]:col-span-7">
              <CardHeader className="p-4">
                <CardTitle className="flex flex-wrap items-center gap-3">
                  <span>{bestOfLine}</span>
                  {stageRow ? <Badge className={toneClass(null)}>{mode}</Badge> : null}
                  {stageRow ? <Badge variant="outline">{pick}</Badge> : null}
                  {scored || fixturePlayed ? (
                    <span className="ml-auto font-sans">
                      {/* a turn of the switch replaces this visit's one shown result */}
                      <HideResultsSwitch byDefault={hideDefault} onChange={() => setRevealed(null)} />
                    </span>
                  ) : null}
                </CardTitle>
              </CardHeader>
              <div className="p-3">
                <SeriesBox readonly named series={box as Row} rosters={rosters} />
              </div>
              {sealed ? (
                <SealedResult
                  className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 pb-3"
                  reveal={`Show result of ${sideName(1)} vs ${sideName(2)}`}
                  onShow={() => setRevealed(id)}
                />
              ) : null}
              <div className="flex flex-wrap items-center gap-2 px-3 pb-3">
                <CastChips series={series as CastSeries} />
                <span className="flex-1" />
                {auth.isAdmin && !scored ? (
                  <Button variant="outline" size="sm" onClick={() => setAwardOpen(true)}>
                    <Icon name="mdi-account-cancel" />
                    No game played
                  </Button>
                ) : null}
              </div>
            </Card>

            <Card className="card gap-0 self-start py-0 min-[960px]:col-span-5">
              <CardHeader className="p-4">
                <CardTitle>Games</CardTitle>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead style={{ width: "56px" }}>Game</TableHead>
                    <TableHead className={wideOnly}>Rule</TableHead>
                    <TableHead>Map</TableHead>
                    {sealed ? null : <TableHead>Winner</TableHead>}
                    {sealed || replayColumn ? <TableHead className="text-right">Replay</TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {gameRows.map((row) => (
                    <TableRow key={row.game_no}>
                      <TableCell>
                        {row.game_no}
                        <div className={`${phoneOnly} text-xs whitespace-nowrap text-muted-foreground`}>{row.rule}</div>
                      </TableCell>
                      <TableCell className={wideOnly}>{row.rule}</TableCell>
                      {/* while sealed a fixed game names its round's map, never the reported one, so played and unplayed read alike */}
                      <TableCell>{shownGameMap(row.ruleKey, sealed ? mapName(fixedMapId) : row.map, sealed) ?? "—"}</TableCell>
                      {sealed ? null : (
                        <TableCell>
                          {/* The winner wears the win mark, never coloured text */}
                          {row.winner ? (
                            <span className="inline-flex items-center gap-1.5">
                              <i className="h-[1em] w-[3px] rounded-[2px] bg-win" />
                              {row.winner}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      )}
                      {/* Hidden results seal every game alike, since which games hold a file tells the score */}
                      {sealed ? (
                        <TableCell className="text-right">
                          <GameReplay row={series} game={row.game_no} files={files} />
                        </TableCell>
                      ) : null}
                      {/* A stored file downloads; a file uploaded to the wrong game moves to another game the series played */}
                      {!sealed && replayColumn ? (
                        <TableCell className="text-right">
                          <span className="inline-flex items-center justify-end gap-1">
                            {hasReplay(row.game_no) ? (
                              <Button variant="ghost" size="icon-sm" nativeButton={false} render={<a href={replayOf(row.game_no)!.url} download />} aria-label={`Download the replay of game ${row.game_no}`}>
                                <Icon name="mdi-download" />
                              </Button>
                            ) : null}
                            {canMove && hasReplay(row.game_no) ? (
                              <DropdownMenu>
                                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Move the replay of game ${row.game_no}`} aria-busy={moving === row.game_no} disabled={moving !== null} />}>
                                  <Icon name={moving === row.game_no ? "mdi-loading mdi-spin" : "mdi-file-move-outline"} />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  {moveTargets(playedGames, row.game_no).map((to: number) => (
                                    <DropdownMenuItem key={to} onClick={() => moveReplay(row.game_no, to)}>
                                      Move to game {to}
                                    </DropdownMenuItem>
                                  ))}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            ) : null}
                          </span>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {sealed && files.failed ? <p className="px-3 py-2 text-xs text-muted-foreground">Replays could not be loaded.</p> : null}
            </Card>
          </div>

          {/* The whole fixture, so a reader reads the five series from any one of them; it follows the standing choice, never this visit's one shown result */}
          {fixture.length > 1 ? (
            <HIDE_RESULTS.Provider value={hideResults}>
              <FixtureSeries className="mt-4" series={fixture} rosters={rosters} currentId={series.id} />
            </HIDE_RESULTS.Provider>
          ) : null}

          {/* An admin scores a series nobody played: the side that takes it, then the kind */}
          <Dialog open={awardOpen} onOpenChange={setAwardOpen}>
            <DialogContent showCloseButton={false} size="confirm" className="gap-0 p-0">
              <DialogTitle className="banner bg-banner px-4 py-3 text-primary">No game played</DialogTitle>
              <div className="p-4">
                <StatusAlert modelValue={awardError} onClose={() => setAwardError(null)} />
                <p className="mb-3">Pick the side that takes the series.</p>
                <ToggleGroup variant="outline" spacing={0} className="w-full" aria-label="Side that takes the series" value={awardSide ? [String(awardSide)] : []} onValueChange={(value) => setAwardSide(value[0] ? Number(value[0]) : null)}>
                  {[1, 2].map((side) => (
                    <ToggleGroupItem key={side} value={String(side)} className={SIDE_BUTTON}>
                      {sideName(side)}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
              <div className="flex justify-end gap-2 p-4 pt-0">
                <Button variant="ghost" disabled={awarding} onClick={() => setAwardOpen(false)}>
                  Close
                </Button>
                <Button variant="outline" disabled={!awardSide || awarding} onClick={() => award("walkover")}>
                  Walkover
                </Button>
                <Button variant="outline" disabled={!awardSide || awarding} onClick={() => award("forfeit")}>
                  Forfeit
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {canReport ? (
            <>
              <ScheduleDialog ref={scheduleDialog} playerId={auth.me?.user?.id ?? null} onSaved={load} />
              {/* a moved replay answers the whole list, so the table takes it instead of reading the page again */}
              <ReportResultDialog ref={reportDialog} onSaved={load} onMoved={setReplays} />
            </>
          ) : null}
        </>
      ) : null}
    </div>
    </HIDE_RESULTS.Provider>
  );
}

export default SeriesView;
