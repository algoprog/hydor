// Script test for the dependencies UI's maths (version-math.ts): versions read and compared, the size of an upgrade, what
// is urgent and safe, and the command for each package manager. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/version-math-test.ts && node dist/dev/version-math-test.js
import assert from 'node:assert/strict';
import { compareVersions, highest, isEdit, jumpOf, managerOf, parseVersion, safeTarget, severityOf, upgradeLines, urgency, type Pkg } from './version-math';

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

test('versions as managers write them', () => {
  assert.deepEqual(parseVersion('1.2.3'), { nums: [1, 2, 3], pre: '' });
  assert.deepEqual(parseVersion('^1.2.3'), { nums: [1, 2, 3], pre: '' });
  assert.deepEqual(parseVersion('~=2.0'), { nums: [2, 0], pre: '' });
  assert.deepEqual(parseVersion('v1.9.0'), { nums: [1, 9, 0], pre: '' });
  assert.deepEqual(parseVersion('>=3.1.4'), { nums: [3, 1, 4], pre: '' });
  assert.equal(parseVersion('1.0.0-rc.1')!.pre, 'rc.1');
  assert.equal(parseVersion('1.0.0rc1')!.pre, 'rc1');
  assert.equal(parseVersion('2.0.0b2')!.pre, 'b2');
  assert.equal(parseVersion('1.0.0-beta.2+build5')!.pre, 'beta.2');
  assert.deepEqual(parseVersion('2026.11.1'), { nums: [2026, 11, 1], pre: '' });
  assert.equal(parseVersion('latest'), null);
  assert.equal(parseVersion(''), null);
  assert.equal(parseVersion(null), null);
  assert.deepEqual(parseVersion(3), { nums: [3], pre: '' });
});

test('comparing: numbers by place, missing places as 0, a pre-release before its release', () => {
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
  assert.equal(compareVersions('1.2.3', '1.2.10'), -1);
  assert.equal(compareVersions('1.10', '1.9'), 1);
  assert.equal(compareVersions('1.0', '1.0.0'), 0);
  assert.equal(compareVersions('2.0.0-rc.1', '2.0.0'), -1);
  assert.equal(compareVersions('2.0.0', '2.0.0-rc.1'), 1);
  assert.equal(compareVersions('2.0.0-rc.1', '2.0.0-rc.2'), -1);
  assert.equal(compareVersions('x', '1.0.0'), null);
});

test('the size of the jump: patch, minor, major, 0.x minor, and the rest', () => {
  assert.equal(jumpOf('4.17.21', '4.17.23'), 'patch');
  assert.equal(jumpOf('4.17.21', '4.18.1'), 'minor');
  assert.equal(jumpOf('4.18.2', '5.3.0'), 'major');
  assert.equal(jumpOf('0.27.2', '1.22.0'), 'major');
  assert.equal(jumpOf('0.27.2', '0.28.0'), 'zero-minor');
  assert.equal(jumpOf('0.27.2', '0.27.4'), 'patch');
  assert.equal(jumpOf('0.0.3', '0.0.4'), 'zero-minor');
  assert.equal(jumpOf('1.2.3', '1.2.3'), 'none');
  assert.equal(jumpOf('1.3.0', '1.2.9'), 'ahead');
  assert.equal(jumpOf('1.0.0-rc.1', '1.0.0'), 'patch');
  assert.equal(jumpOf('2025.3.1', '2026.1.0'), 'minor');
  assert.equal(jumpOf('main', '1.0.0'), 'unknown');
});

test('severities as advisories write them', () => {
  assert.equal(severityOf('Critical'), 'critical');
  assert.equal(severityOf('HIGH'), 'high');
  assert.equal(severityOf('moderate'), 'medium');
  assert.equal(severityOf('medium'), 'medium');
  assert.equal(severityOf('Low'), 'low');
  assert.equal(severityOf('whatever'), null);
});

const pkg = (name: string, current: string, latest: string, vulns: Pkg['vulns'] = [], extra: Partial<Pkg> = {}): Pkg => ({ name, current, latest, dev: false, deprecated: false, vulns, ...extra });

test('urgency: the worst vulnerability first, then a deprecation, then the size of the jump', () => {
  const crit = pkg('a', '1.0.0', '1.0.1', [{ severity: 'critical', fixedIn: '1.0.1' }]);
  const high = pkg('b', '1.0.0', '2.0.0', [{ severity: 'high', fixedIn: '1.0.5' }]);
  const dep = pkg('c', '1.0.0', '1.0.0', [], { deprecated: true });
  const major = pkg('d', '1.0.0', '2.0.0');
  const minor = pkg('e', '1.0.0', '1.1.0');
  const patch = pkg('f', '1.0.0', '1.0.1');
  const same = pkg('g', '1.0.0', '1.0.0');
  const order = [crit, high, dep, major, minor, patch, same].map((p) => p.name);
  const sorted = [same, patch, minor, major, dep, high, crit].sort((x, y) => urgency(y) - urgency(x)).map((p) => p.name);
  assert.deepEqual(sorted, order);
});

