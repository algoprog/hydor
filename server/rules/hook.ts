// The hook Claude Code and Codex run before every step (PreToolUse). While a rule blocks or asks (its marker, marker.ts)
// it sends the step to Hydor, waits for the verdict (an Ask holds it while a card asks the person, so it may wait long)
// and prints Hydor's answer; with no such rule it exits at once. It fails closed: when Hydor does not answer for a minute
// (the app restarting takes seconds), it refuses the step and says why, since a rule that cannot be checked must not be
// skipped. Its bearer is signed for this hook alone and inherited at runtime, never written in the settings or the command.
import crypto from 'node:crypto';
import { config } from '../config.ts';
import { signWithKey } from '../links.ts';
import { rulesMarker } from './marker.ts';

/** How long Claude Code and Codex wait for the hook (an Ask waits for the person): a day. Hydor answers before that. */
export const RULES_HOOK_TIMEOUT = 86_400;
/** Hydor gives up on the person a little before the hook would be cut off (which would let the step through). */
export const RULES_HOLD_MS = (RULES_HOOK_TIMEOUT - 3600) * 1000;

/** The scoped bearer for one run's rules hook. */
export function rulesHookToken(runId: string): string {
  return `${runId}.${signWithKey(`rules-hook:${runId}`).slice(0, 22)}`;
}

/** The run a bearer was signed for, or null. */
export function rulesHookRunOf(token: string): string | null {
  const runId = token.split('.')[0];
  if (!/^[a-f0-9]{12}$/.test(runId)) return null;
  const expected = rulesHookToken(runId);
  return expected.length === token.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token)) ? runId : null;
}

export const rulesHookUrl = (program: 'claude' | 'codex') => `http://127.0.0.1:${config.port}/agent/rules/hook/${program}`;

/**
 * The script, for `node -e`, with the address and the marker's path as its arguments (Claude Code) or written in (Codex).
 * First the marker (marker.ts): when no rule blocks or asks, it reads the step and exits at once, saying nothing (no
 * request), and the step goes on as it would without the hook. Else it sends the step's own fields: the tool, its input
 * (long texts that are no command or patch cut short: a file's new content says nothing a rule reads), the folder and
 * the mode. Without a marker path it always asks. HYDOR_RULES_HOOK_WAIT shortens its minute of trying (tests).
 */
export function rulesHookScript(url?: string, marker?: string): string {
  const at = url ? JSON.stringify(url) : 'process.argv[1]';
  const mark = marker ? JSON.stringify(marker) : 'process.argv[2]';
  return `const M=${mark};if(M&&!require('fs').existsSync(M)){const q=()=>process.exit(0);process.stdin.on('end',q);process.stdin.on('error',q);process.stdin.resume();setTimeout(q,2000).unref()}else{let b='';process.stdin.setEncoding('utf8');process.stdin.on('data',x=>{b+=x});process.stdin.on('end',()=>{const out=s=>process.stdout.write(s,()=>process.exit(0));const deny=w=>out(JSON.stringify({hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:w}}));let d;try{const v=JSON.parse(b);d=JSON.stringify({session_id:v.session_id,turn_id:v.turn_id,tool_name:v.tool_name,tool_input:v.tool_input,tool_use_id:v.tool_use_id,cwd:v.cwd,permission_mode:v.permission_mode},(k,x)=>typeof x==='string'&&x.length>200000&&k!=='command'&&k!=='patch'&&k!=='input'?x.slice(0,2000):x)}catch{return deny('Hydor could not read this step to check it against the user’s rules, so it was not done.')}const u=new URL(${at});const until=Date.now()+(Number(process.env.HYDOR_RULES_HOOK_WAIT)||60000);const go=()=>{let done=false;const again=()=>{if(done)return;done=true;if(Date.now()>until)return deny('Hydor could not check this step against the user’s rules (the app did not answer), so it was not done. Try again in a minute; if it keeps failing, tell the user.');setTimeout(go,1000)};const q=require('http').request({host:u.hostname,port:u.port,path:u.pathname,method:'POST',headers:{'content-type':'application/json','content-length':Buffer.byteLength(d),authorization:'Bearer '+process.env.HYDOR_RULES_HOOK_TOKEN}},r=>{let o='';r.setEncoding('utf8');r.on('data',x=>o+=x);r.on('end',()=>{if(r.statusCode===200&&!done){done=true;return out(o)}again()});r.on('error',again)});q.on('error',again);q.end(d)};go()})}`;
}

/** Claude Code's hook entry: every tool (its own and its MCP servers'). */
export function claudeRulesHook() {
  return { matcher: '*', hooks: [{ type: 'command', command: process.execPath, args: ['-e', rulesHookScript(), rulesHookUrl('claude'), rulesMarker()], timeout: RULES_HOOK_TIMEOUT }] };
}

/** Codex's hook command: one shell line, the script in base64 (no shell metacharacters), quoted for the platform's shell. */
export function codexRulesHookCommand(): string {
  const encoded = Buffer.from(rulesHookScript(rulesHookUrl('codex'), rulesMarker())).toString('base64');
  const executable = process.platform === 'win32' ? `"${process.execPath.replace(/"/g, '')}"` : `'${process.execPath.replace(/'/g, `'\\''`)}'`;
  return `${executable} -e "eval(Buffer.from('${encoded}','base64').toString())"`;
}
