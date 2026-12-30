// Who resolves comments with AI: a pick kept and read back, and the conversation each request goes to.
import assert from 'node:assert/strict';
import type { RunPick } from '../../guide/ask';
import { accessFits, commentMode, goesOnIn, keptPick, pickId, readPick, wentTo, type Went } from './comment-who';

const opus: RunPick = { agent: 'claude', acp: null, model: 'opus' };
const usual: RunPick = { agent: 'claude', acp: null, model: null };
const codex: RunPick = { agent: 'codex', acp: null, model: 'gpt' };
const custom: RunPick = { agent: 'acp', acp: 'console', model: 'local/qwen' };

for (const p of [opus, usual, codex, custom]) assert.deepEqual(readPick(keptPick(p), [{ id: 'console' }]), p);
assert.equal(readPick(keptPick(custom), []), null, 'an added agent removed since');
assert.deepEqual(readPick(keptPick(custom), undefined), custom, 'the agents not known yet');
for (const bad of [null, undefined, 'claude', {}, { agent: 'nobody' }, { agent: 'acp:' }]) assert.equal(readPick(bad, []), null);
assert.equal(new Set([null, opus, usual, codex, custom].map(pickId)).size, 5, 'each pick has a name of its own');

const yes = () => true;
const no = () => false;

// Nothing picked: the conversation shown, or a new one.
assert.equal(goesOnIn(null, null, {}, yes), null);
assert.equal(goesOnIn(null, 'here', {}, no), 'here', 'its model does not matter then');

// Picked: the conversation shown when it runs on the pick, else a new one, which its next requests go on in.
assert.equal(goesOnIn(opus, 'here', {}, yes), 'here');
assert.equal(goesOnIn(codex, 'here', {}, no), null);
const went: Went = { '': 'here', [pickId(codex)]: 'side' };
assert.equal(goesOnIn(codex, 'here', went, (k) => k === 'side'), 'side');
assert.equal(goesOnIn(codex, 'side', went, (k) => k === 'side'), 'side');
assert.equal(goesOnIn(codex, 'side', went, no), null, 'its model was changed in it since');
assert.equal(goesOnIn(opus, 'side', went, no), null, 'another pick has one of its own');

// Back to nothing picked while a pick's conversation shows: the place's own from before, else a new one.
assert.equal(goesOnIn(null, 'side', went, no), 'here');
assert.equal(goesOnIn(null, 'side', { [pickId(codex)]: 'side' }, yes), null);

// A pick that matched the conversation shown went on in it: it stays the place's own, also after another pick's.
let w = wentTo({}, opus, 'here', false);
assert.equal(goesOnIn(null, 'here', w, no), 'here');
w = wentTo(w, codex, 'side', true);
assert.equal(goesOnIn(null, 'side', w, no), 'here');
assert.equal(goesOnIn(opus, 'side', w, (k) => k === 'here'), 'here');
// One started for a pick never becomes the place's own by going on in it.
w = wentTo(wentTo({}, codex, 'side', true), codex, 'side', false);
assert.equal(goesOnIn(null, 'side', w, yes), null);

// Full access, by each program's own name for it, unless turned off; an added agent has none.
assert.deepEqual([opus, codex, custom].map((p) => commentMode(p, false)), ['bypassPermissions', 'full', 'full']);
assert.equal(commentMode({ agent: 'acp', acp: 'mine' }, false), undefined);
assert.equal(commentMode(opus, true), undefined);
// The switch turned since: a conversation started for comments is left for a new one, one of the person's own is not.
const of = (mode: string | null, comments?: true) => ({ agent: 'claude' as const, extra: comments && { comments }, prefs: { mode } }) as Parameters<typeof accessFits>[0];
assert.ok(accessFits(of('bypassPermissions', true), false) && accessFits(of('default', true), true) && accessFits(of(null, true), false) && accessFits(undefined, false));
assert.ok(!accessFits(of('bypassPermissions', true), true) && !accessFits(of('default', true), false));
assert.ok(accessFits(of('default'), false) && accessFits(of('bypassPermissions'), true));

console.log('OK comment-who-test: picks kept and read back, each request to its own conversation');
