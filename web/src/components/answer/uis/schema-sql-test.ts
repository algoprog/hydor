// Script test for the SQL made of a schema card (schema-sql.ts): each database's types and defaults, tables in an order
// their keys allow, names quoted, and SQLite taking what is made for it (Node's own SQLite).
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/schema-sql-test.ts && node dist/dev/schema-sql-test.js
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { CODE } from '../../../../../shared/answer-ui/code';
import { readTables, relationsOf, sqlDefault, sqlType, toSql } from './schema-sql';

let passed = 0;
let total = 0;
const test = (name: string, fn: () => void) => {
  total++;
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
};

const example = readTables(CODE.find((s) => s.id === 'schema')!.example.tables);

test('types and defaults each database’s way', () => {
  assert.equal(sqlType('bigserial', 'mysql'), 'BIGINT AUTO_INCREMENT');
  assert.equal(sqlType('bigserial', 'sqlite'), 'INTEGER');
  assert.equal(sqlType('uuid', 'mysql'), 'CHAR(36)');
  assert.equal(sqlType('text', 'mysql', true), 'VARCHAR(255)');
  assert.equal(sqlType('int auto_increment', 'postgres'), 'serial');
  assert.equal(sqlType('varchar(13)', 'sqlite'), 'TEXT');
  assert.equal(sqlType('interval', 'sqlite'), 'INTERVAL');
  assert.equal(sqlDefault('now()', 'timestamptz', 'sqlite'), 'CURRENT_TIMESTAMP');
  assert.equal(sqlDefault('good', 'text', 'postgres'), "'good'");
  assert.equal(sqlDefault('good', 'text', 'mysql'), "('good')");
  assert.equal(sqlDefault("it's", 'varchar(9)', 'postgres'), "'it''s'");
  assert.equal(sqlDefault(0, 'integer', 'postgres'), '0');
  assert.equal(sqlDefault('gen_random_uuid()', 'uuid', 'mysql'), '(UUID())');
});

test('the example: tables before those that point to them, relations read', () => {
  assert.equal(relationsOf(example).length, 3);
  for (const d of ['postgres', 'mysql', 'sqlite'] as const) {
    const sql = toSql(example, d);
    assert.ok(sql.indexOf('CREATE TABLE books') < sql.indexOf('CREATE TABLE copies'), d);
    assert.ok(sql.indexOf('CREATE TABLE copies') < sql.indexOf('CREATE TABLE loans'), d);
    assert.match(sql, d === 'mysql' ? /`condition`/ : /"condition"/);
    assert.ok(!sql.includes('ALTER TABLE'), d);
  }
});

test('keys in a circle, of several columns, and reserved names', () => {
  const t = readTables([
    { name: 'user', columns: [{ name: 'id', type: 'uuid', pk: true, default: 'gen_random_uuid()' }, { name: 'team_id', type: 'int', fk: 'team', nullable: true }] },
    { name: 'team', columns: [{ name: 'id', type: 'serial', pk: true }, { name: 'owner', type: 'uuid', fk: 'user.id', onDelete: 'set_null', nullable: true }] },
    { name: 'seat', columns: [{ name: 'a', type: 'int', pk: true }, { name: 'b', type: 'int', pk: true }, { name: 'tags', type: 'text[]', nullable: true }] },
    { name: 'booking', columns: [{ name: 'a', type: 'int', fk: 'seat.a' }, { name: 'b', type: 'int', fk: 'seat(b)' }, { name: 'meta', type: 'jsonb', default: "'{}'::jsonb" }] },
  ]);
  const pg = toSql(t, 'postgres');
  assert.match(pg, /CREATE TABLE "user"/);
  assert.match(pg, /ALTER TABLE "user" ADD FOREIGN KEY \(team_id\) REFERENCES team \(id\);/);
  assert.match(pg, /FOREIGN KEY \(a, b\) REFERENCES seat \(a, b\)/);
  assert.match(pg, /ON DELETE SET NULL/);
  const exp = readTables([{ name: 'p', columns: [{ name: 'email', type: 'text' }], indexes: [{ columns: ['lower(email)'] }] }]);
  assert.match(toSql(exp, 'mysql'), /email VARCHAR\(255\)[\s\S]*ON p \(\(lower\(email\)\)\)/);
  assert.match(toSql(exp, 'postgres'), /ON p \(lower\(email\)\)/);
  const db = new DatabaseSync(':memory:');
  db.exec(toSql(t, 'sqlite'));
  db.exec(toSql(example, 'sqlite').replace('PRAGMA foreign_keys = ON;', ''));
  assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").get()!.n, 8);
  db.exec("INSERT INTO members (email, full_name) VALUES ('a@example.com', 'A')");
});

console.log(`${passed}/${total}`);
