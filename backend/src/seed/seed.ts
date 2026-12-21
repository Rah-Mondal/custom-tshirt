/**
 * Idempotent seeder.
 *
 *   npm run seed
 *
 * Writes the sample design artwork into /uploads/designs and makes sure the
 * admin account from .env exists with the password you configured.
 * Run it after importing database/schema.sql through phpMyAdmin.
 */
import { execute, pool, queryOne } from '../config/db';
import { env } from '../config/env';
import { ensureStorageDirs } from '../middleware/upload';
import { hashPassword } from '../utils/helpers';
import { writeSampleDesignAssets } from './sampleAssets';

async function seedAdmin(): Promise<void> {
  const passwordHash = await hashPassword(env.seed.adminPassword);
  const existing = await queryOne<{ id: number }>('SELECT id FROM users WHERE email = ?', [
    env.seed.adminEmail,
  ]);

  if (existing) {
    await execute(
      "UPDATE users SET name = ?, password_hash = ?, role = 'admin', is_active = 1 WHERE id = ?",
      [env.seed.adminName, passwordHash, existing.id],
    );
    console.info(`  • admin updated      ${env.seed.adminEmail}`);
  } else {
    await execute(
      `INSERT INTO users (name, email, password_hash, role, is_active, email_verified)
       VALUES (?,?,?, 'admin', 1, 1)`,
      [env.seed.adminName, env.seed.adminEmail, passwordHash],
    );
    console.info(`  • admin created      ${env.seed.adminEmail}`);
  }
}

async function main(): Promise<void> {
  console.info('\nSeeding…');

  ensureStorageDirs();

  const assets = writeSampleDesignAssets();
  console.info(
    `  • design artwork     ${assets.written.length} written, ${assets.skipped.length} already present`,
  );

  await seedAdmin();

  const counts = await queryOne<{
    products: number;
    designs: number;
    templates: number;
    variants: number;
  }>(
    `SELECT (SELECT COUNT(*) FROM products) AS products,
            (SELECT COUNT(*) FROM designs) AS designs,
            (SELECT COUNT(*) FROM templates) AS templates,
            (SELECT COUNT(*) FROM product_variants) AS variants`,
  );

  console.info(
    `  • catalog            ${counts?.products ?? 0} products, ${counts?.variants ?? 0} variants, ` +
      `${counts?.designs ?? 0} designs, ${counts?.templates ?? 0} templates`,
  );
  console.info(`\nDone. Admin panel login: ${env.seed.adminEmail} / ${env.seed.adminPassword}\n`);

  await pool.end();
}

main().catch(async (error) => {
  console.error('\nSeeding failed:', error instanceof Error ? error.message : error);
  console.error('Did you import backend/database/schema.sql into MySQL first?\n');
  await pool.end().catch(() => undefined);
  process.exit(1);
});
