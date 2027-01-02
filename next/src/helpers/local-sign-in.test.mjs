import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLocalHost } from './local-sign-in.mjs';

test('a host on the machine itself is local', () => {
  for (const host of ['localhost', '127.0.0.1', '::1', '[::1]', 'app.localhost']) assert.equal(isLocalHost(host), true, host);
});

test('a deployed host, a LAN address and a look-alike are not local', () => {
  for (const host of ['app.warcraft-gym.com', 'wc3-gym-frontend-staging.vercel.app', '192.168.1.20', 'localhost.example.com', 'notlocalhost']) assert.equal(isLocalHost(host), false, host);
});
