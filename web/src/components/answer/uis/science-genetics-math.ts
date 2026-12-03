// What the Punnett-square UI (science-punnett.tsx) works out itself: parents written as "AaBb" or "XᴬXᵃ", their
// gametes, the square of offspring, and the ratios of genotypes and phenotypes, for one or two genes, complete or
// incomplete dominance or codominance, and X-linked genes. No React here, so it is tested as it is
// (science-genetics-math-test.ts).

export type Mode = 'complete' | 'incomplete' | 'codominant';

export interface Gene {
  /** The allele's letter: A (capital for the dominant allele). */
  letter: string;
  trait: string;
  /** What the dominant and the recessive homozygote look like, and the heterozygote when it is neither. */
  dominant: string;
  recessive: string;
  middle: string;
  mode: Mode;
}

// The Unicode superscript letters that stand for plain ones (there is no superscript q).
const SUPERSCRIPT: Record<string, string> = {};
[...'ᴬᴮᴰᴱᴳᴴᴵᴶᴷᴸᴹᴺᴼᴾᴿᵀᵁⱽᵂ'].forEach((c, i) => (SUPERSCRIPT[c] = [...'ABDEGHIJKLMNOPRTUVW'][i]));
[...'ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ'].forEach((c, i) => (SUPERSCRIPT[c] = [...'abcdefghijklmnoprstuvwxyz'][i]));

/** Superscript letters, carets and spaces taken out: "Xᴬ Xᵃ" and "X^A X^a" are both "XAXa". */
export function plain(s: string): string {
  return [...s]
    .map((c) => SUPERSCRIPT[c] ?? c)
    .join('')
    .replace(/[\s^_{}]/g, '');
}

/** A parent: for each autosomal gene its two alleles, and for an X-linked gene its sex chromosomes. */
export interface Parent {
  genes: [string, string][];
  /** Female: two X alleles; male: one X allele and a Y. */
  sex?: { female: true; alleles: [string, string] } | { female: false; allele: string };
}

export class CrossError extends Error {}

/** A parent from its genotype, such as "AaBb", "aa", "XAXa" or "XaY"; null when it is not one. */
export function parseParent(text: string, xlinked = false): Parent | null {
  const s = plain(text);
  if (!s) return null;
  if (!xlinked) {
    if (s.length % 2 === 0 && s.length <= 4) {
      const genes: [string, string][] = [];
      for (let i = 0; i < s.length; i += 2) {
        const a = s[i];
        const b = s[i + 1];
        if (!/[A-Za-z]/.test(a) || a.toLowerCase() !== b.toLowerCase()) {
          genes.length = 0;
          break;
        }
        genes.push(order(a, b));
      }
      if (genes.length === s.length / 2 && new Set(genes.map((g) => g[0].toLowerCase())).size === genes.length) return { genes };
    }
  }
  // X-linked: XAXa, XAXA, XAY, or with the allele left out of one chromosome.
  const m = /^X([A-Za-z]?)(?:X([A-Za-z]?)|Y)$/.exec(s);
  if (!m) return null;
  if (s.endsWith('Y')) return m[1] ? { genes: [], sex: { female: false, allele: m[1] } } : null;
  if (!m[1] || !m[2] || m[1].toLowerCase() !== m[2].toLowerCase()) return null;
  return { genes: [], sex: { female: true, alleles: order(m[1], m[2]) } };
}

/** The dominant (capital) allele first. */
function order(a: string, b: string): [string, string] {
  const capital = (x: string) => x === x.toUpperCase();
  return capital(b) && !capital(a) ? [b, a] : [a, b];
}

/** A parent's genotype as text: "AaBb", "XAXa", "XaY" (plain letters; the view draws them as superscripts). */
export function genotypeText(p: Parent): string {
  const auto = p.genes.map((g) => g.join('')).join('');
  if (!p.sex) return auto;
  return auto + (p.sex.female ? `X${p.sex.alleles[0]}X${p.sex.alleles[1]}` : `X${p.sex.allele}Y`);
}

export interface Gamete {
  alleles: string[];
  /** Its sex chromosome: X with an allele, or Y. */
  sex?: { chrom: 'X'; allele: string } | { chrom: 'Y' };
}

export const gameteText = (g: Gamete) => g.alleles.join('') + (g.sex ? (g.sex.chrom === 'X' ? `X${g.sex.allele}` : 'Y') : '');

/** The kinds of gamete a parent makes, each as likely as the others (a homozygous gene gives one kind). */
export function gametes(p: Parent): Gamete[] {
  let out: Gamete[] = [{ alleles: [] }];
  for (const [a, b] of p.genes) {
    const kinds = a === b ? [a] : [a, b];
    out = out.flatMap((g) => kinds.map((k) => ({ ...g, alleles: [...g.alleles, k] })));
  }
  if (p.sex) {
    const kinds: Gamete['sex'][] = p.sex.female ? (p.sex.alleles[0] === p.sex.alleles[1] ? [{ chrom: 'X', allele: p.sex.alleles[0] }] : p.sex.alleles.map((a) => ({ chrom: 'X' as const, allele: a }))) : [{ chrom: 'X', allele: p.sex.allele }, { chrom: 'Y' }];
    out = out.flatMap((g) => kinds.map((k) => ({ ...g, sex: k })));
  }
  return out;
}

