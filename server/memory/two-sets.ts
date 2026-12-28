// Two sets of vectors. Search by meaning works with one model's vectors at a time: the app's own, or those of Crowler,
// another app on this computer that lends its model (server/crowler). The two cannot be compared with each other, so
// every stored vector says whose it is (`model`), and its row keeps the other set's beside it (`other_model`,
// `other_code`). One set can so be made ready while the other is in use, and when Crowler is closed and opened again
// nothing is made anew. The tables only gain the two columns: the version of the app before this reads them as ever.
import type { DB } from '../db.ts';
import { CODEBOOK } from './codebook.ts';

/** What the app's own vectors say they were made with: another model or codebook means making them again. */
export const OWN_MODEL = `${CODEBOOK.model}@${CODEBOOK.version}`;

/** Every table that keeps vectors. */
const TABLES = ['memory_vectors', 'memory_key_vectors', 'session_vectors', 'browser_vectors', 'kb_vectors', 'find_vectors', 'app_data_vec'];

const columns = (db: DB, table: string) => new Set((db.prepare(`pragma table_info(${table})`).all() as { name: string }[]).map((c) => c.name));

/** Gives a table of vectors room for the other set's (tables made before there were two have none). */
export function roomForBoth(db: DB, table: string) {
  const have = columns(db, table);
  if (!have.has('other_model')) db.exec(`alter table ${table} add column other_model text`);
  if (!have.has('other_code')) db.exec(`alter table ${table} add column other_code blob`);
}

/**
 * The statement that keeps a vector: it takes the row's keys, the values of `more`, then the model and the code. One of
 * the set in use takes its place and the other set's goes, or stays, beside it. With `aside` it is one of the set that is
 * not in use, and it is the one beside. A `hash` among `more` is that of the text the vector was made from: what was
 * made from another text goes.
 */
export function keepVector(table: string, keys: string[], more: string[] = [], aside = false): string {
  const all = [...keys, ...more, 'model', 'code'];
  const start = `insert into ${table} (${all.join(', ')}) values (${all.map(() => '?').join(', ')}) on conflict (${keys.join(', ')}) do update set `;
  if (aside) {
    const beside = (col: string) => `other_${col} = case when model = excluded.model then other_${col} else excluded.${col} end`;
    return `${start}code = case when model = excluded.model then excluded.code else code end, ${beside('model')}, ${beside('code')}${more.includes('hash') ? ' where hash = excluded.hash' : ''}`;
  }
  // Of an older model of Crowler's nothing is kept: beside stays the app's own.
  const beside = (col: string) =>
    `other_${col} = case ${more.includes('hash') ? 'when hash <> excluded.hash then null ' : ''}when model <> excluded.model and '${OWN_MODEL}' in (model, excluded.model) then ${col} else other_${col} end`;
  return `${start}${beside('model')}, ${beside('code')}, ${[...more, 'model', 'code'].map((c) => `${c} = excluded.${c}`).join(', ')}`;
}

/** What made vectors has another name, and is the same: sets whose name begins with `from` begin with `to` now, and the vectors stay. */
export function renameSets(db: DB, from: string, to: string) {
  for (const table of TABLES) {
    const have = columns(db, table);
    for (const c of ['model', 'other_model']) if (have.has(c)) db.prepare(`update ${table} set ${c} = ? || substr(${c}, ?) where substr(${c}, 1, ?) = ?`).run(to, from.length + 1, from.length, from);
  }
}

/**
 * Another set comes into use: its vectors, kept beside the others until now, change places with them. A few thousand
 * rows at a time, so the app goes on answering; begun and not finished, it is finished by the next call.
 */
export async function bringIn(db: DB, model: string, atOnce = 2000) {
  for (const table of TABLES) {
    if (!columns(db, table).has('other_model')) continue;
    const end = db.prepare(`select max(at) as at from (select rowid as at from ${table} where rowid > ? order by rowid limit ${atOnce})`);
    const swap = db.prepare(`update ${table} set model = other_model, code = other_code, other_model = model, other_code = code where rowid > ? and rowid <= ? and other_model = ? and model <> other_model`);
    for (let from = 0; ; ) {
      const to = (end.get(from) as { at: number | null }).at;
      if (to === null) break;
      swap.run(from, to, model);
      from = to;
      await new Promise((r) => setImmediate(r));
      if (!db.open) return;
    }
  }
}
