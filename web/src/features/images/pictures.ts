// The pictures of a reply, from the calls that made them (generate_image, edit_image, make_plot…): read from what each
// call answered, in the order they were made, with the calls still at work and those that made none.
import type { ToolItem } from '@shared/types';

export interface Pic {
  path: string;
  w?: number;
  h?: number;
}

/** A picture of a reply, with the call that made it, what was asked for and the model that made it. */
export interface ReplyPic extends Pic {
  call: string;
  prompt?: string;
  model?: string;
}

/** The saved images, from the tool's answer: one path per line (or "- " and one, as find_photos lists them), then "(width×height, size)" and, after it, what else the line says. */
export function picsOf(output?: string): Pic[] {
  const out: Pic[] = [];
  for (const line of (output ?? '').split('\n')) {
    const m = /^(?:- )?(\/.+?\.(?:png|jpe?g|webp|gif|svg|avif))(?= \(|:|$)(?: \((\d+)×(\d+)[^)]*\))?/i.exec(line.trim());
    if (m) out.push({ path: m[1], ...(m[2] ? { w: Number(m[2]), h: Number(m[3]) } : {}) });
  }
  return out;
}

/** What a call was asked to make: a picture's prompt, or a plot's or a drawing's request. */
export function promptOf(item: ToolItem): string | undefined {
  const i = (item.tool.input ?? {}) as { prompt?: unknown; request?: unknown };
  return typeof i.prompt === 'string' ? i.prompt : typeof i.request === 'string' ? i.request : undefined;
}

/** The shape a call was asked for ("16:9"): a picture's, or a plot's from its size in pixels. */
export function aspectOf(item: ToolItem): string | undefined {
  const i = (item.tool.input ?? {}) as { aspect_ratio?: unknown; width?: unknown; height?: unknown };
  if (typeof i.aspect_ratio === 'string') return i.aspect_ratio;
  return Number(i.width) > 0 && Number(i.height) > 0 ? `${Math.round(Number(i.width))}:${Math.round(Number(i.height))}` : undefined;
}

/** The model that made it, from the call's answer ("Made an image with <model> ($0.04)…"). */
export const modelOf = (output?: string): string | undefined => /with ([^\s:(]+)/.exec(output ?? '')?.[1];

export const isMaking = (item: ToolItem) => item.tool.status === 'running' || item.tool.status === 'pending' || item.tool.status === 'waiting';

/** A reply's pictures in the order they were made (one made again over itself, once, where it was made last), the calls at work, and those that made none. */
export function replyPictures(calls: ToolItem[]): { pics: ReplyPic[]; making: ToolItem[]; failed: ToolItem[] } {
  const pics = new Map<string, ReplyPic>();
  const making: ToolItem[] = [];
  const failed: ToolItem[] = [];
  for (const c of calls) {
    if (isMaking(c)) {
      making.push(c);
      continue;
    }
    const made = picsOf(c.tool.output);
    if (!made.length) failed.push(c);
    for (const p of made) {
      pics.delete(p.path);
      pics.set(p.path, { ...p, call: c.id, prompt: promptOf(c), model: modelOf(c.tool.output) });
    }
  }
  return { pics: [...pics.values()], making, failed };
}

/**
 * The shape (width over height) of the frame a reply's pictures show in, one after the other: their middle one, so the
 * frame keeps its size from one to the next and one odd picture does not change it for all. Neither very tall nor very flat.
 */
export function frameShape(pics: Pic[], asked?: string): number {
  const shapes = pics.flatMap((p) => (p.w && p.h ? [p.w / p.h] : [])).sort((a, b) => a - b);
  const m = /^(\d+):(\d+)$/.exec(asked ?? '');
  const shape = shapes.length ? shapes[Math.floor((shapes.length - 1) / 2)] : m && Number(m[2]) ? Number(m[1]) / Number(m[2]) : 4 / 3;
  return Math.max(0.8, Math.min(2.4, shape));
}
