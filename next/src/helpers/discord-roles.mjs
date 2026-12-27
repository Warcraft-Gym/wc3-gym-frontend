// The Discord roles page reads one season's rules: the season role, a role per team and the fantasy
// role, each with who a sync gives the role (add), takes it from (remove) and cannot reach (skipped).

/** @typedef {{ user_id: number | null, discord_id: string, name: string, reason?: string | null }} RoleAccount */
/** @typedef {{ kind: string, team_id: number | null, label: string, binding_id: number | null,
 *    discord_role: string | null, add: RoleAccount[], remove: RoleAccount[], skipped: RoleAccount[],
 *    keep: RoleAccount[] }} SeasonRule */

const SECTIONS = [
  { kind: 'gnl_participant', title: 'Season role', hint: 'One role for everyone on a team this season, captains included.' },
  { kind: 'team', title: 'Team roles', hint: 'One role per team. Captains get their team’s role like players.' },
  { kind: 'fantasy', title: 'Fantasy league', hint: 'One role for everyone who made a fantasy team.' },
];

/** The rules in the page's three sections, in the order the backend lists them.
 *  @param {SeasonRule[]} rules */
export const ruleSections = (rules) =>
  SECTIONS.map((section) => ({ ...section, rules: rules.filter((rule) => rule.kind === section.kind) }));

/** What one rule's row says: the chips beside it, a tone each, or the one line of a rule with no role.
 *  @param {SeasonRule} rule */
export const ruleStatus = (rule) => {
  if (!rule.discord_role) {
    const count = rule.add.length + rule.skipped.length;
    return [{ tone: null, text: `${count} would get it` }];
  }
  const chips = [];
  if (rule.add.length) chips.push({ tone: 'success', text: `+${rule.add.length} get it` });
  if (rule.remove.length) chips.push({ tone: 'error', text: `−${rule.remove.length} ${rule.remove.length === 1 ? 'loses' : 'lose'} it` });
  if (!chips.length) chips.push({ tone: null, text: 'In sync' });
  if (rule.skipped.length) chips.push({ tone: 'warning', text: `${rule.skipped.length} can’t be reached` });
  return chips;
};

/** The changes a sync of the rule makes. @param {SeasonRule} rule */
export const ruleChanges = (rule) => (rule.discord_role ? rule.add.length + rule.remove.length : 0);

/** The whole season's Sync all: the rules with a role, and the totals over them.
 *  @param {SeasonRule[]} rules */
export const seasonTotals = (rules) => {
  const bound = rules.filter((rule) => rule.discord_role);
  const sum = (field) => bound.reduce((total, rule) => total + rule[field].length, 0);
  const gets = sum('add');
  const loses = sum('remove');
  return {
    bound,
    unbound: rules.length - bound.length,
    gets,
    loses,
    skipped: sum('skipped'),
    changes: gets + loses,
    // The rules a Sync all sends, one call each
    pending: bound.filter((rule) => ruleChanges(rule) > 0),
  };
};

/** Why a person loses the role. @param {RoleAccount} account @param {string} seasonName */
export const removeReason = (account, seasonName) =>
  account.user_id === null ? 'In Discord, not in the app' : `Doesn’t earn it in ${seasonName}`;

/** Why a person who earns the role can't get it. @param {RoleAccount} account */
export const skipReason = (account) =>
  account.reason === 'no_discord' ? 'No Discord account linked' : 'Not in the Discord server';

/** The line under the automatic sync switch.
 *  @param {number | null} seasonId @param {number | null} autoSeasonId @param {(id: number | null) => string} seasonName */
export const autoCaption = (seasonId, autoSeasonId, seasonName) => {
  if (autoSeasonId !== null && autoSeasonId === seasonId)
    return `On. Roster, captain and fantasy changes in ${seasonName(seasonId)} update Discord right away.`;
  if (autoSeasonId !== null)
    return `Off for ${seasonName(seasonId)}. It is on for ${seasonName(autoSeasonId)}; turning it on here turns it off there.`;
  return 'Off. Discord changes only when you press Sync.';
};

