// What one running session is doing, worked out from its steps (shared/doing.ts), and held so the list does not flicker:
// a new kind replaces the one on show only after that has been on for a moment. The same pass finds the commands that may
// be stuck (one that went quiet, one that keeps failing). Pure given its input: the session manager feeds it (server/sessions.ts).
import { baseName, commandKey, commandOf, doingOfTool, shorten, commandText, type Doing, type DoingAlert, type DoingKind } from '../../shared/doing.ts';
import type { LiveStatus, TimelineItem, ToolInfo } from '../../shared/types.ts';

/** A kind stays on show at least this long before another replaces it. */
export const DWELL_MS = 1500;
/** Files edited within this long of each other are one "Editing 3 files". */
export const EDIT_SPAN_MS = 30_000;
/** A command with no new output for this long is quiet. */
export const QUIET_MS = 5 * 60_000;
/** The same command failing this many times in a row is a loop. */
export const RETRY_AT = 3;
/** Pages read before the detail says how many ("9 read") rather than the host. */
const READ_COUNT_FROM = 3;

export interface TrackInput {
  status: LiveStatus;
  now: number;
  turnStartedAt?: number;
  /** The steps of the current turn, oldest first: the timeline's latest, then the overlay's (live-only) ones. */
  items: readonly TimelineItem[];
  /** The live changes to steps (status, output so far), by step id. */
  patches?: Record<string, Partial<ToolInfo>>;
}

export interface TrackOut {
  doing?: Doing;
  alert?: DoingAlert;
  /** When to look again though nothing changes (the shown kind's time is up, a command may turn quiet). */
  recheckAt?: number;
}

const running = (t: ToolInfo) => t.status === 'running' || t.status === 'pending';

/** One step with its live changes applied. */
function merged(it: TimelineItem, patches?: Record<string, Partial<ToolInfo>>): ToolInfo | null {
  if (it.kind !== 'tool') return null;
  const p = patches?.[it.id];
  return p ? { ...it.tool, ...p } : it.tool;
}

/** The steps in order, one for each id (the transcript's and the overlay's copy of a step are one). */
function dedupe(items: readonly TimelineItem[]): TimelineItem[] {
  const at = new Map<string, number>();
  const out: TimelineItem[] = [];
  for (const it of items) {
    const i = at.get(it.id);
    if (i === undefined) {
      at.set(it.id, out.length);
      out.push(it);
    } else out[i] = it;
  }
  return out;
}

export class DoingTracker {
  private shown?: { kind: DoingKind; detail?: string; since: number };
  private turn = 0;
  /** Alerts the person dismissed in this turn. */
  private dismissed = new Set<string>();
  /** A running command's output: a mark of what it had, when that last changed, and whether it ever grew. */
  private output = new Map<string, { sig: string; at: number; grew: boolean }>();
  /** The alert on show at the last look, for dismissing it. */
  private current?: DoingAlert & { id: string };

  /** Forgets the turn: its edited files, dismissed alerts and the kind on show. */
  reset() {
    this.shown = undefined;
    this.dismissed.clear();
    this.output.clear();
    this.current = undefined;
  }

  /** "Keep going": the alert on show stays away for that command in this turn. True when there was one. */
  dismiss(): boolean {
    if (!this.current) return false;
    this.dismissed.add(this.current.id);
    this.current = undefined;
    return true;
  }

  update(inp: TrackInput): TrackOut {
    const { status, now } = inp;
    if (inp.turnStartedAt !== this.turn) {
      this.reset();
      this.turn = inp.turnStartedAt ?? 0;
    }
    if (status !== 'working' && status !== 'waiting' && status !== 'starting') {
      this.reset();
      return {};
    }
    const items = dedupe(inp.items);
    const out: TrackOut = {};

    // ---- what it is doing now
    const cand = this.candidate(items, inp);
    out.doing = this.hold(cand, now, out);
    // Files edited close together are one phrase, whatever the step on show is.
    if (out.doing.kind === 'editing') {
      const n = this.recentEdits(items, inp);
      if (n > 1) out.doing = { ...out.doing, detail: `${n} files` };
    }

    // ---- warnings: only while it works
    if (status === 'working') {
      const alert = this.alertOf(items, inp, out);
      if (alert) {
        this.current = alert;
        out.alert = { kind: alert.kind, detail: alert.detail, ...(alert.count ? { count: alert.count } : {}), ...(alert.running ? { running: true } : {}), since: alert.since };
      } else this.current = undefined;
    } else this.current = undefined;
    return out;
  }

