// The right-click menu of one of your own tabs in the desktop app, in the app's own look and language (the system's menu
// looked like nothing else here). The desktop app finds what is where you clicked (a link, a picture, selected words, a
// field, one of your highlights), sends the menu's items, and does what you pick (desktop/browser.cjs); the page goes
// away under the menu while it is open, a picture of it in its place (NativePage).
import { useRef, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpToLine,
  BookPlus,
  BrainCircuit,
  ClipboardPaste,
  Clock,
  Code,
  Copy,
  Download,
  Eraser,
  Feather,
  ExternalLink,
  GraduationCap,
  EyeOff,
  Highlighter,
  Image,
  ImageMinus,
  ImagePlus,
  Languages,
  Link,
  ListChecks,
  Maximize2,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Printer,
  Redo2,
  Repeat,
  RotateCw,
  Scissors,
  ScanText,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SpellCheck,
  Star,
  TextCursorInput,
  TextSelect,
  Undo2,
  VenetianMask,
  Video,
  Volume2,
  VolumeX,
  BellRing,
} from 'lucide-react';
import { BROWSING_KEY } from '@shared/browser';
import { ContextMenu, type MenuEntry } from '../pages/common/menus';
import type { PageMenuItem, PageMenuRequest } from './PageView';
import { langLabel } from './languages';
import { useSavePlace } from './SaveButton';
import { useBrowser } from './store';

/** Each item's icon and words, by its id. An item this does not know keeps the desktop app's own words. */
const KNOWN: Record<string, [ReactNode, string]> = {
  'open-link': [<Plus size={14} />, 'Open link in new tab'],
  'open-link-private': [<VenetianMask size={14} />, 'Open link in private tab'],
  'open-link-external': [<ExternalLink size={14} />, 'Open link in your default browser'],
  'copy-link': [<Link size={14} />, 'Copy link address'],
  'read-link-later': [<Clock size={14} />, 'Read link later'],
  'open-image': [<Image size={14} />, 'Open image in new tab'],
  'save-image-as': [<Download size={14} />, 'Save image as…'],
  'save-image-library': [<ImagePlus size={14} />, 'Save image'],
  'ask-image': [<Sparkles size={14} />, 'Ask about this image'],
  'image-copy-text': [<ScanText size={14} />, 'Copy text in image'],
  'image-translate': [<Languages size={14} />, 'Translate text in image'],
  'image-cutout': [<ImageMinus size={14} />, 'Remove background'],
  'image-upscale': [<Maximize2 size={14} />, 'Make larger'],
  'simplify-page': [<Feather size={14} />, 'Simpler words'],
  'check-claims': [<ListChecks size={14} />, 'Check claims'],
  'show-claim': [<ListChecks size={14} />, 'Show this check'],
  'quiz-page': [<GraduationCap size={14} />, 'Quiz me on this page'],
  'ai-give': [<BrainCircuit size={14} />, 'Add what Hydor knows'],
  'show-original': [<Languages size={14} />, 'Show original'],
  'copy-image': [<Copy size={14} />, 'Copy image'],
  'copy-image-address': [<Link size={14} />, 'Copy image address'],
  undo: [<Undo2 size={14} />, 'Undo'],
  redo: [<Redo2 size={14} />, 'Redo'],
  cut: [<Scissors size={14} />, 'Cut'],
  copy: [<Copy size={14} />, 'Copy'],
  paste: [<ClipboardPaste size={14} />, 'Paste'],
  'select-all': [<TextSelect size={14} />, 'Select all'],
  highlight: [<Highlighter size={14} />, 'Highlight'],
  'remove-highlight': [<Eraser size={14} />, 'Remove highlight'],
  back: [<ArrowLeft size={14} />, 'Back'],
  forward: [<ArrowRight size={14} />, 'Forward'],
  reload: [<RotateCw size={14} />, 'Reload'],
  bookmark: [<Star size={14} />, 'Bookmark this page'],
  'read-later': [<Clock size={14} />, 'Read this page later'],
  'watch-part': [<BellRing size={14} />, 'Watch this part…'],
  'watch-page': [<BellRing size={14} />, 'Watch this page…'],
  'check-product': [<ShieldCheck size={14} />, 'Check this product'],
  'download-all': [<Download size={14} />, 'Download everything…'],
  'fill-form': [<TextCursorInput size={14} />, 'Fill this form'],
  print: [<Printer size={14} />, 'Print…'],
  inspect: [<Code size={14} />, 'Inspect'],
  'no-suggestions': [<SpellCheck size={14} />, 'No suggestions'],
  'add-to-dictionary': [<BookPlus size={14} />, 'Add to dictionary'],
  'media-play': [<Play size={14} />, 'Play'],
  'media-pause': [<Pause size={14} />, 'Pause'],
  'media-mute': [<VolumeX size={14} />, 'Mute'],
  'media-unmute': [<Volume2 size={14} />, 'Unmute'],
  'media-loop': [<Repeat size={14} />, 'Loop'],
  'media-controls': [<SlidersHorizontal size={14} />, 'Show controls'],
  'media-pip': [<PictureInPicture2 size={14} />, 'Picture in picture'],
  'open-video': [<Video size={14} />, 'Open video in new tab'],
  'open-audio': [<Music size={14} />, 'Open audio in new tab'],
  'save-video': [<Download size={14} />, 'Save video as…'],
  'save-audio': [<Download size={14} />, 'Save audio as…'],
  'copy-video-address': [<Link size={14} />, 'Copy video address'],
  'copy-audio-address': [<Link size={14} />, 'Copy audio address'],
  'serp-never': [<EyeOff size={14} />, 'Never show this site'],
  'serp-first': [<ArrowUpToLine size={14} />, 'Show this site first'],
};

