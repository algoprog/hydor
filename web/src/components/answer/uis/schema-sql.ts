// A database schema as the schema card reads it (code-schema.tsx), and the CREATE TABLE statements made from it for
// PostgreSQL, MySQL or SQLite: types and defaults put each database's way, tables in an order their foreign keys allow,
// names quoted where they must be. Pure, so a script tests it (schema-sql-test.ts).

export type Dialect = 'postgres' | 'mysql' | 'sqlite';
export const DIALECTS: { id: Dialect; label: string }[] = [
  { id: 'postgres', label: 'PostgreSQL' },
  { id: 'mysql', label: 'MySQL' },
  { id: 'sqlite', label: 'SQLite' },
];
export const dialectOf = (v: unknown): Dialect => (/my|maria/i.test(String(v ?? '')) ? 'mysql' : /lite/i.test(String(v ?? '')) ? 'sqlite' : 'postgres');

export interface Column {
  name: string;
  type: string;
  pk: boolean;
  nullable: boolean;
  unique: boolean;
  /** The default as written; null when none. */
  def: string | number | boolean | null;
  fk: { table: string; column: string } | null;
  onDelete: string;
  note: string;
}
export interface Index {
  name: string;
  columns: string[];
  unique: boolean;
}
export interface Table {
  name: string;
  note: string;
  columns: Column[];
  indexes: Index[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const flag = (v: unknown) => v === true || (typeof v === 'string' && /^(true|yes)$/i.test(v.trim()));
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** The tables of a card's data, read leniently: what has not arrived yet is left out. */
export function readTables(v: unknown): Table[] {
  const tables: Table[] = list(v)
    .filter(isObj)
    .map((t) => {
      const columns: Column[] = list(t.columns ?? t.fields)
        .map((c) => (isObj(c) ? c : { name: c }))
        .filter((c) => text(c.name))
        .map((c) => {
          const ref = isObj(c.fk) ? `${text(c.fk.table)}.${text(c.fk.column)}` : text(c.fk ?? c.references);
          // "table.column", or "table(column)" as SQL writes it; a table alone means its primary key.
          const m = /^(.+?)\s*\(\s*([^()]+?)\s*\)$/.exec(ref) ?? /^(.+)\.([^.]+)$/.exec(ref);
          const def = c.default;
          return {
            name: text(c.name),
            type: text(c.type) || 'text',
            pk: flag(c.pk ?? c.primary ?? c.primaryKey),
            nullable: flag(c.nullable ?? c.null),
            unique: flag(c.unique),
            def: typeof def === 'boolean' || typeof def === 'number' ? def : text(def) || null,
            fk: !ref || ref === '.' ? null : m ? { table: m[1], column: m[2] } : { table: ref, column: '' },
            onDelete: /^(cascade|set null|restrict|no action|set default)$/i.exec(text(c.onDelete ?? c.on_delete).replace(/_/g, ' '))?.[0].toUpperCase() ?? '',
            note: text(c.note),
          };
        });
      const indexes: Index[] = list(t.indexes)
        .map((x) => (isObj(x) ? x : { columns: x }))
        .map((x) => ({ name: text(x.name), columns: (Array.isArray(x.columns) ? x.columns.map(text) : text(x.columns).split(/\s*,\s*/)).filter(Boolean), unique: flag(x.unique) }))
        .filter((x) => x.columns.length);
      return { name: text(t.name), note: text(t.note), columns, indexes };
    })
    .filter((t) => t.name);
  // A foreign key to a table alone points to that table's primary key.
  for (const t of tables)
    for (const c of t.columns)
      if (c.fk && !c.fk.column) c.fk = { table: c.fk.table, column: tables.find((x) => x.name === c.fk!.table)?.columns.find((x) => x.pk)?.name ?? 'id' };
  return tables;
}

export interface Relation {
  from: string;
  column: string;
  to: string;
  target: string;
  onDelete: string;
  /** One to one: the pointing column is unique (or the whole primary key). */
  one: boolean;
  optional: boolean;
}
export function relationsOf(tables: Table[]): Relation[] {
  return tables.flatMap((t) => {
    const keys = t.columns.filter((c) => c.pk).length;
    return t.columns.filter((c) => c.fk).map((c) => ({ from: t.name, column: c.name, to: c.fk!.table, target: c.fk!.column, onDelete: c.onDelete, one: c.unique || (c.pk && keys === 1), optional: c.nullable }));
  });
}

const RESERVED = new Set(
  'add all alter analyse analyze and any array as asc authorization between binary both by case cast change check collate column condition constraint create cross current_date current_time current_timestamp current_user database default deferrable delete desc distinct do drop else end except exists false fetch for foreign from full function grant group having if ignore in index inner insert intersect interval into is join key keys kill lead leading left like limit load lock match natural not null offset on only option or order outer over primary procedure range rank read references release rename replace returning right row rows schema select session_user set show some system table then to trailing trigger true union unique update usage use user using values when where window with write'.split(' '),
);
export function quoteName(name: string, d: Dialect): string {
  return name
    .split('.')
    .map((p) => (/^[a-z_][a-z0-9_]*$/.test(p) && !RESERVED.has(p) ? p : d === 'mysql' ? `\`${p.replace(/`/g, '``')}\`` : `"${p.replace(/"/g, '""')}"`))
    .join('.');
}
const literal = (s: string) => `'${s.replace(/'/g, "''")}'`;

