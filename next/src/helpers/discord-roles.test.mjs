import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  autoCaption,
  filterMembers,
  memberFilters,
  openingSeason,
  removeReason,
  roleChoices,
  rolesInUse,
  ruleChanges,
  ruleMembers,
  ruleSections,
  ruleStatus,
  seasonTotals,
  skipReason,
} from './discord-roles.mjs';

const person = (name, extra = {}) => ({ user_id: 1, discord_id: '1', name, ...extra });
const rule = (fields) => ({ kind: 'team', team_id: 1, label: 'Alpha', binding_id: 1, discord_role: 'r', add: [], remove: [], skipped: [], keep: [], ...fields });

test('a rule with a role shows what a sync changes, or that it is in sync, and who it cannot reach', () => {
  assert.deepEqual(ruleStatus(rule({ add: [person('A'), person('B')], remove: [person('C')] })), [
    { tone: 'success', text: '+2 get it' },
    { tone: 'error', text: '−1 loses it' },
  ]);
  assert.deepEqual(ruleStatus(rule({ keep: [person('K')], skipped: [person('D')] })), [
    { tone: null, text: 'In sync' },
    { tone: 'warning', text: '1 can’t be reached' },
  ]);
  assert.deepEqual(ruleStatus(rule({ remove: [person('C'), person('E')] })), [{ tone: 'error', text: '−2 lose it' }]);
});

test('a rule with no role says how many would get it, reachable or not', () => {
  assert.deepEqual(ruleStatus(rule({ discord_role: null, binding_id: null, add: [person('A')], skipped: [person('B')] })), [
    { tone: null, text: '2 would get it' },
  ]);
  assert.equal(ruleChanges(rule({ discord_role: null, add: [person('A')] })), 0);
});

test('the season totals count only the rules with a role, and Sync all sends only those with a change', () => {
  const rules = [
    rule({ binding_id: 1, add: [person('A')], skipped: [person('S')] }),
    rule({ binding_id: 2, keep: [person('K')] }),
    rule({ binding_id: 3, remove: [person('B'), person('C')] }),
    rule({ binding_id: null, discord_role: null, add: [person('X'), person('Y')] }),
  ];
  const totals = seasonTotals(rules);
  assert.equal(totals.gets, 1);
  assert.equal(totals.loses, 2);
  assert.equal(totals.skipped, 1);
  assert.equal(totals.changes, 3);
  assert.equal(totals.unbound, 1);
  assert.deepEqual(totals.bound.map((one) => one.binding_id), [1, 2, 3]);
  assert.deepEqual(totals.pending.map((one) => one.binding_id), [1, 3]);
});

test('the rules fall into the season, team and fantasy sections', () => {
  const sections = ruleSections([
    rule({ kind: 'gnl_participant', label: 'Season role' }),
    rule({ label: 'Alpha' }),
    rule({ label: 'Beta' }),
    rule({ kind: 'fantasy', label: 'Fantasy league' }),
  ]);
  assert.deepEqual(
    sections.map((section) => [section.title, section.rules.map((one) => one.label)]),
    [
      ['Season role', ['Season role']],
      ['Team roles', ['Alpha', 'Beta']],
      ['Fantasy league', ['Fantasy league']],
    ],
  );
});

test('the lists say why someone loses the role or cannot get it', () => {
  assert.equal(removeReason(person('A'), 'Season 6'), 'Doesn’t earn it in Season 6');
  assert.equal(removeReason(person('A', { user_id: null }), 'Season 6'), 'In Discord, not in the app');
  assert.equal(skipReason(person('A', { reason: 'no_discord' })), 'No Discord account linked');
  assert.equal(skipReason(person('A', { reason: 'not_in_server' })), 'Not in the Discord server');
});

test('the switch caption names the season automatic sync follows', () => {
  const name = (id) => `Season ${id}`;
  assert.equal(autoCaption(6, 6, name), 'On. Roster, captain and fantasy changes in Season 6 update Discord right away.');
  assert.equal(autoCaption(5, 6, name), 'Off for Season 5. It is on for Season 6; turning it on here turns it off there.');
  assert.equal(autoCaption(5, null, name), 'Off. Discord changes only when you press Sync.');
});

