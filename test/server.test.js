import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createStore } from '../src/store.js';

const entry = new URL('../src/server.js', import.meta.url).pathname;

test('refuses to start without a token', async () => {
  const child = spawn(process.execPath, [decodeURI(entry)], { env: {} });
  child.stdout.resume();
  assert.equal((await once(child, 'exit'))[0], 1);
});

test('shuts down cleanly and leaves a database that can be reopened', { timeout: 10_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deploy-pulse-'));
  const databasePath = join(dir, 'test.db');
  const child = spawn(process.execPath, [decodeURI(entry)], {
    env: { ...process.env, API_TOKEN: 'test-only-token-value', PORT: '0', DATABASE_PATH: databasePath },
  });
  try {
    assert.match(String((await once(child.stdout, 'data'))[0]), /listening/);
    child.stdout.resume();
    child.kill('SIGTERM');
    assert.equal((await once(child, 'exit'))[0], 0);
    const store = createStore(databasePath);
    assert.deepEqual(store.totals(), []);
    store.close();
  } finally {
    child.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
