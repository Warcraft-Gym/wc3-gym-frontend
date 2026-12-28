"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Combobox } from "@/components/ui/Combobox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toneClass } from "@/components/ui/tone";
import { PageHeader } from "@/components/PageHeader";
import { StatusAlert } from "@/components/StatusAlert";
import { useConfigStore, useSeason } from "@/stores";
import { resolveCurrentSeasonId } from "@/helpers/current-season";
import { byNewest } from "@/helpers/season-order.mjs";
import {
  autoCaption,
  filterMembers,
  memberFilters,
  openingSeason,
  roleChoices,
  rolesInUse,
  ruleChanges,
  ruleMembers,
  ruleSections,
  ruleStatus,
  seasonTotals,
} from "@/helpers/discord-roles.mjs";
import { cn } from "@/lib/utils";

type Account = { user_id: number | null; discord_id: string; name: string; reason?: string | null };
type Rule = {
  kind: string;
  team_id: number | null;
  label: string;
  binding_id: number | null;
  discord_role: string | null;
  add: Account[];
  remove: Account[];
  skipped: Account[];
  keep: Account[];
};
type SeasonRoles = { season_id: number; auto_season_id: number | null; connected: boolean; rules: Rule[] };
type GuildRole = { id: string; name: string; color?: string | null; position: number; members: number; manageable: boolean };
type Refused = { name: string; discord_role: string; grant: boolean };
type Done = { applied: number; refused: Refused[] };
type Choice = { value: string; title: string; color: string | null; takenBy?: string; disabled: boolean };

const keyOf = (rule: Rule) => `${rule.kind}:${rule.team_id ?? ""}`;
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const dotStyle = (color: string | null | undefined) => ({ background: color ?? "var(--muted-foreground)" });

/** A Discord role as a coloured dot and its name. */
function RoleChip({ role }: { role: GuildRole | undefined }) {
  return (
    <span className="inline-flex h-7 max-w-full items-center gap-2 rounded-full bg-muted px-3 text-sm font-medium dark:ring-1 dark:ring-inset dark:ring-(--panel-line)">
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={dotStyle(role?.color)} />
      <span className="truncate" title={role?.name ?? "Unknown role"}>{role?.name ?? "Unknown role"}</span>
    </span>
  );
}

/** One rule's role, picked right in its row: type to narrow the server's roles, "No role" takes the
 *  rule away, and a role another rule of the season uses shows and can't be picked. */
function RolePicker({ rule, choices, disabled, onPick }: { rule: Rule; choices: Choice[]; disabled: boolean; onPick: (role: string | null) => void }) {
  const id = `role-${keyOf(rule)}`;
  return (
    <div className="w-full md:w-72">
      <label htmlFor={id} className="sr-only">
        Discord role for {rule.label}
      </label>
      <Combobox
        id={id}
        items={choices}
        value={rule.discord_role}
        onChange={(value) => onPick(value ? value : null)}
        label="Pick a role"
        placeholder="Type a role name"
        empty="No role by that name"
        disabled={disabled}
        className="h-8"
        row={(choice: Choice) => (
          <span className="flex min-w-0 items-center gap-2">
            {choice.value ? <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={dotStyle(choice.color)} /> : null}
            <span className="truncate" title={choice.title}>{choice.title}</span>
            {choice.takenBy ? <span className="shrink-0 text-xs text-muted-foreground">· used by {choice.takenBy}</span> : null}
          </span>
        )}
      />
    </div>
  );
}

