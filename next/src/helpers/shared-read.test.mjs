import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sharedRead, sharedReadBy } from './shared-read.mjs';

// A read the test answers by hand, counting how often it starts and with which key
const handRead = () => {
  const calls = [];
  const read = (key) => new Promise((resolve, reject) => calls.push({ key, resolve, reject }));
  return { calls, read };
};

test('two calls while the read is out start it once and both get its answer', async () => {
  const { calls, read } = handRead();
  const shared = sharedRead(read);
  const first = shared();
  const second = shared();
  assert.equal(calls.length, 1);
  calls[0].resolve(['S1', 'S2']);
  assert.deepEqual(await first, ['S1', 'S2']);
  assert.deepEqual(await second, ['S1', 'S2']);
});

test('a call after the read settled reads again', async () => {
  const { calls, read } = handRead();
  const shared = sharedRead(read);
  const first = shared();
  calls[0].resolve('one');
  assert.equal(await first, 'one');
  const second = shared();
  assert.equal(calls.length, 2);
  calls[1].resolve('two');
  assert.equal(await second, 'two');
});

test('a failed read reaches every waiting caller, and the next call reads again', async () => {
  const { calls, read } = handRead();
  const shared = sharedRead(read);
  const first = shared();
  const second = shared();
  calls[0].reject(new Error('down'));
  await assert.rejects(first, /down/);
  await assert.rejects(second, /down/);
  const third = shared();
  assert.equal(calls.length, 2);
  calls[1].resolve('back');
  assert.equal(await third, 'back');
});

test('two calls with the same key while the read is out start it once and both get its answer', async () => {
  const { calls, read } = handRead();
  const shared = sharedReadBy(read);
  const first = shared(7);
  const second = shared(7);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].key, 7);
  calls[0].resolve({ events: [] });
  assert.deepEqual(await first, { events: [] });
  assert.deepEqual(await second, { events: [] });
});

test('a call with another key reads on its own', async () => {
  const { calls, read } = handRead();
  const shared = sharedReadBy(read);
  const seven = shared(7);
  const eight = shared(8);
  assert.deepEqual(calls.map((call) => call.key), [7, 8]);
  calls[1].resolve('eight');
  calls[0].resolve('seven');
  assert.equal(await seven, 'seven');
  assert.equal(await eight, 'eight');
});

test('a call with a key whose read settled reads again', async () => {
  const { calls, read } = handRead();
  const shared = sharedReadBy(read);
  const first = shared(7);
  calls[0].resolve('one');
  assert.equal(await first, 'one');
  const second = shared(7);
  assert.equal(calls.length, 2);
  calls[1].resolve('two');
  assert.equal(await second, 'two');
});

test('a failed keyed read reaches every caller of that key, and the next call reads again', async () => {
  const { calls, read } = handRead();
  const shared = sharedReadBy(read);
  const first = shared(7);
  const second = shared(7);
  calls[0].reject(new Error('down'));
  await assert.rejects(first, /down/);
  await assert.rejects(second, /down/);
  const third = shared(7);
  assert.equal(calls.length, 2);
  calls[1].resolve('back');
  assert.equal(await third, 'back');
});
