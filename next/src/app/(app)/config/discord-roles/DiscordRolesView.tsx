"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/Icon";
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
import { autoCaption, openingSeason, removeReason, rolesInUse, ruleChanges, ruleSections, ruleStatus, seasonTotals, skipReason } from "@/helpers/discord-roles.mjs";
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
  unchanged: number;
};
type SeasonRoles = { season_id: number; auto_season_id: number | null; connected: boolean; rules: Rule[] };
type GuildRole = { id: string; name: string; color?: string | null; position: number; members: number; manageable: boolean };
type Refused = { name: string; discord_role: string; grant: boolean };
type Done = { applied: number; refused: Refused[] };

// Tailwind reads whole class names, so each list's heading colour is spelled out
const TONE_TEXT: Record<string, string> = { success: "text-success", error: "text-error", warning: "text-warning" };
const keyOf = (rule: Rule) => `${rule.kind}:${rule.team_id ?? ""}`;
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** A Discord role as a coloured dot and its name. */
function RoleChip({ role }: { role: GuildRole | undefined }) {
  return (
    <span className="inline-flex h-7 max-w-full items-center gap-2 rounded-full bg-muted px-3 text-sm font-medium dark:ring-1 dark:ring-inset dark:ring-(--panel-line)">
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: role?.color ?? "var(--muted-foreground)" }} />
      <span className="truncate">{role?.name ?? "Unknown role"}</span>
    </span>
  );
}

/** One list of people in a rule's dialog, with why each one is there. */
function People({ title, tone, people, why }: { title: string; tone: string; people: Account[]; why?: (account: Account) => string }) {
  if (!people.length) return null;
  return (
    <section className="flex flex-col gap-1">
      <h3 className={cn("text-sm font-bold", TONE_TEXT[tone])}>
        {title} ({people.length})
      </h3>
      <ul className="flex flex-col">
        {people.map((account) => (
          <li key={`${account.user_id}:${account.discord_id}`} className="flex flex-wrap items-baseline gap-x-3 border-t border-border/60 py-1.5">
            <span className="font-semibold">{account.name}</span>
            {why ? <span className="text-xs text-muted-foreground">{why(account)}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One season's Discord role rules: the season role, a role per team and the fantasy role. Each rule
 *  opens to who a sync gives the role, takes it from and cannot reach, and Sync all shows the season's
 *  total before anything changes. The automatic sync switch marks the one season whose rules follow
 *  roster, captain and fantasy changes right away. */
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

  const inUse = rolesInUse(rules);
  const pickable = (rule: Rule) =>
    guildRoles.filter((role) => role.manageable || role.id === rule.discord_role).map((role) => ({ ...role, takenBy: role.id !== rule.discord_role ? inUse[role.id] : undefined }));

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
                  <button
                    key={keyOf(rule)}
                    type="button"
                    onClick={() => setOpenKey(keyOf(rule))}
                    className="flex min-h-16 w-full flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/60 px-4 py-3 text-left hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                  >
                    <span className="min-w-[140px] flex-1 font-semibold">{rule.label}</span>
                    <span className="flex w-full items-center md:w-52">
                      {rule.discord_role ? (
                        <RoleChip role={roleById[rule.discord_role]} />
                      ) : (
                        <span className="inline-flex h-7 items-center rounded-full border border-dashed border-muted-foreground/50 px-3 text-sm text-muted-foreground">Pick a role</span>
                      )}
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5 md:w-72 md:justify-end">
                      {ruleStatus(rule).map((chip: any) => (
                        <Badge key={chip.text} className={toneClass(chip.tone)}>
                          {chip.text === "In sync" ? <Icon name="mdi-check" className="text-success" /> : null}
                          {chip.text}
                        </Badge>
                      ))}
                    </span>
                    <Icon name="mdi-chevron-right" className="text-muted-foreground max-md:hidden" />
                  </button>
                ))
              ) : (
                <p className="border-t border-border/60 px-4 py-3 text-sm text-muted-foreground">No team plays in this season yet.</p>
              )}
            </Card>
          ))
        : null}

      <Dialog open={!!openRule} onOpenChange={(open) => (!open ? setOpenKey(null) : undefined)}>
        <DialogContent size="sm">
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

              <div className="flex flex-col gap-1.5">
                <Select
                  items={[{ value: null, label: "No role (rule off)" }, ...pickable(openRule).map((role) => ({ value: role.id, label: role.name }))]}
                  value={openRule.discord_role}
                  onValueChange={(value) => pickRole(openRule, value as string | null)}
                  disabled={isSaving}
                >
                  <SelectTrigger id="rule-role" className="w-full">
                    <SelectValue placeholder="Pick a role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={null}>No role (rule off)</SelectItem>
                    {pickable(openRule).map((role) => (
                      <SelectItem key={role.id} value={role.id} disabled={!!role.takenBy}>
                        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: role.color ?? "var(--muted-foreground)" }} />
                        {role.name}
                        {role.takenBy ? <span className="text-xs text-muted-foreground">· used by {role.takenBy}</span> : null}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Label htmlFor="rule-role" className="order-first">
                  Discord role
                </Label>
                <p className="text-xs text-muted-foreground">Only roles the bot can manage are listed.</p>
              </div>

              {openRule.discord_role ? (
                <div className="flex flex-col gap-4">
                  {ruleChanges(openRule) === 0 ? (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Icon name="mdi-check" className="text-success" />
                      Everyone who earns this role has it, and nobody else does.
                    </p>
                  ) : null}
                  <People title="Gets the role" tone="success" people={openRule.add} />
                  <People title="Loses the role" tone="error" people={openRule.remove} why={(account) => removeReason(account, seasonName(seasonId))} />
                  <People title="Can’t be reached" tone="warning" people={openRule.skipped} why={skipReason} />
                  <p className="text-sm text-muted-foreground">
                    Already have it: <strong className="text-foreground">{openRule.unchanged}</strong>
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-muted-foreground">Pick a role to turn this rule on. These players would get it:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {[...openRule.add, ...openRule.skipped].map((account) => (
                      <Badge key={`${account.user_id}:${account.discord_id}`} className={toneClass(null)}>
                        {account.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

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
