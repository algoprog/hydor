// The Inbox's Suggestions: a few cards a day on what to pick up, what changed, what is new that bears on your work and what you
// said you would do. Each has Do it (a session in the right folder with a message ready, to read and change before it is sent),
// Open, Snooze and Not useful. Before the person turned suggestions on, one card offers them (once). Nothing here sends anything.
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, BellRing, Clock, Lightbulb, ListChecks, Newspaper, Play, ThumbsDown, type LucideIcon } from 'lucide-react';
import type { Suggestion, SuggestionKind } from '@shared/suggestions';
import { KIND_LABEL } from '@shared/suggestions';
import { Badge, Button, inputCls, MenuItem, Popover } from '../../components/ui';
import { post } from '../../lib/api';
import { timeAgo } from '../../lib/format';
import { go, goFull } from '../../lib/nav';
import { toastError } from '../../lib/store';
import { answerSuggestion, useSuggestions } from './state';

const ICON: Record<SuggestionKind, LucideIcon> = { pickup: Play, 'heads-up': BellRing, related: Newspaper, reminder: Clock };

/** The address of the start page with the card's message in its box and its folder picked; nothing is sent until the person sends it. */
export function doItAddress(c: Pick<Suggestion, 'prompt' | 'title' | 'cwd'>): string {
  const q = new URLSearchParams();
  q.set('prompt', c.prompt || c.title);
  if (c.cwd) q.set('cwd', c.cwd);
  return `/?${q}`;
}

function Card({ c }: { c: Suggestion }) {
  const Icon = ICON[c.kind];
  const snoozeRef = useRef<HTMLButtonElement>(null);
  const [snooze, setSnooze] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const open = () => {
    // A page outside the app opens before anything is awaited, so the browser lets it.
    if (c.link) window.open(c.link, '_blank', 'noopener,noreferrer');
    else if (c.path) goFull(c.path);
    void answerSuggestion(c.id, { action: 'open' });
  };
  const doIt = async () => {
    await answerSuggestion(c.id, { action: 'do' });
    go(doItAddress(c));
  };
  return (
    <div className="rounded-xl border border-line bg-panel px-3.5 py-3">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0 text-fg-3">
          <Icon size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <Badge tone="neutral">{KIND_LABEL[c.kind]}</Badge>
            <span className="shrink-0 text-[12px] text-fg-3">{timeAgo(c.at)}</span>
          </div>
          <div translate="no" className="mt-1 text-[13.5px] font-medium">
            {c.title}
          </div>
          <div translate="no" className="mt-0.5 text-[12.5px] text-fg-2">
            {c.why}
          </div>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pl-7">
        {c.prompt && (
          <Button size="sm" variant="primary" icon={<Play size={13} />} onClick={() => void doIt()}>
            Do it
          </Button>
        )}
        {(c.path || c.link) && (
          <Button size="sm" variant="secondary" icon={<ArrowUpRight size={14} />} onClick={open}>
            Open
          </Button>
        )}
        <Button ref={snoozeRef} size="sm" variant="ghost" icon={<Clock size={13} />} onClick={() => setSnooze((o) => !o)}>
          Snooze
        </Button>
        <Popover anchor={snoozeRef} open={snooze} onClose={() => setSnooze(false)} width={200}>
          <MenuItem onClick={() => (setSnooze(false), void answerSuggestion(c.id, { action: 'snooze', until: 'tomorrow' }))}>Until tomorrow</MenuItem>
          <MenuItem onClick={() => (setSnooze(false), void answerSuggestion(c.id, { action: 'snooze', until: 'week' }))}>Until next week</MenuItem>
        </Popover>
        <Button size="sm" variant="ghost" icon={<ThumbsDown size={13} />} onClick={() => setWhy(why === null ? '' : null)}>
          Not useful
        </Button>
      </div>
      {why !== null && (
        <form
          className="mt-2 flex items-center gap-1.5 pl-7"
          onSubmit={(e) => {
            e.preventDefault();
            void answerSuggestion(c.id, { action: 'dismiss', reason: why.trim() || undefined });
          }}
        >
          <input autoFocus value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} placeholder="Why? (optional)" aria-label="Why it is not useful" className={`${inputCls} min-w-0 flex-1`} />
          <Button size="sm" type="submit">
            Done
          </Button>
        </form>
      )}
    </div>
  );
}

/** Offered once, while suggestions are off: what they are, what they cost, and a way to say no for good. */
function Offer() {
  const s = useSuggestions((x) => x.state)!;
  const [busy, setBusy] = useState(false);
  const answer = async (a: 'accepted' | 'declined') => {
    setBusy(true);
    try {
      await post('/api/suggestions/offer', { answer: a });
    } catch (e) {
      toastError(e);
    }
    await useSuggestions.getState().load();
    setBusy(false);
  };
  return (
    <div className="rounded-xl border border-line bg-panel px-3.5 py-3">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0 text-fg-3">
          <Lightbulb size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-medium">Get a few suggestions each weekday morning?</div>
          <div className="mt-0.5 text-[12.5px] text-fg-2">Cards here on what to pick up, what changed, what is new that bears on your work, and what you said you would do, each with a message ready to send. They are worked out on this computer from your sessions, runs, jobs and memory; one question goes to the helper model. Nothing starts without you.</div>
          <div className="mt-1 text-[12px] text-fg-3">{s.costNote}</div>
          <div className="mt-2.5 flex items-center gap-1.5">
            <Button size="sm" disabled={busy} onClick={() => void answer('accepted')}>
              Turn on
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void answer('declined')}>
              Not now
            </Button>
            <span className="text-[12px] text-fg-3">You can change this in Settings → Inbox.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The Suggestions section of the Inbox page; nothing at all while there is nothing to show or offer. */
export function SuggestionCards() {
  const s = useSuggestions((x) => x.state);
  const running = useSuggestions((x) => x.running);
  useEffect(() => {
    void useSuggestions.getState().load();
  }, []);
  if (!s) return null;
  if (s.offer) return <Offer />;
  if (!s.settings.on && !s.items.length) return null;
  return (
    <section data-tip="suggestions" className="space-y-3">
      <h3 className="flex items-center gap-1.5 px-1 text-[13px] font-medium">
        <ListChecks size={14} className="text-fg-3" />
        Suggestions
        <span className="font-normal text-fg-3">{running ? '· looking through your work…' : s.items.length ? '· from your recent work' : ''}</span>
      </h3>
      {s.items.map((c) => (
        <Card key={c.id} c={c} />
      ))}
      {!s.items.length && !running && (
        <div className="rounded-xl border border-dashed border-line px-3.5 py-3 text-[12.5px] text-fg-3">
          {s.last?.note && s.last.made === 0 ? `${s.last.note} ` : 'No suggestions right now. '}
          {s.settings.on ? `The next pass runs on weekday mornings at ${s.settings.time}.` : ''}
        </div>
      )}
    </section>
  );
}