  // ---- doing ----------------------------------------------------------------------------------------------------

  private candidate(items: TimelineItem[], inp: TrackInput): { kind: DoingKind; detail?: string } {
    const floor = inp.turnStartedAt ? inp.turnStartedAt - 2000 : 0;
    // The newest step still running (or being written): it is what the agent waits on.
    let queued: ToolInfo | null = null;
    for (let i = items.length - 1; i >= 0 && i >= items.length - 80; i--) {
      const it = items[i];
      const t = merged(it, inp.patches);
      if (!t || !running(t)) continue;
      if (floor && (it.ts ?? 0) && (it.ts ?? 0) < floor) continue;
      if (t.queued) {
        queued ??= t;
        continue;
      }
      return this.withTurnWords(doingOfTool(t), items, inp);
    }
    if (queued) return doingOfTool(queued);
    // Nothing runs: it writes its reply or thinks.
    for (let i = items.length - 1; i >= 0 && i >= items.length - 8; i--) {
      const it = items[i];
      if (it.kind === 'thinking' && it.streaming) return { kind: 'thinking' };
      if (it.kind === 'assistant' && it.streaming) return { kind: 'writing', detail: 'the reply' };
    }
    return { kind: 'thinking' };
  }

  /** Pages read one after another say how many were read. */
  private withTurnWords(d: { kind: DoingKind; detail?: string }, items: TimelineItem[], inp: TrackInput): { kind: DoingKind; detail?: string } {
    if (d.kind === 'reading-pages' || d.kind === 'reading-papers') {
      const floor = inp.turnStartedAt ? inp.turnStartedAt - 2000 : 0;
      let n = 0;
      for (let i = items.length - 1; i >= 0 && i >= items.length - 300; i--) {
        const x = items[i];
        if (floor && (x.ts ?? 0) && (x.ts ?? 0) < floor) break;
        const tt = merged(x, inp.patches);
        if (tt && doingOfTool(tt).kind === d.kind) n++;
      }
      return n >= READ_COUNT_FROM ? { kind: d.kind, detail: `${n} read` } : d;
    }
    return d;
  }

  /** How many different files were edited in the last EDIT_SPAN_MS of this turn. */
  private recentEdits(items: TimelineItem[], inp: TrackInput): number {
    const files = new Set<string>();
    const since = Math.max(inp.now - EDIT_SPAN_MS, inp.turnStartedAt ? inp.turnStartedAt - 2000 : 0);
    for (let i = items.length - 1; i >= 0 && i >= items.length - 300; i--) {
      const it = items[i];
      const t = merged(it, inp.patches);
      if (!t || t.category !== 'edit') continue;
      if ((it.ts ?? 0) && (it.ts ?? 0) < since && !running(t)) continue;
      if (t.files?.length) for (const f of t.files) files.add(f.path);
      else {
        const n = /^(\d+) files?$/.exec(t.title);
        if (n) for (let k = 0; k < Number(n[1]); k++) files.add(`${it.id}#${k}`);
        else files.add(t.title);
      }
    }
    return files.size;
  }

  /** The kind on show changes only after it has had its moment; the detail follows at once. */
  private hold(c: { kind: DoingKind; detail?: string }, now: number, out: TrackOut): Doing {
    const s = this.shown;
    if (!s) {
      this.shown = { ...c, since: now };
    } else if (s.kind === c.kind) {
      s.detail = c.detail;
    } else if (now - s.since >= DWELL_MS) {
      this.shown = { ...c, since: now };
    } else out.recheckAt = s.since + DWELL_MS;
    const d = this.shown!;
    return { kind: d.kind, ...(d.detail ? { detail: d.detail } : {}), since: d.since };
  }

