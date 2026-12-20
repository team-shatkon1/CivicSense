import http from 'node:http';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { createApp } from './app.js';
import { initSocket } from './sockets/index.js';
import { seedDatabase } from './seeds/seedData.js';
import { startKeepAlive, stopKeepAlive } from './utils/keepAlive.js';

async function bootstrap() {
  await connectDatabase();

  // Auto-seed realistic Pune demonstration dataset on empty DB in demo mode
  if (env.demoMode) {
    await seedDatabase({ reset: false });
  }

  const app = createApp();
  const server = http.createServer(app);
  initSocket(server);

  server.listen(env.port, () => {
    console.log(
      `[server] CivicSense API listening on http://localhost:${env.port} (demoMode=${env.demoMode}, env=${env.nodeEnv})`
    );
    startKeepAlive();
  });

  const shutdown = async () => {
    stopKeepAlive();
    server.close();
    await disconnectDatabase().catch(() => {});
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
