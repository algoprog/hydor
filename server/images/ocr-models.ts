// The models that read text in pictures (image tools on right-click, ocr.ts): PaddlePaddle's own PP-OCR files in ONNX,
// from their Hugging Face repositories, each pinned to a commit and a SHA-256 (ocr-models.json). A text reader is a
// detector (finds the lines) and a recognizer (reads each line): PP-OCRv6 small does English, Chinese, Japanese and the
// Latin-script languages (about 31 MB), and a recognizer of PP-OCRv5 comes for each other script (Greek, Cyrillic, Arabic,
// Korean: 8 to 13 MB each), downloaded the first time that script is needed. PP-OCRv6 has none of them.
import table from './ocr-models.json';

export interface OcrFile {
  /** Where it is kept, in the picture tools' models folder. */
  file: string;
  /** A path on Hugging Face (its address pinned to a commit), or a full address. */
  url: string;
  bytes: number;
  sha256: string;
}

export interface OcrRec {
  label: string;
  onnx: OcrFile;
  /** The recognizer's inference.yml, whose character list is written out beside the model as `<model>.dict.txt`. */
  dict: OcrFile;
}

export interface OcrDet extends OcrFile {
  /** What turns the detector's map into boxes: the map's threshold, a box's least mean score, how far a box is grown. */
  post: { thresh: number; box_thresh: number; unclip: number };
}

export type Tier = 'small' | 'medium';
export const TIERS: Tier[] = ['small', 'medium'];
/** The recognizers: "latin" is PP-OCRv6's own (English, Chinese, Japanese, 46 Latin-script languages); the rest are each one script. */
export type Script = 'latin' | 'el' | 'cyrillic' | 'ar' | 'ko';
export const SCRIPTS: Script[] = ['latin', 'el', 'cyrillic', 'ar', 'ko'];

export interface OcrModels {
  tiers: Record<Tier, { label: string; det: OcrDet; latin: OcrRec }>;
  scripts: Record<Exclude<Script, 'latin'>, OcrRec>;
}

export const OCR_MODELS = table as unknown as OcrModels;

/**
 * The tier used when none is asked for: the smallest. The 40-picture set (scripts/ocr-eval.mjs) has medium no better on
 * screenshots (and worse for Cyrillic with no language given: 30% against 8%), 3 times slower, and short of the photos
 * target as small is (23.5% against 27.3%, target 15%).
 */
export const DEFAULT_TIER: Tier = 'small';

/** The text-reading models as a test or a folder of its own has them (a stand-in server). */
let models: OcrModels = OCR_MODELS;
export const ocrModels = () => models;
export const setOcrModelsForTests = (m: OcrModels | null) => (models = m ?? OCR_MODELS);

/** The recognizer for a script at a tier (the script ones are the same at every tier). */
export const recOf = (script: Script, tier: Tier = DEFAULT_TIER): OcrRec => (script === 'latin' ? models.tiers[tier].latin : models.scripts[script]);

/** A name for a recognizer's files and the worker's models in memory. */
export const recName = (script: Script, tier: Tier = DEFAULT_TIER) => (script === 'latin' ? `${tier}-latin` : script);

/** The dictionary's file name for a recognizer: beside its model, "<model>.dict.txt". */
export const dictFile = (rec: OcrRec) => rec.onnx.file.replace(/\.onnx$/, '.dict.txt');

/** Every file the text reader may keep in the models folder (the rest of what is there goes: local.ts sweepModels). */
export function ocrKeep(): string[] {
  const out: string[] = [];
  const rec = (r: OcrRec) => out.push(r.onnx.file, `${r.onnx.file}.part`, dictFile(r), `${r.dict.file}.part`);
  for (const t of TIERS) {
    out.push(models.tiers[t].det.file, `${models.tiers[t].det.file}.part`);
    rec(models.tiers[t].latin);
  }
  for (const r of Object.values(models.scripts)) rec(r);
  return out;
}

// ---- the recognizer's characters ------------------------------------------------------------------------------------

/** One entry of the list as YAML writes it: plain, 'single' (a quote doubled) or "double" quoted. */
function scalar(raw: string): string {
  const v = raw.replace(/[ \t]+$/, '');
  if (v.startsWith("'") && v.endsWith("'") && v.length >= 2) return v.slice(1, -1).replace(/''/g, "'");
  if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) return JSON.parse(v) as string;
  return v;
}

/**
 * The characters of a PaddleOCR inference.yml (PostProcess → character_dict), one entry to a line, in order. Written
 * for exactly that list (no YAML library here): a file that is not shaped so is refused.
 */
export function dictFromYaml(text: string): string[] {
  const lines = text.replace(/\r/g, '').split('\n');
  const head = lines.findIndex((l) => /^\s*character_dict:\s*$/.test(l));
  if (head < 0) throw new Error('This is not a recognizer’s inference.yml: it has no character_dict.');
  const indent = /^(\s*)/.exec(lines[head])![1].length;
  const out: string[] = [];
  for (let i = head + 1; i < lines.length; i++) {
    const m = /^(\s*)- (.*)$/.exec(lines[i]);
    if (!m || m[1].length < indent) break;
    const ch = scalar(m[2]);
    // A character is one letter, which can be more than one code unit.
    if ([...ch].length !== 1) throw new Error(`The character list has an entry that is not one character: ${JSON.stringify(m[2])}.`);
    out.push(ch);
  }
  if (out.length < 10) throw new Error('The character list of this recognizer is empty.');
  return out;
}

// ---- which script words are in --------------------------------------------------------------------------------------

const BLOCKS: [Exclude<Script, 'latin'>, RegExp][] = [
  ['el', /[Ͱ-Ͽἀ-῿]/gu],
  ['cyrillic', /[Ѐ-ӿԀ-ԯ]/gu],
  ['ar', /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/gu],
  ['ko', /[ᄀ-ᇿ㄰-㆏가-힯]/gu],
];

/** How many letters of each script a text holds (the Latin recognizer reads them wrongly but still writes some of them, which tells which script a line is in). */
export function scriptLetters(text: string): Partial<Record<Exclude<Script, 'latin'>, number>> {
  const out: Partial<Record<Exclude<Script, 'latin'>, number>> = {};
  for (const [s, re] of BLOCKS) {
    const n = (text.match(re) ?? []).length;
    if (n) out[s] = n;
  }
  return out;
}

/** The recognizer for a language (a code such as "el", "ru", "ko", "ar-EG"), or null when PP-OCRv6's own does it (or the language is not known here). */
export function scriptOfLang(lang: string | undefined | null): Exclude<Script, 'latin'> | null {
  const l = String(lang ?? '').toLowerCase().split(/[-_]/)[0];
  if (l === 'el') return 'el';
  if (['ru', 'uk', 'be', 'bg', 'sr', 'mk', 'kk', 'ky', 'tg', 'mn', 'tt', 'ba', 'cv', 'ce', 'os', 'ab'].includes(l)) return 'cyrillic';
  if (['ar', 'fa', 'ur', 'ps', 'ug', 'ku', 'sd'].includes(l)) return 'ar';
  if (l === 'ko') return 'ko';
  return null;
}

/** What the column's Language list offers, in its order: "auto", then each recognizer. */
export const READ_LANGS = ['auto', 'latin', 'el', 'cyrillic', 'ar', 'ko'] as const;
export type { ReadLang } from '../../shared/images.ts';
