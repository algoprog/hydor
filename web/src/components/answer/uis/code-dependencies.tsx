// The dependencies card (code.tsx's `dependencies`): a project's packages with the version in use and the latest, how big
// the jump is, licences, vulnerabilities with their fixes, breaking changes to read, filters, an order by urgency, and the
// command that upgrades each package or all the safe ones (version-math.ts).
import { useMemo } from 'react';
import { ShieldAlert, TriangleAlert } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { fill } from './data-math';
import { relativeParts, parseStamp, toMs } from './timestamp-math';
import { highest, isEdit, jumpOf, managerOf, safeTarget, severityOf, upgradeLines, urgency, type Jump, type Manager, type Pkg, type Severity } from './version-math';
import { LOCALE } from '../../../i18n/locale';
import { arr, Card, Chip, Copy, Head, isObj, LinkOut, Md, More, NameLink, Seg, str, textOf, TONE_FILL, useKept, webLink, yes, type Data, type Tone } from '../kit';

interface Vuln {
  id: string;
  severity: Severity | null;
  title: string;
  url: string;
  fixedIn: string;
}

interface Dep extends Pkg {
  url: string;
  license: string;
  released: string;
  note: string;
  vulnList: Vuln[];
  breaking: { text: string; url: string }[];
  jump: Jump;
  target: string | null;
  fixedIn: string;
}

const SEV_TONE: Record<Severity, Tone> = { critical: 'bad', high: 'bad', medium: 'warn', low: 'info' };
const SEV_WORD: Record<Severity, () => string> = { critical: () => tr('Critical'), high: () => tr('High'), medium: () => tr('Medium'), low: () => tr('Low') };
const JUMP_UI: Record<Jump, { tone: Tone; word: () => string }> = {
  major: { tone: 'warn', word: () => tr('Major') },
  'zero-minor': { tone: 'warn', word: () => tr('0.x minor: may break') },
  minor: { tone: 'info', word: () => tr('Minor') },
  patch: { tone: 'good', word: () => tr('Patch') },
  none: { tone: 'neutral', word: () => tr('Up to date') },
  ahead: { tone: 'neutral', word: () => tr('Ahead of latest') },
  unknown: { tone: 'neutral', word: () => tr('Version unclear') },
};

function ageOf(date: string): string {
  const s = parseStamp(date);
  if (!s) return '';
  const { value, unit } = relativeParts(toMs(s.ns) - Date.now());
  try {
    return new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' }).format(value, unit);
  } catch {
    return '';
  }
}

function depsOf(data: Data): Dep[] {
  return arr(data.packages ?? data.dependencies ?? data.items)
    .filter(isObj)
    .slice(0, 80)
    .map((p) => {
      const vulnList = arr(p.vulnerabilities ?? p.vulns ?? p.advisories)
        .map((v) => (isObj(v) ? v : { id: v }))
        .map((v): Vuln => ({ id: textOf(v, 'id', 'cve', 'ghsa'), severity: severityOf(v.severity), title: textOf(v, 'title', 'summary', 'description'), url: webLink(v.url ?? v.link), fixedIn: textOf(v, 'fixed_in', 'fixed', 'patched', 'fix') }))
        .filter((v) => v.id || v.title);
      const rawBreaking = p.breaking ?? p.breaking_changes;
      const breaking = (Array.isArray(rawBreaking) ? rawBreaking : rawBreaking ? [rawBreaking] : [])
        .map((b) => (isObj(b) ? b : /^https?:/i.test(str(b)) ? { url: b } : { text: b }))
        .map((b) => ({ text: textOf(b, 'text', 'title', 'label', 'note'), url: webLink(b.url ?? b.link) }))
        .filter((b) => b.text || b.url);
      const base: Pkg = { name: textOf(p, 'name', 'package') || '?', current: textOf(p, 'current', 'version', 'installed'), latest: textOf(p, 'latest', 'newest', 'available'), dev: yes(p.dev) || /dev/i.test(str(p.type ?? p.scope)), deprecated: yes(p.deprecated), vulns: vulnList.map((v) => ({ severity: v.severity, fixedIn: v.fixedIn })) };
      const latest = base.latest || base.current;
      return { ...base, latest, url: webLink(p.url ?? p.link), license: str(p.license), released: str(p.released ?? p.latest_released ?? p.date), note: str(p.note), vulnList, breaking, jump: jumpOf(base.current, latest), target: safeTarget({ ...base, latest }), fixedIn: highest(vulnList.map((v) => v.fixedIn)) };
    });
}

const isOutdated = (d: Dep) => d.jump !== 'none' && d.jump !== 'ahead' && (d.jump !== 'unknown' || (!!d.latest && d.latest !== d.current));

