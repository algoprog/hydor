// Another machine whose Hydor is older than this app. Its pages open here in this app's version (this server forwards
// their calls there), and they can need what that machine does not have yet: before 0.61 an older machine's start page
// came up empty. So opening it offers to update it first, from here, as its own Settings → General would (the calls go
// to that machine), and opens its pages once it is back with a version as new as this app's. Open anyway shows them as
// they are, for that version, in this tab. A page that stops working there (components/CrashGuard.tsx) offers the same.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CircleArrowUp, TriangleAlert } from 'lucide-react';
import { compareVersions } from '@shared/releases';
import type { UpdateState } from '@shared/types';
import { api, ApiError, post } from '../../lib/api';
import { live } from '../../lib/ws';
import { endBoot } from '../../lib/boot';
import { machineId, machinePath } from '../../lib/machine';
import { useMachines } from '../../lib/machines';
import { useApp } from '../../lib/store';
import { beforeRewrite, cannotUpdate, downloadOf, stepWords, UPDATE_PHASE, useUpdateProgress } from '../../lib/updates';
import { DownloadBar } from '../../components/DownloadBar';
import { holdDownloadNote } from '../../components/UpdateNotice';
import { Button, Throbber } from '../../components/ui';
import { BeforeRewrite } from './BeforeRewrite';

const KEY = () => `wa.oldMachine.${machineId}`;
const ASKED = () => `wa.oldMachine.asked.${machineId}`;

/** Whether Open anyway was picked in this tab for this machine at that version. */
export function openedAnyway(version: string): boolean {
  try {
    return !!machineId && sessionStorage.getItem(KEY()) === version;
  } catch {
    return false;
  }
}

/** Whether this tab asked this machine to update from this page while it had that version (a reload on the way keeps it). */
function askedAt(version: string): boolean {
  try {
    const v = machineId ? sessionStorage.getItem(ASKED()) : null;
    if (v && v !== version) sessionStorage.removeItem(ASKED());
    return v === version;
  } catch {
    return false;
  }
}

function markAsked(version: string | null) {
  try {
    if (!machineId) return;
    if (version) sessionStorage.setItem(ASKED(), version);
    else sessionStorage.removeItem(ASKED());
  } catch {}
}

/** What that machine says of its update, as an answer gives it (its update events tell the rest). */
function keep(u: UpdateState | null | undefined) {
  const boot = useApp.getState().boot;
  if (boot && u) useApp.getState().set({ boot: { ...boot, update: u } });
}

/**
 * `version`: that machine's; `own`: this app's. `error`: what stopped a page of it from drawing, when that is how it
 * came up (then Reload stands in for Open anyway).
 */
