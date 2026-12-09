import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createStore } from './store.js';

const log = (entry) => console.log(JSON.stringify({ time: new Date().toISOString(), ...entry }));

try {
  const { token, port, databasePath } = loadConfig(process.env);
  const store = createStore(databasePath);
  const server = createApp({ store, token, log });

  server.listen(port, () => log({ level: 'info', message: 'listening', port: server.address().port }));

  let stopping = false;
  const shutdown = (signal) => {
    if (stopping) return;
    stopping = true;
    log({ level: 'info', message: 'shutting down', signal });
    setTimeout(() => process.exit(1), 10_000).unref();
    server.close(() => {
      store.close();
      log({ level: 'info', message: 'stopped' });
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
} catch (error) {
  log({ level: 'fatal', message: error.message });
  process.exitCode = 1;
}