export function Dependencies({ data }: { data: Data }) {
  const deps = useMemo(() => depsOf(data), [data.packages, data.dependencies, data.items]);
  const manager: Manager | null = managerOf(data.manager ?? data.package_manager ?? data.ecosystem);
  const [filter, setFilter] = useKept<'all' | 'outdated' | 'vulnerable' | 'major'>('filter', 'all');
  const [order, setOrder] = useKept<'urgency' | 'name'>('order', 'urgency');
  const counts = {
    all: deps.length,
    outdated: deps.filter(isOutdated).length,
    vulnerable: deps.filter((d) => d.vulnList.length).length,
    major: deps.filter((d) => d.jump === 'major').length,
  };
  const vulnTotal = deps.reduce((n, d) => n + d.vulnList.length, 0);
  const worst = deps.flatMap((d) => d.vulnList.map((v) => v.severity)).reduce<Severity | null>((w, s) => (s && (!w || ['low', 'medium', 'high', 'critical'].indexOf(s) > ['low', 'medium', 'high', 'critical'].indexOf(w)) ? s : w), null);
  const shown = useMemo(() => {
    const list = deps.filter((d) => (filter === 'outdated' ? isOutdated(d) : filter === 'vulnerable' ? d.vulnList.length > 0 : filter === 'major' ? d.jump === 'major' : true));
    return [...list].sort((a, b) => (order === 'name' ? a.name.localeCompare(b.name) : urgency(b) - urgency(a) || a.name.localeCompare(b.name)));
  }, [deps, filter, order]);
  const safe = deps.filter((d) => d.target);
  const safeLines = manager ? upgradeLines(manager, safe.map((d) => ({ name: d.name, version: d.target as string, dev: d.dev }))) : [];
  const edit = manager ? isEdit(manager) : false;

  const cmdBox = (lines: string[]) => (
    <div className="flex items-start gap-2 rounded-lg border border-line bg-code-bg py-1.5 pr-1.5 pl-3 font-mono text-[12.5px] leading-[1.6]">
      <span className="shrink-0 text-fg-3 select-none">{edit ? '+' : '$'}</span>
      <span className="min-w-0 flex-1 break-words whitespace-pre-wrap [overflow-wrap:anywhere]" translate="no">
        {lines.join('\n')}
      </span>
      <Copy text={lines.join('\n')} />
    </div>
  );

  return (
    <Card>
      <Head title={data.title} sub={data.subtitle ?? data.sub} aside={manager ? <Chip tone="neutral">{manager}</Chip> : undefined} />
      {deps.length > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-2 @md:grid-cols-4">
          {[
            { label: tr('Packages'), value: counts.all, tone: 'neutral' as Tone },
            { label: tr('Outdated'), value: counts.outdated, tone: counts.outdated ? ('info' as Tone) : ('good' as Tone) },
            { label: tr('Vulnerabilities'), value: vulnTotal, tone: worst ? SEV_TONE[worst] : ('good' as Tone), sub: worst ? fill(tr('worst: {0}'), SEV_WORD[worst]().toLowerCase()) : '' },
            { label: tr('Major upgrades'), value: counts.major, tone: counts.major ? ('warn' as Tone) : ('neutral' as Tone) },
          ].map((t) => (
            <div key={t.label} className="min-w-0 rounded-xl bg-bg-1 px-3 py-2">
              <div className="text-[12px] break-words text-fg-3">{t.label}</div>
              <div className="flex items-baseline gap-1.5">
                <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: TONE_FILL[t.tone] }} aria-hidden />
                <span className="text-[19px] leading-tight font-semibold tabular-nums">{t.value}</span>
              </div>
              {'sub' in t && t.sub && <div className="text-[11.5px] text-fg-3">{t.sub}</div>}
            </div>
          ))}
        </div>
      )}
      {safeLines.length > 0 && (
        <div className="mb-3">
          <div className="mb-1 text-[12.5px] text-fg-2">
            <span className="font-semibold">{fill(tr('{0} safe upgrades in one go'), String(safe.length))}</span>
            <span className="text-fg-3"> · {tr('patches, minors and fixes inside your major version')}</span>
          </div>
          {cmdBox(safeLines)}
        </div>
      )}
      {deps.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <Seg
            size="sm"
            options={(['all', 'outdated', 'vulnerable', 'major'] as const).map((k) => ({ value: k, label: `${{ all: tr('All'), outdated: tr('Outdated'), vulnerable: tr('Vulnerable'), major: tr('Major') }[k]} ${counts[k]}` }))}
            value={filter}
            onChange={setFilter}
          />
          <Seg
            size="sm"
            options={[
              { value: 'urgency', label: tr('Most urgent') },
              { value: 'name', label: tr('Name') },
            ]}
            value={order}
            onChange={setOrder}
          />
        </div>
      )}
      <More
        items={shown}
        n={8}
        className="divide-y divide-line/70"
        render={(d) => {
          const j = JUMP_UI[d.jump];
          const sev = d.vulnList.map((v) => v.severity).filter((s): s is Severity => !!s);
          const top = sev.sort((a, b) => ['low', 'medium', 'high', 'critical'].indexOf(b) - ['low', 'medium', 'high', 'critical'].indexOf(a))[0];
          const target = d.target ?? (isOutdated(d) ? d.latest : '');
          const age = ageOf(d.released);
          const lines = manager && target ? upgradeLines(manager, [{ name: d.name, version: target, dev: d.dev }]) : [];
          const major = d.target && d.jump !== 'patch' && d.jump !== 'minor' && isOutdated(d) && manager ? upgradeLines(manager, [{ name: d.name, version: d.latest, dev: d.dev }]) : [];
          return (
            <div key={d.name} className="py-2.5" style={top ? { boxShadow: `inset 3px 0 0 ${TONE_FILL[SEV_TONE[top]]}`, paddingLeft: 10 } : undefined}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="min-w-0 grow basis-40 text-[14px] font-semibold break-words" translate="no">
                  {d.url ? <NameLink url={d.url}>{d.name}</NameLink> : d.name}
                </span>
                {d.dev && <Chip tone="neutral">{tr('dev')}</Chip>}
                {d.deprecated && (
                  <Chip tone="bad">
                    <TriangleAlert size={11} aria-hidden /> {tr('Deprecated')}
                  </Chip>
                )}
                <Chip tone={j.tone}>{j.word()}</Chip>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-fg-2">
                <span className="font-mono tabular-nums" translate="no">
                  {d.current}
                  {isOutdated(d) && d.latest && (
                    <>
                      {' → '}
                      <span className="font-semibold text-fg">{d.latest}</span>
                    </>
                  )}
                </span>
                {d.license && (
                  <span className="text-fg-3" translate="no">
                    {d.license}
                  </span>
                )}
                {age && <span className="text-fg-3">{fill(tr('latest released {0}'), age)}</span>}
              </div>
              {d.note && (
                <div className="mt-0.5 text-[12.5px] text-fg-2" translate="no">
                  {d.note}
                </div>
              )}
              {d.vulnList.map((v, i) => (
                <div key={i} className="mt-1.5 flex flex-wrap items-start gap-x-2 gap-y-0.5 rounded-lg bg-bg-1 px-2.5 py-1.5 text-[12.5px]">
                  <Chip tone={v.severity ? SEV_TONE[v.severity] : 'neutral'}>
                    <ShieldAlert size={11} aria-hidden /> {v.severity ? SEV_WORD[v.severity]() : tr('Vulnerability')}
                  </Chip>
                  <span className="min-w-0 grow basis-48 break-words" translate="no">
                    {v.url ? <LinkOut url={v.url}>{v.id || v.title}</LinkOut> : <span className="font-medium">{v.id}</span>}
                    {v.id && v.title ? <span className="text-fg-2"> {v.title}</span> : null}
                  </span>
                  {v.fixedIn && (
                    <span className="text-fg-3">
                      {tr('fixed in')} <span className="font-mono text-fg-2" translate="no">{v.fixedIn}</span>
                    </span>
                  )}
                </div>
              ))}
              {d.breaking.length > 0 && (
                <div className="mt-1.5 text-[12.5px] text-fg-2">
                  <span className="text-fg-3">{tr('Read before upgrading')}: </span>
                  {d.breaking.map((b, i) => (
                    <span key={i} translate="no">
                      {i > 0 && ' · '}
                      {b.url ? <LinkOut url={b.url}>{b.text || undefined}</LinkOut> : b.text}
                    </span>
                  ))}
                </div>
              )}
              {lines.length > 0 && (
                <div className="mt-1.5">
                  <div className="mb-0.5 text-[11.5px] text-fg-3">{d.target && d.target !== d.latest ? fill(tr('Upgrade to {0}, which stays in your major version'), d.target) : isOutdated(d) ? tr('Upgrade') : ''}</div>
                  {cmdBox(lines)}
                </div>
              )}
              {major.length > 0 && (
                <div className="mt-1.5">
                  <div className="mb-0.5 text-[11.5px] text-fg-3">{fill(tr('Or the latest, {0}, a new major version'), d.latest)}</div>
                  {cmdBox(major)}
                </div>
              )}
            </div>
          );
        }}
      />
      {deps.length > 0 && shown.length === 0 && <div className="py-3 text-[13px] text-fg-3">{tr('Nothing matches this filter.')}</div>}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
      {deps.length > 0 && !manager && <div className="mt-2 text-[11.5px] text-fg-3">{tr('Name the package manager to get upgrade commands.')}</div>}
    </Card>
  );
}