const autoOf = (type: string) => /serial\b|auto_?increment|identity/i.test(type);

/** A column's type in a database's words; `keyed`: it is in a key or an index (MySQL cannot index plain TEXT). */
export function sqlType(type: string, d: Dialect, keyed = false): string {
  const t = type.trim().replace(/\s+/g, ' ');
  const auto = autoOf(t);
  const bare = t.replace(/\s*(auto_?increment|generated .* as identity|identity)\b.*$/i, '').trim() || 'integer';
  const low = bare.toLowerCase();
  const array = /\[\]$/.test(low);
  const big = /^(bigserial|serial8|bigint|int8)\b/.test(low);
  const small = /^(smallserial|serial2)\b/.test(low);
  if (d === 'postgres') {
    if (auto) return big ? 'bigserial' : small || /^smallint/.test(low) ? 'smallserial' : 'serial';
    if (low === 'datetime') return 'timestamp';
    if (low === 'tinyint(1)') return 'boolean';
    if (low === 'tinyint') return 'smallint';
    if (low === 'double') return 'double precision';
    if (/^(long|medium)?blob$/.test(low)) return 'bytea';
    if (/^(long|medium)text$/.test(low)) return 'text';
    return bare;
  }
  if (d === 'mysql') {
    if (/serial/.test(low)) return `${big ? 'BIGINT' : small ? 'SMALLINT' : 'INT'} AUTO_INCREMENT`;
    const base =
      array || low === 'jsonb' ? 'JSON'
      : low === 'uuid' ? 'CHAR(36)'
      : /^(timestamptz|timestamp(\(\d\))? with(out)? time zone)$/.test(low) ? 'TIMESTAMP'
      : low === 'bytea' ? 'LONGBLOB'
      : low === 'double precision' ? 'DOUBLE'
      : /^(text|citext)$/.test(low) && (keyed || low === 'citext') ? 'VARCHAR(255)'
      : low === 'integer' ? 'INT'
      : /^(character varying|varchar)$/.test(low) ? 'VARCHAR(255)'
      : upperType(bare.replace(/^character varying/i, 'varchar'));
    return auto ? `${base} AUTO_INCREMENT` : base;
  }
  if (auto || array || /^(uuid|json|jsonb|citext|timestamptz|timestamp|datetime|date|time|text)\b/.test(low) || /char/.test(low)) return auto ? 'INTEGER' : 'TEXT';
  if (/^(big|small|tiny|medium)?int(eger|2|4|8)?\b|^bool(ean)?$/.test(low)) return 'INTEGER';
  if (/^(real|float|double)/.test(low)) return 'REAL';
  if (/^(numeric|decimal|money)/.test(low)) return 'NUMERIC';
  if (/^(bytea|(long|medium)?blob|binary|varbinary)/.test(low)) return 'BLOB';
  return upperType(bare);
}
/** A type's name in capitals, what is in its brackets left as it is (an enum's values). */
const upperType = (t: string) => t.replace(/^[^(]+/, (w) => w.toUpperCase());

const textual = (type: string) => /char|text|uuid|enum|json|date|time|citext|\[\]/i.test(type);

/** A default in a database's words: functions and numbers as they are, plain words quoted. */
export function sqlDefault(def: string | number | boolean, type: string, d: Dialect): string {
  const wrap = (s: string) => (d === 'mysql' && /^(TEXT|JSON|LONGBLOB|BLOB|MEDIUMTEXT|LONGTEXT)\b/.test(sqlType(type, d)) ? `(${s})` : s);
  if (typeof def === 'boolean') return def ? 'TRUE' : 'FALSE';
  if (typeof def === 'number') return textual(type) ? wrap(literal(String(def))) : String(def);
  let s = def.trim();
  const low = s.toLowerCase();
  if (low === 'null') return 'NULL';
  if (low === 'true' || low === 'false') return textual(type) ? wrap(literal(s)) : low.toUpperCase();
  if (/^(now\(\)|current_timestamp(\(\))?)$/.test(low)) return d === 'postgres' ? s : 'CURRENT_TIMESTAMP';
  if (/^current_(date|time)(\(\))?$/.test(low)) {
    const w = low.replace('()', '').toUpperCase();
    return d === 'mysql' ? `(${w})` : w;
  }
  if (/^(gen_random_uuid|uuid_generate_v4|uuid)\(\)$/.test(low)) return d === 'postgres' ? 'gen_random_uuid()' : d === 'mysql' ? '(UUID())' : '(lower(hex(randomblob(16))))';
  const cast = /^('(?:[^']|'')*')::[\w ]+(\[\])?$/.exec(s);
  if (cast) return d === 'postgres' ? s : wrap(cast[1]);
  if (/^'(?:[^']|'')*'$/.test(s)) return wrap(s);
  if (/^-?\d+(\.\d+)?$/.test(s)) return textual(type) ? wrap(literal(s)) : s;
  if (/^[a-z_][\w.]*\(.*\)(::[\w ]+)?$/i.test(s)) return d === 'postgres' ? s : `(${s})`;
  if (s.startsWith('(') && s.endsWith(')')) return s;
  if (s.length > 1 && s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1);
  return wrap(literal(s));
}

