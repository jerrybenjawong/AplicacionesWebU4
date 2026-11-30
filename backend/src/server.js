import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { client, getCollection, pingDatabase } from './mongo.js';
import { createApp } from './app.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

if (process.env.NODE_ENV === 'production') {
  const missing = ['MONGODB_URI', 'MONGODB_DB', 'CORS_ORIGIN', 'ADMIN_API_KEY']
    .filter((key) => !process.env[key]);
  if (missing.length) {
    console.error(JSON.stringify({ level: 'error', event: 'missing_production_configuration', variables: missing }));
    process.exit(1);
  }
}

await client.connect();
const collection = getCollection();
const app = createApp({ collection, ping: pingDatabase });
const port = Number.parseInt(process.env.PORT || '3000', 10);
const server = app.listen(port, '0.0.0.0', () => {
  console.info(JSON.stringify({ level: 'info', event: 'server_started', port, host: '0.0.0.0', timestamp: new Date().toISOString() }));
});

function shutdown(signal) {
  console.info(JSON.stringify({ level: 'info', event: 'server_shutdown', signal, timestamp: new Date().toISOString() }));
  server.close(() => client.close().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
