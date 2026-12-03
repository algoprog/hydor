// What the storyboard works out (media-storyboard.tsx): a shot's length from the ways agents write one, the running time
// at each shot and the total against a target, and which drawing stands for a shot type when it has no picture.

/** A length in seconds, from a number or "4", "4s", "4.5 sec", "0:04", "1:30", "1m 30s", "2 min", "3–5 s" (its middle); null otherwise. */
export function seconds(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase().replace(/^[~≈]\s*|^about\s+/, '').replace(/,(\d)/g, '.$1');
  if (!s) return null;
  const clocked = /^(?:(\d+):)?(\d{1,2}):(\d{2}(?:\.\d+)?)$/.exec(s);
  if (clocked) return Number(clocked[1] ?? 0) * 3600 + Number(clocked[2]) * 60 + Number(clocked[3]);
  const range = /^(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*(s|secs?|seconds?|m|mins?|minutes?)?$/.exec(s);
  if (range) return ((Number(range[1]) + Number(range[2])) / 2) * (range[3]?.startsWith('m') ? 60 : 1);
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const parts = /^(?:(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?))?\s*(?:(\d+(?:\.\d+)?)\s*(?:m|mins?|minutes?|′|'))?\s*(?:(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?|″|")?)?$/.exec(s);
  if (parts && (parts[1] || parts[2] || parts[3])) return Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0);
  return null;
}

/** Seconds as a clock: 4 → "0:04", 4.5 → "0:04.5", 3723 → "1:02:03". */
export function clock(s: number): string {
  const tenths = Math.max(0, Math.round(s * 10));
  const whole = Math.floor(tenths / 10);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const x = `${String(whole % 60).padStart(2, '0')}${tenths % 10 ? `.${tenths % 10}` : ''}`;
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
}

export interface Timed {
  start: number;
  end: number;
  /** Its length was not given: it takes no time. */
  untimed: boolean;
}

/** Each shot's start and end in the running time, one after another. */
export function runningTimes(lengths: (number | null)[]): { shots: Timed[]; total: number; untimed: number } {
  let at = 0;
  const shots = lengths.map((d) => {
    const start = at;
    at = Math.round((at + (d ?? 0)) * 10) / 10;
    return { start, end: at, untimed: d === null };
  });
  return { shots, total: at, untimed: shots.filter((s) => s.untimed).length };
}

/** The total against a target length: on it (within 3%, or a second), over it or under it, and by how much. */
export function againstTarget(total: number, target: number): { state: 'on' | 'over' | 'under'; by: number } {
  const by = Math.round((total - target) * 10) / 10;
  if (Math.abs(by) <= Math.max(1, target * 0.03) + 1e-9) return { state: 'on', by: Math.abs(by) };
  return { state: by > 0 ? 'over' : 'under', by: Math.abs(by) };
}

export type ShotKind = 'wide' | 'full' | 'medium' | 'close' | 'extreme' | 'shoulder' | 'two' | 'screen' | 'insert' | 'aerial' | 'pov' | 'title' | 'animation' | 'other';

/** The drawing that stands for a shot type, read from the words agents use ("WS", "medium close-up", "screen capture"…). */
export function shotKind(v: string): ShotKind {
  const s = v.trim().toLowerCase().replace(/[-_]+/g, ' ');
  if (!s) return 'other';
  if (/over (the |her |his |their )?shoulder|\bots\b/.test(s)) return 'shoulder';
  if (/screen|\bui\b|demo|capture|software|app\b|terminal|browser/.test(s)) return 'screen';
  if (/\bpov\b|point of view|first person|subjective/.test(s)) return 'pov';
  if (/drone|aerial|top ?down|overhead|bird|flat ?lay/.test(s)) return 'aerial';
  if (/title|text card|end card|end ?screen|slate|caption|logo|\bcta\b|super\b/.test(s)) return 'title';
  if (/two shot|2 shot|group shot/.test(s)) return 'two';
  if (/extreme close|\becu\b|\bxcu\b|macro|detail/.test(s)) return 'extreme';
  if (/medium close|\bmcu\b/.test(s)) return 'medium';
  if (/close|\bcu\b|head ?shot|face/.test(s)) return 'close';
  if (/insert|product|object|packshot|pack shot|cutaway|b ?roll/.test(s)) return 'insert';
  if (/anim|motion|graphic|chart|diagram|illustration|3d/.test(s)) return 'animation';
  if (/extreme wide|extreme long|\bews\b|\bxws\b|wide|establish|long shot|\bws\b|\bls\b|landscape|master/.test(s)) return 'wide';
  if (/full|\bfs\b|american|cowboy/.test(s)) return 'full';
  if (/medium|\bms\b|mid\b|waist|talking head|interview|piece to camera/.test(s)) return 'medium';
  return 'other';
}
