import pkg from 'pg';
const { Pool } = pkg;

const pool = new Pool({
  user: 'postgres',
  host: 'db',       // NOT localhost
  database: 'user_db',
  password: 'postgres',
  port: 5432,
});

export default pool;
