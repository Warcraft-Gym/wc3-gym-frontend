import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kept } from './kept.mjs';

test('a key answers the last value set under it', () => {
  const store = kept(3);
  store.set('7', { id: 7 });
  store.set('7', { id: 7, name: 'again' });
  assert.deepEqual(store.get('7'), { id: 7, name: 'again' });
});

test('a key never set answers undefined', () => {
  const store = kept(3);
  store.set(7, 'seven');
  assert.equal(store.get(8), undefined);
});

test('a key past the limit drops the key set longest ago', () => {
  const store = kept(2);
  store.set(1, 'one');
  store.set(2, 'two');
  store.set(3, 'three');
  assert.equal(store.get(1), undefined);
  assert.equal(store.get(2), 'two');
  assert.equal(store.get(3), 'three');
});

test('a key set again counts as the newest', () => {
  const store = kept(2);
  store.set(1, 'one');
  store.set(2, 'two');
  store.set(1, 'one again');
  store.set(3, 'three');
  assert.equal(store.get(2), undefined);
  assert.equal(store.get(1), 'one again');
  assert.equal(store.get(3), 'three');
});

test('a read does not keep a key from being dropped', () => {
  const store = kept(2);
  store.set(1, 'one');
  store.set(2, 'two');
  store.get(1);
  store.set(3, 'three');
  assert.equal(store.get(1), undefined);
});
