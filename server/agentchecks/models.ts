// Which model the checks run on: each program's cheapest, so a run costs as little as it can, and another one to switch to.
// Claude Code, Codex, Grok Build, Antigravity CLI and Custom have tiers (shared/tiers.ts): Quick is the cheapest, Standard the next.
// For the others it is the model whose name says it is small or fast, else the middle of what they list.
import type { ModelOption } from '../../shared/types.ts';

export interface TierPick {
  model?: string;
  effort?: string;
}

const CHEAP = /\b(nano|lite|mini|flash|haiku|luna|hydrogen|small|tiny|fast|air|[1-9]b)\b/i;
const MIDDLE = /\b(sonnet|terra|neon|medium|plus|standard)\b/i;
const DEAR = /\b(opus|sol|carbon|pro|large|max|ultra|fable|astra|thinking|reasoning)\b/i;

/** 0 is the cheapest kind of name, 3 the dearest; 2 for a name that says nothing. */
export function nameRank(m: TierPick & { label?: string; value?: string }): number {
  const text = `${m.label ?? ''} ${m.value ?? m.model ?? ''}`;
  if (CHEAP.test(text)) return 0;
  if (MIDDLE.test(text)) return 1;
  if (DEAR.test(text)) return 3;
  return 2;
}

/** The models best first for cheapness; a program’s own default last among equals (it is usually the dear one). */
export function cheapestFirst(models: Pick<ModelOption, 'value' | 'label' | 'isDefault'>[]): string[] {
  return models
    .map((m, i) => ({ m, i }))
    .sort((a, b) => nameRank(a.m) - nameRank(b.m) || Number(!!a.m.isDefault) - Number(!!b.m.isDefault) || a.i - b.i)
    .map((x) => x.m.value);
}

const EFFORT_ORDER = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'];

/** The effort that costs least among those a model takes: low, else minimal, else the first it lists. */
export function lowestEffort(efforts: string[] | undefined): string | undefined {
  const list = (efforts ?? []).filter((e) => e !== 'none');
  return list.find((e) => e === 'low') ?? list.find((e) => e === 'minimal') ?? [...list].sort((a, b) => EFFORT_ORDER.indexOf(a) - EFFORT_ORDER.indexOf(b))[0];
}

/** Another effort than `now`, the next one up from it (the one just above the cheapest costs little). */
export function otherEffort(efforts: string[] | undefined, now: string | undefined): string | undefined {
  const list = (efforts ?? []).filter((e) => e !== 'none').sort((a, b) => EFFORT_ORDER.indexOf(a) - EFFORT_ORDER.indexOf(b));
  const i = list.indexOf(now ?? '');
  return list.find((e, j) => j > i && e !== now) ?? list.find((e) => e !== now);
}

/**
 * The model the checks use and the one the model check switches to. `quick` and `standard` are the program's tier picks
 * (left out for programs without tiers, or when a tier names no model: the program's own default).
 */
export function chooseModels(models: ModelOption[], tiers?: { quick?: { model?: string }; standard?: { model?: string } }): { cheap?: ModelOption; other?: ModelOption } {
  const has = (v?: string) => (v ? models.find((m) => m.value === v) : undefined);
  const ranked = cheapestFirst(models).map((v) => models.find((m) => m.value === v)!);
  const cheap = has(tiers?.quick?.model) ?? ranked[0];
  const other = has(tiers?.standard?.model && tiers.standard.model !== cheap?.value ? tiers.standard.model : undefined) ?? ranked.find((m) => m.value !== cheap?.value);
  return { cheap, other };
}
