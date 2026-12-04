// A YouTube video's captions, for Quiz me. The player's own caption addresses answer 200 with an empty body unless the request
// carries a token bound to the video, so the page script does what Firefox's own page extractor does: read the transcript
// segments if the panel is open, else press the page's own **Show transcript** button, wait up to three seconds for the
// segments, read their text and times, and close the panel again. That button is the only thing it presses. No button, no
// captions to read. YouTube changes these names often: every one of them is in SELECTORS below, and
// youtube-transcript-test.ts reads a page of each generation.
import { HttpError } from '../../auth.ts';
import { youtubeWatchId } from '../../../shared/youtube.ts';
import type { JobContext } from './job.ts';
import { transcriptPassages, type Passage, type TranscriptLine } from './passages.ts';

export const SELECTORS = {
  /** The newer segments, and where each keeps its time and its words. */
  segmentNew: 'transcript-segment-view-model',
  timeNew: '.ytwTranscriptSegmentViewModelTimestamp',
  textNew: 'span[role="text"]',
  /** The older segments. */
  segmentOld: 'ytd-transcript-segment-renderer',
  timeOld: '.segment-timestamp',
  textOld: '.segment-text',
  /** The button under the video's description that opens the transcript (its label changes with the language, so not by it). */
  show: 'ytd-video-description-transcript-section-renderer button',
  /** The panel a segment sits in (found from the segment: its target id has changed more than once), and its close button. */
  panel: 'ytd-engagement-panel-section-list-renderer',
  close: '#visibility-button button',
} as const;

/** How long the script waits for the segments after pressing the button (ms). */
export const WAIT_MS = 3000;

export type TranscriptRead = { state: 'ok'; lines: TranscriptLine[] } | { state: 'none' };

/** The expression the tab evaluates: what a transcript read is, as TranscriptRead. */
export function transcriptScript(waitMs: number = WAIT_MS): string {
  return `(async () => {
  const S = ${JSON.stringify(SELECTORS)};
  const seconds = (t) => {
    const parts = String(t || '').trim().split(':').map((x) => Number(x));
    if (!parts.length || parts.length > 3 || parts.some((x) => !Number.isFinite(x))) return null;
    return parts.reduce((a, x) => a * 60 + x, 0);
  };
  const words = (el) => (el ? (el.textContent || '').replace(/\\s+/g, ' ').trim() : '');
  const read = () => {
    const lines = [];
    const take = (segment, time, text) => {
      for (const el of document.querySelectorAll(segment)) {
        const t = words(el.querySelector(text));
        if (t) lines.push({ start: seconds(words(el.querySelector(time))) ?? 0, text: t });
      }
    };
    take(S.segmentNew, S.timeNew, S.textNew);
    if (!lines.length) take(S.segmentOld, S.timeOld, S.textOld);
    return lines;
  };
  let lines = read();
  let opened = false;
  if (!lines.length) {
    const button = document.querySelector(S.show);
    if (!button) return { state: 'none' };
    button.click();
    opened = true;
    const end = Date.now() + ${Math.max(0, Math.floor(waitMs))};
    while (!lines.length && Date.now() < end) {
      await new Promise((r) => setTimeout(r, 100));
      lines = read();
    }
  }
  if (opened) {
    const seg = document.querySelector(S.segmentNew) || document.querySelector(S.segmentOld);
    const panel = seg && seg.closest(S.panel);
    const close = panel && panel.querySelector(S.close);
    if (close) close.click();
  }
  return lines.length ? { state: 'ok', lines } : { state: 'none' };
})()`;
}

/** A page's title without YouTube's own tail. */
export const videoTitle = (title: string) => title.replace(/\s*[-–]\s*YouTube\s*$/i, '').replace(/^\(\d+\)\s*/, '').trim();

/** Whether a tab is on a YouTube watch page. */
export const isVideoTab = (tab: { url: string }) => youtubeWatchId(tab.url) !== null;

/** The video's captions as passages of about 45 seconds, each with its start. */
export async function videoOf(ctx: Pick<JobContext, 'page'>, tab: { title: string }): Promise<{ passages: Passage[]; title: string; lang: string }> {
  const read = await ctx.page<TranscriptRead | null>(transcriptScript());
  if (!read || read.state !== 'ok' || !read.lines.length) throw new HttpError(409, 'This video has no captions to read');
  return { passages: transcriptPassages(read.lines), title: videoTitle(tab.title), lang: '' };
}