/** The season the page opens on: the one automatic sync follows, else the current GNL season, else the
 *  first of the list. @param {number | null} autoSeasonId @param {number | null} currentSeasonId @param {{ id: number }[]} seasons */
export const openingSeason = (autoSeasonId, currentSeasonId, seasons) => {
  const known = (id) => id !== null && seasons.some((season) => season.id === id);
  if (known(autoSeasonId)) return autoSeasonId;
  if (known(currentSeasonId)) return currentSeasonId;
  return seasons[0]?.id ?? null;
};

/** The rule that uses each role of the season, so the picker can say a role is taken.
 *  @param {SeasonRule[]} rules */
export const rolesInUse = (rules) =>
  Object.fromEntries(rules.filter((rule) => rule.discord_role).map((rule) => [rule.discord_role, rule.label]));

/** Everyone a rule concerns, one row each and by name: who gets the role, loses it, has it already or
 *  can't be reached, with why. A rule with no role lists who would get it.
 *  @param {SeasonRule} rule @param {string} seasonName */
export const ruleMembers = (rule, seasonName) => {
  const bound = !!rule.discord_role;
  const rows = [
    ...rule.add.map((account) => ({ account, status: 'add', label: bound ? 'Gets it' : 'Would get it', tone: bound ? 'success' : null, why: '' })),
    ...rule.remove.map((account) => ({ account, status: 'remove', label: 'Loses it', tone: 'error', why: removeReason(account, seasonName) })),
    ...rule.keep.map((account) => ({ account, status: 'keep', label: 'Has it', tone: null, why: '' })),
    ...rule.skipped.map((account) => ({ account, status: 'skipped', label: 'Can’t be reached', tone: 'warning', why: skipReason(account) })),
  ];
  return rows.sort((a, b) => a.account.name.localeCompare(b.account.name));
};

/** The filter chips over a rule's people: everyone, then each status that has someone, with its count.
 *  @param {ReturnType<typeof ruleMembers>} rows */
export const memberFilters = (rows) => {
  const counts = new Map();
  for (const row of rows) counts.set(row.status, { label: row.label, count: (counts.get(row.status)?.count ?? 0) + 1 });
  return [{ status: 'all', label: 'Everyone', count: rows.length }, ...['add', 'remove', 'keep', 'skipped'].filter((status) => counts.has(status)).map((status) => ({ status, ...counts.get(status) }))];
};

/** The rows whose name or Discord id holds the search text, in the picked status.
 *  @param {ReturnType<typeof ruleMembers>} rows @param {string} text @param {string} status */
export const filterMembers = (rows, text, status) => {
  const wanted = text.trim().toLowerCase();
  return rows.filter(
    (row) => (status === 'all' || row.status === status) && (!wanted || row.account.name.toLowerCase().includes(wanted) || row.account.discord_id.includes(wanted)),
  );
};

/** The role picker of one rule: the roles the bot can manage, in Discord's order, and the rule's own
 *  role even when it can't, or when the server no longer names it; a role another rule of the season
 *  uses shows and can't be picked. A rule with a role starts with "No role", which takes the rule away.
 *  @param {{ id: string, name: string, color?: string | null, manageable: boolean }[]} guildRoles
 *  @param {SeasonRule} rule @param {Record<string, string>} inUse */
export const roleChoices = (guildRoles, rule, inUse) => [
  ...(rule.discord_role ? [{ value: '', title: 'No role (rule off)', color: null, takenBy: undefined, disabled: false }] : []),
  ...guildRoles
    .filter((role) => role.manageable || role.id === rule.discord_role)
    .map((role) => {
      const takenBy = role.id !== rule.discord_role ? inUse[role.id] : undefined;
      return { value: role.id, title: role.name, color: role.color ?? null, takenBy, disabled: !!takenBy };
    }),
  ...(rule.discord_role && !guildRoles.some((role) => role.id === rule.discord_role)
    ? [{ value: rule.discord_role, title: 'Unknown role', color: null, takenBy: undefined, disabled: false }]
    : []),
];