  // ---- warnings -------------------------------------------------------------------------------------------------

  private alertOf(items: TimelineItem[], inp: TrackInput, out: TrackOut): (DoingAlert & { id: string; running?: boolean }) | null {
    const { now } = inp;
    const floor = inp.turnStartedAt ? inp.turnStartedAt - 2000 : 0;
    const turn = String(this.turn);
    const commands: { id: string; t: ToolInfo; ts: number }[] = [];
    for (let i = Math.max(0, items.length - 400); i < items.length; i++) {
      const it = items[i];
      if (floor && (it.ts ?? 0) && (it.ts ?? 0) < floor) continue;
      const t = merged(it, inp.patches);
      if (t && t.category === 'command' && t.name !== 'BashOutput' && t.name !== 'TaskOutput' && t.name !== 'KillShell' && t.name !== 'TaskStop' && t.name !== 'write_stdin') commands.push({ id: it.id, t, ts: it.ts ?? 0 });
    }

    // Quiet: a running command that streams its output (Codex) and has said nothing new for a while.
    const live = new Set<string>();
    let quiet: (DoingAlert & { id: string }) | null = null;
    for (const c of commands) {
      if (!running(c.t) || c.t.queued || doingOfTool(c.t).kind === 'waiting' || c.t.background) continue;
      live.add(c.id);
      const text = c.t.liveOutput;
      const sig = text === undefined ? '' : `${text.length}:${text.slice(-48)}`;
      const was = this.output.get(c.id);
      if (!was) this.output.set(c.id, { sig, at: now, grew: false });
      else if (sig !== was.sig) {
        was.sig = sig;
        was.at = now;
        if (text) was.grew = true;
      }
      const w = this.output.get(c.id)!;
      if (!w.grew) continue;
      const id = `${turn}|quiet|${c.id}`;
      if (now - w.at >= QUIET_MS) {
        if (!this.dismissed.has(id)) quiet = { id, kind: 'quiet', detail: shorten(commandText(commandOf(c.t)), 44), since: w.at };
      } else out.recheckAt = Math.min(out.recheckAt ?? Infinity, w.at + QUIET_MS);
    }
    for (const id of [...this.output.keys()]) if (!live.has(id)) this.output.delete(id);
    if (quiet) return quiet;

    // Retrying: the same command has failed again and again in this turn.
    const by = new Map<string, { fails: number; last: 'fail' | 'ok' | 'run'; ts: number; t: ToolInfo }>();
    for (const c of commands) {
      if (doingOfTool(c.t).kind === 'waiting') continue;
      const key = commandKey(commandOf(c.t));
      if (!key) continue;
      const s = by.get(key) ?? { fails: 0, last: 'ok' as const, ts: 0, t: c.t };
      if (running(c.t)) s.last = 'run';
      else if (c.t.status === 'error' || (c.t.exitCode !== undefined && c.t.exitCode !== null && c.t.exitCode !== 0)) {
        s.fails++;
        s.last = 'fail';
      } else if (c.t.status === 'ok') {
        s.fails = 0;
        s.last = 'ok';
      }
      s.ts = c.ts || s.ts;
      s.t = c.t;
      by.set(key, s);
    }
    let best: { key: string; s: { fails: number; last: 'fail' | 'ok' | 'run'; ts: number; t: ToolInfo } } | null = null;
    for (const [key, s] of by) if (s.fails >= RETRY_AT && s.last !== 'ok' && (!best || s.ts >= best.s.ts)) best = { key, s };
    if (best) {
      const id = `${turn}|retry|${best.key}`;
      if (!this.dismissed.has(id)) return { id, kind: 'retrying', detail: shorten(best.key, 44), count: best.s.fails, since: best.s.ts || now, ...(best.s.last === 'run' ? { running: true } : {}) };
    }
    return null;
  }
}
