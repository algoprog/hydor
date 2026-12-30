// A web app's card on the Apps page: the same card as every other app there, its line saying it is a web app and how it
// stands, with who can open it (or, with technical details on, what it is made of) under it, and Open.
import { AppWindow } from 'lucide-react';
import type { WebApp } from '@shared/webapps';
import { tr } from '../../i18n/runtime';
import { go } from '../../lib/nav';
import { useUI } from '../../lib/store';
import { AppIcon } from '../apps/AppIcon';
import { Act, Does, Tile } from '../apps/Tile';
import { openWebApp, webAppPath } from './api';
import { reachWords, shortState } from './simple/plain';
import { useBeingMade } from './simple/sessions';
import { readable, statusOf } from './status';

/** What an app is made of, in a few words: who signs people in, its database, the services it calls. */
export function ownWords(a: WebApp): string {
  const s = a.shape;
  const calls = [s.services.ai && tr('a model'), s.services.embed && tr('search by meaning'), s.services.mail && tr('mail')].filter(Boolean);
  return [s.signIn === 'hydor' ? tr('Sign-in by Hydor') : tr('Its own accounts'), s.database ? (s.database.sqlite ? 'SQLite' : s.database.file) : '', calls.length ? calls.join(', ') : ''].filter(Boolean).join(' · ');
}

export function WebAppCard({ a, first }: { a: WebApp; first?: boolean }) {
  const technical = useUI((s) => s.technicalDetails);
  const making = useBeingMade(a);
  const st = technical ? statusOf(a) : shortState(a, making);
  const canOpen = readable(a) && (a.build.exists || a.mode?.runsAs === 'dev') && a.build.state !== 'building';
  // What is wrong with its files, as the server says it, is for those who asked for technical details.
  const about = !technical ? reachWords(a) : st.label === 'Being made' ? tr('Its agent is building it') : !readable(a) ? a.shape.problem : ownWords(a);
  return (
    <Tile
      icon={<AppIcon icon="app-window" color="indigo" size={40} />}
      name={a.name}
      own
      what={
        <>
          <AppWindow size={13} aria-hidden className="shrink-0" />
          <span translate="no" className="truncate">
            {tr('Web app')} · {tr(st.label)}
          </span>
        </>
      }
      tone={st.tone === 'err' ? 'err' : undefined}
      about={about}
      action={canOpen ? <Act onClick={() => void openWebApp(a.id)}>Open</Act> : <Does>Details</Does>}
      first={first}
      onOpen={() => go(webAppPath(a.id))}
    />
  );
}
