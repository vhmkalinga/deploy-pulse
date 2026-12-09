import assert from 'node:assert/strict';
import { once } from 'node:events';
import { afterEach, beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { createStore } from '../src/store.js';

const token = 'test-only-token-value';
const now = Date.parse('2026-03-10T12:00:00Z');
const event = {
  id: 'run-1', service: 'checkout', status: 'success',
  committedAt: '2026-03-10T08:00:00.000Z', finishedAt: '2026-03-10T10:00:00.000Z',
};
let server, store, base, logs;

beforeEach(async () => {
  logs = [];
  store = createStore(':memory:');
  server = createApp({ store, token, now: () => now, log: (entry) => logs.push(entry) }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  try { store.close(); } catch { /* already closed by the test */ }
});

const get = (path) => fetch(base + path);
const post = (body, authorization = `Bearer ${token}`) =>
  fetch(`${base}/api/v1/deployments`, {
    method: 'POST',
    headers: { authorization },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

test('records and lists a deployment', async () => {
  const response = await post(event);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), event);
  assert.deepEqual(await (await get('/api/v1/deployments')).json(), [event]);
});

test('retries are idempotent and conflicting reuse is rejected', async () => {
  assert.equal((await post(event)).status, 201);
  assert.equal((await post(event)).status, 200);
  assert.equal((await post({ ...event, status: 'failure' })).status, 409);
});

test('writes require the exact bearer token', async () => {
  for (const auth of ['', 'Bearer wrong', token]) assert.equal((await post(event, auth)).status, 401);
  assert.equal(store.get(event.id), undefined);
});

test('rejects malformed, invalid and oversized bodies', async () => {
  assert.equal((await post('{')).status, 400);
  assert.equal((await post({})).status, 400);
  assert.equal((await post('x'.repeat(20_000))).status, 413);
});

test('filters by service and time window', async () => {
  await post(event);
  await post({ ...event, id: 'run-2', service: 'search' });
  await post({ ...event, id: 'old', committedAt: '2026-01-01T00:00:00Z', finishedAt: '2026-01-01T01:00:00Z' });
  const read = async (query) => (await get(`/api/v1/dora?${query}`)).json();
  assert.equal((await read('days=30')).total, 2);
  assert.equal((await read('days=90')).total, 3);
  assert.equal((await read('service=search')).total, 1);
});

test('treats SQL in a filter as invalid input', async () => {
  assert.equal((await get("/api/v1/dora?service=x'%20OR%201=1--")).status, 400);
});

test('serves the dashboard with security headers', async () => {
  for (const path of ['/', '/dashboard.js', '/style.css']) {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
  }
});

test('allows the inline favicon and nothing else from data: URLs', async () => {
  const policy = (await get('/')).headers.get('content-security-policy');
  assert.match(policy, /img-src 'self' data:;/);
  assert.doesNotMatch(policy, /script-src|default-src[^;]*data:/);
});

test('answers HEAD like GET without a body', async () => {
  const response = await fetch(`${base}/healthz`, { method: 'HEAD' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/json');
  assert.equal(await response.text(), '');
  assert.equal((await fetch(`${base}/nope`, { method: 'HEAD' })).status, 404);
});

test('readiness follows the database and liveness does not', async () => {
  assert.equal((await get('/readyz')).status, 200);
  store.close();
  assert.equal((await get('/readyz')).status, 503);
  assert.equal((await get('/healthz')).status, 200);
});

test('unexpected errors are logged but not leaked', async () => {
  store.close();
  const response = await get('/api/v1/dora');
  assert.deepEqual([response.status, await response.json()], [500, { error: 'internal error' }]);
  assert.ok(logs.some((entry) => entry.level === 'error'));
});

test('metrics do not create a label for each unknown path', async () => {
  await post(event);
  assert.equal((await get('/random-scanner-path')).status, 404);
  const body = await (await get('/metrics')).text();
  assert.match(body, /deploy_pulse_deployments\{status="success"\} 1/);
  assert.match(body, /route="unmatched"/);
  assert.doesNotMatch(body, /random-scanner-path/);
});
