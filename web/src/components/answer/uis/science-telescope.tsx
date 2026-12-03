// The answer UI for a telescope calculator: a telescope, its eyepieces, an optional Barlow or reducer and an optional
// camera, with every figure worked out here and every input editable (science-telescope-math.ts; shared/answer-ui/
// science.ts has what it takes).
import { useId, useMemo } from 'react';
import { Camera, Check, Plus, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, fmtNum, Head, isObj, Md, num, Section, str, useKept, type Data } from '../kit';
import { useWidth } from '../charts';
import { NumBox } from './data';
import { fill } from './data-math';
import { degMinutes, focalRatio, limits, MOON_DEGREES, scopeOf, shot, view, type Sampling, type Verdict, type View } from './science-telescope-math';

interface Eyepiece {
  name: string;
  focal: number;
  field: number;
}
interface Cam {
  name: string;
  w: number;
  h: number;
  pixel: number;
  factor: number;
}
interface Inputs {
  name: string;
  aperture: number | null;
  focal: number | null;
  eyepieces: Eyepiece[];
  barlow: number;
  camera: Cam | null;
  seeing: number | null;
}

function readInputs(data: Data): Inputs {
  const aperture = num(data.aperture ?? data.diameter);
  const ratio = num(data.focal_ratio ?? data.f_ratio ?? data.ratio);
  const focal = num(data.focal_length ?? data.focal ?? data.fl) ?? (aperture && ratio ? aperture * ratio : null);
  const cam = isObj(data.camera) ? data.camera : null;
  const w = num(cam?.sensor_width ?? cam?.width);
  const h = num(cam?.sensor_height ?? cam?.height);
  const pixel = num(cam?.pixel_size ?? cam?.pixel);
  return {
    name: str(data.name ?? data.telescope),
    aperture,
    focal,
    eyepieces: arr(data.eyepieces)
      .map((e) => (isObj(e) ? e : { focal_length: e }))
      .map((e) => ({ name: str(e.name), focal: num(e.focal_length ?? e.focal ?? e.mm) ?? 0, field: num(e.field ?? e.afov ?? e.apparent_field) ?? 50 }))
      .filter((e) => e.focal > 0),
    barlow: num(data.barlow ?? data.reducer ?? data.multiplier) ?? 1,
    camera: cam && w && h && pixel ? { name: str(cam.name), w, h, pixel, factor: num(cam.factor ?? cam.reducer) ?? 1 } : null,
    seeing: num(data.seeing),
  };
}

const VERDICT: Record<Verdict, () => string> = {
  ok: () => tr('Good'),
  'too-high': () => tr('More than twice the aperture: too high'),
  'too-dim': () => tr('Exit pupil under 0.5 mm: too dim'),
  'wasted-light': () => tr('Exit pupil over 7 mm: wasted light'),
  'too-low': () => tr('Below the lowest useful magnification'),
};
const SAMPLING: Record<Sampling, { name: () => string; tone: 'good' | 'warn'; text: () => string }> = {
  under: { name: () => tr('Undersampled'), tone: 'warn', text: () => tr('Stars are blocky: fewer than 2 pixels across the seeing. A bigger scale loses detail; add a Barlow or use smaller pixels.') },
  good: { name: () => tr('Well sampled'), tone: 'good', text: () => tr('2 to 3.5 pixels across the seeing: all the detail the sky allows, with the most light per pixel.') },
  over: { name: () => tr('Oversampled'), tone: 'warn', text: () => tr('More than 3.5 pixels across the seeing: it spreads the light thin for no extra detail. Bin the pixels or use a reducer.') },
};

const deg = (d: number) => {
  if (d >= 1) return `${fmtNum(d, { maximumFractionDigits: 2 })}°`;
  const { m } = degMinutes(d);
  return d >= 1 / 6 ? `${fmtNum(d, { maximumFractionDigits: 2 })}° (${m}′)` : `${fmtNum(d * 60, { maximumFractionDigits: 1 })}′`;
};
const arc = (a: number, digits = 2) => `${fmtNum(a, { maximumFractionDigits: digits })}″`;
const mm = (v: number) => `${fmtNum(v, { maximumFractionDigits: 1 })} mm`;

