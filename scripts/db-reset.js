// ESM script: scripts/db-reset.js
import pg from 'pg';

const { Client } = pg;

// ---- Config (matches db-boot.js defaults) -------------------------------
const TARGET_DB = process.env.PGDATABASE || 'user_db';
const HOST      = process.env.PGHOST || 'db';
const PORT      = Number(process.env.PGPORT || 5432);
const USER      = process.env.PGUSER || 'postgres';
const PASS      = process.env.PGPASSWORD || '';

// ---- Args ----------------------------------------------------------------
// Usage examples:
//   node scripts/db-reset.js --yes
//   node scripts/db-reset.js --tables --seq --yes
//   node scripts/db-reset.js --schema=custom --yes
const argv = process.argv.slice(2);
const arg = (name, def = false) => {
  const flag = `--${name}`;
  if (argv.includes(flag)) return true;
  const kv = argv.find(a => a.startsWith(`${flag}=`));
  if (kv) return kv.split('=')[1];
  return def;
};

const ONLY_TABLES = !!arg('tables', false);   // if false → drop & recreate schema
const RESET_SEQ   = !!arg('seq', false);
const SCHEMA      = String(arg('schema', 'public'));
const YES         = !!arg('yes', false) || process.env.FORCE === '1';

if (!YES) {
  console.error('Refusing to run without confirmation. Pass --yes or set FORCE=1');
  console.error('Examples:');
  console.error('  node scripts/db-reset.js --yes');
  console.error('  node scripts/db-reset.js --tables --seq --yes');
  process.exit(1);
}

function qident(s) {
  return `"${String(s).replace(/"/g, '""')}"`;
}

async function run() {
  console.log('db-reset: connecting…');
  const db = new Client({ host: HOST, port: PORT, user: USER, password: PASS, database: TARGET_DB });
  await db.connect();

  await db.query('BEGIN');

  try {
    if (ONLY_TABLES) {
      console.log(`db-reset: dropping all tables in schema ${SCHEMA}…`);
      // Drop all base tables
      const { rows: tables } = await db.query(
        `SELECT table_schema, table_name
           FROM information_schema.tables
          WHERE table_type = 'BASE TABLE'
            AND table_schema = $1
          ORDER BY table_name;`, [SCHEMA]
      );
      for (const { table_schema, table_name } of tables) {
        const sql = `DROP TABLE IF EXISTS ${qident(table_schema)}.${qident(table_name)} CASCADE;`;
        await db.query(sql);
      }
      console.log(`db-reset: dropped ${tables.length} tables`);
    } else {
      console.log(`db-reset: dropping and recreating schema ${SCHEMA}…`);
      await db.query(`DROP SCHEMA IF EXISTS ${qident(SCHEMA)} CASCADE;`);
      await db.query(`CREATE SCHEMA ${qident(SCHEMA)};`);
      await db.query(`SET search_path = ${qident(SCHEMA)};`);
    }

    if (RESET_SEQ) {
      console.log(`db-reset: resetting sequences in ${SCHEMA} to 1…`);
      const { rows: seqs } = await db.query(
        `SELECT n.nspname AS schema_name, c.relname AS seq_name
           FROM pg_class c
           JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE c.relkind = 'S' AND n.nspname = $1;`, [SCHEMA]
      );
      for (const { schema_name, seq_name } of seqs) {
        await db.query(`ALTER SEQUENCE ${qident(schema_name)}.${qident(seq_name)} RESTART WITH 1;`);
      }
      console.log(`db-reset: reset ${seqs.length} sequences`);
    }

    await db.query('COMMIT');
    console.log('db-reset: done ✅');
  } catch (e) {
    await db.query('ROLLBACK');
    console.error('db-reset: failed:', e.message);
    process.exit(1);
  } finally {
    await db.end();
  }
}

run().catch(e => {
  console.error('db-reset: fatal:', e);
  process.exit(1);
});
