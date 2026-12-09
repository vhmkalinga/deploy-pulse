import { DatabaseSync } from 'node:sqlite';

// Append new migrations. Never edit one that has been released.
const MIGRATIONS = [
  `CREATE TABLE deployments (
     id           TEXT PRIMARY KEY,
     service      TEXT NOT NULL,
     status       TEXT NOT NULL CHECK (status IN ('success', 'failure')),
     committed_at INTEGER NOT NULL,
     finished_at  INTEGER NOT NULL CHECK (finished_at >= committed_at)
   ) STRICT;
   CREATE INDEX deployments_by_time ON deployments (finished_at);
   CREATE INDEX deployments_by_service ON deployments (service, finished_at);`,
];

const COLUMNS = 'id, service, status, committed_at AS committedAt, finished_at AS finishedAt';

export function createStore(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');

  const { user_version: version } = db.prepare('PRAGMA user_version').get();
  for (let next = version; next < MIGRATIONS.length; next++) {
    db.exec(`BEGIN; ${MIGRATIONS[next]} PRAGMA user_version = ${next + 1}; COMMIT;`);
  }

  const insert = db.prepare('INSERT INTO deployments VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING');
  const byId = db.prepare(`SELECT ${COLUMNS} FROM deployments WHERE id = ?`);
  const inWindow = db.prepare(
    `SELECT ${COLUMNS} FROM deployments
     WHERE finished_at BETWEEN ? AND ? AND (? IS NULL OR service = ?)
     ORDER BY finished_at, id`,
  );
  const totals = db.prepare('SELECT status, COUNT(*) AS count FROM deployments GROUP BY status');
  const ping = db.prepare('SELECT 1 FROM deployments LIMIT 1');

  return {
    add: (d) => insert.run(d.id, d.service, d.status, d.committedAt, d.finishedAt).changes === 1,
    get: (id) => byId.get(id),
    list: (from, to, service = null) => inWindow.all(from, to, service, service),
    totals: () => totals.all(),
    ping: () => ping.get(),
    close: () => db.close(),
  };
}
