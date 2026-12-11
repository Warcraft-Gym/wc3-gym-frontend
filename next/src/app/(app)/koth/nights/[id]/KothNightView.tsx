"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/Field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { toneClass } from "@/components/ui/tone";
import { DivisionBracketing } from "@/components/DivisionBracketing";
import { PageHeader } from "@/components/PageHeader";
import { StreamLinks } from "@/components/koth/StreamLinks";
import { RaceSelect } from "@/components/RaceSelect";
import { StatusAlert } from "@/components/StatusAlert";
import { HistoricalBoard } from "@/components/koth/HistoricalBoard";
import { BoardPlayer } from "@/components/koth/BoardPlayer";
import { BracketCard, raceName, seatMark, type BracketAdmin } from "@/components/koth/BracketCard";
import { FriendliesCard } from "@/components/koth/BracketResults";
import { backendUrl, fetchWrapper } from "@/helpers";
import { dateRange } from "@/helpers/event-labels.mjs";
import { domainOf, bandOf } from "@/helpers/divisions.mjs";
import { boundsOf, bracketLabel, crownedPicks, cutsOf, fixChanges, friendlySides, movedQueue, nightStatus, openSeriesRows, orderedBrackets, queueIds, ratedPlayers, resultSides, seatKey, seatRow, shouldReread, wearsTheCrown } from "@/helpers/koth-board.mjs";
import { nightBody, nightForm } from "@/helpers/koth.mjs";
import { battleTagError } from "@/helpers/signup.mjs";
import { useEventStore } from "@/stores";
import { cn } from "@/lib/utils";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

// One bronze step per bracket, light to dark, as the entrants page colours its divisions
const RAMP = ["heat-1", "heat-2", "heat-3", "heat-4", "heat-5"];

// The night fields the details dialog writes, as the form holds them
type NightForm = { name: string; start_date: string; start_time: string; stream_url: string; page_url: string; signups_open: boolean; published: boolean };

// The header's status badge, by what nightStatus answers
const STATUS: Record<string, { label: string; tone: string | null; icon: string }> = {
  closed: { label: "Closed", tone: "draw", icon: "mdi-check" },
  not_started: { label: "Not started", tone: null, icon: "mdi-clock-outline" },
  running: { label: "Running", tone: "primary", icon: "mdi-play" },
};

/** The run page of one KOTH night: the admin starts every series by hand, enters its winner,
 *  edits the line while people come and go, places the signups W3Champions gave no rating
 *  for, sets the night's details and its bracket bounds, and closes the night. Every board
 *  write answers the whole board, so the page never reads itself again after one. */
// The three answers of the fix dialog: the result as recorded, the other side won, or remove the series
type FixPick = "keep" | "turn" | "remove";