/** An item as the app's menus have it: its icon, its words in the app's language, and what a press does. */
function entry(it: PageMenuItem, pick: (id: string) => void, translated: boolean, saveTo: string | null): MenuEntry {
  if ('type' in it) return '-';
  const known = KNOWN[it.id];
  const a = it.args ?? {};
  // The words selected go in quotes, as they are; a suggested spelling is a word of the page's, never the app's.
  // Translate says "Show original" while the page is translated (or on its way), else the language it would be translated into.
  const label =
    it.id === 'search' && a.engine
      ? `Search ${a.engine} for “${a.text ?? ''}”`
      : it.id === 'ask'
        ? `Ask an agent about “${a.text ?? ''}”`
        : it.id === 'translate-selection'
          ? `Translate “${a.text ?? ''}”`
          : it.id === 'translate-page'
            ? translated
              ? 'Show original'
              : a.lang
                ? `Translate to ${langLabel(a.lang)}`
                : 'Translate page'
            : it.id === 'save-image-library'
              ? saveTo
                ? `Save image to ${saveTo}`
                : 'Save image'
              : (known?.[1] ?? it.label);
  const icon = it.id === 'search' ? <Search size={14} /> : it.id === 'ask' ? <Sparkles size={14} /> : it.id === 'translate-page' || it.id === 'translate-selection' ? <Languages size={14} /> : known?.[0];
  return { label, icon, disabled: !it.enabled, ...(it.checked !== undefined ? { checked: it.checked } : {}), asIs: it.id.startsWith('spell-'), run: () => pick(it.id) };
}

/**
 * The menu, open at the point clicked until something is picked (the desktop app does it) or Esc or a press outside closes
 * it: onPick hears which (null: none), once.
 */
export function PageMenu({ req, onPick, onDone }: { req: PageMenuRequest; onPick: (item: string | null) => void; onDone: () => void }) {
  const ended = useRef(false);
  const picked = useRef<string | null>(null);
  const done = useRef({ onPick, onDone });
  done.current = { onPick, onDone };
  // A press closes the menu first and runs the item right after (menus.tsx): its id is known by the time this ends it.
  const end = () => {
    if (ended.current) return;
    ended.current = true;
    queueMicrotask(() => {
      done.current.onPick(picked.current);
      done.current.onDone();
    });
  };
  // The tab it was opened on: whether its page is translated (or being translated) decides the words of Translate.
  const translated = useBrowser((s) => !!s.views[BROWSING_KEY]?.tabs.find((t) => t.id === req.target)?.translation && s.views[BROWSING_KEY]?.tabs.find((t) => t.id === req.target)?.translation?.state !== 'failed');
  // The project (or folder in it) Save uses (SaveButton.tsx) is where the picture goes.
  const where = useSavePlace();
  const saveTo = where.folder ?? where.name;
  const items = req.items.map((it) =>
    entry(
      it,
      (id) => {
        picked.current = id;
        end();
      },
      translated,
      saveTo,
    ),
  );
  // A little wider than the app's other menus: a page's items name what they act on ("Open link in your default browser").
  return <ContextMenu at={{ x: req.x, y: req.y }} items={items} onClose={end} title="Page" width={280} />;
}