/** The tables with those pointed to before those that point to them; in a circle, as they came. */
export function inOrder(tables: Table[]): Table[] {
  const names = new Set(tables.map((t) => t.name));
  const done = new Set<string>();
  const out: Table[] = [];
  let left = [...tables];
  while (left.length) {
    const ready = left.find((t) => t.columns.every((c) => !c.fk || c.fk.table === t.name || done.has(c.fk.table) || !names.has(c.fk.table))) ?? left[0];
    out.push(ready);
    done.add(ready.name);
    left = left.filter((t) => t !== ready);
  }
  return out;
}

export function toSql(tables: Table[], d: Dialect): string {
  const q = (n: string) => quoteName(n, d);
  // An expression ("lower(email)", "created_at desc") stays as written; MySQL wants one in brackets of its own.
  const cols = (names: string[]) => names.map((n) => (!/[\s(]/.test(n) ? q(n) : d === 'mysql' && n.includes('(') ? `(${n})` : n)).join(', ');
  const out: string[] = [];
  const later: string[] = [];
  const created = new Set<string>();
  const byName = new Map(tables.map((t) => [t.name, t]));
  if (d === 'sqlite' && tables.some((t) => t.columns.some((c) => c.fk))) out.push('PRAGMA foreign_keys = ON;');
  for (const t of inOrder(tables)) {
    if (!t.columns.length) continue;
    created.add(t.name);
    const pk = t.columns.filter((c) => c.pk).map((c) => c.name);
    const indexed = new Set(t.indexes.flatMap((x) => x.columns.flatMap((c) => c.match(/[A-Za-z_]\w*/g) ?? [c])));
    const pointedAt = new Set(tables.flatMap((x) => x.columns.filter((c) => c.fk?.table === t.name).map((c) => c.fk!.column)));
    const lines: { sql: string; note?: string }[] = t.columns.map((c) => {
      const keyed = c.pk || c.unique || !!c.fk || indexed.has(c.name) || pointedAt.has(c.name);
      const type = sqlType(c.type, d, keyed);
      const alone = c.pk && pk.length === 1;
      const parts = [q(c.name), type];
      if (alone) parts.push('PRIMARY KEY');
      // A primary key is never NULL, which SQLite only holds to for INTEGER keys unless told.
      if ((!c.nullable && !c.pk) || (c.pk && (pk.length > 1 || (d === 'sqlite' && type !== 'INTEGER')))) parts.push('NOT NULL');
      if ((c.unique && !alone) || (d === 'mysql' && /AUTO_INCREMENT/.test(type) && !c.pk)) parts.push('UNIQUE');
      if (c.def !== null && !autoOf(c.type)) parts.push(`DEFAULT ${sqlDefault(c.def, c.type, d)}`);
      return { sql: parts.join(' '), note: c.note };
    });
    if (pk.length > 1) lines.push({ sql: `PRIMARY KEY (${cols(pk)})` });
    // Columns pointing at the parts of another table's key of several columns make one foreign key together.
    const taken = new Set<string>();
    const keys: { from: string[]; to: string; target: string[]; onDelete: string }[] = [];
    for (const c of t.columns) {
      if (!c.fk || taken.has(c.name)) continue;
      const whole = byName.get(c.fk.table)?.columns.filter((x) => x.pk).map((x) => x.name) ?? [];
      const group = whole.length > 1 ? whole.map((w) => t.columns.find((x) => x.fk?.table === c.fk!.table && x.fk.column === w && !taken.has(x.name))) : [];
      const all = group.length && group.every(Boolean) && group.includes(c) ? (group as Column[]) : [c];
      all.forEach((x) => taken.add(x.name));
      keys.push({ from: all.map((x) => x.name), to: c.fk.table, target: all.map((x) => x.fk!.column), onDelete: all.find((x) => x.onDelete)?.onDelete ?? '' });
    }
    for (const k of keys) {
      const sql = `FOREIGN KEY (${cols(k.from)}) REFERENCES ${q(k.to)} (${cols(k.target)})${k.onDelete ? ` ON DELETE ${k.onDelete}` : ''}`;
      // SQLite looks a referenced table up when rows are written; the others when the key is made.
      if (d !== 'sqlite' && byName.has(k.to) && !created.has(k.to)) later.push(`ALTER TABLE ${q(t.name)} ADD ${sql};`);
      else lines.push({ sql });
    }
    const comment = (s: string) => s.replace(/\s+/g, ' ');
    const body = lines.map((l, i) => `  ${l.sql}${i < lines.length - 1 ? ',' : ''}${l.note ? `  -- ${comment(l.note)}` : ''}`).join('\n');
    const made = [`${t.note ? `-- ${comment(t.note)}\n` : ''}CREATE TABLE ${q(t.name)} (\n${body}\n);`];
    for (const x of t.indexes) {
      const name = x.name || `${x.unique ? 'uq' : 'idx'}_${t.name}_${x.columns.map((c) => c.split(/\s/)[0]).join('_')}`.replace(/[^A-Za-z0-9_]+/g, '_').replace(/_+$/, '').slice(0, 63);
      made.push(`CREATE ${x.unique ? 'UNIQUE ' : ''}INDEX ${q(name)} ON ${q(t.name)} (${cols(x.columns)});`);
    }
    out.push(made.join('\n'));
  }
  return [...out, ...later].join('\n\n') + '\n';
}
