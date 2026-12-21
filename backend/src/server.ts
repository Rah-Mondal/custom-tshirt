import http from 'http';
import { createApp } from './app';
import { assertDatabaseConnection, pool } from './config/db';
import { env, validateEnv } from './config/env';
import { initRealtime } from './services/realtime';

async function bootstrap(): Promise<void> {
  validateEnv();

  try {
    await assertDatabaseConnection();
    console.info(`[db] connected to ${env.db.database}@${env.db.host}:${env.db.port}`);
  } catch (error) {
    console.error('\n[db] Could not connect to MySQL.');
    console.error('     • Is MySQL/MariaDB (XAMPP, WAMP, Laragon…) running?');
    console.error(
      `     • Does the database "${env.db.database}" exist? Import backend/database/schema.sql via phpMyAdmin.`,
    );
    console.error('     • Check DB_HOST / DB_USER / DB_PASSWORD / DB_NAME in backend/.env');
    console.error(`     Original error: ${(error as Error).message}\n`);
    process.exit(1);
  }

  const app = createApp();
  const server = http.createServer(app);
  initRealtime(server);

  server.listen(env.port, () => {
    console.info(`\n  ${env.store.name} API is live`);
    console.info(`  ➜  API         ${env.apiPublicUrl}/api`);
    console.info(`  ➜  Health      ${env.apiPublicUrl}/health`);
    console.info(`  ➜  Storefront  ${env.userAppUrl}`);
    console.info(`  ➜  Admin       ${env.adminAppUrl}`);
    console.info(`  ➜  Mode        ${env.nodeEnv}\n`);
  });

  const shutdown = (signal: string) => {
    console.info(`\n[server] ${signal} received, shutting down…`);
    server.close(async () => {
      await pool.end().catch(() => undefined);
      process.exit(0);
    });
    // Do not hang forever if a socket refuses to close.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    console.error('[server] Unhandled promise rejection:', reason);
  });
}

bootstrap().catch((error) => {
  console.error('[server] Failed to start:', error);
  process.exit(1);
});
