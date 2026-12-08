// Script tests for what the table view writes (format.ts): a nested value folded to a line, a filter in words, sizes and
// numbers; and which files open as tables and what a column of each type can be asked (shared/tables.ts). Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/files/table/table-test.ts && node dist/dev/table-test.js
import { filterOpsOf, tableFormatOf } from '../../../../../shared/tables';
import { bytes, count, dateEdge, filterText, fold, needsValue, opWord, short } from './format';

let failed = 0;
let passed = 0;
const ok = (cond: unknown, what: string, extra?: unknown) => {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL ${what}${extra !== undefined ? ` :: ${JSON.stringify(extra)}` : ''}`);
  }
};

// Which files open as tables.
for (const [name, format] of [
  ['a.parquet', 'parquet'],
  ['/x/y/part-0001.PARQUET', 'parquet'],
  ['a.arrow', 'arrow'],
  ['a.feather', 'arrow'],
  ['a.arrows', 'arrow'],
  ['a.jsonl', 'jsonl'],
  ['a.ndjson', 'jsonl'],
  ['a.csv', 'csv'],
  ['C:\\data\\a.tsv', 'tsv'],
  ['a.json', null],
  ['jsonl', null],
  ['a.txt', null],
] as const)
  ok(tableFormatOf(name) === format, `format of ${name}`, tableFormatOf(name));

// What may be asked of a column.
ok(filterOpsOf('integer')[0] === 'eq' && filterOpsOf('number').includes('gte'), 'numbers: equal, greater…');
ok(!filterOpsOf('number').includes('contains'), 'numbers have no "contains"');
ok(filterOpsOf('boolean').join() === 'true,false,empty,notempty', 'a flag: true, false, empty', filterOpsOf('boolean'));
ok(filterOpsOf('datetime')[0] === 'gte', 'dates: on or after first');
ok(filterOpsOf('text')[0] === 'contains', 'text: contains first');
ok(filterOpsOf('nested').includes('contains') && !filterOpsOf('nested').includes('gt'), 'nested: contains, no order');

// Filters in words.
ok(opWord('gte', 'number') === '≥' && opWord('gte', 'date') === 'is on or after' && opWord('eq', 'text') === 'is', 'operators in words');
ok(filterText({ col: 'amount', op: 'gte', value: '200' }, 'number') === 'amount ≥ 200', 'a number filter', filterText({ col: 'amount', op: 'gte', value: '200' }, 'number'));
ok(filterText({ col: 'name', op: 'empty' }, 'text') === 'name is empty', 'a filter with no value');
ok(filterText({ col: '*', op: 'contains', value: 'x' }, 'text') === 'Any column contains x', 'the search');
ok(needsValue('contains') && !needsValue('empty') && !needsValue('true'), 'which operators take a value');

// Nested values folded.
const rec = fold({ id: 1, name: 'Ada', tags: ['a', 'b'], inner: { x: 1 }, more: 1, last: 2 });
ok(rec.size === '{6}', 'a record says its size', rec.size);
ok(rec.text === 'id: 1, name: "Ada", tags: [2 items], inner: {1 key}, …', 'a record shows its first parts', rec.text);
const list = fold([1, 'two', null, [3], { a: 1 }, 6]);
ok(list.size === '[6]' && list.text === '1, "two", null, [1 item], …', 'a list shows its first parts', list);
ok(fold([]).size === '[0]' && fold({}).size === '{0}', 'empty ones');
ok(fold({ s: 'x'.repeat(60) }).text.length < 40, 'a long text is cut');

// Numbers and sizes.
ok(count(1234567) === (1234567).toLocaleString(), 'counts have separators');
ok(bytes(500) === '500 B' && bytes(1536) === '1.5 KB' && bytes(1024 ** 3 * 1.2) === '1.2 GB' && bytes(906 * 1024 ** 2) === '906 MB', 'sizes', [bytes(1536), bytes(906 * 1024 ** 2)]);
ok(short(3) === '3' && short(0.123456) === '0.1235' && short(2_500_000) !== '2500000' && short(1e-7).includes('e'), 'short numbers', [short(0.123456), short(2_500_000), short(1e-7)]);
ok(dateEdge(Date.UTC(2024, 2, 5, 14, 30), 86_400_000) === '2024-03-05 14:30:00', 'a short span shows the time');
ok(dateEdge(Date.UTC(2024, 2, 5, 14, 30), 30 * 86_400_000) === '2024-03-05', 'a long span shows the day');

console.log(failed ? `${failed} failed, ${passed} passed` : `table tests passed (${passed})`);
process.exit(failed ? 1 : 0);