test('the safe target: the latest when a patch or minor, else a fix within the major, else none', () => {
  assert.equal(safeTarget(pkg('dayjs', '1.11.10', '1.11.23')), '1.11.23');
  assert.equal(safeTarget(pkg('lodash', '4.17.21', '4.18.1')), '4.18.1');
  assert.equal(safeTarget(pkg('express', '4.18.2', '5.3.0', [{ severity: 'medium', fixedIn: '4.19.2' }, { severity: 'low', fixedIn: '4.20.0' }])), '4.20.0');
  assert.equal(safeTarget(pkg('react', '18.2.0', '19.3.1')), null);
  assert.equal(safeTarget(pkg('axios', '0.27.2', '1.22.0', [{ severity: 'high', fixedIn: '1.16.0' }])), null);
  assert.equal(safeTarget(pkg('zod', '3.23.8', '4.6.7', [{ severity: 'high', fixedIn: '4.6.6' }])), null);
  assert.equal(safeTarget(pkg('x', '0.5.0', '0.6.0')), null);
  assert.equal(safeTarget(pkg('same', '1.0.0', '1.0.0')), null);
  assert.equal(highest(['1.2.0', '1.10.0', 'x', '1.9.9']), '1.10.0');
  assert.equal(highest([]), '');
});

test('managers by their names', () => {
  assert.equal(managerOf('NPM'), 'npm');
  assert.equal(managerOf('pip3'), 'pip');
  assert.equal(managerOf('Bundler'), 'gem');
  assert.equal(managerOf('golang'), 'go');
  assert.equal(managerOf('mvn'), 'maven');
  assert.equal(managerOf('crates.io'), 'cargo');
  assert.equal(managerOf('nuget'), null);
});

test('commands for each manager, runtime and dev packages apart where the manager separates them', () => {
  const items = [
    { name: 'lodash', version: '^4.18.1', dev: false },
    { name: 'dayjs', version: '1.11.23', dev: false },
    { name: 'vitest', version: '3.0.1', dev: true },
  ];
  assert.deepEqual(upgradeLines('npm', items), ['npm install lodash@4.18.1 dayjs@1.11.23', 'npm install --save-dev vitest@3.0.1']);
  assert.deepEqual(upgradeLines('pnpm', items), ['pnpm add lodash@4.18.1 dayjs@1.11.23', 'pnpm add -D vitest@3.0.1']);
  assert.deepEqual(upgradeLines('yarn', items), ['yarn add lodash@4.18.1 dayjs@1.11.23', 'yarn add --dev vitest@3.0.1']);
  assert.deepEqual(upgradeLines('pip', items), ['pip install --upgrade "lodash==4.18.1" "dayjs==1.11.23" "vitest==3.0.1"']);
  assert.deepEqual(upgradeLines('uv', items), ['uv add "lodash==4.18.1" "dayjs==1.11.23"', 'uv add --dev "vitest==3.0.1"']);
  assert.deepEqual(upgradeLines('poetry', items), ['poetry add lodash@4.18.1 dayjs@1.11.23', 'poetry add --group dev vitest@3.0.1']);
  assert.deepEqual(upgradeLines('cargo', items), ['cargo add lodash@4.18.1 dayjs@1.11.23', 'cargo add --dev vitest@3.0.1']);
  assert.deepEqual(upgradeLines('go', [{ name: 'github.com/gin-gonic/gin', version: '1.10.0', dev: false }]), ['go get github.com/gin-gonic/gin@v1.10.0']);
  assert.deepEqual(upgradeLines('gem', [{ name: 'rails', version: '7.2.1', dev: false }, { name: 'puma', version: '6.4.3', dev: false }]), ['bundle update rails puma']);
  assert.deepEqual(upgradeLines('composer', items), ['composer require lodash:^4.18.1 dayjs:^1.11.23', 'composer require --dev vitest:^3.0.1']);
  assert.deepEqual(upgradeLines('maven', [{ name: 'org.slf4j:slf4j-api', version: '2.0.16', dev: false }]), ['mvn versions:use-latest-releases -Dincludes=org.slf4j:slf4j-api']);
  assert.deepEqual(upgradeLines('gradle', [{ name: 'org.slf4j:slf4j-api', version: '2.0.16', dev: false }, { name: 'org.junit.jupiter:junit-jupiter', version: '5.11.0', dev: true }]), ['implementation("org.slf4j:slf4j-api:2.0.16")', 'testImplementation("org.junit.jupiter:junit-jupiter:5.11.0")']);
  assert.deepEqual(upgradeLines('npm', []), []);
  assert.equal(isEdit('gradle'), true);
  assert.equal(isEdit('npm'), false);
});

console.log(`${passed}/${total} passed`);
