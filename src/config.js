export function loadConfig(env) {
  const token = env.API_TOKEN ?? '';
  if (token.length < 16) throw new Error('API_TOKEN must be at least 16 characters');

  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be an integer between 0 and 65535');
  }

  return { token, port, databasePath: env.DATABASE_PATH || 'deploy-pulse.db' };
}
