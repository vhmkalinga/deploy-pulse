// End-to-end check against a running instance.
//   node scripts/smoke.js write <id>   records a deployment
//   node scripts/smoke.js verify <id>  confirms it is still stored
import assert from 'node:assert/strict';

const base = process.env.BASE_URL ?? 'http://localhost:3000';
const [mode = 'write', id = `smoke-${Date.now()}`] = process.argv.slice(2);
assert.ok(['write', 'verify'].includes(mode), 'mode must be write or verify');

for (let attempt = 1; ; attempt++) {
  const ready = await fetch(`${base}/readyz`).then((r) => r.ok, () => false);
  if (ready) break;
  assert.ok(attempt < 30, `${base} did not become ready`);
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

if (mode === 'write') {
  const response = await fetch(`${base}/api/v1/deployments`, {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.API_TOKEN}` },
    body: JSON.stringify({
      id,
      service: 'smoke-test',
      status: 'success',
      committedAt: new Date(Date.now() - 3_600_000).toISOString(),
      finishedAt: new Date().toISOString(),
    }),
  });
  assert.equal(response.status, 201, await response.text());
}

const stored = await (await fetch(`${base}/api/v1/deployments?service=smoke-test`)).json();
assert.ok(stored.some((deployment) => deployment.id === id), `${id} was not found`);
console.log(`smoke ${mode} passed: ${id}`);
