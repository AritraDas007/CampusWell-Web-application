// scripts/db-boot.js (ESM)
import fs from 'fs';
import path from 'path';
import pg from 'pg';

const { Client } = pg;

// --- Guard: only run in Docker --------------------------------------------
const inDocker = fs.existsSync('/.dockerenv') || process.env.RUN_DB_BOOT === '1';
if (!inDocker) {
  console.log('db-boot: not in Docker → skipping');
  process.exit(0);
}

// --- Config ----------------------------------------------------------------
const TARGET_DB  = process.env.PGDATABASE || 'user_db';
const HOST       = process.env.PGHOST || 'db';
const PORT       = Number(process.env.PGPORT || 5432);
const USER       = process.env.PGUSER || 'postgres';
const PASS       = process.env.PGPASSWORD || '';
const INIT_DIR   = path.join(process.cwd(), '.devcontainer', 'db', 'init');
const SEED_FILE  = path.join(INIT_DIR, 'seed.sql');
const MAX_RETRIES = 120;  // allow up to ~2 minutes on cold boot
const RETRY_MS    = 1000;

// --- Helpers ---------------------------------------------------------------
function quoteIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

async function waitForPostgres(dbname) {
  let attempt = 0;
  while (attempt < MAX_RETRIES) {
    try {
      const c = new Client({ host: HOST, port: PORT, user: USER, password: PASS, database: dbname });
      await c.connect();
      await c.end();
      return;
    } catch {
      attempt++;
      if (attempt % 5 === 0) {
        console.log(`db-boot: waiting for postgres (${attempt}/${MAX_RETRIES})...`);
      }
      await new Promise(r => setTimeout(r, RETRY_MS));
    }
  }
  throw new Error('db-boot: postgres not reachable');
}

async function run() {
  console.log('db-boot: starting…');

  // 0) Wait for server to be up (catalog DB)
  await waitForPostgres('postgres');

  // 1) Ensure target DB exists
  const admin = new Client({ host: HOST, port: PORT, user: USER, password: PASS, database: 'postgres' });
  await admin.connect();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [TARGET_DB]);
  if (exists.rowCount === 0) {
    console.log(`db-boot: creating database ${TARGET_DB}…`);
    await admin.query(`CREATE DATABASE ${quoteIdent(TARGET_DB)}`);
  } else {
    console.log(`db-boot: database ${TARGET_DB} already exists`);
  }
  await admin.end();

  // 2) Connect to target DB
  await waitForPostgres(TARGET_DB);
  const db = new Client({ host: HOST, port: PORT, user: USER, password: PASS, database: TARGET_DB });
  await db.connect();

  // 3) Apply seed.sql (transaction-wrapped)
  if (!fs.existsSync(SEED_FILE)) {
    console.log(`db-boot: seed file not found at ${SEED_FILE} → skipping`);
  } else {
    const sql = fs.readFileSync(SEED_FILE, 'utf8');
    console.log('db-boot: applying seed.sql…');
    await db.query('BEGIN');
    try {
      await db.query(sql);
      await db.query('COMMIT');
      console.log('db-boot: seed applied ✅');
    } catch (e) {
      await db.query('ROLLBACK');
      console.error('db-boot: failed to apply seed.sql:', e.message);
      process.exit(1);
    }
  }

  // 4) Print tables (and optional row counts)
  console.log('\n🗂  Tables in public schema:');
  const { rows: tables } = await db.query(
    `SELECT table_name
       FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name;`
  );
  if (tables.length === 0) {
    console.log('  (none)');
  } else {
    for (const t of tables) console.log('  -', t.table_name);
  }

  // Optional: quick row counts (comment out if you don’t want it)
  console.log('\n🔢 Row counts:');
  const { rows: counts } = await db.query(
    `SELECT relname AS table_name, n_live_tup AS approximate_rows
       FROM pg_stat_user_tables
      ORDER BY relname;`
  );
  if (counts.length === 0) {
    console.log('  (none)');
  } else {
    for (const r of counts) {
      console.log(`  - ${r.table_name}: ${r.approximate_rows}`);
    }
  }
  console.log('');

  await db.end();
  console.log('db-boot: DB ready ✅');
}

run().catch(e => {
  console.error('db-boot: fatal:', e);
  process.exit(1);
});