interface Row {
  key: string;
  label: string;
  sub: string;
  v: View;
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cx('min-w-0', className)}>
      <span className="mb-1 block text-[12px] font-medium text-fg-3">{label}</span>
      {children}
    </label>
  );
}

const boxClass = 'h-9 w-full min-w-0 text-[14px]';

/** The true fields drawn to scale against the full Moon, and the camera's frame. */
function Diagram({ rows, cam, shown }: { rows: Row[]; cam: ReturnType<typeof shot> | null; shown: boolean }) {
  const id = useId();
  const size = 280;
  const c = size / 2;
  const biggest = Math.max(MOON_DEGREES, ...rows.map((r) => r.v.field), cam ? cam.diagonal : 0);
  const k = (c - 22) / (biggest / 2);
  const px = (d: number) => (d / 2) * k;
  const R = px(MOON_DEGREES);
  return (
    <figure className="m-0 min-w-0">
      <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto block h-auto w-full max-w-[300px]" role="img" aria-label={tr('The fields of view drawn against the full Moon')}>
        <defs>
          <radialGradient id={`${id}-moon`} cx="40%" cy="38%" r="70%">
            <stop offset="0%" stopColor="#f3ecd4" />
            <stop offset="100%" stopColor="#bdb6a0" />
          </radialGradient>
        </defs>
        <rect x={1} y={1} width={size - 2} height={size - 2} rx={14} fill="var(--bg-1)" stroke="var(--line)" />
        <circle cx={c} cy={c} r={R} fill={`url(#${id}-moon)`} />
        <text x={c} y={c + R + 13} textAnchor="middle" className="fill-fg-3" style={{ fontSize: 10.5 }}>
          {fill(tr('Full Moon {0}°'), fmtNum(MOON_DEGREES, { maximumFractionDigits: 2 }))}
        </text>
        {rows.map((r, i) => {
          const rad = px(r.v.field);
          return <circle key={r.key} cx={c} cy={c} r={rad} fill="none" stroke={`var(--viz-${(i % 8) + 1})`} strokeWidth={2} />;
        })}
        {cam && shown && <rect x={c - px(cam.width)} y={c - px(cam.height)} width={2 * px(cam.width)} height={2 * px(cam.height)} fill="none" stroke="var(--fg)" strokeWidth={1.75} strokeDasharray="5 3" />}
      </svg>
      <figcaption className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[12px] text-fg-2">
        {rows.map((r, i) => (
          <span key={r.key} className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded" style={{ background: `var(--viz-${(i % 8) + 1})` }} aria-hidden />
            <span>
              <span translate="no">{r.label}</span>: {deg(r.v.field)}
            </span>
          </span>
        ))}
        {cam && shown && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-fg" aria-hidden />
            {tr('Camera')}: {deg(cam.width)} × {deg(cam.height)}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

function Verdicts({ v }: { v: Verdict }) {
  return v === 'ok' ? (
    <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-ok">
      <Check size={13} aria-hidden />
      {VERDICT.ok()}
    </span>
  ) : (
    <span className="inline-flex items-start gap-1 text-[12.5px] font-medium text-warn">
      <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden />
      <span className="min-w-0">{VERDICT[v]()}</span>
    </span>
  );
}

export function Telescope({ data, done }: { data: Data; done: boolean }) {
  const given = useMemo(() => readInputs(data), [data]);
  const [edit, setEdit] = useKept<Partial<Inputs> | null>('inputs', null);
  const cur: Inputs = { ...given, ...(edit ?? {}) };
  const patch = (p: Partial<Inputs>) => done && setEdit({ ...(edit ?? {}), ...p });
  const [ref, width] = useWidth<HTMLDivElement>();
  const scope = scopeOf(cur.aperture, cur.focal, null);
  const lim = scope ? limits(scope) : null;
  const factor = cur.barlow > 0 && cur.barlow !== 1 ? cur.barlow : 1;
  const rows = useMemo<Row[]>(() => {
    if (!scope) return [];
    const out: Row[] = [];
    cur.eyepieces.forEach((e, i) => {
      const name = e.name || `${fmtNum(e.focal)} mm`;
      out.push({ key: `e${i}`, label: name, sub: '', v: view(scope, e.focal, e.field, 1) });
      if (factor !== 1) out.push({ key: `b${i}`, label: `${name} + ${fmtNum(factor)}×`, sub: fill(tr('with the {0}× Barlow or reducer'), fmtNum(factor)), v: view(scope, e.focal, e.field, factor) });
    });
    return out;
  }, [scope?.aperture, scope?.focal, JSON.stringify(cur.eyepieces), factor]);
  const cam = cur.camera && scope ? shot(scope, cur.camera.factor, cur.camera.w, cur.camera.h, cur.camera.pixel, cur.seeing) : null;
  const wide = width >= 560;
  const moons = (f: number) => f / MOON_DEGREES;
  const setEyepiece = (i: number, p: Partial<Eyepiece>) => patch({ eyepieces: cur.eyepieces.map((e, k) => (k === i ? { ...e, ...p } : e)) });
  const setCam = (p: Partial<Cam>) => cur.camera && patch({ camera: { ...cur.camera, ...p } });
  return (
    <Card>
      <Head title={data.title} sub={cur.name} />
      <div ref={ref} className="min-w-0">
        <div className="grid grid-cols-2 gap-3 @md:grid-cols-4">
          <Field label={tr('Aperture (mm)')}>
            <NumBox value={cur.aperture ?? 0} onChange={(v) => patch({ aperture: v })} disabled={!done} label={tr('Aperture (mm)')} className={boxClass} />
          </Field>
          <Field label={tr('Focal length (mm)')}>
            <NumBox value={cur.focal ?? 0} onChange={(v) => patch({ focal: v })} disabled={!done} label={tr('Focal length (mm)')} className={boxClass} />
          </Field>
          <Field label={tr('Focal ratio (f/)')}>
            <NumBox value={scope ? Math.round(focalRatio(scope) * 100) / 100 : 0} onChange={(v) => cur.aperture && v > 0 && patch({ focal: cur.aperture * v })} disabled={!done} label={tr('Focal ratio (f/)')} className={boxClass} />
          </Field>
          <Field label={tr('Barlow or reducer (×)')}>
            <NumBox value={cur.barlow} onChange={(v) => patch({ barlow: v })} disabled={!done} label={tr('Barlow or reducer (×)')} className={boxClass} />
          </Field>
        </div>
        {!scope && done && <div className="mt-3 text-[13px] text-warn">{tr('An aperture and a focal length (or a focal ratio) are needed.')}</div>}
        {lim && scope && (
          <dl className="m-0 mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px] @md:grid-cols-3 @2xl:grid-cols-6">
            <Fact label={tr('Lowest useful')} value={`${fmtNum(lim.lowest, { maximumFractionDigits: 0 })}×`} note={tr('7 mm exit pupil')} />
            <Fact label={tr('Highest useful')} value={`${fmtNum(lim.highest, { maximumFractionDigits: 0 })}×`} note={tr('2× the aperture in mm')} />
            <Fact label={tr('Dawes limit')} value={arc(lim.dawes)} note={tr('closest double star')} />
            <Fact label={tr('Rayleigh limit')} value={arc(lim.rayleigh)} />
            <Fact label={tr('Limiting magnitude')} value={`${fmtNum(lim.limitingMagnitude, { maximumFractionDigits: 1 })}`} note={tr('dark sky, good eyes')} />
            <Fact label={tr('Light gathering')} value={`${fmtNum(lim.lightGain, { maximumFractionDigits: 0 })}×`} note={tr('the eye’s 7 mm pupil')} />
          </dl>
        )}
      </div>
      <Section title={tr('Eyepieces')} className="mt-5" aside={<span className="text-[12px] text-fg-3">{tr('Focal length in mm, apparent field in degrees')}</span>}>
        <ul className="m-0 list-none space-y-2 p-0">
          {cur.eyepieces.map((e, i) => (
            <li key={i} className="flex flex-wrap items-end gap-x-3 gap-y-2">
              <Field label={tr('Name')} className="w-full @sm:w-auto @sm:grow @sm:basis-36">
                <input type="text" value={e.name} disabled={!done} onChange={(ev) => setEyepiece(i, { name: ev.target.value })} placeholder={`${fmtNum(e.focal)} mm`} aria-label={tr('Name')} className="h-9 w-full min-w-0 rounded-md border border-line bg-bg-1 px-2 text-[14px] outline-none focus:border-accent" />
              </Field>
              <Field label={tr('Focal length (mm)')} className="grow basis-24 @sm:max-w-28">
                <NumBox value={e.focal} onChange={(v) => setEyepiece(i, { focal: v })} disabled={!done} label={tr('Focal length (mm)')} className={boxClass} />
              </Field>
              <Field label={tr('Apparent field (°)')} className="grow basis-24 @sm:max-w-28">
                <NumBox value={e.field} onChange={(v) => setEyepiece(i, { field: v })} disabled={!done} label={tr('Apparent field (°)')} className={boxClass} />
              </Field>
              <Btn onClick={() => patch({ eyepieces: cur.eyepieces.filter((_, k) => k !== i) })} icon={<X size={14} />} title={tr('Remove this eyepiece')} disabled={!done} className="mb-0.5" />
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Btn onClick={() => patch({ eyepieces: [...cur.eyepieces, { name: '', focal: cur.eyepieces.length ? Math.max(4, Math.round(cur.eyepieces[cur.eyepieces.length - 1].focal / 2)) : 25, field: 50 }] })} icon={<Plus size={13} />} disabled={!done}>
            {tr('Add an eyepiece')}
          </Btn>
          {edit && (
            <Btn onClick={() => setEdit(null)} icon={<RotateCcw size={13} />}>
              {tr('Reset')}
            </Btn>
          )}
        </div>
      </Section>
      {rows.length > 0 &&
        (wide ? (
          <div className="mt-4 overflow-x-auto rounded-lg border border-line">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="bg-bg-2 text-left text-[12px] text-fg-3">
                  {[tr('Eyepiece'), tr('Magnification'), tr('True field'), tr('Exit pupil'), tr('Moons across'), ''].map((h, i) => (
                    <th key={i} scope="col" className={cx('px-3 py-1.5 font-medium whitespace-nowrap', i > 0 && i < 5 && 'text-right')}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-t border-line align-top">
                    <th scope="row" className="px-3 py-2 text-left font-semibold" translate="no">
                      {r.label}
                    </th>
                    <td className={cx('px-3 py-2 text-right font-semibold tabular-nums', (r.v.verdict === 'too-high' || r.v.verdict === 'too-low') && 'text-warn')}>{fmtNum(r.v.magnification, { maximumFractionDigits: 0 })}×</td>
                    <td className="px-3 py-2 text-right tabular-nums">{deg(r.v.field)}</td>
                    <td className={cx('px-3 py-2 text-right tabular-nums', (r.v.verdict === 'too-dim' || r.v.verdict === 'wasted-light') && 'font-semibold text-warn')}>{mm(r.v.exitPupil)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{fmtNum(moons(r.v.field), { maximumFractionDigits: 2 })}</td>
                    <td className="px-3 py-2">
                      <Verdicts v={r.v.verdict} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ul className="m-0 mt-4 list-none space-y-2 p-0">
            {rows.map((r) => (
              <li key={r.key} className="rounded-lg border border-line bg-bg-1 p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <span className="min-w-0 text-[14px] font-semibold" translate="no">
                    {r.label}
                  </span>
                  <span className={cx('text-[17px] font-bold tabular-nums', (r.v.verdict === 'too-high' || r.v.verdict === 'too-low') && 'text-warn')}>{fmtNum(r.v.magnification, { maximumFractionDigits: 0 })}×</span>
                </div>
                <dl className="m-0 mt-1.5 grid grid-cols-3 gap-2 text-[13px]">
                  <Fact label={tr('True field')} value={deg(r.v.field)} />
                  <Fact label={tr('Exit pupil')} value={mm(r.v.exitPupil)} />
                  <Fact label={tr('Moons across')} value={fmtNum(moons(r.v.field), { maximumFractionDigits: 2 })} />
                </dl>
                <div className="mt-1.5">
                  <Verdicts v={r.v.verdict} />
                </div>
              </li>
            ))}
          </ul>
        ))}
      <Section title={tr('Camera')} className="mt-5" aside={cur.camera ? <Btn onClick={() => patch({ camera: null })} icon={<X size={13} />}>{tr('Remove')}</Btn> : undefined}>
        {cur.camera ? (
          <div className="grid grid-cols-2 gap-3 @md:grid-cols-4">
            <Field label={tr('Sensor width (mm)')}>
              <NumBox value={cur.camera.w} onChange={(v) => setCam({ w: v })} disabled={!done} label={tr('Sensor width (mm)')} className={boxClass} />
            </Field>
            <Field label={tr('Sensor height (mm)')}>
              <NumBox value={cur.camera.h} onChange={(v) => setCam({ h: v })} disabled={!done} label={tr('Sensor height (mm)')} className={boxClass} />
            </Field>
            <Field label={tr('Pixel size (µm)')}>
              <NumBox value={cur.camera.pixel} onChange={(v) => setCam({ pixel: v })} disabled={!done} label={tr('Pixel size (µm)')} className={boxClass} />
            </Field>
            <Field label={tr('Reducer or Barlow on the camera (×)')}>
              <NumBox value={cur.camera.factor} onChange={(v) => setCam({ factor: v })} disabled={!done} label={tr('Reducer or Barlow on the camera (×)')} className={boxClass} />
            </Field>
          </div>
        ) : (
          <Btn onClick={() => patch({ camera: { name: '', w: 4.8, h: 3.6, pixel: 3.75, factor: 1 } })} icon={<Camera size={13} />} disabled={!done}>
            {tr('Add a camera')}
          </Btn>
        )}
        {cur.camera && (
          <div className="mt-3 grid grid-cols-2 gap-3 @md:max-w-xs">
            <Field label={tr('Seeing (″)')}>
              <NumBox value={cur.seeing ?? 0} onChange={(v) => patch({ seeing: v > 0 ? v : null })} disabled={!done} label={tr('Seeing (″)')} className={boxClass} />
            </Field>
          </div>
        )}
        {cam && cur.camera && (
          <div className="mt-3">
            {cur.camera.name && <div className="mb-1 text-[12.5px] text-fg-3" translate="no">{cur.camera.name}</div>}
            <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px] @md:grid-cols-3">
              <Fact label={tr('Field of view')} value={`${deg(cam.width)} × ${deg(cam.height)}`} note={fill(tr('{0} across the diagonal'), deg(cam.diagonal))} />
              <Fact label={tr('Image scale')} value={`${fmtNum(cam.scale, { maximumFractionDigits: 3 })} ″/px`} />
              {cam.sampling && cam.pixelsPerSeeing !== null && <Fact label={tr('Pixels across the seeing')} value={fmtNum(cam.pixelsPerSeeing, { maximumFractionDigits: 1 })} />}
            </dl>
            {cam.sampling && (
              <div className="mt-2.5 flex flex-wrap items-start gap-2 text-[13px]">
                <Chip tone={SAMPLING[cam.sampling].tone}>{SAMPLING[cam.sampling].name()}</Chip>
                <span className="min-w-0 grow basis-56 text-fg-2">
                  {SAMPLING[cam.sampling].text()}
                  {cam.idealScale && <> {fill(tr('For {0}″ seeing, aim for {1} to {2} ″/px.'), fmtNum(cur.seeing ?? 0, { maximumFractionDigits: 1 }), fmtNum(cam.idealScale[0], { maximumFractionDigits: 2 }), fmtNum(cam.idealScale[1], { maximumFractionDigits: 2 }))}</>}
                </span>
              </div>
            )}
          </div>
        )}
      </Section>
      {scope && (rows.length > 0 || cam) && (
        <Section title={tr('Fields against the full Moon')} className="mt-5">
          <Diagram rows={rows} cam={cam} shown={!!cur.camera} />
        </Section>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11.5px] font-medium text-fg-3">{label}</dt>
      <dd className="m-0 font-semibold tabular-nums">{value}</dd>
      {note && <dd className="m-0 text-[11.5px] text-fg-3">{note}</dd>}
    </div>
  );
}
