"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SimpleDatePicker } from "@/components/SimpleDatePicker";
import { SimpleTimePicker } from "@/components/SimpleTimePicker";
import { StatusAlert } from "@/components/StatusAlert";
import { backendUrl, fetchWrapper } from "@/helpers";
import { DAY_NAMES, asBusy, blocksOf, busyFields, busyLine, mark, playLine, playRows, zoneBody } from "@/helpers/blocks.mjs";
import { viewerZone } from "@/helpers/timezone.mjs";

// A row is the editor's fields plus its own `key`; `was` is the row before an edit, so a closed row is a stored one
type Row = { key: string; editing: boolean };
type PlayRow = Row & { days: number[]; start: string; end: string; was?: PlayRow };
type BusyRow = Row & { id: number | null; label: string; saved?: string; first: Date | null; last: Date | null; was?: BusyRow };
type SetRows<R> = React.Dispatch<React.SetStateAction<R[]>>;

let nextKey = 0;
const key = () => `row-${nextKey++}`;

const playRow = (row: { days: number[]; start: string; end: string }): PlayRow => ({ key: key(), editing: false, ...row });
const busyRow = (row: unknown): BusyRow => ({ key: key(), editing: false, ...busyFields(row) });

// Equal times are 24 hours from the start, so 00:00 to 00:00 is the whole day
const playValid = (row: PlayRow) => row.days.length > 0 && !!row.start && !!row.end;
const busyValid = (row: BusyRow) => !!row.first && !!row.last && row.last >= row.first;

const playPreview = (row: PlayRow) => (playValid(row) ? playLine(row) : "Pick the days and the hours.");
const busyPreview = (row: BusyRow) => (busyValid(row) ? busyLine(asBusy(row)) : "Pick the first and last day.");

// The week as the backend stores it: every closed row, the row being saved, and any other open row as it was before it opened
const committed = (rows: PlayRow[], saving: PlayRow | null, dropping: string | null) =>
  rows.flatMap((row) => (row.key === dropping ? [] : row.key === saving?.key ? [saving] : !row.editing ? [row] : row.was ? [row.was] : []));

/** When a player can play: weekly play times, stored as the hours outside them, and runs of days away.
 *  Each saved row reads as one line until the player opens it to edit. */
