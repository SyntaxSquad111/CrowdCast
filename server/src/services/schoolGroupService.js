'use strict';

const db = require('../db/pool');

/**
 * Create a school group record.
 * Returns the created school_group row.
 */
async function createSchoolGroup({
  coordinator_name,
  school_name,
  school_email,
  school_phone,
  city,
  student_count,
  staff_count,
  notes,
}) {
  const { rows } = await db.query(
    `INSERT INTO school_groups
       (coordinator_name, school_name, school_email, school_phone, city, student_count, staff_count, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [coordinator_name, school_name, school_email.toLowerCase(), school_phone, city, student_count, staff_count, notes || null]
  );
  return rows[0];
}

/**
 * Get a school group by ID.
 */
async function getSchoolGroupById(id) {
  const { rows } = await db.query(
    'SELECT * FROM school_groups WHERE id = $1',
    [id]
  );
  return rows[0] || null;
}

module.exports = { createSchoolGroup, getSchoolGroupById };