test('the page opens on the automatic season, else the current one, else the first listed', () => {
  const seasons = [{ id: 7 }, { id: 6 }, { id: 5 }];
  assert.equal(openingSeason(6, 7, seasons), 6);
  assert.equal(openingSeason(null, 5, seasons), 5);
  assert.equal(openingSeason(99, null, seasons), 7);
  assert.equal(openingSeason(null, null, []), null);
});

test('a role another rule of the season uses is named, so the picker can mark it', () => {
  assert.deepEqual(rolesInUse([rule({ discord_role: 'a', label: 'Alpha' }), rule({ discord_role: null, label: 'Beta' })]), { a: 'Alpha' });
});

test('a rule lists everyone it concerns once, by name, with their status and why', () => {
  const rows = ruleMembers(
    rule({
      add: [person('Mossy')],
      remove: [person('Velvet'), person('lurker', { user_id: null, discord_id: '77' })],
      keep: [person('Ash')],
      skipped: [person('Shade', { reason: 'no_discord' })],
    }),
    'Season 6',
  );
  assert.deepEqual(
    rows.map((row) => [row.account.name, row.label, row.why]),
    [
      ['Ash', 'Has it', ''],
      ['lurker', 'Loses it', 'In Discord, not in the app'],
      ['Mossy', 'Gets it', ''],
      ['Shade', 'Can’t be reached', 'No Discord account linked'],
      ['Velvet', 'Loses it', 'Doesn’t earn it in Season 6'],
    ],
  );
  // a rule with no role lists who would get it, in no colour
  assert.deepEqual(
    ruleMembers(rule({ discord_role: null, add: [person('A')] }), 'Season 6').map((row) => [row.label, row.tone]),
    [['Would get it', null]],
  );
});

test('the filter chips count each status that has someone, and the search reads the name or the Discord id', () => {
  const rows = ruleMembers(rule({ add: [person('Mossy', { discord_id: '501' })], keep: [person('Ash'), person('Ashen')] }), 'Season 6');
  assert.deepEqual(memberFilters(rows), [
    { status: 'all', label: 'Everyone', count: 3 },
    { status: 'add', label: 'Gets it', count: 1 },
    { status: 'keep', label: 'Has it', count: 2 },
  ]);
  assert.deepEqual(filterMembers(rows, ' ASH', 'all').map((row) => row.account.name), ['Ash', 'Ashen']);
  assert.deepEqual(filterMembers(rows, '501', 'all').map((row) => row.account.name), ['Mossy']);
  assert.deepEqual(filterMembers(rows, '', 'add').map((row) => row.account.name), ['Mossy']);
  assert.deepEqual(filterMembers(rows, 'ash', 'add'), []);
});

test('the role picker lists the roles the bot can manage, its own role always, and marks a role in use', () => {
  const roles = [
    { id: 'top', name: 'Above', manageable: false },
    { id: 'a', name: 'Team A', color: '#123456', manageable: true },
    { id: 'b', name: 'Team B', manageable: true },
  ];
  assert.deepEqual(roleChoices(roles, rule({ discord_role: null }), { b: 'Beta' }), [
    { value: 'a', title: 'Team A', color: '#123456', takenBy: undefined, disabled: false },
    { value: 'b', title: 'Team B', color: null, takenBy: 'Beta', disabled: true },
  ]);
  const own = roleChoices(roles, rule({ discord_role: 'top' }), { top: 'Alpha' });
  assert.deepEqual(own.map((choice) => [choice.value, choice.disabled]), [
    ['', false],
    ['top', false],
    ['a', false],
    ['b', false],
  ]);
  // a role the server no longer names stays the rule's, so the row never reads as having none
  assert.deepEqual(roleChoices(roles, rule({ discord_role: 'gone' }), {}).at(-1), { value: 'gone', title: 'Unknown role', color: null, takenBy: undefined, disabled: false });
});