export function BlockedTimesEditor({
  zone = null,
  onZone,
  onSaved,
}: {
  zone?: string | null; // the profile zone the backend resolves blocks against
  onZone?: (zone: string) => void;
  onSaved?: () => void; // a write reached the backend, so what reads the blocks reads again
}) {
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [plays, setPlays] = useState<PlayRow[]>([]);
  const [busy, setBusy] = useState<BusyRow[]>([]);
  // Stored blocks that leave no hour open read as no play time, which is not the same as none entered
  const [allBlocked, setAllBlocked] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null); // the row a save or delete is out for
  const [wroteZone, setWroteZone] = useState<string | null>(null); // the zone this editor wrote, before the page reads the player again

  const patch = <R extends Row>(setRows: SetRows<R>, rowKey: string, part: Partial<R>) =>
    setRows((rows) => rows.map((row) => (row.key === rowKey ? { ...row, ...part } : row)));
  const remove = <R extends Row>(setRows: SetRows<R>, rowKey: string) => setRows((rows) => rows.filter((row) => row.key !== rowKey));

  // A row opened for edit remembers what it looked like, so Cancel puts it back; a row never saved goes
  const edit = <R extends Row>(setRows: SetRows<R>, row: R) => patch(setRows, row.key, { was: { ...row }, editing: true } as unknown as Partial<R>);
  const cancel = <R extends Row & { was?: R }>(setRows: SetRows<R>, row: R) => {
    if (!row.was) return remove(setRows, row.key);
    patch(setRows, row.key, { ...row.was, editing: false } as Partial<R>);
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await fetchWrapper.get(`${backendUrl}/player-blocks`);
        if (!alive) return;
        const rows = playRows(data.repeating || []);
        setPlays(rows.map(playRow));
        setAllBlocked(!!data.repeating?.length && !rows.length);
        setBusy((data.busy || []).map((row: unknown) => mark(busyRow(row), asBusy)));
      } catch {
        if (alive) setErrorMessage("Could not load your play times.");
      } finally {
        if (alive) setIsLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  // The backend refuses every block while the profile has no zone, so the browser zone goes first
  const ensureZone = async () => {
    const browserZone = viewerZone();
    const body = zoneBody(zone || wroteZone, browserZone);
    if (!body) return;
    const { user } = await fetchWrapper.put(`${backendUrl}/user-info`, body);
    const wrote: string = user?.timezone || browserZone;
    setWroteZone(wrote);
    onZone?.(wrote);
  };

  // The whole week in one write; the rows stay as the player entered them
  const writeWeek = async (week: PlayRow[], rowKey: string, after: (rows: PlayRow[]) => PlayRow[]) => {
    setBusyKey(rowKey);
    setErrorMessage(null);
    try {
      if (week.length) await ensureZone();
      await fetchWrapper.put(`${backendUrl}/player-blocks/repeating`, blocksOf(week));
      setPlays(after);
      setAllBlocked(false);
      onSaved?.();
    } catch (error) {
      setErrorMessage((error as Error).message || "Could not save your play times.");
    } finally {
      setBusyKey(null);
    }
  };

  const savePlay = (row: PlayRow) =>
    writeWeek(committed(plays, row, null), row.key, (rows) => rows.map((one) => (one.key === row.key ? { ...row, editing: false } : one)));
  const dropPlay = (row: PlayRow) => writeWeek(committed(plays, null, row.key), row.key, (rows) => rows.filter((one) => one.key !== row.key));

  // One write, then the row carries what the backend stored and closes
  const saveBusy = async (row: BusyRow) => {
    setBusyKey(row.key);
    setErrorMessage(null);
    const url = `${backendUrl}/player-blocks/busy`;
    try {
      await ensureZone();
      const saved = row.id ? await fetchWrapper.put(`${url}/${row.id}`, asBusy(row)) : await fetchWrapper.post(url, asBusy(row));
      patch(setBusy, row.key, mark({ ...row, ...busyFields(saved), editing: false }, asBusy));
      onSaved?.();
    } catch (error) {
      setErrorMessage((error as Error).message || "Could not save the days away.");
    } finally {
      setBusyKey(null);
    }
  };

  // A row never written has nothing to delete on the backend
  const dropBusy = async (row: BusyRow) => {
    if (!row.id) return remove(setBusy, row.key);
    setBusyKey(row.key);
    setErrorMessage(null);
    try {
      await fetchWrapper.delete(`${backendUrl}/player-blocks/busy/${row.id}`);
      remove(setBusy, row.key);
      onSaved?.();
    } catch (error) {
      setErrorMessage((error as Error).message || "Could not delete the days away.");
    } finally {
      setBusyKey(null);
    }
  };

  const addPlay = () => setPlays((rows) => [...rows, { ...playRow({ days: [], start: "", end: "" }), editing: true }]);
  const addBusy = () => setBusy((rows) => [...rows, { ...busyRow(null), editing: true }]);

  // Phone: every chip and button meets the 48 px minimum
  const rowBtn = "max-[600px]:min-h-12";

  const editor = <R extends Row>(row: R, fields: React.ReactNode, preview: string, valid: boolean, onCancel: () => void, onSave: () => void) => (
    <div key={row.key} className="card mb-3 rounded-lg p-4">
      {fields}
      <p className="mt-2 text-xs text-muted-foreground">{preview}</p>
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="ghost" className={rowBtn} disabled={busyKey === row.key} onClick={onCancel}>
          Cancel
        </Button>
        <Button className={rowBtn} disabled={!valid || busyKey === row.key} onClick={onSave}>
          <Icon name={busyKey === row.key ? "mdi-loading" : "mdi-content-save"} className={busyKey === row.key ? "animate-spin" : undefined} />
          Save
        </Button>
      </div>
    </div>
  );

  // The label wraps above its line on a phone
  const line = <R extends Row>(row: R, label: string, text: string, onEdit: () => void, onDelete: () => void) => (
    <div key={row.key} className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-border py-2 text-sm last:border-b-0 min-[601px]:grid-cols-[minmax(5rem,8rem)_1fr_auto]">
      <span className="text-muted-foreground max-[600px]:col-span-full">{label}</span>
      <span>{text}</span>
      <span className="flex gap-1">
        <Button variant="ghost" size="icon-sm" aria-label="Edit" onClick={onEdit}>
          <Icon name="mdi-pencil" />
        </Button>
        <Button variant="ghost" size="icon-sm" className="text-error" aria-label="Delete" disabled={busyKey === row.key} onClick={onDelete}>
          <Icon name={busyKey === row.key ? "mdi-loading" : "mdi-delete"} className={busyKey === row.key ? "animate-spin" : undefined} />
        </Button>
      </span>
    </div>
  );

  return (
    <div>
      <StatusAlert modelValue={errorMessage} onClose={() => setErrorMessage(null)} />
      {isLoading ? <Progress value={null} className="mb-4" /> : null}

      <div>
        {plays.map((row) =>
          row.editing
            ? editor(
                row,
                <>
                  <ToggleGroup
                    multiple
                    variant="outline"
                    className="mb-3 w-full flex-wrap"
                    aria-label="Days"
                    value={row.days.map(String)}
                    onValueChange={(days) => patch(setPlays, row.key, { days: days.map(Number).sort((a, b) => a - b) })}
                  >
                    {DAY_NAMES.map((name: string, day: number) => (
                      <ToggleGroupItem
                        key={name}
                        value={String(day + 1)}
                        size="lg"
                        className="rounded-full px-4 aria-pressed:border-primary aria-pressed:bg-primary/12 aria-pressed:text-primary-text max-[600px]:min-h-12 max-[600px]:min-w-12"
                      >
                        {row.days.includes(day + 1) ? <Icon name="mdi-check" /> : null}
                        {name}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                  <div className="grid grid-cols-2 gap-2 md:max-w-96">
                    <SimpleTimePicker modelValue={row.start} label="From" onUpdateModelValue={(start) => patch(setPlays, row.key, { start })} />
                    <SimpleTimePicker modelValue={row.end} label="To" onUpdateModelValue={(end) => patch(setPlays, row.key, { end })} />
                  </div>
                </>,
                playPreview(row),
                playValid(row),
                () => cancel(setPlays, row),
                () => savePlay(row),
              )
            : line(row, "Play time", playLine(row), () => edit(setPlays, row), () => dropPlay(row)),
        )}

        {busy.map((row) =>
          row.editing
            ? editor(
                row,
                <div className="grid gap-2 md:grid-cols-3">
                  <SimpleDatePicker modelValue={row.first} label="First day" onUpdateModelValue={(first) => patch(setBusy, row.key, { first })} />
                  <SimpleDatePicker modelValue={row.last} label="Last day" onUpdateModelValue={(last) => patch(setBusy, row.key, { last })} />
                  <Field label="Label (optional)" htmlFor={`${row.key}-label`}>
                    <Input id={`${row.key}-label`} value={row.label} maxLength={40} onChange={(event) => patch(setBusy, row.key, { label: event.target.value })} />
                  </Field>
                </div>,
                busyPreview(row),
                busyValid(row),
                () => cancel(setBusy, row),
                () => saveBusy(row),
              )
            : line(row, row.label || "Days away", busyLine(asBusy(row)), () => edit(setBusy, row), () => dropBusy(row)),
        )}
        {!isLoading && !errorMessage && !plays.length ? (
          <p className="text-sm text-muted-foreground">
            {allBlocked ? "Your saved times leave no hour open. Add the times you can play." : "You have not entered play times. Until you do, every hour counts as open."}
          </p>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" className={`${rowBtn} border-primary text-primary-text`} onClick={addPlay}>
          <Icon name="mdi-plus" />
          Play time
        </Button>
        <Button variant="outline" className={`${rowBtn} border-primary text-primary-text`} onClick={addBusy}>
          <Icon name="mdi-plus" />
          Days away
        </Button>
      </div>
    </div>
  );
}

export default BlockedTimesEditor;
