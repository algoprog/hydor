// The marker Claude Code's and Codex's rules hook looks at before it asks Hydor anything (hook.ts): a file in the data
// folder that exists exactly when at least one rule that is on blocks or asks, in any layer. Without one the hook exits
// at once and the step goes on as it would without the hook (the program still asks through its own permission flow,
// which Hydor answers with Allow rules), so people with no such rules pay nothing for it on every step.
// Safety comes first: the marker is made before a Block or Ask is saved or switched on (a rule is never saved without
// it), taken away only after the last one is gone, and set right again when the app starts (a crash between a change and
// the marker heals there). It is written atomically, so the hook never sees half of it.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.ts';
import type { DB } from '../db.ts';

/** Where the marker is: passed to the hook as its address is (an argument for Claude Code, written in for Codex). */
export const rulesMarker = () => path.join(config.dataDir, 'rules', 'active');

/** Whether any rule that is on blocks or asks. A database that cannot say (other than having no rules yet) counts as yes. */
export function enforcingRules(db: DB): boolean {
  try {
    return !!db.prepare("select 1 from rules where on_ = 1 and action in ('block', 'ask') limit 1").get();
  } catch (e) {
    return !/no such table/.test((e as Error).message);
  }
}

/** Makes the marker, when it is not there yet; throws when it cannot (the rule that needs it must not be saved then). */
export function ensureRulesMarker(): void {
  const file = rulesMarker();
  if (fs.existsSync(file)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmp, 'At least one rule blocks or asks: the rules hook checks every step with Hydor.\n');
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

/** The marker as the rules are now: made or taken away. Returns whether it should be there. Never throws. */
export function syncRulesMarker(db: DB): boolean {
  const on = enforcingRules(db);
  try {
    if (on) ensureRulesMarker();
    else fs.rmSync(rulesMarker(), { force: true });
  } catch (e) {
    console.error(`rules: could not ${on ? 'make' : 'remove'} ${rulesMarker()}: ${(e as Error).message}`);
  }
  return on;
}

/** The rules of a project or an agent that is gone: they can reach no session any more. */
export function dropScopeRules(db: DB, layer: 'project' | 'agent', scope: string): void {
  try {
    if (db.prepare('delete from rules where layer = ? and scope = ?').run(layer, scope).changes) syncRulesMarker(db);
  } catch {}
}
