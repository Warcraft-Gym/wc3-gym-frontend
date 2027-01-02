import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sharedRead } from './shared-read.mjs';

// A read the test answers by hand, counting how often it starts
const handRead = () => {
  const calls = [];
  const read = () => new Promise((resolve, reject) => calls.push({ resolve, reject }));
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
