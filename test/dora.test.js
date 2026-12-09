import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateDora } from '../src/dora.js';

const HOUR = 3_600_000;
const deploy = (service, status, finished, lead = 1) => ({
  service, status, committedAt: (finished - lead) * HOUR, finishedAt: finished * HOUR,
});

test('an empty window has unknown rates rather than zeroes', () => {
  assert.deepEqual(calculateDora([], 30), {
    days: 30, total: 0, deploymentsPerDay: 0, leadTimeHours: null,
    changeFailureRate: null, recoveryTimeHours: null, openIncidents: 0,
  });
});

test('frequency and lead time only count successful deployments', () => {
  const result = calculateDora([deploy('a', 'success', 10, 2), deploy('a', 'failure', 20, 9)], 2);
  assert.equal(result.deploymentsPerDay, 0.5);
  assert.equal(result.leadTimeHours, 2);
  assert.equal(result.changeFailureRate, 0.5);
});

test('lead time is the median for odd and even counts', () => {
  const rows = [5, 1, 30, 3].map((lead, i) => deploy('a', 'success', 40 + i, lead));
  assert.equal(calculateDora(rows.slice(0, 3), 1).leadTimeHours, 5);
  assert.equal(calculateDora(rows, 1).leadTimeHours, 4);
});

test('repeated failures are one incident, timed from the first', () => {
  const rows = [deploy('a', 'failure', 10), deploy('a', 'failure', 12), deploy('a', 'success', 15)];
  assert.equal(calculateDora(rows, 1).recoveryTimeHours, 5);
});

test('one service cannot resolve the incident of another', () => {
  const result = calculateDora([deploy('a', 'failure', 10), deploy('b', 'success', 11)], 1);
  assert.equal(result.recoveryTimeHours, null);
  assert.equal(result.openIncidents, 1);
});
