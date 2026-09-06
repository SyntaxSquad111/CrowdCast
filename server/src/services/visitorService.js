'use strict';

const db = require('../db/pool');

/**
 * Find a visitor by email.
 */
async function findByEmail(email) {
  const { rows } = await db.query(
    'SELECT * FROM visitors WHERE email = $1',
    [email.toLowerCase()]
  );
  return rows[0] || null;
}

/**
 * Create a new visitor record.
 * Returns the created visitor.
 */
async function createVisitor({ full_name, email, mobile, age_group, city }) {
  const { rows } = await db.query(
    `INSERT INTO visitors (full_name, email, mobile, age_group, city)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [full_name, email.toLowerCase(), mobile, age_group || 'adult', city]
  );
  return rows[0];
}

/**
 * Upsert a visitor by email.
 * If the visitor already exists, return the existing record.
 * If not, create a new one.
 * This allows the same person to make multiple bookings without duplicate records.
 */
async function upsertVisitor(data) {
  const existing = await findByEmail(data.email);
  if (existing) return { visitor: existing, created: false };
  const visitor = await createVisitor(data);
  return { visitor, created: true };
}

module.exports = { findByEmail, createVisitor, upsertVisitor };
