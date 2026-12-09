import { HttpError } from './errors.js';

const NAME = /^[a-z0-9][a-z0-9._-]{0,62}$/;
const ID = /^[\w.:-]{1,128}$/;
const TIMESTAMP = /^(\d{4}-\d\d-\d\d)T\d\d:\d\d:\d\d(\.\d{1,3})?Z$/;
const CLOCK_SKEW_MS = 5 * 60_000;

function parseTimestamp(value, field) {
  const match = typeof value === 'string' ? TIMESTAMP.exec(value) : null;
  const date = match ? new Date(value) : null;
  // Date silently rolls 30 February over into March, so compare the calendar day.
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== match[1]) {
    throw new HttpError(400, `${field} must be a UTC ISO 8601 timestamp`);
  }
  return date.getTime();
}

export function parseService(value) {
  if (typeof value !== 'string' || !NAME.test(value)) {
    throw new HttpError(400, 'service must be a lowercase name of at most 63 characters');
  }
  return value;
}

export function parseDeployment(body, now) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'body must be a JSON object');
  }
  const { id, service, status } = body;
  if (typeof id !== 'string' || !ID.test(id)) {
    throw new HttpError(400, 'id must be 1-128 letters, digits or . _ : -');
  }
  parseService(service);
  if (status !== 'success' && status !== 'failure') {
    throw new HttpError(400, 'status must be success or failure');
  }

  const committedAt = parseTimestamp(body.committedAt, 'committedAt');
  const finishedAt = parseTimestamp(body.finishedAt, 'finishedAt');
  if (committedAt > finishedAt) throw new HttpError(400, 'committedAt must not be after finishedAt');
  if (finishedAt > now + CLOCK_SKEW_MS) throw new HttpError(400, 'finishedAt is in the future');

  return { id, service, status, committedAt, finishedAt };
}

export function parseDays(value) {
  const days = Number(value ?? 30);
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new HttpError(400, 'days must be an integer between 1 and 365');
  }
  return days;
}
