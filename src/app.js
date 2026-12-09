import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { calculateDora } from './dora.js';
import { HttpError } from './errors.js';
import { createTelemetry } from './telemetry.js';
import { parseDays, parseDeployment, parseService } from './validation.js';

const DAY_MS = 86_400_000;
const MAX_BODY_BYTES = 16 * 1024;
const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
};

const digest = (value) => createHash('sha256').update(value).digest();
const json = (status, value) => ({ status, type: 'application/json', body: JSON.stringify(value) });

function asset(name, type) {
  const body = readFileSync(new URL(`../public/${name}`, import.meta.url));
  return () => ({ status: 200, type, body });
}

const present = (deployment) => ({
  ...deployment,
  committedAt: new Date(deployment.committedAt).toISOString(),
  finishedAt: new Date(deployment.finishedAt).toISOString(),
});

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    // Keep draining so the client receives the 413, but stop buffering.
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_BODY_BYTES) throw new HttpError(413, 'body exceeds 16 KiB');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'body must be valid JSON');
  }
}

export function createApp({ store, token, log = () => {}, now = Date.now }) {
  const telemetry = createTelemetry();
  const expectedAuth = digest(`Bearer ${token}`);

  function queryWindow(query) {
    const days = parseDays(query.get('days') ?? undefined);
    const service = query.has('service') ? parseService(query.get('service')) : null;
    const at = now();
    // The upper bound matches the clock skew that validation tolerates.
    return { days, rows: store.list(at - days * DAY_MS, at + 5 * 60_000, service) };
  }

  async function recordDeployment({ req }) {
    // Hashing first gives timingSafeEqual two buffers of equal length.
    if (!timingSafeEqual(digest(req.headers.authorization ?? ''), expectedAuth)) {
      throw new HttpError(401, 'missing or invalid bearer token');
    }
    const deployment = parseDeployment(await readJson(req), now());
    if (store.add(deployment)) return json(201, present(deployment));

    const existing = store.get(deployment.id);
    if (Object.keys(deployment).every((key) => deployment[key] === existing[key])) {
      return json(200, present(existing));
    }
    throw new HttpError(409, 'id already exists with different data');
  }

  const routes = new Map([
    ['GET /', asset('index.html', 'text/html; charset=utf-8')],
    ['GET /dashboard.js', asset('dashboard.js', 'text/javascript; charset=utf-8')],
    ['GET /style.css', asset('style.css', 'text/css; charset=utf-8')],
    ['GET /healthz', () => json(200, { status: 'ok' })],
    ['GET /readyz', () => {
      try {
        store.ping();
      } catch {
        throw new HttpError(503, 'database unavailable');
      }
      return json(200, { status: 'ready' });
    }],
    ['GET /metrics', () => ({
      status: 200,
      type: 'text/plain; version=0.0.4',
      body: telemetry.render(store.totals()),
    })],
    ['GET /api/v1/deployments', ({ query }) =>
      json(200, queryWindow(query).rows.slice(-100).reverse().map(present))],
    ['POST /api/v1/deployments', recordDeployment],
    ['GET /api/v1/dora', ({ query }) => {
      const { rows, days } = queryWindow(query);
      return json(200, calculateDora(rows, days));
    }],
  ]);

  return createServer(async (req, res) => {
    const started = performance.now();
    const [path, search = ''] = req.url.split('?', 2);
    // HEAD is answered like GET, without the body, so load balancers and curl -I work.
    const key = `${req.method === 'HEAD' ? 'GET' : req.method} ${path}`;
    const handler = routes.get(key);

    let result;
    try {
      if (!handler) throw new HttpError(404, 'not found');
      result = await handler({ req, query: new URLSearchParams(search) });
    } catch (error) {
      const expected = error instanceof HttpError;
      if (!expected) log({ level: 'error', message: 'request failed', error: error.stack });
      result = json(expected ? error.status : 500, { error: expected ? error.message : 'internal error' });
    }

    res.writeHead(result.status, { ...SECURITY_HEADERS, 'content-type': result.type });
    res.end(req.method === 'HEAD' ? undefined : result.body);

    // Unknown paths share one label so scanners cannot inflate metric cardinality.
    const [method, route] = handler ? [req.method, path] : ['other', 'unmatched'];
    const seconds = (performance.now() - started) / 1000;
    telemetry.observe(method, route, result.status, seconds);
    log({ level: 'info', message: 'request', method, route, status: result.status, seconds });
  });
}
