'use strict';

require('dotenv').config(); // Load .env before pool initialises

const fs = require('fs');
const path = require('path');
const { pool } = require('./pool');

/**
 * Reads schema.sql from the database/ directory and runs it against
 * the connected PostgreSQL instance.
 *
 * Usage: node src/db/migrate.js
 */
async function migrate() {
  const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');

  if (!fs.existsSync(schemaPath)) {
    console.error('[Migrate] schema.sql not found at:', schemaPath);
    process.exit(1);
  }

  const sql = fs.readFileSync(schemaPath, 'utf8');
  const client = await pool.connect();

  try {
    console.log('[Migrate] Running schema.sql …');
    await client.query(sql);
    console.log('[Migrate] Schema applied successfully.');
  } catch (err) {
    console.error('[Migrate] Error applying schema:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
