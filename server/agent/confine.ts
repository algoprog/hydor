// A non-admin's Custom session (the app starts it with HYDOR_USER_ISOLATED=1) reaches files only inside its session
// folder (and reads what its own turns spilled in its state folder): every path a tool is given is resolved to its real
// path (symlinks followed, dangling ones too, a file not made yet by its nearest folder that exists) and refused outside.
import fs from 'node:fs';
import path from 'node:path';
import { isSubscription } from '../../shared/types.ts';

/** Whether this agent process belongs to a non-admin's session. */
export const isolated = () => process.env.HYDOR_USER_ISOLATED === '1';

/** The real path of `p`: symlinks followed (also a dangling one), a missing tail kept as written below its nearest existing folder. */
export function realTarget(p: string, depth = 0): string {
  const abs = path.resolve(p);
  try {
    return fs.realpathSync(abs);
  } catch {}
  const rest: string[] = [];
  let cur = abs;
  for (;;) {
    const st = fs.lstatSync(cur, { throwIfNoEntry: false });
    if (st?.isSymbolicLink()) {
      // Reached only when the link points nowhere (else realpath above followed it): where it would be made.
      if (depth > 32) throw new Error('too many symbolic links');
      return realTarget(path.join(path.resolve(path.dirname(cur), fs.readlinkSync(cur)), ...rest), depth + 1);
    }
    if (st) return path.join(fs.realpathSync(cur), ...rest);
    const up = path.dirname(cur);
    if (up === cur) return path.join(cur, ...rest);
    rest.unshift(path.basename(cur));
    cur = up;
  }
}

const within = (p: string, root: string) => p === root || p.startsWith(root.endsWith(path.sep) ? root : root + path.sep);

/** Why a session may not touch `p` (null when it may): outside its folder, or a write to what it may only read. */
export function confineError(p: string, o: { cwd: string; read?: string[]; write?: boolean }): string | null {
  if (!isolated()) return null;
  try {
    const at = realTarget(p);
    if (within(at, realTarget(o.cwd))) return null;
    if (!o.write && (o.read ?? []).some((d) => within(at, realTarget(d)))) return null;
  } catch {
    // A path that cannot be resolved is not trusted.
  }
  return `${p} is outside this session's folder (${o.cwd}). Your account can only use files inside it.`;
}

/** Throws unless `p` is inside the session folder (a session of the owner or an admin: never). */
export function confine(p: string, o: { cwd: string; read?: string[]; write?: boolean }): string {
  const why = confineError(p, o);
  if (why) throw new Error(why);
  return p;
}

/**
 * A model a non-admin's session may use: one the app holds an API key for (OpenRouter, a keyed endpoint), which is priced and
 * counted against the account's budget. Never the owner's plan models (Claude, ChatGPT, Grok) nor those on this computer or its network.
 */
export const isApiKeyModel = (m: { provider?: string; local?: boolean; apiKey?: string; start?: boolean }) => !!m.apiKey && !m.local && !m.start && !isSubscription(m.provider);
