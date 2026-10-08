'use strict';

const fs = require('fs');
const path = require('path');
const {
  parseMigrationFilename,
  loadMigrations,
} = require('../src/db/migrate');

describe('versioned database migrations', () => {
  test('parses valid migration filenames', () => {
    expect(parseMigrationFilename('001_initial_schema.sql')).toEqual({
      version: 1,
      name: 'initial_schema',
    });

    expect(parseMigrationFilename('012_add_audit_logs.sql')).toEqual({
      version: 12,
      name: 'add_audit_logs',
    });
  });

  test('rejects files that are not valid migration names', () => {
    expect(parseMigrationFilename('README.md')).toBeNull();
    expect(parseMigrationFilename('initial_schema.sql')).toBeNull();
    expect(parseMigrationFilename('001.sql')).toBeNull();
    expect(parseMigrationFilename('abc_initial_schema.sql')).toBeNull();
  });

  test('discovers migrations in ascending version order', () => {
    const migrations = loadMigrations();

    expect(migrations.length).toBeGreaterThanOrEqual(1);
    expect(migrations.map((migration) => migration.version)).toEqual(
      [...migrations]
        .map((migration) => migration.version)
        .sort((a, b) => a - b)
    );
  });

  test('computes a SHA-256 checksum for every migration', () => {
    const migrations = loadMigrations();

    for (const migration of migrations) {
      expect(migration.checksum).toMatch(/^[a-f0-9]{64}$/);
      expect(migration.sql.length).toBeGreaterThan(0);
    }
  });

  test('contains the current baseline migration', () => {
    const migrations = loadMigrations();
    const baseline = migrations.find((migration) => migration.version === 1);

    expect(baseline).toBeDefined();
    expect(baseline.filename).toBe('001_initial_schema.sql');
    expect(baseline.name).toBe('initial_schema');
    expect(baseline.sql).toContain('CREATE TABLE IF NOT EXISTS slots');
  });
});