export function KothNightView({ id }: { id: string }) {
  const nightId = Number(id);
  const store = useEventStore();
  const router = useRouter();

  const [board, setBoard] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [picks, setPicks] = useState<Record<number, number>>({}); // the race row each seat plays next
  const [picked, setPicked] = useState<number[]>([]); // the seats clicked for the next pair

  const [stepDown, setStepDown] = useState<Row | null>(null);
  // The played series being fixed, the answer picked for it, and what its preview says the fix changes
  const [fix, setFix] = useState<Row | null>(null);
  const [fixPick, setFixPick] = useState<FixPick>("keep");
  const [fixPreview, setFixPreview] = useState<{ pick: FixPick; lines?: Row[]; error?: string } | null>(null);
  const fixToken = useRef(0); // the newest preview asked for, so a slow answer never overwrites a later pick
  const [passTo, setPassTo] = useState<number | null>(null); // null leaves the throne empty
  const [closing, setClosing] = useState(false);
  const [clearing, setClearing] = useState(false); // the confirm before every series of the night goes
  const [crownAsk, setCrownAsk] = useState<{ bracket: Row; seat: Row } | null>(null); // a seat dropped on an empty throne
  const [boundsOpen, setBoundsOpen] = useState(false); // the bracket bounds live behind Settings, so the brackets lead the page
  const [refreshing, setRefreshing] = useState(false);
  const queueWrite = useRef(0); // the newest queue write, so only its answer replaces the order drawn at once
  const [deleting, setDeleting] = useState(false);
  const [event, setEvent] = useState<Row | null>(null); // read once, for the details dialog and the signups badge
  const [form, setForm] = useState<NightForm | null>(null);
  const [details, setDetails] = useState(false); // the Event Details dialog
  const [readAt, setReadAt] = useState(0); // when the board last answered, which the status reads against the start
  const [cuts, setCuts] = useState<number[]>([]); // the strip's cuts, ascending
  const [addTo, setAddTo] = useState(false); // W3Champions picks the bracket, so the dialog is one form
  const [addTag, setAddTag] = useState("");
  const [addRace, setAddRace] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [moveKing, setMoveKing] = useState<{ bracket: Row; seat: Row; entrantId: number; divisionId: number } | null>(null);
  const [dropUnplaced, setDropUnplaced] = useState<Row | null>(null); // the unplaced signup the confirm names
  const [erase, setErase] = useState<{ name: string; rows: Row[] } | null>(null); // the rows that left, which the delete confirm names

  const storedCuts = useRef(""); // the bounds the last board answered, so a drag survives a write

  const brackets: Row[] = orderedBrackets(board);
  const unplaced: Row[] = board?.unplaced ?? [];

  // A bracket that plays a series takes no pair, so a pick left on its line clears with the answer
  const takeBoard = (answer: Row) => {
    setBoard(answer);
    setReadAt(Date.now());
    // the strip follows the board only when its bounds moved, so a cut being dragged survives a write
    const stored = JSON.stringify(cutsOf(answer));
    if (stored !== storedCuts.current) {
      storedCuts.current = stored;
      setCuts(cutsOf(answer));
    }
    const running = orderedBrackets(answer)
      .filter((bracket: Row) => bracket.open_series)
      .flatMap((bracket: Row) => (bracket.queue ?? []).map(seatKey));
    setPicked((was) => was.filter((key) => !running.includes(key)));
  };

  useEffect(() => {
    let alive = true;
    const read = async () => {
      try {
        const answer = await store.fetchBoard(nightId);
        if (alive) {
          takeBoard(answer);
          setError(null);
        }
      } catch (e) {
        // a night nobody published answers 404, which the page says on its own
        if (alive && (e as Row).status !== 404) setError(`The event did not load: ${(e as Error).message}`);
      }
    };
    read().then(() => alive && setLoading(false));
    store
      .fetchEvent(nightId)
      .then((row: Row) => {
        if (!alive) return;
        setEvent(row);
        setForm(nightForm(row));
      })
      .catch((e: Error) => alive && setError(`The event's settings did not load: ${e.message}`));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nightId]);

  // Every admin write answers the new board; a route that answers its own row reads it back fresh
  // The event's entrants, series, crowns and videos follow it through their foreign keys
  const deleteNight = async () => {
    setBusy(true);
    setError(null);
    try {
      await store.deleteEvent(nightId);
      router.replace("/koth");
    } catch (e) {
      setError((e as Error).message);
      setDeleting(false);
      setBusy(false);
    }
  };

  const run = async (call: () => Promise<any>, after?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      const answer = await call();
      takeBoard(answer?.brackets ? answer : await store.fetchBoard(nightId, true));
      after?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // One write per race row; several read the board fresh at the end, even after a failed one
  const runEach = (entrantIds: number[], write: (entrantId: number) => Promise<any>) =>
    entrantIds.length === 1
      ? run(() => write(entrantIds[0]))
      : run(async () => {
          let failure: unknown = null;
          try {
            for (const entrantId of entrantIds) await write(entrantId);
          } catch (e) {
            failure = e;
          }
          const fresh = await store.fetchBoard(nightId, true);
          if (!failure) return fresh;
          takeBoard(fresh);
          throw failure;
        });

  // Moving the crowned race empties the throne, so it asks first; another race of the king moves like any row
  const moveBracket = (bracket: Row, seat: Row, entrantId: number, divisionId: number) => {
    if (wearsTheCrown(bracket, entrantId)) setMoveKing({ bracket, seat, entrantId, divisionId });
    else run(() => store.moveKothEntrant(nightId, entrantId, divisionId));
  };

  // The played row names the side the winner played, so turning it around writes the other side
  const loserSide = async (played: Row): Promise<1 | 2> => {
    if (played.winner_side === 1 || played.winner_side === 2) return played.winner_side === 1 ? 2 : 1;
    // a board answered before the side landed in the read still needs the series row
    const series = await fetchWrapper.get(`${backendUrl}/series/${played.series_id}`);
    return series.player1_id === played.loser.user_id ? 1 : 2;
  };

  // One write per answer of the fix dialog; the preview runs the same write and saves nothing
  const fixWrite = async (played: Row, pick: FixPick, preview = false) =>
    pick === "remove" ? store.cancelKothSeries(nightId, played.series_id, preview) : store.setKothWinner(nightId, played.series_id, await loserSide(played), preview);

  const openFix = (played: Row) => {
    const bracket = brackets.find((row) => (row.played ?? []).some((item: Row) => item.series_id === played.series_id));
    const rows: Row[] = bracket ? (bracket.played ?? []) : (board?.friendlies ?? []); // a friendly between two brackets is the night's
    fixToken.current++;
    // the bracket lists its results newest first, and the dialog counts them in play order
    setFix({ ...played, bracket, number: rows.length - rows.findIndex((item) => item.series_id === played.series_id), total: rows.length });
    setFixPick("keep");
    setFixPreview(null);
  };

  const closeFix = () => {
    fixToken.current++;
    setFix(null);
  };

  const pickFix = async (pick: FixPick) => {
    setFixPick(pick);
    setFixPreview(null);
    const token = ++fixToken.current;
    if (pick === "keep" || !fix) return;
    try {
      const answer = await fixWrite(fix, pick, true);
      if (token === fixToken.current) setFixPreview({ pick, lines: fixChanges(board, answer, fix.bracket?.division_id, fix.series_id) });
    } catch (e) {
      if (token === fixToken.current) setFixPreview({ pick, error: (e as Error).message });
    }
  };

  // "Add result": the bracket, the two sides picked, and what the preview says the result changes
  const [resultFor, setResultFor] = useState<Row | null>(null);
  const [resultSide, setResultSide] = useState<{ winner: number | null; loser: number | null }>({ winner: null, loser: null });
  const [resultPreview, setResultPreview] = useState<{ key: string; lines?: Row[]; error?: string } | null>(null);
  const [resultFriendly, setResultFriendly] = useState(false); // played, but not for the crown
  const resultToken = useRef(0); // the newest preview asked for, so a slow answer never overwrites a later pick
  const pairKey = (side: { winner: number | null; loser: number | null }, friendly: boolean) => `${side.winner}:${side.loser}:${friendly}`;

  const openAddResult = (bracket: Row) => {
    resultToken.current++;
    setResultFor(bracket);
    setResultSide({ winner: null, loser: null });
    setResultFriendly(false);
    setResultPreview(null);
  };

  const closeAddResult = () => {
    resultToken.current++;
    setResultFor(null);
  };

  // Each pick reads the preview of the result it makes, as soon as both sides name two rows
  const readResult = async (side: { winner: number | null; loser: number | null }, friendly: boolean) => {
    setResultSide(side);
    setResultFriendly(friendly);
    setResultPreview(null);
    const token = ++resultToken.current;
    if (!resultFor || side.winner == null || side.loser == null || side.winner === side.loser) return;
    try {
      const answer = await store.addKothResult(nightId, side.winner, side.loser, true, friendly);
      if (token === resultToken.current) setResultPreview({ key: pairKey(side, friendly), lines: fixChanges(board, answer, resultFor.division_id, -1) });
    } catch (e) {
      if (token === resultToken.current) setResultPreview({ key: pairKey(side, friendly), error: (e as Error).message });
    }
  };
  const pickSide = (which: "winner" | "loser", entrantId: number | null) => readResult({ ...resultSide, [which]: entrantId }, resultFriendly);

  // a friendly may pair two brackets, so its pickers list every bracket's players under its name
  const resultGroups: Row[] = !resultFor ? [] : resultFriendly ? friendlySides(brackets, resultFor) : [{ bracket: resultFor, rows: resultSides(resultFor) }];
  const resultRows: Row[] = resultGroups.flatMap((group) => group.rows);
  const sideLabel = (row?: Row) => (!row ? "Pick a player" : row.several ? `${row.name} (${raceName(row.race)})` : row.name);
  const resultReady = resultPreview?.key === pairKey(resultSide, resultFriendly);
  const resultLines: Row[] | null = resultReady ? (resultPreview?.lines ?? null) : null;

  // The lines of What changes; a removed series takes its replay with it
  const fixLines: Row[] | null =
    fix && fixPreview?.pick === fixPick && fixPreview.lines
      ? [...fixPreview.lines, ...(fixPick === "remove" && fix.replay ? [{ text: "Its replay is deleted with it." }] : [])]
      : null;
  const fixVerb = fixPick === "remove" ? "Remove series" : fixPick === "turn" ? `Make ${fix?.loser?.name} the winner` : "Save";

  // Signups and a second admin change the night while this tab stays open: Refresh reads the board
  // fresh, and so does a return to the tab once the last read is 15 s old; a write that runs comes first
  const refresh = async () => {
    setRefreshing(true);
    try {
      takeBoard(await store.fetchBoard(nightId, true));
      setError(null);
    } catch (e) {
      setError(`The event did not load: ${(e as Error).message}`);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!board || board.closed) return;
    const onShow = () => document.visibilityState === "visible" && !busy && shouldReread(readAt, Date.now()) && refresh();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readAt, busy, board?.closed]);

  // A queue move draws the new order at once and saves behind it, with nothing locked: only the answer to
  // the newest write replaces the board, so a quick second move is never undone by the first answer
  const moveInQueue = (bracket: Row, from: number, to: number) => {
    const queue = movedQueue(bracket.queue ?? [], from, to);
    if (queue === bracket.queue) return;
    setBoard((current) => current && { ...current, brackets: current.brackets.map((row: Row) => (row.division_id === bracket.division_id ? { ...row, queue } : row)) });
    const token = ++queueWrite.current;
    store
      .setKothQueue(nightId, bracket.division_id, queueIds(queue))
      .then((answer: Row) => {
        if (token === queueWrite.current && answer?.brackets) takeBoard(answer);
      })
      .catch(async (e: Error) => {
        setError(e.message);
        takeBoard(await store.fetchBoard(nightId, true));
      });
  };

  // the race row each seat plays next: an admin's pick, else the row that wears the crown, else the first
  const playing: Record<number, number> = { ...crownedPicks(board), ...picks };

  const admin: BracketAdmin = {
    picks: playing,
    picked,
    busy,
    // a third click starts a new pair, so the admin never has to clear one first
    onPickSeat: (seat) => {
      const key = seatKey(seat) as number;
      setPicked((was) => (was.includes(key) ? was.filter((one) => one !== key) : was.length >= 2 ? [key] : [...was, key]));
    },
    onPickRace: (seat, entrantId) => setPicks((was) => ({ ...was, [seatKey(seat) as number]: entrantId })),
    onClearPick: () => setPicked([]),
    onStart: (bracket, pair) =>
      run(
        () => store.startKothSeries(nightId, seatRow(pair[0], playing)?.entrant_id, seatRow(pair[1], playing)?.entrant_id),
        () => setPicked([]),
      ),
    onWin: (bracket, side) => run(() => store.setKothWinner(nightId, bracket.open_series.series_id, side)),
    onCancelSeries: (bracket) => run(() => store.cancelKothSeries(nightId, bracket.open_series.series_id)),
    onCrown: (bracket, entrantId) => run(() => store.setKothCrown(nightId, bracket.division_id, entrantId)),
    onAskCrown: (bracket, seat) => setCrownAsk({ bracket, seat }),
    onStepDown: (bracket) => {
      setPassTo(null);
      setStepDown(bracket);
    },
    onMove: (bracket, from, to) => moveInQueue(bracket, from, to),
    onMoveBracket: moveBracket,
    onRemove: (entrantIds) => runEach(entrantIds, (entrantId) => store.removeKothEntrant(nightId, entrantId)),
    onRestore: (entrantIds) => runEach(entrantIds, (entrantId) => store.restoreKothEntrant(nightId, entrantId)),
    onErase: (name, rows) => setErase({ name, rows }),
    onFix: openFix,
    onAddResult: (bracket) => openAddResult(bracket),
  };

  const openAddPlayer = () => {
    setAddTag("");
    setAddRace(null);
    setAddError(null);
    setAddTo(true);
  };

  const addPlayer = async () => {
    // the shape is read here as well as on the signup door, so both print the one sentence
    const shape = battleTagError(addTag);
    setAddError(shape);
    if (shape) return;
    setBusy(true);
    try {
      await store.addEntrant(nightId, { battle_tag: addTag.trim(), race: addRace });
      takeBoard(await store.fetchBoard(nightId, true));
      setAddTo(false);
    } catch (e) {
      setAddError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const passOptions: Row[] = (stepDown?.queue ?? []).filter((seat: Row) => (seat.rows ?? []).length);
  const passName = passOptions.find((seat: Row) => seatKey(seat) === passTo)?.name;
  const openRows: Row[] = openSeriesRows(board);
  const moveFrom = moveKing ? bracketLabel(brackets, moveKing.bracket).name : "";
  const eraseRaces: string[] = (erase?.rows ?? []).map((row: Row) => raceName(row.race)).filter(Boolean);
  const eraseWho = eraseRaces.length ? new Intl.ListFormat("en", { type: "conjunction" }).format(eraseRaces) : "The signup";

  const saveBounds = () => run(() => store.setKothBounds(nightId, boundsOf(board, cuts)), () => setBoundsOpen(false));

  // The strip: every rated race row, one dot each, cut where the brackets open
  const rated: Row[] = ratedPlayers(board);
  const stripPlayers = rated.map((row) => ({ id: row.entrant_id, who: row.user_id ?? row.entrant_id, label: row.name, mmr: row.mmr, band: bandOf(row.mmr, cuts) as number }));
  const stripNames = brackets.map((bracket: Row) => bracketLabel(brackets, bracket).name);
  const stripColors = brackets.map((unused, index) => RAMP[Math.round((index * (RAMP.length - 1)) / Math.max(1, brackets.length - 1))]);
  // the stored cuts sit inside the axis even where no player is rated near them, and a drag never moves the axis
  const savedCuts: number[] = cutsOf(board);
  const stripDomain: number[] = domainOf([...rated.map((row) => row.mmr), ...savedCuts.flatMap((cut) => [cut - 150, cut + 150])]);
  const boundsMoved = JSON.stringify(cuts) !== JSON.stringify(savedCuts);

  const status = STATUS[nightStatus(board, readAt)];

  const setField = (patch: Partial<NightForm>) => setForm((was) => (was ? { ...was, ...patch } : was));
  // the dialog shows only its own error, and a close discards the edits
  const openDetails = () => {
    setError(null);
    setDetails(true);
  };
  const closeDetails = () => {
    setDetails(false);
    if (event) setForm(nightForm(event));
  };
  const saveNight = () =>
    run(async () => {
      const saved = await store.updateEvent(nightId, nightBody(form as NightForm));
      setEvent(saved);
      setForm(nightForm(saved));
      setDetails(false);
      return null;
    });

  return (
    <>
      <PageHeader title={board?.name || "KOTH Event"} lead={board ? dateRange(board) : undefined}>
        <Badge className={toneClass(status.tone)}>
          <Icon name={status.icon} />
          {status.label}
        </Badge>
        <Badge className={toneClass(null)}>
          <Icon name="mdi-account-multiple" />
          {board?.entrant_count ?? 0} signed up
        </Badge>
        {board && !board.closed ? (
          // the arrow says what it does, so the control is a gold icon, as on the public page
          <Button size="icon-sm" variant="ghost" className="text-primary-text" title="Refresh" aria-label="Refresh" disabled={refreshing || busy} onClick={refresh}>
            <Icon name={refreshing ? "mdi-loading mdi-spin" : "mdi-refresh"} size={20} />
          </Button>
        ) : null}
        {event && !board?.closed ? (
          <Badge className={toneClass(event.signups_open ? "success" : null)}>
            <Icon name={event.signups_open ? "mdi-lock-open-variant-outline" : "mdi-lock-outline"} />
            {event.signups_open ? "Signups open" : "Signups closed"}
          </Badge>
        ) : null}
        {event && !event.published ? (
          <Badge className={toneClass(null)}>
            <Icon name="mdi-eye-off-outline" />
            Not published
          </Badge>
        ) : null}
        <span className="ml-auto flex flex-wrap gap-2">
          {board && !board.historical ? <StreamLinks eventId={board.night_id} /> : null}
          {board && !board.closed ? (
            <Button size="sm" disabled={busy} onClick={openAddPlayer}>
              <Icon name="mdi-account-plus" />
              Add player
            </Button>
          ) : null}
          {/* what an admin sets once a night waits behind one menu, so the brackets lead the page */}
          {board ? (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={busy} />}>
                <Icon name="mdi-cog-outline" />
                Settings
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48 [&_[role=menuitem]]:whitespace-nowrap">
                {!board.historical ? (
                  <DropdownMenuItem onClick={() => setBoundsOpen(true)}>
                    <Icon name="mdi-arrow-split-vertical" />
                    Bracket bounds
                  </DropdownMenuItem>
                ) : null}
                {form ? (
                  <DropdownMenuItem onClick={openDetails}>
                    <Icon name="mdi-pencil" />
                    Edit details
                  </DropdownMenuItem>
                ) : null}
                {!board.closed && board.series_count ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-error" onClick={() => setClearing(true)}>
                      <Icon name="mdi-delete-sweep-outline" />
                      Clear all results
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {/* the night's last step stands on its own, so it never sits beside Clear all results */}
          {board && !board.closed ? (
            <Button variant="outline" size="sm" className="text-primary-text" disabled={busy} onClick={() => setClosing(true)}>
              <Icon name="mdi-exit-to-app" />
              Close the event
            </Button>
          ) : null}
        </span>
      </PageHeader>

      <StatusAlert modelValue={error} onClose={() => setError(null)} />
      {loading ? <Progress value={null} /> : null}

      {/* The MMR line between the brackets, set once a night from Settings */}
      <Dialog open={boundsOpen && !!board && !board.historical} onOpenChange={setBoundsOpen}>
        <DialogContent showCloseButton={false} size="lg" compact className="gap-0 p-0">
          <DialogTitle className="banner bg-banner px-4 py-3 text-primary">Bracket Bounds</DialogTitle>
          {board ? (
            <div className="p-4">
              <DivisionBracketing
                players={stripPlayers}
                cuts={cuts}
                names={stripNames}
                colors={stripColors}
                domain={stripDomain}
                stored={savedCuts}
                disabled={!!board.closed}
                onUpdateCuts={setCuts}
              />
              {!board.closed ? (
                <p className="mb-0 mt-3 text-xs text-muted-foreground">
                  A save moves players by the rating they were placed with. Players in a series or placed by hand stay.
                </p>
              ) : null}
            </div>
          ) : null}
          <div className="flex justify-end gap-2 p-4 pt-0">
            <Button variant="ghost" onClick={() => setBoundsOpen(false)}>
              Close
            </Button>
            <Button disabled={busy || !!board?.closed || !boundsMoved} onClick={saveBounds}>
              <Icon name="mdi-content-save" />
              Save the bounds
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* the board read answers 404 for a night nobody published; a failed read says so in the alert above */}
      {!loading && !board && !error ? <p className="py-12 text-center text-muted-foreground">This event is not published</p> : null}

      {/* The signups W3Champions gave no rating for wait over the brackets until one is picked */}
      {unplaced.length ? (
        <Card className="card mb-4 gap-0 py-0">
          <CardHeader className="flex items-center gap-2 banner bg-banner p-3">
            <CardTitle className="flex-1 text-primary">Unplaced</CardTitle>
            <span className="tnum text-xs text-on-banner/80">
              {unplaced.length} {unplaced.length === 1 ? "player" : "players"}
            </span>
          </CardHeader>
          {unplaced.map((row: Row) => (
            <div key={row.entrant_id} className="flex flex-wrap items-center gap-2 border-t p-2">
              <BoardPlayer row={row} plain />
              <span className="ml-auto flex flex-wrap items-center gap-2">
                {brackets.map((bracket: Row) => (
                  <Button
                    key={bracket.division_id}
                    variant="outline"
                    size="sm"
                    className="text-primary-text"
                    disabled={busy || !!board?.closed}
                    onClick={() => run(() => store.placeEntrant(nightId, row.entrant_id, { division_id: bracket.division_id, manual_placement: true }))}
                  >
                    {bracketLabel(brackets, bracket).name}
                  </Button>
                ))}
                <Button variant="ghost" size="icon-xs" className="text-error" disabled={busy || !!board?.closed} aria-label={`Remove ${row.name}`} onClick={() => setDropUnplaced(row)}>
                  <Icon name="mdi-close" />
                </Button>
              </span>
            </div>
          ))}
        </Card>
      ) : null}

      {board?.historical ? <HistoricalBoard board={board} /> : (
        <div className="grid gap-4 min-[960px]:grid-cols-3">
          {brackets.map((bracket: Row) => (
            <BracketCard key={bracket.division_id} bracket={bracket} brackets={brackets} admin={board?.closed ? undefined : admin} />
          ))}
          <FriendliesCard played={board?.friendlies ?? []} admin={board?.closed ? undefined : admin} />
        </div>
      )}

      {/* A played series is fixed on purpose: pick what happened, read what that changes, then save */}
      <Dialog open={!!fix} onOpenChange={(open) => !open && closeFix()}>
        <DialogContent showCloseButton={false} size="sm" compact className="gap-0 p-0">
          <DialogTitle className="banner bg-banner px-4 py-3 text-primary">Fix this result</DialogTitle>
          {fix ? (
            <>
              <p className="mb-0 px-4 pt-3 text-sm text-muted-foreground">
                {fix.bracket ? bracketLabel(brackets, fix.bracket).name : "Friendlies"}, series {fix.number} of {fix.total}
              </p>
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-4">
                <legend className="mb-2 text-sm text-muted-foreground">What happened?</legend>
                {(
                  [
                    { pick: "keep", body: <><BoardPlayer row={fix.winner} plain /> won</>, note: "Recorded now" },
                    { pick: "turn", body: <><BoardPlayer row={fix.loser} plain /> won</> },
                    { pick: "remove", body: "Remove this series", note: "For a series that wasn't played: a test, a duplicate, the wrong pair." },
                  ] as { pick: FixPick; body: React.ReactNode; note?: string }[]
                ).map((choice) => (
                  <label
                    key={choice.pick}
                    className={cn(
                      "flex cursor-pointer items-start gap-2 rounded-lg border p-3",
                      fixPick === choice.pick && (choice.pick === "remove" ? "border-error" : "border-primary"),
                    )}
                  >
                    <input
                      type="radio"
                      name="fix-result"
                      className={cn("mt-1 size-[18px]", choice.pick === "remove" ? "accent-[rgb(var(--v-theme-error))]" : "accent-[rgb(var(--v-theme-primary))]")}
                      checked={fixPick === choice.pick}
                      onChange={() => pickFix(choice.pick)}
                    />
                    <span>
                      <span className="flex flex-wrap items-center gap-1">{choice.body}</span>
                      {choice.note ? <span className="block text-xs text-muted-foreground">{choice.note}</span> : null}
                    </span>
                  </label>
                ))}
              </fieldset>
              {fixPick === "keep" ? null : <WhatChanges lines={fixLines} error={fixPreview?.error} />}
              <div className="flex justify-end gap-2 p-4 pt-0">
                <Button variant="ghost" onClick={closeFix}>
                  Cancel
                </Button>
                <Button
                  variant={fixPick === "remove" ? "destructive" : "default"}
                  disabled={busy || fixPick === "keep" || !fixLines}
                  onClick={() => {
                    const [played, pick] = [fix, fixPick];
                    run(() => fixWrite(played, pick), closeFix);
                  }}
                >
                  <Icon name={fixPick === "remove" ? "mdi-delete-outline" : "mdi-check"} />
                  {fixVerb}
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* A series already played goes in as winner beat loser, with nobody moved in the line */}
      <Dialog open={!!resultFor} onOpenChange={(open) => !open && closeAddResult()}>
        <DialogContent showCloseButton={false} size="sm" compact className="gap-0 p-0">
          <DialogTitle className="banner bg-banner px-4 py-3 text-primary">Add result</DialogTitle>
          {resultFor ? (
            <>
              <p className="mb-0 px-4 pt-3 text-sm text-muted-foreground">
                {bracketLabel(brackets, resultFor).name}. The result goes in as the newest series, and nobody is sent to the end of the queue.
              </p>
              <div className="grid gap-3 p-4 sm:grid-cols-2">
                {(["winner", "loser"] as const).map((which) => (
                  <Field key={which} label={which === "winner" ? "Who won?" : "Who lost?"} htmlFor={`result-${which}`}>
                    <Select value={resultSide[which]} onValueChange={(value) => pickSide(which, value as number | null)}>
                      <SelectTrigger id={`result-${which}`} className="w-full">
                        <SelectValue>{(id: number | null) => sideLabel(resultRows.find((row) => row.entrant_id === id))}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {resultGroups.map((group) => (
                          <SelectGroup key={group.bracket.division_id}>
                            {resultGroups.length > 1 ? <SelectLabel>{bracketLabel(brackets, group.bracket).name}</SelectLabel> : null}
                            {group.rows.map((row: Row) => (
                              <SelectItem key={row.entrant_id} value={row.entrant_id}>
                                {sideLabel(row)}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                ))}
              </div>
              <Label className="mx-4 mb-4 flex w-fit items-center gap-2">
                <Switch
                  checked={resultFriendly}
                  onCheckedChange={(friendly) => {
                    // a counted result stays in its bracket, so a pick from another bracket is dropped
                    const here = (id: number | null) => (friendly || resultSides(resultFor).some((row: Row) => row.entrant_id === id) ? id : null);
                    readResult({ winner: here(resultSide.winner), loser: here(resultSide.loser) }, friendly);
                  }}
                />
                Friendly: not for the crown
              </Label>
              {resultSide.winner != null && resultSide.loser != null ? (
                resultSide.winner === resultSide.loser ? (
                  <p className="mx-4 mb-4 mt-0 text-sm text-error">Pick two different players.</p>
                ) : (
                  <WhatChanges lines={resultLines} error={resultReady ? resultPreview?.error : undefined} />
                )
              ) : null}
              <div className="flex justify-end gap-2 p-4 pt-0">
                <Button variant="ghost" onClick={closeAddResult}>
                  Cancel
                </Button>
                <Button
                  disabled={busy || !resultLines}
                  onClick={() => {
                    const side = resultSide;
                    const friendly = resultFriendly;
                    run(() => store.addKothResult(nightId, side.winner!, side.loser!, false, friendly), closeAddResult);
                  }}
                >
                  <Icon name="mdi-plus" />
                  Add result
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* The king leaves the throne empty for the next series, or hands the crown to one player */}
      <Dialog open={!!stepDown} onOpenChange={(open) => !open && setStepDown(null)}>
        <DialogContent showCloseButton={false} size="sm" compact className="gap-0 p-0">
          <DialogTitle className="banner bg-banner px-4 py-3 text-primary">Step down</DialogTitle>
          {stepDown ? (
            <>
              <p className="mb-0 px-4 pt-3 text-sm text-muted-foreground">
                {bracketLabel(brackets, stepDown).name} · {stepDown.king?.name} holds the throne
              </p>
              <div className="flex flex-col gap-2 p-4">
                <label className="flex cursor-pointer items-start gap-2 rounded-lg border p-3">
                  <input type="radio" name="step-down" className="mt-1 size-[18px] accent-[rgb(var(--v-theme-primary))]" checked={passTo === null} onChange={() => setPassTo(null)} />
                  <span>
                    <span className="font-medium">Leave the throne empty</span>
                    <span className="block text-xs text-muted-foreground">The next series of this bracket crowns its winner.</span>
                  </span>
                </label>
                <div className="rounded-lg border p-3">
                  <div className="mb-2 font-medium">Pass the crown to</div>
                  {passOptions.length ? (
                    <div className="flex flex-col gap-1">
                      {passOptions.map((seat: Row) => (
                        <label key={seatKey(seat)} className="flex cursor-pointer items-center gap-2">
                          <input type="radio" name="step-down" className="size-[18px] accent-[rgb(var(--v-theme-primary))]" checked={passTo === seatKey(seat)} onChange={() => setPassTo(seatKey(seat))} />
                          <BoardPlayer
                            row={{ ...seat, mmr: seatRow(seat, playing)?.mmr ?? null }}
                            race={seatRow(seat, playing)?.race ?? null}
                            warn={!!seatMark(seat, seatRow(seat, playing))}
                            plain
                            slot
                          />
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="mb-0 text-xs text-muted-foreground">Nobody is waiting in this bracket.</p>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2 p-4 pt-0">
                <Button variant="ghost" onClick={() => setStepDown(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={busy}
                  onClick={() => {
                    const bracket = stepDown;
                    const entrant = passTo === null ? null : seatRow(passOptions.find((seat: Row) => seatKey(seat) === passTo), picks)?.entrant_id ?? null;
                    run(() => store.setKothCrown(nightId, bracket.division_id, entrant), () => setStepDown(null));
                  }}
                >
                  <Icon name={passTo === null ? "mdi-crown-outline" : "mdi-crown"} />
                  {passTo === null ? "Leave the throne empty" : `Pass the crown to ${passName}`}
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* The night's name, start, links and switches; the delete of the whole night sits here, away from the routine actions */}
      <Dialog open={details} onOpenChange={(open) => !open && closeDetails()}>
        <DialogContent showCloseButton={false} size="md" className="gap-0 p-0">
          <DialogTitle className="banner bg-banner px-4 py-3 text-primary">Event Details</DialogTitle>
          {form ? (
            <div className="flex flex-col gap-4 p-4">
              <StatusAlert modelValue={error} onClose={() => setError(null)} className="mb-0" />
              <div className="grid gap-3 min-[600px]:grid-cols-2">
                <Field label="Name" htmlFor="koth-night-name">
                  <Input id="koth-night-name" value={form.name} onChange={(e) => setField({ name: e.target.value })} />
                </Field>
                <Field label="Date" htmlFor="koth-night-date">
                  <Input id="koth-night-date" type="date" value={form.start_date} onChange={(e) => setField({ start_date: e.target.value })} />
                </Field>
                <Field label="Start time" htmlFor="koth-night-time">
                  <Input id="koth-night-time" type="time" value={form.start_time} onChange={(e) => setField({ start_time: e.target.value })} />
                </Field>
                <Field label="Stream link" htmlFor="koth-night-stream">
                  <Input id="koth-night-stream" type="url" value={form.stream_url} onChange={(e) => setField({ stream_url: e.target.value })} />
                </Field>
                <Field label="Page link" htmlFor="koth-night-page">
                  <Input id="koth-night-page" type="url" value={form.page_url} onChange={(e) => setField({ page_url: e.target.value })} />
                </Field>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <Label className="flex items-center gap-2">
                  <Switch checked={form.signups_open} onCheckedChange={(signups_open) => setField({ signups_open })} />
                  Signups open
                </Label>
                <Label className="flex items-center gap-2">
                  <Switch checked={form.published} onCheckedChange={(published) => setField({ published })} />
                  Published
                </Label>
              </div>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-end gap-2 p-4 pt-0">
            <Button
              variant="ghost"
              className="mr-auto text-error"
              disabled={busy}
              onClick={() => {
                closeDetails();
                setDeleting(true);
              }}
            >
              <Icon name="mdi-delete-outline" />
              Delete event
            </Button>
            <Button variant="ghost" onClick={closeDetails}>
              Cancel
            </Button>
            <Button disabled={busy || !form?.name.trim()} onClick={saveNight}>
              <Icon name="mdi-content-save" />
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent showCloseButton={false} size="sm" compact className="gap-0 p-0">
          <DialogTitle className="bg-error px-4 py-3 text-on-error">Delete {board?.name || "event"}</DialogTitle>
          <p className="m-0 p-4 text-sm">Deletes the event with its signups, series and crowns. This cannot be undone.</p>
          <div className="flex justify-end gap-2 p-4 pt-0">
            <Button variant="ghost" onClick={() => setDeleting(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={busy} onClick={deleteNight}>
              <Icon name="mdi-delete-outline" />
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* A drag can overshoot the queue's first place, so a seat dropped on an empty throne asks first */}
      <Dialog open={!!crownAsk} onOpenChange={(open) => !open && setCrownAsk(null)}>
        <DialogContent showCloseButton={false} size="sm" compact className="gap-0 p-0">
          <DialogTitle className="banner bg-banner px-4 py-3 text-primary">{`Make ${crownAsk?.seat.name ?? ""} the king?`}</DialogTitle>
          {crownAsk ? (
            <p className="m-0 p-4 text-sm">
              {`${crownAsk.seat.name} takes the empty throne of ${bracketLabel(brackets, crownAsk.bracket).name} and leaves the queue, so everyone behind moves up one place.`}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 p-4 pt-0">
            <Button variant="ghost" onClick={() => setCrownAsk(null)}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                const ask = crownAsk;
                const row = ask ? seatRow(ask.seat, playing) : null;
                if (ask && row) run(() => store.setKothCrown(nightId, ask.bracket.division_id, row.entrant_id), () => setCrownAsk(null));
              }}
            >
              <Icon name="mdi-crown" />
              Make king
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* A test run is wiped in one write, after a confirm that counts what goes */}
      <Dialog open={clearing} onOpenChange={setClearing}>
        <DialogContent showCloseButton={false} size="sm" compact className="gap-0 p-0">
          <DialogTitle className="bg-error px-4 py-3 text-on-error">Clear all results?</DialogTitle>
          <p className="m-0 p-4 text-sm">
            {`All ${board?.series_count ?? 0} series of this event go, in every bracket, and every throne is left empty. Signups and the queue stay. This cannot be undone.`}
          </p>
          <div className="flex justify-end gap-2 p-4 pt-0">
            <Button variant="ghost" onClick={() => setClearing(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => run(() => store.clearKothSeries(nightId), () => setClearing(false))}>
              <Icon name="mdi-delete-sweep-outline" />
              Clear results
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* The close deletes every series nobody scored, and each standing king defends next time */}
      <Dialog open={closing} onOpenChange={setClosing}>
        <DialogContent showCloseButton={false} size="sm" compact className="gap-0 p-0">
          <DialogTitle className="banner bg-banner px-4 py-3 text-primary">Close the event</DialogTitle>
          <div className="p-4">
            <ul className="mb-0 flex flex-col gap-1">
              {brackets.map((bracket: Row) => (
                <li key={bracket.division_id} className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">
                    {bracketLabel(brackets, bracket).name} · {bracket.king ? `king ${bracket.king.name}` : "no king"}
                  </span>
                  <span className="tnum text-muted-foreground">{(bracket.played ?? []).length} series played</span>
                </li>
              ))}
            </ul>
            {openRows.length ? (
              <div className={cn("mt-4 flex items-start gap-2 rounded-lg p-3 text-sm", toneClass("warning"))}>
                <Icon name="mdi-alert-outline" className="text-warning" />
                <div>
                  <p className="mb-1">
                    {openRows.length === 1 ? "One series was started and never scored. Closing deletes it." : `${openRows.length} series were started and never scored. Closing deletes them.`}
                  </p>
                  {openRows.map((open: Row) => (
                    <div key={open.division_id} className="flex flex-wrap items-center gap-x-2 text-foreground">
                      <span>{open.name} ·</span>
                      {/* both sides keep the mark slot, so the two flags line up where the second wraps */}
                      <BoardPlayer row={open.side1} plain slot={open.side1.mmr == null || open.side2.mmr == null} />
                      <span className="text-xs">vs</span>
                      <BoardPlayer row={open.side2} plain slot={open.side1.mmr == null || open.side2.mmr == null} />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <p className="mt-4 mb-0 text-xs text-muted-foreground">The next event starts with no king. The standing kings carry a King from last event mark on their row.</p>
          </div>
          <div className="flex justify-end gap-2 p-4 pt-0">
            <Button variant="ghost" onClick={() => setClosing(false)}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => run(() => store.closeNight(nightId), () => setClosing(false))}>
              <Icon name="mdi-exit-to-app" />
              Close the event
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* A king who moves leaves the throne empty, so the move asks first */}
      <Dialog open={!!moveKing} onOpenChange={(open) => !open && setMoveKing(null)}>
        <DialogContent showCloseButton={false} size="sm" compact className="gap-0 p-0">
          <DialogTitle className="banner bg-banner px-4 py-3 text-primary">Move the king</DialogTitle>
          {moveKing ? (
            <p className="m-0 p-4 text-sm">
              {moveKing.seat.name} is king of {moveFrom}. Moving him leaves the throne empty. If no series follows, {moveFrom} has no champion this event and no king from last event next time.
            </p>
          ) : null}
          <div className="flex justify-end gap-2 p-4 pt-0">
            <Button variant="ghost" onClick={() => setMoveKing(null)}>
              Cancel
            </Button>
            {/* the dialog closes first, so a refusal reads in the alert on the page */}
            <Button
              disabled={busy}
              onClick={() => {
                const move = moveKing;
                setMoveKing(null);
                if (move) run(() => store.moveKothEntrant(nightId, move.entrantId, move.divisionId));
              }}
            >
              <Icon name="mdi-swap-horizontal" />
              Move
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* An unplaced signup holds no place to go back to, so its remove asks first */}
      <Dialog open={!!dropUnplaced} onOpenChange={(open) => !open && setDropUnplaced(null)}>
        <DialogContent showCloseButton={false} size="sm" compact className="gap-0 p-0">
          <DialogTitle className="bg-error px-4 py-3 text-on-error">Remove {dropUnplaced?.name}?</DialogTitle>
          <p className="m-0 p-4 text-sm">An unplaced signup cannot be put back.</p>
          <div className="flex justify-end gap-2 p-4 pt-0">
            <Button variant="ghost" onClick={() => setDropUnplaced(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                const row = dropUnplaced;
                setDropUnplaced(null);
                if (row) run(() => store.eraseKothEntrant(nightId, row.entrant_id));
              }}
            >
              <Icon name="mdi-close" />
              Remove
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* A signup that left and played no series goes off the record of the night, so the delete asks first */}
      <Dialog open={!!erase} onOpenChange={(open) => !open && setErase(null)}>
        <DialogContent showCloseButton={false} size="sm" compact className="gap-0 p-0">
          <DialogTitle className="bg-error px-4 py-3 text-on-error">{`Delete ${erase?.name}'s signup?`}</DialogTitle>
          <p className="m-0 p-4 text-sm">
            {eraseWho} {eraseRaces.length > 1 ? "leave" : "leaves"} the record of this event. This cannot be undone.
          </p>
          <div className="flex justify-end gap-2 p-4 pt-0">
            <Button variant="ghost" onClick={() => setErase(null)}>
              Cancel
            </Button>
            {/* the dialog closes first, so a refusal reads in the alert on the page */}
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                const rows: Row[] = erase?.rows ?? [];
                setErase(null);
                if (rows.length) runEach(rows.map((row) => row.entrant_id), (entrantId) => store.eraseKothEntrant(nightId, entrantId));
              }}
            >
              <Icon name="mdi-delete-outline" />
              Delete signup
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* A late arrival enters by battle tag; W3Champions picks his bracket, or he waits unplaced */}
      <Dialog open={addTo} onOpenChange={setAddTo}>
        <DialogContent showCloseButton={false} size="sm" compact className="gap-0 p-0">
          <DialogTitle className="banner bg-banner px-4 py-3 text-primary">Add player</DialogTitle>
          <div className="flex flex-col gap-3 p-4">
            <Field label="Battle tag" hint="The name and the numbers, like Mirren#4410." error={addError} htmlFor="koth-add-tag">
              <Input id="koth-add-tag" aria-invalid={!!addError} value={addTag} onChange={(event) => { setAddTag(event.target.value); setAddError(null); }} />
            </Field>
            <Field label="Race" htmlFor="koth-add-race">
              <RaceSelect id="koth-add-race" value={addRace} onChange={setAddRace} label="Race" />
            </Field>
          </div>
          <div className="flex justify-end gap-2 p-4 pt-0">
            <Button variant="ghost" onClick={() => setAddTo(false)}>
              Cancel
            </Button>
            <Button disabled={busy || !addTag.trim() || !addRace} onClick={addPlayer}>
              <Icon name="mdi-plus" />
              Add to the queue
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** What a fix or an added result changes, read off its preview: the throne, the crown marks of other
 *  series and who goes to the end of the line, or a quiet line when nothing else moves. */
function WhatChanges({ lines, error }: { lines: Row[] | null; error?: string }) {
  if (error) return <p className="mx-4 mb-4 mt-0 text-sm text-error">What this changes could not be read: {error}</p>;
  if (!lines) return <p className="mx-4 mb-4 mt-0 text-sm text-muted-foreground">Reading what changes…</p>;
  return (
    <div className={cn("mx-4 mb-4 flex flex-col gap-1 rounded-r border-l-[3px] bg-surface-bright px-3 py-2 text-sm", lines.length ? "border-warning" : "border-info")}>
      <div className="font-bold">{lines.length ? "What changes" : "Nothing else changes"}</div>
      {lines.length ? (
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
          {lines.map((line) => (
            <li key={line.text}>
              {line.text}
              {line.was ? (
                <>
                  {": "}
                  <span className="text-muted-foreground line-through">{line.was}</span> <span className="text-warning">{line.now}</span>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <span>The throne and every other series stay as they are.</span>
      )}
    </div>
  );
}

export default KothNightView;
