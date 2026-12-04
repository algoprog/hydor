// Script tests for the bar above the page's queue (bars.ts): one at a time, in the order of turns, none while paused.
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/browser/bars-test.ts && node dist/dev/bars-test.js
import { BAR_ORDER, pickBar, type BarId } from './bars';

let failed = 0;
const same = (a: unknown, b: unknown, what: string) => {
  if (JSON.stringify(a) === JSON.stringify(b)) console.log(`ok   ${what}`);
  else {
    failed++;
    console.log(`FAIL ${what}\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`);
  }
};

same(pickBar([], false), null, 'no bar wants to show: none');
same(pickBar(['import'], false), 'import', 'one bar that wants to show shows');
same(pickBar(['import', 'permission'], false), 'permission', 'a site’s question comes before the import offer, whatever the order they are given in');
same(pickBar(['import', 'default-browser'], false), 'default-browser', 'the default-browser offer comes before the import offer');
same(pickBar(['default-browser', 'password'], false), 'password', 'Save password? comes before the default-browser offer');
same(pickBar(['import', 'default-browser', 'password', 'permission'], false), 'permission', 'all four: the permission question');
// The ones that wait are not dropped: when the first goes, the next is the one.
let wanting: BarId[] = ['import', 'default-browser', 'permission'];
const order: (BarId | null)[] = [];
while (wanting.length) {
  const id = pickBar(wanting, false);
  order.push(id);
  wanting = wanting.filter((w) => w !== id);
}
same(order, ['permission', 'default-browser', 'import'], 'answered one by one, they come in turn');
same(pickBar(['permission', 'import'], true), null, 'none shows while paused (an agent’s tab is watched, the tour is open)');
same(pickBar(['import'], true), null, 'paused, even the last one');
same(pickBar(['import'], false), 'import', 'and it is there when the pause ends');
same(pickBar(['default-browser', 'recovery', 'import'], false), 'recovery', 'the recovery-key offer comes before the default-browser and import offers');
same(pickBar(['recovery', 'password'], false), 'password', 'and after Save password?, one at a time');
same([...BAR_ORDER].sort(), ['default-browser', 'import', 'password', 'permission', 'recovery'], 'the order names every bar once');
same(new Set(BAR_ORDER).size, BAR_ORDER.length, 'and none twice');
if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
console.log('\nall ok');
