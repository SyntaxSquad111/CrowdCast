'use strict';

const { Pool, types } = require('pg');

// Override pg's default DATE parsing (OID 1082) so it returns the raw 'YYYY-MM-DD' 
// string instead of converting to a local JavaScript Date object (which causes timezone shifts).
types.setTypeParser(1082, (val) => val);

// Neon requires SSL; the connection string from the dashboard includes sslmode=require
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' || process.env.DATABASE_URL?.includes('neon.tech')
    ? { rejectUnauthorized: false }
    : false,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('[DB] Unexpected pool error:', err.message);
});

/**
 * Run a query using a connection from the pool.
 * @param {string} text - SQL query string
 * @param {Array}  params - Query parameters
 */
async function query(text, params) {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  if (process.env.NODE_ENV === 'development') {
    console.log('[DB]', { duration: `${duration}ms`, rows: res.rowCount });
  }
  return res;
}

/**
 * Get a dedicated client for transaction blocks.
 * Caller is responsible for calling client.release() in a finally block.
 */
async function getClient() {
  return pool.connect();
}

module.exports = { query, getClient, pool };