export function MachineOld({ version, own, error, onOpen }: { version: string; own: string; error?: string; onOpen?: () => void }) {
  useLayoutEffect(endBoot, []);
  // This page shows the update's download and restart itself: the corner's note of them stays away.
  useEffect(() => holdDownloadNote(), []);
  const self = useMachines((s) => s.self);
  const name = useMachines((s) => s.list.find((m) => m.id === machineId)?.name) ?? machineId ?? '';
  const update = useApp((s) => s.boot?.update);
  // One already under way (this page reloaded while it ran) shows how far it is, as does one asked for here that has
  // downloaded and waits.
  const [updating, setUpdating] = useState(() => {
    const u = useApp.getState().boot?.update;
    return !!u?.running || (!!u?.ready && askedAt(version));
  });
  const [problem, setProblem] = useState('');
  // The last update's time before this one, by that machine's clock: a different one is this update's outcome (opened
  // while one runs, the one before that).
  const before = useRef<number | undefined>(useApp.getState().boot?.update?.last?.at);
  // Update was pressed here: a version that machine has downloaded and keeps waiting is then installed at once.
  const asked = useRef(askedAt(version));
  // The waiting version this page asked that machine to install (once each).
  const installing = useRef('');
  const forget = () => {
    asked.current = false;
    markAsked(null);
  };

  // Once it is back with a version as new as this app's, or has restarted at all (its socket went, and it said hello
  // again: this server takes the socket back at once, before that machine answers): this page again, which opens its
  // pages or says what is still missing.
  useEffect(() => {
    if (!updating) return;
    const t = setInterval(() => {
      api<{ version?: string }>('/api/health')
        .then((h) => {
          if (h.version && compareVersions(h.version, own) >= 0) location.reload();
        })
        .catch(() => {});
    }, 3000);
    let gone = false;
    const offStatus = live.onStatus((up) => {
      if (!up) gone = true;
    });
    const offHello = live.on((e) => {
      if (e.t === 'hello' && gone) location.reload();
    });
    return () => {
      clearInterval(t);
      offStatus();
      offHello();
    };
  }, [updating, own]);

  // A desktop app's new version downloaded there and waiting while this page updates it, which happens when that
  // machine was downloading it by itself: asking what is out starts such a download, and an older Hydor there refuses
  // Update while it runs (a newer one joins it). It would wait for its minute's notice, or after Later or on the .deb
  // for someone there: asked here, it installs now. Not asked here, one counting down is left to install by itself,
  // and one that waits is offered with Update again (which installs it at once).
  useEffect(() => {
    const r = update?.ready;
    if (!updating || !r || update?.running) return;
    if (!asked.current) {
      if (r.installIn == null) setUpdating(false);
      return;
    }
    const id = `${r.version}@${r.at}`;
    if (installing.current === id) return;
    installing.current = id;
    post<{ update: UpdateState | null }>('/api/update/install')
      .then((x) => keep(x.update))
      .catch((e) => {
        // Installing already, by itself or for someone else: followed as it is.
        if (e instanceof ApiError && e.status === 409) return;
        setUpdating(false);
        forget();
        setProblem(`${(e as Error).message}. Update Hydor on ${name} itself, or open it anyway.`);
      });
  }, [updating, update, name]);

  // An update that ended without restarting into a new enough version, as that machine tells it (its update events).
  useEffect(() => {
    if (!updating || !update || update.running || update.ready) return;
    const last = update.last;
    if (!last || last.at === before.current) return;
    setUpdating(false);
    forget();
    if (!last.ok) setProblem(`The update did not work: ${last.error ?? 'it gave no reason'}`);
    else if (last.needsRestart) setProblem(`It has the new version: restart Hydor on ${name} to use it.`);
    else setProblem(`It is already as new as where it updates from (${version}): update Hydor there itself, or open it anyway.`);
  }, [updating, update, name, version]);

  const start = async () => {
    setProblem('');
    before.current = update?.last?.at;
    asked.current = true;
    markAsked(version);
    setUpdating(true);
    try {
      // What is out now, so that it gets the newest (a desktop app downloads the newest release). No answer at all: it
      // was not installed from git with an upstream, and has nowhere to update from.
      const checked = await post<{ update: UpdateState | null }>('/api/update-check').catch(() => undefined);
      if (checked && !checked.update) {
        setUpdating(false);
        forget();
        return setProblem(`${name} has nowhere to update from by itself (it was not installed from git with an upstream): update Hydor there, or open it anyway.`);
      }
      // The check may know of an earlier update the page did not: that one is not this one's outcome.
      if (checked?.update?.last) before.current = checked.update.last.at;
      keep(checked?.update);
      // An older Hydor there refuses while an update runs (409), as the download the check may have just started by
      // itself: this page follows that one, and installs what it downloads (above).
      const started = await post<{ update: UpdateState | null }>('/api/update').catch((e) => {
        if (e instanceof ApiError && e.status === 409) return undefined;
        throw e;
      });
      keep(started?.update);
    } catch (e) {
      setUpdating(false);
      forget();
      setProblem(`${(e as Error).message}. Update Hydor on ${name} itself, or open it anyway.`);
    }
  };
  const openAnyway = () => {
    try {
      if (machineId) sessionStorage.setItem(KEY(), version);
    } catch {}
    onOpen?.();
  };

  // A desktop app that cannot replace itself where it is says why, and is updated there.
  const stuck = update && update.kind === 'app' && !update.canRestart ? cannotUpdate(update) : '';
  const running = update?.running;
  const d = downloadOf(update);
  // A copy from git updating: how far it has got (an older Hydor there says nothing of it: estimated from its phase).
  const g = useUpdateProgress(update);
  // Its last update (this one, or one before, by itself too) could not fast-forward past Hydor's rewritten history.
  const rewrite = !updating && !!update?.last && !update.last.ok && beforeRewrite(version, update.last.error);
  return (
    <div className="flex h-full min-h-0 flex-1 items-center justify-center overflow-y-auto bg-bg p-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-panel p-6">
        <div className="flex items-center gap-2.5">
          {error ? <TriangleAlert size={18} className="text-warn" /> : <CircleArrowUp size={18} className="text-accent" />}
          <h1 className="text-[16.5px] font-semibold">{error ? 'This page stopped working' : `${name} has an older Hydor`}</h1>
        </div>
        <p className="mt-2 text-[13.5px] leading-relaxed text-fg-2">
          {`${name} has version ${version}, and this app ${own}. Its pages open here in this app's version, and some can stop working with an older one. Update it from here: it takes a few minutes, and agents working there carry on.`}
        </p>
        {error && (
          <p className="mt-2 break-words font-mono text-[12px] leading-relaxed text-fg-3" translate="no">
            {error}
          </p>
        )}
        {stuck && <p className="mt-2 text-[13px] leading-relaxed text-warn">{stuck}</p>}
        {problem && <p className="mt-2 text-[13px] leading-relaxed text-warn">{problem}</p>}
        {rewrite && <BeforeRewrite name={name} />}
        {updating && d && !d.checking && (
          <div className="mt-3 text-[13px] text-fg-2">
            <p className="flex items-center gap-2">
              <span>{d.to ? `Downloading Hydor ${d.to}` : 'Downloading the new version'}</span>
              <span className="tnum text-fg-3">{`${Math.round(d.share * 100)}%`}</span>
            </p>
            <DownloadBar share={d.share} className="mt-2" />
          </div>
        )}
        {updating && g && running && (
          <div className="mt-3 text-[13px] text-fg-2">
            <p className="flex items-center gap-2">
              <span>{UPDATE_PHASE[running.phase]}</span>
              <span className="tnum text-fg-3">{`${Math.round(g.share * 100)}%`}</span>
            </p>
            <DownloadBar share={g.share} label="Update" className="mt-2" />
            {stepWords(g) && <p className="tnum mt-1.5 text-[12.5px] text-fg-3">{stepWords(g)}</p>}
          </div>
        )}
        {updating && !g && !(d && !d.checking) && (
          <p className="mt-3 flex items-center gap-2 text-[13px] text-fg-2">
            <Throbber className="shrink-0 text-fg-3" />
            {d
              ? 'Checking the new version'
              : running
                ? update?.kind === 'app' && running.phase === 'restart'
                  ? 'Opening the new version, this page reconnects by itself'
                  : UPDATE_PHASE[running.phase]
                : update?.ready
                  ? 'Opening the new version, this page reconnects by itself'
                  : 'Starting the update'}
            …
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          {!stuck && (
            <Button variant="primary" disabled={updating} onClick={start}>
              Update {name}
            </Button>
          )}
          {error ? (
            <Button variant="secondary" onClick={() => location.reload()}>
              Reload
            </Button>
          ) : (
            <Button variant="secondary" disabled={updating} onClick={openAnyway}>
              Open anyway
            </Button>
          )}
          <Button variant="ghost" onClick={() => (location.href = machinePath(null))}>
            Open {self?.host ?? 'the main machine'}
          </Button>
        </div>
      </div>
    </div>
  );
}
