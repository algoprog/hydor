// Portable memory backups, shared by Settings and a project's menu.
import { useEffect, useRef, useState } from 'react';
import { isGroup, type Space, type SpaceView } from '@shared/spaces';
import { Button, Dialog, inputCls } from '../../components/ui';
import { tr } from '../../i18n/runtime';
import { LOCALE } from '../../i18n/locale';
import { api, post } from '../../lib/api';
import { mu } from '../../lib/machine';
import { emitFeatureEvent } from '../../lib/featureEvents';
import { saveBlob } from '../pages/exportFile';
import { reloadState } from './common';

type Project = { id: string; name: string; folder: string };
type Group = { key: string; name: string; entries: number; wikiFiles: number; suggestedProject?: string };
type Preview = { groups: Group[]; projects: Project[]; personal: { entries: number; wikiFiles: number } };
type Result = { added: number; skipped: number; wikisRestored: number; wikiConflicts: string[] };
const MAX_FILE = 64 * 1024 * 1024;
const SKIP = 'skip';
const number = (n: number) => n.toLocaleString(LOCALE);

export function MemoryBackupDialog({ open, onClose, project }: { open: boolean; onClose: () => void; project?: { id: string; name: string } }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [exportProject, setExportProject] = useState('');
  const [backup, setBackup] = useState<unknown>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [source, setSource] = useState('');
  const [personal, setPersonal] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    if (!open) { generation.current++; return; }
    const run = ++generation.current;
    setExportProject(project?.id ?? '');
    setBackup(null); setPreview(null); setMapping({}); setSource(''); setPersonal(false); setResult(null); setError(''); setBusy(false); setProjects([]);
    if (!project) api<{ spaces: SpaceView[] }>('/api/projects').then(
      (r) => { if (generation.current === run) setProjects(r.spaces.filter((s) => !isGroup(s)).map((s) => ({ id: s.id, name: s.name, folder: s.folder ?? '' }))); },
      () => { if (generation.current === run) setError(tr('Could not load projects. Please try again.')); },
    );
    return () => { generation.current++; };
  }, [open, project?.id]);

  const fail = (message: string, e: unknown) => setError(`${message} ${e instanceof Error ? e.message : ''}`.trim());
  const download = async () => {
    const run = generation.current;
    setBusy(true); setError('');
    try {
      const id = project?.id ?? exportProject;
      const response = await fetch(mu(`/api/memory/export?format=bundle${id ? `&project=${encodeURIComponent(id)}` : ''}`), { credentials: 'same-origin' });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || `${response.status} ${response.statusText}`);
      }
      // Older machines serve the regular notes export for an unknown format.
      const name = /filename="(hydor-memory-backup-[\w.-]+\.json)"/i.exec(response.headers.get('content-disposition') ?? '')?.[1];
      if (!name) throw new Error(tr('Update Hydor there first'));
      const blob = await response.blob();
      if (generation.current === run) saveBlob(blob, name);
    } catch (e) { if (generation.current === run) fail(tr('Could not download the memory backup.'), e); }
    finally { if (generation.current === run) setBusy(false); }
  };
  const choose = async (file?: File) => {
    const run = ++generation.current;
    setBackup(null); setPreview(null); setMapping({}); setSource(''); setPersonal(false); setResult(null); setError('');
    if (!file) return;
    if (file.size > MAX_FILE) { setError(tr('This backup is too large. Choose a JSON file smaller than 64 MiB.')); return; }
    if (!file.name.toLowerCase().endsWith('.json')) { setError(tr('Choose a JSON backup file.')); return; }
    setBusy(true);
    try {
      let data: unknown;
      try { data = JSON.parse(await file.text()); } catch { throw new Error(tr('The file is not valid JSON.')); }
      const p = await post<Preview>('/api/memory/import/preview', { backup: data });
      if (generation.current !== run) return;
      setBackup(data); setPreview(p);
      setMapping(Object.fromEntries(p.groups.flatMap((g) => g.suggestedProject ? [[g.key, g.suggestedProject]] : [])));
      setSource(p.groups.length === 1 ? p.groups[0].key : p.groups.find((g) => g.suggestedProject === project?.id)?.key ?? '');
      setPersonal(!project && (p.personal.entries > 0 || p.personal.wikiFiles > 0));
    } catch (e) { if (generation.current === run) fail(tr('Could not preview the memory backup.'), e); }
    finally { if (generation.current === run) setBusy(false); }
  };
  const createProject = async (group: Group) => {
    const run = generation.current;
    setBusy(true);
    setError('');
    try {
      const { id, name, folder } = await post<Space>('/api/projects', { name: group.name });
      if (generation.current !== run) return;
      setPreview((p) => p && { ...p, projects: [...p.projects, { id, name, folder }] });
      setMapping((m) => ({ ...m, [group.key]: id }));
    } catch (e) {
      if (generation.current === run) fail(tr('Could not create the destination project.'), e);
    } finally {
      if (generation.current === run) setBusy(false);
    }
  };
  const restore = async () => {
    if (!preview || !backup) return;
    const run = generation.current;
    setBusy(true); setError('');
    try {
      const destinations = project ? Object.fromEntries(preview.groups.map((g) => [g.key, g.key === source ? project.id : null])) : mapping;
      const r = await post<Result>('/api/memory/import', { backup, projects: destinations, personal: project ? false : personal });
      void reloadState();
      emitFeatureEvent('memory', { data: null });
      for (const id of new Set(Object.values(destinations).filter((v): v is string => !!v))) emitFeatureEvent('wiki', { data: { space: id } });
      if (!project && personal) emitFeatureEvent('wiki', { data: { space: null } });
      if (generation.current !== run) return;
      setResult(r); setPreview(null); setBackup(null);
    } catch (e) { if (generation.current === run) fail(tr('Could not restore the memory backup.'), e); }
    finally { if (generation.current === run) setBusy(false); }
  };
  const canRestore = !!preview && (project ? !!source : preview.groups.every((g) => Object.hasOwn(mapping, g.key)) && (personal || Object.values(mapping).some(Boolean)));
  return (
    <Dialog open={open} onClose={onClose} title="Memory backup" label={tr('Memory backup')} width={600}>
      <div className="space-y-6">
        <section className="space-y-3" aria-labelledby="memory-backup-export">
          <h3 id="memory-backup-export" className="text-sm font-semibold">Export</h3>
          <label className="block text-sm" htmlFor="memory-backup-project">Project</label>
          <select id="memory-backup-project" className={`${inputCls} w-full`} value={project?.id ?? exportProject} disabled={!!project || busy} onChange={(e) => setExportProject(e.target.value)}>
            {project ? <option value={project.id} translate="no">{project.name}</option> : <>
              <option value="">All projects</option>
              {projects.map((p) => <option key={p.id} value={p.id} translate="no">{p.name} ({p.folder})</option>)}
            </>}
          </select>
          {!project && !exportProject && <p className="text-sm text-fg-2">Includes personal memory and the shared wiki.</p>}
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => void download()}>Download backup</Button>
        </section>
        <section className="space-y-3 border-t border-line pt-4" aria-labelledby="memory-backup-restore">
          <h3 id="memory-backup-restore" className="text-sm font-semibold">Restore</h3>
          <p className="text-sm text-fg-2">Choose a backup to preview its contents and destinations before restoring.</p>
          <label className="block text-sm" htmlFor="memory-backup-file">Backup JSON file</label>
          <input
            id="memory-backup-file"
            type="file"
            accept=".json,application/json"
            disabled={busy}
            className="block w-full text-sm text-fg-2 file:mr-2 file:rounded-lg file:border file:border-line file:bg-bg-2 file:px-2.5 file:py-1.5 file:text-fg"
            onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }}
          />
          {preview && <div className="space-y-4">
            {project ? <div className="space-y-2">
              <label className="block text-sm" htmlFor="memory-backup-source">{tr(`Backup project to restore into ${project.name}`)}</label>
              <select id="memory-backup-source" className={`${inputCls} w-full`} value={source} disabled={busy} onChange={(e) => setSource(e.target.value)}>
                <option value="">Choose a backup project</option>
                {preview.groups.map((g) => <option key={g.key} value={g.key} translate="no">{g.name} · {tr(`${number(g.entries)} notes`)} · {tr(`${number(g.wikiFiles)} wiki files`)}</option>)}
              </select>
            </div> : <div className="space-y-3">{preview.groups.map((g, i) => <div key={g.key} className="space-y-1">
              <label htmlFor={`memory-destination-${i}`} className="block text-sm">
                <span translate="no">{g.name}</span> · {tr(`${number(g.entries)} notes`)} · {tr(`${number(g.wikiFiles)} wiki files`)}
              </label>
              <div className="flex flex-wrap gap-2">
                <select
                  id={`memory-destination-${i}`}
                  className={`${inputCls} min-w-0 flex-1`}
                  value={Object.hasOwn(mapping, g.key) ? mapping[g.key] ?? SKIP : ''}
                  disabled={busy}
                  onChange={(e) => setMapping((m) => ({ ...m, [g.key]: e.target.value === SKIP ? null : e.target.value }))}
                >
                  <option value="" disabled>Choose a destination project</option>
                  <option value={SKIP}>Skip this project</option>
                  {preview.projects.map((p) => <option key={p.id} value={p.id} translate="no">{p.name} ({p.folder})</option>)}
                </select>
                {!Object.hasOwn(mapping, g.key) && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void createProject(g)}>Create project</Button>}
              </div>
            </div>)}</div>}
            {!project && (preview.personal.entries > 0 || preview.personal.wikiFiles > 0) && (
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={personal} disabled={busy} onChange={(e) => setPersonal(e.target.checked)} />
                <span>Restore personal memory and shared wiki · {tr(`${number(preview.personal.entries)} notes`)} · {tr(`${number(preview.personal.wikiFiles)} wiki files`)}</span>
              </label>
            )}
            <Button size="sm" disabled={busy || !canRestore} onClick={() => void restore()}>Restore memory</Button>
          </div>}
          {result && (
            <div role="status" className="space-y-2 text-sm">
              <p>{tr(`${number(result.added)} notes added`)} · {tr(`${number(result.skipped)} notes skipped`)} · {tr(`${number(result.wikisRestored)} wikis restored`)}</p>
              {result.wikiConflicts.length > 0 && (
                <>
                  <p>Wikis skipped</p>
                  <ul className="list-inside list-disc">
                    {result.wikiConflicts.map((message, i) => <li key={i} translate="no" className="break-words">{message}</li>)}
                  </ul>
                </>
              )}
            </div>
          )}
          {busy && <p role="status" className="text-sm text-fg-2">Working…</p>}
          {error && <p role="alert" className="text-sm text-err break-words">{error}</p>}
        </section>
      </div>
    </Dialog>
  );
}
