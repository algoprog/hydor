// The answer UI for a Punnett square: a genetic cross for one or two genes or an X-linked gene, the square of offspring
// coloured by phenotype, and the ratios (science-genetics-math.ts works it all out; shared/answer-ui/science.ts has
// what it takes). The parents' genotypes can be changed with buttons.
import { useMemo, type ReactNode } from 'react';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, fmtNum, Head, isObj, Md, Seg, str, useKept, type Data } from '../kit';
import { fill } from './data-math';
import { cross, CrossError, gameteText, genotypeText, parseParent, type Cross, type Gene, type Mode, type Parent } from './science-genetics-math';

/** A genotype with the X-linked alleles raised: "XᴬXᵃ". */
function Geno({ g, x }: { g: string; x: boolean }): ReactNode {
  if (!x) return g;
  return (
    <>
      {[...g.matchAll(/X([A-Za-z]?)|Y|./g)].map((m, i) => (m[0][0] === 'X' ? (
        <span key={i}>
          X<sup className="text-[0.75em]">{m[1]}</sup>
        </span>
      ) : (
        <span key={i}>{m[0]}</span>
      )))}
    </>
  );
}

const modeOf = (v: unknown): Mode => (/incomplete|blend|intermediate/i.test(str(v)) ? 'incomplete' : /co-?dominan/i.test(str(v)) ? 'codominant' : 'complete');

interface Reading {
  p1: Parent | null;
  p2: Parent | null;
  xlinked: boolean;
}

function splitCross(data: Data): [string, string] | null {
  const c = str(data.cross ?? data.parents);
  if (c) {
    const parts = c.split(/\s*[×✕✖*]\s*|\s+[xX]\s+|\s+(?:and|with|crossed with)\s+/i).filter(Boolean);
    if (parts.length === 2) return [parts[0], parts[1]];
  }
  const list = arr<string>(data.parents);
  if (list.length === 2) return [str(list[0]), str(list[1])];
  const a = str(data.parent1 ?? data.parent_1 ?? data.mother);
  const b = str(data.parent2 ?? data.parent_2 ?? data.father);
  return a && b ? [a, b] : null;
}

function readParents(texts: [string, string] | null, flag: boolean): Reading {
  if (!texts) return { p1: null, p2: null, xlinked: flag };
  const tryRead = (x: boolean) => [parseParent(texts[0], x), parseParent(texts[1], x)] as const;
  let x = flag;
  let [p1, p2] = tryRead(x);
  // Not autosomal pairs: read them as X-linked, with the X and Y chromosomes.
  if (!flag && (!p1 || !p2)) {
    [p1, p2] = tryRead(true);
    x = true;
  }
  return { p1, p2, xlinked: x };
}

/** What each parent's gene choices are, as the buttons show them. */
const partsOf = (p: Parent): string[] => (p.sex ? [genotypeText({ genes: [], sex: p.sex })] : p.genes.map((g) => g.join('')));
const parentOf = (parts: string[], x: boolean) => parseParent(parts.join(''), x);

/** The genotypes a gene's buttons offer. */
function choices(part: string, x: boolean): string[] {
  if (!x) {
    const d = part[0].toUpperCase();
    const r = part[0].toLowerCase();
    return [d + d, d + r, r + r];
  }
  const l = part.replace(/[XY]/g, '')[0] ?? 'A';
  const d = l.toUpperCase();
  const r = l.toLowerCase();
  return part.endsWith('Y') ? [`X${d}Y`, `X${r}Y`] : [`X${d}X${d}`, `X${d}X${r}`, `X${r}X${r}`];
}

function geneFor(g: unknown, letter: string): Gene {
  const o = isObj(g) ? g : {};
  const mode = modeOf(o.inheritance ?? o.mode ?? o.dominance);
  const dominant = str(o.dominant ?? o.dominant_trait).trim() || fill(tr('Dominant trait ({0})'), letter.toUpperCase());
  const recessive = str(o.recessive ?? o.recessive_trait).trim() || fill(tr('Recessive trait ({0})'), letter.toLowerCase());
  return { letter: letter.toUpperCase(), trait: str(o.trait ?? o.name), dominant, recessive, mode, middle: str(o.middle ?? o.intermediate ?? o.heterozygote ?? o.both).trim() || (mode === 'codominant' ? fill(tr('Both ({0} and {1})'), dominant, recessive) : tr('Intermediate')) };
}

function sayError(e: unknown): string {
  if (!(e instanceof CrossError)) return tr('That cross could not be worked out.');
  const m = e.message;
  if (m.startsWith('An X-linked cross needs')) return tr('An X-linked cross needs one female (XX) and one male (XY).');
  if (m.startsWith('Both parents need')) return tr('Both parents need the X-linked gene, or neither.');
  if (m.startsWith('The X-linked gene needs')) return tr('Name the X-linked gene’s alleles.');
  return tr('The parents must have the same genes.');
}

