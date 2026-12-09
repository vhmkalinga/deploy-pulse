import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../src/config.js';
import { parseDays, parseDeployment } from '../src/validation.js';

const now = Date.parse('2026-03-10T12:00:00Z');
const valid = {
  id: 'run-1', service: 'checkout', status: 'success',
  committedAt: '2026-03-10T09:00:00Z', finishedAt: '2026-03-10T10:00:00Z',
};

test('accepts a valid deployment', () => {
  assert.equal(parseDeployment(valid, now).finishedAt, Date.parse(valid.finishedAt));
});

for (const [name, body] of Object.entries({
  'null body': null,
  'array body': [],
  'missing id': { ...valid, id: undefined },
  'unsafe id': { ...valid, id: '<script>' },
  'uppercase service': { ...valid, service: 'Checkout' },
  'unknown status': { ...valid, status: 'ok' },
  'impossible date': { ...valid, committedAt: '2026-02-30T09:00:00Z' },
  'impossible month': { ...valid, committedAt: '2026-13-01T09:00:00Z' },
  'non-UTC time': { ...valid, committedAt: '2026-03-10T09:00:00+05:30' },
  'commit after deploy': { ...valid, committedAt: '2026-03-10T11:00:00Z' },
  'future deploy': { ...valid, finishedAt: '2026-03-10T12:06:00Z' },
})) {
  test(`rejects ${name}`, () => assert.throws(() => parseDeployment(body, now), { status: 400 }));
}

test('bounds the query window', () => {
  assert.equal(parseDays(undefined), 30);
  for (const value of ['0', '366', '1.5', 'week', '']) assert.throws(() => parseDays(value));
});

test('configuration fails fast', () => {
  const API_TOKEN = 'x'.repeat(16);
  assert.equal(loadConfig({ API_TOKEN }).port, 3000);
  assert.throws(() => loadConfig({}), /API_TOKEN/);
  assert.throws(() => loadConfig({ API_TOKEN, PORT: 'http' }), /PORT/);
});
