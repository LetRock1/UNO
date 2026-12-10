import 'dotenv/config';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IMigrationRow } from './interfaces/db.interface';

async function runMigrations(): Promise<void> {
  const statusOnly = process.argv.includes('--status');
  const useSsl =
    process.env.DB_SSL === 'true' ||
    (process.env.NODE_ENV === 'production' && process.env.DB_SSL !== 'false');

  const sequelize = new Sequelize({
    dialect: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    logging: false,
    ...(useSsl ? { dialectOptions: { ssl: { require: true, rejectUnauthorized: false } } } : {}),
  });

  try {
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS "schema_migrations" (
        "name" VARCHAR(255) PRIMARY KEY,
        "applied_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const appliedRows = await sequelize.query<IMigrationRow>(
      'SELECT "name" FROM "schema_migrations" ORDER BY "name" ASC;',
      { type: QueryTypes.SELECT },
    );
    const applied = new Set(appliedRows.map((row) => row.name));

    const localMigrationsDir = resolve(__dirname, 'migrations');
    const migrationsDir = existsSync(localMigrationsDir)
      ? localMigrationsDir
      : resolve(process.cwd(), 'src/db/migrations');
    const sqlFiles = readdirSync(migrationsDir)
      .filter((file) => file.endsWith('.sql'))
      .sort();

    if (statusOnly) {
      for (const file of sqlFiles) {
        console.log(`${applied.has(file) ? 'up  ' : 'down'} ${file}`);
      }
      return;
    }

    for (const file of sqlFiles) {
      if (applied.has(file)) {
        continue;
      }

      const sql = readFileSync(join(migrationsDir, file), 'utf8');
      await sequelize.transaction(async (transaction) => {
        await sequelize.query(sql, { transaction });
        await sequelize.query('INSERT INTO "schema_migrations" ("name") VALUES ($1);', {
          bind: [file],
          transaction,
        });
      });
      console.log(`Applied migration: ${file}`);
    }
  } finally {
    await sequelize.close();
  }
}

void runMigrations().catch((err: unknown) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