export function Punnett({ data, done }: { data: Data; done: boolean }) {
  const texts = splitCross(data);
  const flag = /true|yes|x/i.test(str(data.x_linked ?? data.sex_linked ?? ''));
  const given = useMemo(() => readParents(texts, flag), [texts?.[0], texts?.[1], flag]);
  const [edited, setEdited] = useKept<[string[], string[]] | null>('parents', null);
  const xlinked = given.xlinked;
  const base: [string[], string[]] | null = given.p1 && given.p2 ? [partsOf(given.p1), partsOf(given.p2)] : null;
  const now = edited && base && edited[0].length === base[0].length && edited[1].length === base[1].length ? edited : base;
  const p1 = now ? parentOf(now[0], xlinked) : null;
  const p2 = now ? parentOf(now[1], xlinked) : null;
  const geneList = arr(data.genes ?? data.traits);
  const letters = (p: Parent | null) => (p?.sex ? [(partsOf(p)[0].replace(/[XY]/g, '')[0] ?? 'A') as string] : (p?.genes ?? []).map((g) => g[0]));
  const names = letters(p1);
  const genes: Gene[] = names.map((l, i) => geneFor(geneList.find((g) => isObj(g) && str(g.letter ?? g.allele ?? g.id).toLowerCase() === l.toLowerCase()) ?? geneList[i], l));
  const result = useMemo((): { c: Cross; error: null } | { c: null; error: string } | null => {
    if (!p1 || !p2) return null;
    try {
      return { c: xlinked ? cross(p1, p2, [], genes[0]) : cross(p1, p2, genes), error: null };
    } catch (e) {
      return { c: null, error: sayError(e) };
    }
  }, [p1 && genotypeText(p1), p2 && genotypeText(p2), xlinked, JSON.stringify(genes)]);
  const [focus, setFocus] = useKept<number | null>('focus', null);
  const c = result?.c ?? null;
  const set = (parent: 0 | 1, gene: number, value: string) => {
    if (!now) return;
    const next: [string[], string[]] = [[...now[0]], [...now[1]]];
    next[parent][gene] = value;
    setEdited(next);
  };
  const label = (p: Parent | null, i: number) => (p?.sex ? (p.sex.female ? tr('Mother (XX)') : tr('Father (XY)')) : i === 0 ? tr('Parent 1') : tr('Parent 2'));
  const phenotypeOf = (cell: number) => c?.phenotypes.findIndex((t) => t.cells.includes(cell)) ?? -1;
  const colour = (i: number) => `var(--viz-${(i % 8) + 1})`;
  const nCols = c?.columns.length ?? 0;
  return (
    <Card>
      <Head title={data.title} sub={data.subtitle ?? data.intro} />
      {!base && done && (
        <div className="flex items-start gap-2 rounded-lg bg-warn/12 px-3 py-2 text-[13px] text-warn" role="alert">
          <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
          <span className="min-w-0">{tr('The parents’ genotypes could not be read: write them like Aa × Aa, AaBb × aabb or XᴬXᵃ × XᴬY.')}</span>
        </div>
      )}
      {now && p1 && p2 && (
        <div className="grid gap-x-6 gap-y-3 @lg:grid-cols-2">
          {[p1, p2].map((p, pi) => (
            <div key={pi} className="min-w-0">
              <div className="mb-1 flex items-center gap-2 text-[12px] font-semibold text-fg-3">
                {label(p, pi)}
                <span className="text-[14px] font-bold text-fg">
                  <Geno g={genotypeText(p)} x={xlinked} />
                </span>
              </div>
              <div className="space-y-1.5">
                {now[pi].map((part, gi) => (
                  <div key={gi} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {(names.length > 1 || genes[gi]?.trait) && <span className="min-w-0 text-[12.5px] text-fg-2">{genes[gi]?.trait || fill(tr('Gene {0}'), names[gi] ?? '')}</span>}
                    <Seg size="sm" value={part} onChange={(v) => done && set(pi as 0 | 1, gi, v)} options={choices(part, xlinked).map((v) => ({ value: v, label: <Geno g={v} x={xlinked} /> }))} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {edited && (
        <div className="mt-2">
          <Btn onClick={() => setEdited(null)} icon={<RotateCcw size={13} />}>
            {tr('Reset the parents')}
          </Btn>
        </div>
      )}
      {result?.error && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-warn/12 px-3 py-2 text-[13px] text-warn" role="alert">
          <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
          <span className="min-w-0">{result.error}</span>
        </div>
      )}
      {c && p1 && p2 && (
        <>
          <div className="mt-4 overflow-x-auto" role="group" aria-label={tr('Punnett square')}>
            <div className="grid min-w-0 gap-1" style={{ gridTemplateColumns: `minmax(2.75rem, auto) repeat(${nCols}, minmax(3.25rem, 1fr))` }}>
              <div className="grid place-items-center text-[11px] leading-tight font-semibold text-fg-3" aria-hidden>
                {tr('Gametes')}
              </div>
              {c.columns.map((g, i) => (
                <div key={i} className="grid min-h-8 place-items-center rounded-md bg-bg-2 px-1 text-[13px] font-semibold" title={label(p1, 0)}>
                  <Geno g={gameteText(g)} x={xlinked} />
                </div>
              ))}
              {c.rows.map((g, r) => (
                <div key={r} className="contents">
                  <div className="grid min-h-12 place-items-center rounded-md bg-bg-2 px-1 text-[13px] font-semibold" title={label(p2, 1)}>
                    <Geno g={gameteText(g)} x={xlinked} />
                  </div>
                  {c.columns.map((_, col) => {
                    const idx = r * nCols + col;
                    const pi = phenotypeOf(idx);
                    const off = focus !== null && pi !== focus;
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setFocus(focus === pi ? null : pi)}
                        aria-label={`${c.cells[idx].genotype}: ${c.phenotypes[pi]?.label ?? ''}`}
                        className={cx('relative grid min-h-12 place-items-center rounded-md border px-1 py-1.5 text-center transition-opacity', off && 'opacity-30', focus === pi && 'ring-2 ring-accent')}
                        style={{ background: `color-mix(in oklab, ${colour(pi)} 28%, var(--panel))`, borderColor: `color-mix(in oklab, ${colour(pi)} 60%, var(--panel))` }}
                      >
                        <span className="text-[14px] leading-tight font-semibold">
                          <Geno g={c.cells[idx].genotype} x={xlinked} />
                        </span>
                        <span className="absolute top-0.5 left-1 text-[10px] font-semibold text-fg-2 tabular-nums" aria-hidden>
                          {pi + 1}
                        </span>
                        {c.cells[idx].carrier && <span className="text-[10px] leading-none text-fg-2">{tr('carrier')}</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 grid gap-x-8 gap-y-4 @lg:grid-cols-2">
            <div className="min-w-0">
              <div className="mb-1.5 flex flex-wrap items-baseline gap-x-2">
                <h4 className="aui-h4">{tr('Phenotypes')}</h4>
                <span className="text-[12.5px] font-semibold text-accent tabular-nums">{c.phenotypeRatio}</span>
              </div>
              <ul className="m-0 list-none space-y-1.5 p-0">
                {c.phenotypes.map((t, i) => (
                  <li key={i}>
                    <button type="button" aria-pressed={focus === i} onClick={() => setFocus(focus === i ? null : i)} className={cx('block w-full rounded-lg px-1.5 py-1 text-left', focus === i && 'bg-accent-soft')}>
                      <span className="flex items-start gap-2 text-[13.5px]">
                        <span className="mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded text-[10px] font-bold" style={{ background: `color-mix(in oklab, ${colour(i)} 40%, var(--panel))`, border: `1px solid ${colour(i)}` }}>
                          {i + 1}
                        </span>
                        <span className="min-w-0 grow basis-32 font-medium">{t.label}</span>
                        <span className="shrink-0 text-fg-2 tabular-nums">
                          {t.count}/{c.cells.length} · {fmtNum(t.share * 100, { maximumFractionDigits: 1 })}%
                        </span>
                      </span>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-bg-2" aria-hidden>
                        <span className="block h-full rounded-full" style={{ width: `${t.share * 100}%`, background: colour(i) }} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div className="min-w-0">
              <div className="mb-1.5 flex flex-wrap items-baseline gap-x-2">
                <h4 className="aui-h4">{tr('Genotypes')}</h4>
                <span className="text-[12.5px] font-semibold text-accent tabular-nums">{c.genotypeRatio}</span>
              </div>
              <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                {c.genotypes.map((t, i) => (
                  <li key={i}>
                    <Chip className="gap-1.5 py-1 text-[12.5px]">
                      <b className="font-semibold">
                        <Geno g={t.label} x={xlinked} />
                      </b>
                      <span className="tabular-nums">
                        {t.count} · {fmtNum(t.share * 100, { maximumFractionDigits: 1 })}%
                      </span>
                    </Chip>
                  </li>
                ))}
              </ul>
              <div className="mt-2 text-[12px] text-fg-3">{tr('Tap a phenotype or a square to pick out its squares.')}</div>
            </div>
          </div>
        </>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
