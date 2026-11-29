import test from 'node:test';
import assert from 'node:assert/strict';
import { addTagError, bnetBack, bnetNote, needsBnet, tagName, verifiedMain, verifiedTag, canConfirmMerge, isListFilter, listFilterQuery, otherTags, playedAsTag, tagsActiveFirst } from './tags.mjs';

// A season row shows "as TAG" only when it was played under a tag the person no longer shows
test('played as shows only when the tag differs from the current one', () => {
  assert.equal(playedAsTag('MangoIsNice#1230', 'BeLit#11855'), 'MangoIsNice#1230');
  assert.equal(playedAsTag('BeLit#11855', 'BeLit#11855'), null);
  assert.equal(playedAsTag('belit#11855', 'BeLit#11855'), null);
  assert.equal(playedAsTag(null, 'BeLit#11855'), null);
  assert.equal(playedAsTag('', 'BeLit#11855'), null);
});

test('the active tag leads, then the newest sighting', () => {
  const tags = [
    { id: 1, tag: 'Old#1', active: false, last_seen: '2020-01-01' },
    { id: 2, tag: 'New#2', active: false, last_seen: '2026-08-01' },
    { id: 3, tag: 'Main#3', active: true, last_seen: '2024-01-01' },
  ];
  assert.deepEqual(tagsActiveFirst(tags).map((row) => row.id), [3, 2, 1]);
  assert.deepEqual(otherTags({ battleTag: 'Main#3', tags }).map((row) => row.tag), ['New#2', 'Old#1']);
  assert.deepEqual(otherTags({ battleTag: 'Main#3' }), []);
});

// A refusal that names the tag goes under the field, as the signup form does
test('a 409 and a 404 on "Add a tag" show under the field', () => {
  const refused = Object.assign(new Error('BeLit#11855 belongs to another player. Ask an admin to move it.'), { status: 409 });
  assert.deepEqual(addTagError(refused), { field: 'BeLit#11855 belongs to another player. Ask an admin to move it.', page: null });
  const missing = Object.assign(new Error('W3Champions does not know MangoIsNce#1230'), { status: 404 });
  assert.equal(addTagError(missing).field, 'Not found on W3Champions.');
  const broken = Object.assign(new Error('HTTP 500'), { status: 500 });
  assert.deepEqual(addTagError(broken), { field: null, page: 'HTTP 500' });
});

test('the merge confirm stays off while anything stops it', () => {
  assert.equal(canConfirmMerge(null), false);
  assert.equal(canConfirmMerge({ stops: ['Both hold a Season 12 signup'], removes: [], moves: [] }), false);
  assert.equal(canConfirmMerge({ stops: [], removes: ['3 duplicate ladder matches'], moves: [] }), true);
});

test('the server-side show-only entries send their list filter', () => {
  assert.equal(listFilterQuery('no_discord'), 'no_discord=true');
  assert.equal(listFilterQuery('claimed'), 'tag_source=claim');
  assert.equal(listFilterQuery('low_games'), null);
  assert.equal(isListFilter('claimed'), true);
  assert.equal(isListFilter('no_stats'), false);
});

test('a Battle.net error return names its reason, an unknown reason reads the general failure', () => {
  assert.equal(bnetNote('error', 'denied'), 'You cancelled on Battle.net.');
  assert.equal(bnetNote('error', 'taken'), 'That Battle.net account or tag belongs to another player. Ask an admin.');
  assert.equal(bnetNote('error', 'state'), 'Linking failed. Try again.');
  assert.equal(bnetNote('error', null), 'Linking failed. Try again.');
  assert.equal(bnetNote('eyJhbGciOi.token', null), null);
  assert.equal(bnetNote(null, null), null);
});

test('the verified tag is the one verified now and not before', () => {
  const before = [{ tag: 'Old#1', verified: true }, { tag: 'New#2', verified: false }];
  const after = [{ tag: 'Old#1', verified: true }, { tag: 'New#2', verified: true }];
  assert.equal(verifiedTag(after, before), 'New#2');
  assert.equal(verifiedTag(before, before), null);
  assert.equal(verifiedTag(null, null), null);
});

test('only a verified main tag counts for an entry of the player', () => {
  const tags = [
    { tag: 'Main#1', active: true, verified: false },
    { tag: 'Alt#2', active: false, verified: true },
  ];
  assert.equal(verifiedMain({ tags }), null);
  assert.equal(needsBnet({ user: { tags } }), true);
  assert.equal(verifiedMain({ tags: [{ tag: 'Main#1', active: true, verified: true }] }), 'Main#1');
  assert.equal(needsBnet({ user: { tags: [{ tag: 'Main#1', active: true, verified: true }] } }), false);
  // a login with no profile makes one through Battle.net, so it is not asked here
  assert.equal(needsBnet({ user: null }), false);
  assert.equal(needsBnet(null), false);
});

test('Blizzard comes back to the page, without the answer of an earlier return', () => {
  assert.equal(bnetBack('/signup', '?season=gnl-s19&bnet=tok&bnet_tag=A%231&reason=denied'), '/signup?season=gnl-s19');
  assert.equal(bnetBack('/events/12', '?bnet=error&reason=denied'), '/events/12');
  assert.equal(bnetBack('/profile'), '/profile');
});

test('a new profile is named after the tag without its number', () => {
  assert.equal(tagName('Shibby#1234'), 'Shibby');
  assert.equal(tagName(null), '');
});