/** Everyone a rule concerns, with a search and a chip per status. */
function People({ rule, seasonName }: { rule: Rule; seasonName: string }) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState("all");
  const rows = useMemo(() => ruleMembers(rule, seasonName), [rule, seasonName]);
  const shown = filterMembers(rows, text, status);
  return (
    <div className="flex flex-col gap-3">
      <Input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="Search a name or Discord id" aria-label="Search the people of this rule" />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
        {memberFilters(rows).map((filter: any) => (
          <Button key={filter.status} size="sm" variant={status === filter.status ? "secondary" : "outline"} aria-pressed={status === filter.status} onClick={() => setStatus(filter.status)}>
            {filter.label} ({filter.count})
          </Button>
        ))}
      </div>
      {shown.length ? (
        <ul className="flex max-h-[50dvh] flex-col overflow-y-auto">
          {shown.map((row: any) => (
            <li key={`${row.status}:${row.account.user_id}:${row.account.discord_id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/60 py-2">
              <span className="font-semibold">{row.account.name}</span>
              <Badge className={toneClass(row.tone)}>{row.label}</Badge>
              {row.why ? <span className="text-xs text-muted-foreground">{row.why}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{rows.length ? "Nobody matches the search." : "Nobody earns or holds this role yet."}</p>
      )}
    </div>
  );
}

/** One season's Discord role rules: the season role, a role per team and the fantasy role. A rule's
 *  role is picked in its row; the row opens to everyone the rule concerns, and Sync all shows the
 *  season's total before anything changes. The automatic sync switch marks the one season whose rules
 *  follow roster, captain and fantasy changes right away. */
export function DiscordRolesView() {
  const configStore = useConfigStore();
  const { seasons, fetchSeasons } = useSeason();

  const [seasonId, setSeasonId] = useState<number | null>(null);
  const [view, setView] = useState<SeasonRoles | null>(null);
  const [guildRoles, setGuildRoles] = useState<GuildRole[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  const seasonsNewestFirst = useMemo(() => [...seasons].sort(byNewest), [seasons]);
  const seasonName = useCallback((id: number | null) => seasons.find((season: any) => season.id === id)?.name ?? `Season ${id}`, [seasons]);
  const roleById = useMemo(() => Object.fromEntries(guildRoles.map((role) => [role.id, role])), [guildRoles]);

  const loadView = useCallback(
    async (id: number) => {
      try {
        setView(await configStore.fetchDiscordSeasonRoles(id));
      } catch (error: any) {
        setErrorMessage("Failed to load the season's roles: " + error.message);
      } finally {
        setIsLoading(false);
      }
    },
    [configStore],
  );

  useEffect(() => {
    const start = async () => {
      // The role list reads the member list first, so the season view after it reuses that read
      try {
        setGuildRoles(await configStore.fetchDiscordGuildRoles());
      } catch (error: any) {
        setErrorMessage("Failed to load the Discord roles: " + error.message);
      }
      const [current, auto, list] = await Promise.all([
        resolveCurrentSeasonId(),
        configStore
          .fetchSetting("discord_role_sync_season")
          .then((setting: any) => Number(setting?.value) || null)
          .catch(() => null),
        fetchSeasons().catch(() => []),
      ]);
      const first = openingSeason(auto, current ?? null, [...list].sort(byNewest));
      setSeasonId(first);
      if (first === null) setIsLoading(false);
      else await loadView(first);
    };
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rules = useMemo(() => view?.rules ?? [], [view]);
  const sections = useMemo(() => ruleSections(rules), [rules]);
  const totals = useMemo(() => seasonTotals(rules), [rules]);
  const inUse = useMemo(() => rolesInUse(rules), [rules]);
  const openRule = rules.find((rule) => keyOf(rule) === openKey) ?? null;
  const autoOn = !!view && view.auto_season_id === seasonId;
  const connected = view?.connected ?? false;

  const pickSeason = (id: number | null) => {
    if (id === null || id === seasonId) return;
    setView(null);
    setIsLoading(true);
    setSuccessMessage(null);
    setSeasonId(id);
    loadView(id);
  };

  const toggleAuto = async (on: boolean) => {
    if (seasonId === null || !view) return;
    setErrorMessage(null);
    try {
      await configStore.setDiscordSyncSeason(on ? seasonId : null);
      setView({ ...view, auto_season_id: on ? seasonId : null });
      setSuccessMessage(on ? `Automatic sync is on for ${seasonName(seasonId)}.` : "Automatic sync is off.");
    } catch (error: any) {
      setErrorMessage("Failed to change automatic sync: " + error.message);
    }
  };

  // Picking a role creates the rule, changes its role, or with no role takes the rule away
  const pickRole = async (rule: Rule, role: string | null) => {
    if (seasonId === null || role === rule.discord_role) return;
    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      if (role === null && rule.binding_id !== null) await configStore.deleteDiscordRoleBinding(rule.binding_id);
      else if (role !== null && rule.binding_id !== null) await configStore.updateDiscordRoleBinding(rule.binding_id, role);
      else if (role !== null) await configStore.createDiscordRoleBinding({ kind: rule.kind, season_id: seasonId, team_id: rule.team_id, discord_role: role });
      await loadView(seasonId);
    } catch (error: any) {
      setErrorMessage("Failed to save the role: " + error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const refusedLine = (refused: Refused[]) =>
    refused.length ? ` Discord refused ${plural(refused.length, "change")}: ${refused.map((one) => `${one.name} (${roleById[one.discord_role]?.name ?? one.discord_role})`).join(", ")}.` : "";

  const syncRule = async (rule: Rule) => {
    if (seasonId === null || rule.binding_id === null) return;
    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const result: Done = await configStore.syncDiscordSeasonRoles(seasonId, [rule.binding_id]);
      setSuccessMessage(`${rule.label} synced: ${plural(result.applied, "change")} made in Discord.${refusedLine(result.refused)}`);
      await loadView(seasonId);
    } catch (error: any) {
      setErrorMessage("Failed to sync the rule: " + error.message);
    } finally {
      setIsSaving(false);
    }
  };

  // One call per rule, so a long season never waits on one request and the progress line moves
  const applyAll = async () => {
    if (seasonId === null) return;
    const pending = totals.pending as Rule[];
    const result: Done = { applied: 0, refused: [] };
    setErrorMessage(null);
    try {
      for (const [index, rule] of pending.entries()) {
        setProgress(`Syncing ${rule.label}, ${index + 1} of ${pending.length}`);
        const one: Done = await configStore.syncDiscordSeasonRoles(seasonId, [rule.binding_id as number]);
        result.applied += one.applied;
        result.refused.push(...one.refused);
      }
      setDone(result);
    } catch (error: any) {
      setErrorMessage(`Sync all stopped after ${plural(result.applied, "change")}: ${error.message}`);
    } finally {
      setProgress(null);
      await loadView(seasonId);
    }
  };

  const closeOverview = () => {
    setOverviewOpen(false);
    setDone(null);
  };

  const chips = (rule: Rule) =>
    ruleStatus(rule).map((chip: any) => (
      <Badge key={chip.text} className={toneClass(chip.tone)}>
        {chip.text === "In sync" ? <Icon name="mdi-check" className="text-success" /> : null}
        {chip.text}
      </Badge>
    ));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Discord roles" lead="Pick a Discord role for each rule of the season. Nothing changes in Discord until you sync, unless automatic sync is on." />

      {!overviewOpen && !openRule ? (
        <>
          <StatusAlert modelValue={errorMessage} onClose={() => setErrorMessage(null)} />
          <StatusAlert modelValue={successMessage} type="success" onClose={() => setSuccessMessage(null)} />
        </>
      ) : null}
      {view && !connected ? (
        <StatusAlert type="info" closable={false} modelValue="Discord is not connected, so nothing can be synced. The lists show who earns each role." />
      ) : null}

      <Card className="flex flex-row flex-wrap items-end gap-6 p-4 md:p-5">
        <div className="flex min-w-[200px] flex-col gap-1.5">
          <Select items={seasonsNewestFirst.map((season: any) => ({ value: season.id, label: season.name }))} value={seasonId} onValueChange={(value) => pickSeason(value as number | null)}>
            <SelectTrigger id="roles-season" className="w-full">
              <SelectValue placeholder="Pick a season" />
            </SelectTrigger>
            <SelectContent>
              {seasonsNewestFirst.map((season: any) => (
                <SelectItem key={season.id} value={season.id}>
                  {season.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Label htmlFor="roles-season" className="order-first">
            Season
          </Label>
        </div>
        <label className="flex min-w-[260px] flex-1 items-start gap-3" htmlFor="roles-auto">
          <Switch id="roles-auto" className="mt-0.5" checked={autoOn} disabled={!view} onCheckedChange={toggleAuto} />
          <span className="flex flex-col">
            <span className="font-semibold">Automatic sync</span>
            <span className="text-xs text-muted-foreground">{view ? autoCaption(seasonId, view.auto_season_id, seasonName) : " "}</span>
          </span>
        </label>
        <Button onClick={() => setOverviewOpen(true)} disabled={!view || !connected}>
          <Icon name="mdi-sync" />
          Sync all
        </Button>
      </Card>

      {isLoading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the season’s roles
        </p>
      ) : null}

      {view
        ? sections.map((section: any) => (
            <Card key={section.kind} className="gap-0 overflow-hidden p-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 pt-3 pb-2">
                <h2 className="text-xl text-primary-text">{section.title}</h2>
                <span className="text-xs text-muted-foreground">{section.hint}</span>
              </div>
              {section.rules.length ? (
                section.rules.map((rule: Rule) => (
                  <div key={keyOf(rule)} className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/60 px-4 py-3">
                    <button type="button" onClick={() => setOpenKey(keyOf(rule))} className="min-w-[140px] flex-1 text-left font-semibold hover:underline focus-visible:underline focus-visible:outline-none">
                      {rule.label}
                    </button>
                    <RolePicker rule={rule} choices={roleChoices(guildRoles, rule, inUse)} disabled={isSaving} onPick={(role) => pickRole(rule, role)} />
                    <button
                      type="button"
                      onClick={() => setOpenKey(keyOf(rule))}
                      aria-label={`Who ${rule.label} covers`}
                      className="-my-1 flex flex-wrap items-center gap-1.5 rounded-md py-1 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none md:w-80 md:justify-end md:px-2"
                    >
                      {chips(rule)}
                      <Icon name="mdi-chevron-right" className="text-muted-foreground" />
                    </button>
                  </div>
                ))
              ) : (
                <p className="border-t border-border/60 px-4 py-3 text-sm text-muted-foreground">No team plays in this season yet.</p>
              )}
            </Card>
          ))
        : null}

      <Dialog open={!!openRule} onOpenChange={(open) => (!open ? setOpenKey(null) : undefined)}>
        <DialogContent size="md">
          {openRule ? (
            <>
              <DialogHeader>
                <DialogTitle>{openRule.label}</DialogTitle>
                <DialogDescription>
                  {openRule.kind === "team"
                    ? `${openRule.label}’s roster and captains in ${seasonName(seasonId)}.`
                    : openRule.kind === "fantasy"
                      ? `Everyone with a fantasy team in ${seasonName(seasonId)}.`
                      : `Every player on a team in ${seasonName(seasonId)}, captains included.`}
                </DialogDescription>
              </DialogHeader>
              <StatusAlert modelValue={errorMessage} onClose={() => setErrorMessage(null)} />
              <StatusAlert modelValue={successMessage} type="success" onClose={() => setSuccessMessage(null)} />

              <div className="flex flex-wrap items-center gap-2">
                {openRule.discord_role ? <RoleChip role={roleById[openRule.discord_role]} /> : <span className="text-sm text-muted-foreground">No role yet: pick one in the list to turn this rule on.</span>}
                {chips(openRule)}
              </div>

              <People key={keyOf(openRule)} rule={openRule} seasonName={seasonName(seasonId)} />

              <DialogFooter>
                <Button variant="outline" onClick={() => setOpenKey(null)}>
                  Close
                </Button>
                <Button onClick={() => syncRule(openRule)} disabled={!connected || isSaving || ruleChanges(openRule) === 0}>
                  {ruleChanges(openRule) === 0 ? "Nothing to sync" : `Sync this rule (${ruleChanges(openRule)})`}
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={overviewOpen} onOpenChange={(open) => (!open && !progress ? closeOverview() : undefined)}>
        <DialogContent size="sm" showCloseButton={!progress}>
          <DialogHeader>
            <DialogTitle>Sync all · {seasonName(seasonId)}</DialogTitle>
            <DialogDescription>
              {done ? "Discord has the season’s roles now." : `These changes go to Discord when you press Apply.${totals.unbound ? " Rules without a role are skipped." : ""}`}
            </DialogDescription>
          </DialogHeader>
          <StatusAlert modelValue={errorMessage} onClose={() => setErrorMessage(null)} />

          {done ? (
            <div role="status" className="flex flex-col items-center gap-2 py-4 text-center">
              <Icon name="mdi-check-circle-outline" size={40} className="text-success" />
              <p className="text-lg font-bold">{plural(done.applied, "change")} made in Discord</p>
              <p className="text-sm text-muted-foreground">{done.refused.length ? refusedLine(done.refused).trim() : "Discord refused none."}</p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rule</TableHead>
                    <TableHead>Discord role</TableHead>
                    <TableHead className="text-right">Gets</TableHead>
                    <TableHead className="text-right">Loses</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rules.map((rule) => (
                    <TableRow key={keyOf(rule)}>
                      <TableCell className="font-semibold">{rule.label}</TableCell>
                      <TableCell>{rule.discord_role ? (roleById[rule.discord_role]?.name ?? "Unknown role") : <span className="text-muted-foreground">No role, skipped</span>}</TableCell>
                      <TableCell className={cn("text-right font-semibold tnum", rule.discord_role && rule.add.length ? "text-success" : "text-muted-foreground")}>
                        {rule.discord_role && rule.add.length ? `+${rule.add.length}` : "–"}
                      </TableCell>
                      <TableCell className={cn("text-right font-semibold tnum", rule.discord_role && rule.remove.length ? "text-error" : "text-muted-foreground")}>
                        {rule.discord_role && rule.remove.length ? `−${rule.remove.length}` : "–"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell className="font-bold">Total</TableCell>
                    <TableCell />
                    <TableCell className="text-right font-bold text-success tnum">+{totals.gets}</TableCell>
                    <TableCell className="text-right font-bold text-error tnum">−{totals.loses}</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
              {totals.skipped ? (
                <p className={cn("rounded-md px-3 py-2 text-sm", toneClass("warning"))}>
                  {plural(totals.skipped, "player")} can’t be reached: no Discord account linked, or not in the server. They are left out.
                </p>
              ) : null}
              {progress ? (
                <p role="status" className="text-sm text-muted-foreground">
                  {progress}
                </p>
              ) : null}
            </>
          )}

          <DialogFooter>
            {done ? (
              <Button onClick={closeOverview}>Close</Button>
            ) : (
              <>
                <Button variant="outline" onClick={closeOverview} disabled={!!progress}>
                  Cancel
                </Button>
                <Button onClick={applyAll} disabled={!!progress || totals.changes === 0}>
                  {totals.changes === 0 ? "Nothing to sync" : `Apply ${plural(totals.changes, "change")}`}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