export interface Child {
  genotype: string;
  /** The phenotype of each gene (X-linked last) and the sex when the cross is X-linked. */
  phenotype: string[];
  sex?: 'female' | 'male';
  /** Whether a female carries a recessive allele she does not show. */
  carrier: boolean;
}

function look(g: Gene, a: string, b: string): string {
  const dom = [a, b].filter((x) => x === x.toUpperCase()).length;
  if (dom === 2) return g.dominant;
  if (dom === 0) return g.recessive;
  return g.mode === 'complete' ? g.dominant : g.middle;
}

/** The child of two gametes. `xgene` is the X-linked gene, when the parents have sex chromosomes. */
export function child(a: Gamete, b: Gamete, genes: Gene[], xgene?: Gene): Child {
  const parts: string[] = [];
  let genotype = '';
  const phenotype: string[] = [];
  a.alleles.forEach((x, i) => {
    const [d, r] = order(x, b.alleles[i]);
    genotype += d + r;
    phenotype.push(look(genes[i], d, r));
  });
  let sex: Child['sex'];
  let carrier = false;
  if (a.sex && b.sex && xgene) {
    const xs = [a.sex, b.sex].filter((s): s is { chrom: 'X'; allele: string } => s.chrom === 'X');
    if (xs.length === 2) {
      const [d, r] = order(xs[0].allele, xs[1].allele);
      genotype += `X${d}X${r}`;
      sex = 'female';
      phenotype.push(look(xgene, d, r));
      carrier = d !== r && xgene.mode === 'complete';
    } else {
      genotype += `X${xs[0].allele}Y`;
      sex = 'male';
      phenotype.push(xs[0].allele === xs[0].allele.toUpperCase() ? xgene.dominant : xgene.recessive);
    }
  }
  void parts;
  return { genotype, phenotype, sex, carrier };
}

export interface Tally {
  label: string;
  count: number;
  /** As a share of all the offspring, 0 to 1. */
  share: number;
  /** Which cells of the square it fills, as row * columns + column. */
  cells: number[];
}

export interface Cross {
  columns: Gamete[];
  rows: Gamete[];
  /** Row by row. */
  cells: Child[];
  genotypes: Tally[];
  phenotypes: Tally[];
  /** The counts as the smallest whole numbers: "1 : 2 : 1". */
  genotypeRatio: string;
  phenotypeRatio: string;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** A tally of counts as the smallest whole-number ratio ("9 : 3 : 3 : 1"). */
export function ratio(counts: number[]): string {
  const g = counts.reduce((a, c) => gcd(a, c), 0) || 1;
  return counts.map((c) => c / g).join(' : ');
}

/** The offspring of two parents. Throws a CrossError for parents that cannot cross. */
export function cross(p1: Parent, p2: Parent, genes: Gene[], xgene?: Gene): Cross {
  if (p1.genes.length !== p2.genes.length || p1.genes.length > genes.length) throw new CrossError('The parents must have the same genes');
  if (!!p1.sex !== !!p2.sex) throw new CrossError('Both parents need the X-linked gene, or neither');
  if (p1.sex && p2.sex && p1.sex.female === p2.sex.female) throw new CrossError('An X-linked cross needs one female (XX) and one male (XY)');
  if (p1.sex && !xgene) throw new CrossError('The X-linked gene needs a name for its alleles');
  const columns = gametes(p1);
  const rows = gametes(p2);
  const cells: Child[] = [];
  for (const r of rows) for (const c of columns) cells.push(child(c, r, genes, xgene));
  const tally = (key: (c: Child) => string, rank: (c: Child) => number[]): Tally[] => {
    const m = new Map<string, Tally & { rank: number[] }>();
    cells.forEach((c, i) => {
      const k = key(c);
      const t = m.get(k) ?? { label: k, count: 0, share: 0, cells: [], rank: rank(c) };
      t.count++;
      t.cells.push(i);
      m.set(k, t);
    });
    return [...m.values()]
      .sort((a, b) => {
        for (let i = 0; i < a.rank.length; i++) if (a.rank[i] !== b.rank[i]) return a.rank[i] - b.rank[i];
        return 0;
      })
      .map(({ rank: _r, ...t }) => ({ ...t, share: t.count / cells.length }));
  };
  const dominance = (g: string) => (g === g.toUpperCase() ? 0 : 1);
  // More dominant alleles first: AA, Aa, aa; females before males.
  const gRank = (c: Child) => [...[...c.genotype.matchAll(/X?([A-Za-z])([A-Za-z])/g)].map((m) => dominance(m[1]) + dominance(m[2])), c.sex === 'male' ? 1 : 0];
  const genotypes = tally((c) => c.genotype, gRank);
  const phenos = new Map<string, number[]>();
  const names = genes.concat(xgene ? [xgene] : []);
  const pRank = (c: Child) => [...c.phenotype.map((p, i) => [names[i].dominant, names[i].middle, names[i].recessive].indexOf(p)), c.sex === 'male' ? 1 : 0];
  void phenos;
  const phenotypes = tally((c) => [c.sex === 'female' ? 'Female' : c.sex === 'male' ? 'Male' : '', ...c.phenotype].filter(Boolean).join(', '), pRank);
  return { columns, rows, cells, genotypes, phenotypes, genotypeRatio: ratio(genotypes.map((g) => g.count)), phenotypeRatio: ratio(phenotypes.map((g) => g.count)) };
}
