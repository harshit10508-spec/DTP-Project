import env from './config/env.js';
import app from './app.js';
import simulatorManager from './services/simulatorService.js';
import { seedIfEmpty } from './seed/seedData.js';

let server = null;

async function startServer() {
  try {
    if (env.nodeEnv !== 'test') {
      await seedIfEmpty();
    }

    server = app.listen(env.port, '0.0.0.0', () => {
      console.log(`[Server] SmartFarm API listening on port ${env.port}`);
      simulatorManager.start();
    });
  } catch (err) {
    console.error('[Server] Startup failed:', err.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`\n[Server] Received ${signal}. Shutting down cleanly...`);
  simulatorManager.stop();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();

