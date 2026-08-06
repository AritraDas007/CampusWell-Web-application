// scripts/db-inspect.js (ESM)
import pg from "pg";
const { Client } = pg;

// --- Config -------------------------------------------------------------
const cfg = {
  host: process.env.PGHOST || "db",
  port: Number(process.env.PGPORT || 5432),
  user: process.env.PGUSER || "postgres",
  password: process.env.PGPASSWORD || "",
  database: process.env.PGDATABASE || "user_db",
};

// --- Arg parsing (now supports multiple --table flags) -----------------
const args = {};
for (const raw of process.argv.slice(2)) {
  const [k, vRaw] = raw.split("=");
  const key = k.replace(/^--/, "");
  const v = vRaw ?? true;
  if (key === "table") {
    if (!args.table) args.table = [];
    args.table.push(v);
  } else {
    args[key] = v;
  }
}

// --- Helpers ------------------------------------------------------------
async function connect() {
  const c = new Client(cfg);
  await c.connect();
  return c;
}

async function listTables(c) {
  const { rows } = await c.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY table_name;
  `);
  return rows.map((r) => r.table_name);
}

async function describeTable(c, table) {
  const cols = await c.query(
    `
    SELECT
      c.ordinal_position,
      c.column_name,
      c.data_type,
      c.character_maximum_length,
      c.numeric_precision,
      c.numeric_scale,
      c.is_nullable,
      c.column_default
    FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.table_name = $1
    ORDER BY c.ordinal_position;
    `,
    [table]
  );

  const pk = await c.query(
    `
    SELECT a.attname AS column_name
    FROM pg_index i
    JOIN pg_attribute a
      ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
    WHERE i.indrelid = $1::regclass AND i.indisprimary;
    `,
    [table]
  );

  const fks = await c.query(
    `
    SELECT
      kcu.column_name,
      ccu.table_name AS ref_table,
      ccu.column_name AS ref_column
    FROM information_schema.table_constraints AS tc
    JOIN information_schema.key_column_usage AS kcu
      ON tc.constraint_name = kcu.constraint_name
    JOIN information_schema.constraint_column_usage AS ccu
      ON ccu.constraint_name = tc.constraint_name
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = 'public'
      AND tc.table_name = $1
    ORDER BY kcu.column_name;
    `,
    [table]
  );

  const idx = await c.query(
    `
    SELECT
      i.relname AS index_name,
      idx.indisunique AS is_unique,
      string_agg(a.attname, ', ' ORDER BY a.attnum) AS columns
    FROM pg_class t
    JOIN pg_index idx ON t.oid = idx.indrelid
    JOIN pg_class i ON i.oid = idx.indexrelid
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(idx.indkey)
    WHERE t.relkind = 'r' AND t.relname = $1
    GROUP BY i.relname, idx.indisunique
    ORDER BY i.relname;
    `,
    [table]
  );

  return {
    columns: cols.rows,
    primary_key: pk.rows.map((r) => r.column_name),
    foreign_keys: fks.rows,
    indexes: idx.rows,
  };
}

async function tableRowCount(c, table, { fast = false } = {}) {
  if (String(fast).toLowerCase() === "true") {
    const { rows } = await c.query(
      `SELECT n_live_tup AS approximate_rows
         FROM pg_stat_user_tables
        WHERE relname = $1`,
      [table]
    );
    return { mode: "estimate", value: rows[0]?.approximate_rows ?? 0 };
  } else {
    const { rows } = await c.query(
      `SELECT COUNT(*)::bigint AS exact FROM ${quoteIdent(table)};`
    );
    return { mode: "exact", value: Number(rows[0]?.exact ?? 0) };
  }
}

async function sampleRows(c, table, limit = 5) {
  const lim = Number.isFinite(Number(limit)) ? Number(limit) : 5;
  const res = await c.query(
    `SELECT * FROM ${quoteIdent(table)} LIMIT ${lim};`
  );
  return res.rows;
}

function quoteIdent(name) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    throw new Error(`Invalid identifier: ${name}`);
  }
  return `"${name}"`;
}

// --- Printers ----------------------------------------------------------
function printColumns(cols) {
  console.log("\nColumns:");
  for (const col of cols) {
    let type = col.data_type;
    if (col.character_maximum_length) {
      type += `(${col.character_maximum_length})`;
    } else if (col.numeric_precision) {
      type += `(${col.numeric_precision}` +
        (col.numeric_scale != null ? `, ${col.numeric_scale}` : "") + `)`;
    }
    console.log(
      ` - ${String(col.ordinal_position).padStart(2)} ${col.column_name} :: ${type}` +
        ` ${col.is_nullable === "NO" ? "NOT NULL" : ""}` +
        (col.column_default ? ` DEFAULT ${col.column_default}` : "")
    );
  }
}

function printPK(pkCols) {
  console.log("\nPrimary key:", pkCols.length ? pkCols.join(", ") : "(none)");
}

function printFKs(fks) {
  console.log("\nForeign keys:");
  if (!fks.length) return console.log(" - (none)");
  fks.forEach((fk) =>
    console.log(` - ${fk.column_name} → ${fk.ref_table}(${fk.ref_column})`)
  );
}

function printIndexes(ix) {
  console.log("\nIndexes:");
  if (!ix.length) return console.log(" - (none)");
  ix.forEach((i) =>
    console.log(
      ` - ${i.index_name} ${i.is_unique ? "[UNIQUE] " : ""}(${i.columns})`
    )
  );
}

// --- Main --------------------------------------------------------------
(async () => {
  const c = await connect();

  if (args.list || (!args.table && !args.all && !args.data)) {
    const tables = await listTables(c);
    console.log("Tables:");
    tables.forEach((t) => console.log(" -", t));
    if (!args.table && !args.all && !args.data) {
      await c.end();
      return;
    }
  }

  // Support multiple tables
  if (args.table && args.table.length) {
    for (const t of args.table) {
      console.log(`\n=== ${t} ===`);
      const [desc, count, rows] = await Promise.all([
        describeTable(c, t),
        tableRowCount(c, t, { fast: args.fast }),
        args.data ? sampleRows(c, t, Number(args.limit || 5)) : Promise.resolve([]),
      ]);

      printColumns(desc.columns);
      printPK(desc.primary_key);
      printFKs(desc.foreign_keys);
      printIndexes(desc.indexes);
      console.log(`\nRows (${count.mode}): ${count.value}`);

      if (rows.length) {
        console.log("\nSample rows:");
        console.table(rows);
      }
    }
  }

  if (args.all) {
    const tables = await listTables(c);
    for (const t of tables) {
      console.log(`\n=== ${t} ===`);
      const desc = await describeTable(c, t);
      printColumns(desc.columns);
      printPK(desc.primary_key);
    }
  }

  await c.end();
})().catch((e) => {
  console.error("db-inspect error:", e);
  process.exit(1);
});
