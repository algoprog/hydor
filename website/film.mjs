#!/usr/bin/env node
// The tour film in pieces (HLS) for the site: three qualities in two-second pieces, each far under Cloudflare Pages'
// 25 MiB a file, so the film can be as good as the connection allows (hls.js plays them; website/src/main.js). The single
// file (docs/media/hydor-launch.mp4) is what plays where the pieces cannot.
//
//   node website/film.mjs <the film's master>.mp4      about a minute and a half with 16 cores
//
// The single file is also made here (720p, 30 frames a second, under the 25 MiB), for browsers that play no pieces. All of it is
// about 200 MB, too much for git, so it stays outside the repository in a folder website/build.mjs reads:
// HYDOR_SITE_FILM, or ~/.cache/hydor-site/launch-film. The folder in it is named after its content (film-<hash>), so the
// pieces can be cached for good; film.json says which folder is the current one. Keep it: a deploy needs it.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const master = process.argv[2];
if (!master || !fs.existsSync(master)) {
  console.error('usage: node website/film.mjs <master>.mp4');
  process.exit(2);
}
const ROOT = process.env.HYDOR_SITE_FILM || path.join(os.homedir(), '.cache/hydor-site/launch-film');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-film-'));
// Each quality: its name, size, frame rate (null: the film's), x264's CRF and its ceiling.
const QUALITIES = [
  { name: '1080p', vf: 'hqdn3d=0.7:0.7:2:2', crf: 20, max: '16M', buf: '24M', level: '4.2', g: 120 },
  { name: '720p', vf: 'scale=1280:720:flags=lanczos,hqdn3d=0.6:0.6:2:2', crf: 21, max: '6M', buf: '9M', level: '4.0', g: 120 },
  { name: '480p', vf: 'fps=30,scale=854:480:flags=lanczos,hqdn3d=0.6:0.6:2:2', crf: 23, max: '1500k', buf: '2250k', level: '3.1', g: 60 },
];
const graph = `[0:v]split=${QUALITIES.length}${QUALITIES.map((_, i) => `[s${i}]`).join('')};${QUALITIES.map((q, i) => `[s${i}]${q.vf}[o${i}]`).join(';')}`;
const ff = ['-hide_banner', '-loglevel', 'error', '-y', '-i', master, '-filter_complex', graph];
for (const [i] of QUALITIES.entries()) ff.push('-map', `[o${i}]`, '-map', '0:a');
ff.push('-c:v', 'libx264', '-preset', 'slow', '-tune', 'film', '-pix_fmt', 'yuv420p', '-profile:v', 'high');
QUALITIES.forEach((q, i) => ff.push(`-crf:v:${i}`, String(q.crf), `-maxrate:v:${i}`, q.max, `-bufsize:v:${i}`, q.buf, `-level:v:${i}`, q.level, `-g:v:${i}`, String(q.g), `-keyint_min:v:${i}`, String(q.g), `-sc_threshold:v:${i}`, '0'));
ff.push('-flags', '+cgop', '-af', 'aresample=192000,alimiter=limit=0.66:attack=0.4:release=60:level=disabled,aresample=48000', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-f', 'hls', '-hls_time', '2', '-hls_playlist_type', 'vod', '-hls_segment_type', 'fmp4',
  '-hls_flags', 'independent_segments', '-master_pl_name', 'master.m3u8', '-var_stream_map', QUALITIES.map((q, i) => `v:${i},a:${i},name:${q.name}`).join(' '),
  '-hls_segment_filename', path.join(tmp, '%v/s_%03d.m4s'), path.join(tmp, '%v/index.m3u8'));
console.log(`encoding ${path.basename(master)} in ${QUALITIES.map((q) => q.name).join(', ')}`);
const run = spawnSync('nice', ['-n', '5', 'ffmpeg', ...ff], { stdio: 'inherit' });
if (run.status !== 0) process.exit(run.status ?? 1);

// What each quality really uses, for the player's choice: the average, and a little above it (the peaks are what the
// player's buffer is for; ffmpeg would give the highest two seconds, which keeps most people on the lower quality).
const seconds = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', master], { encoding: 'utf8' }).stdout.trim());
const bytes = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.m4s')).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0);
const size = { '1080p': '1920x1080', '720p': '1280x720', '480p': '854x480' };
const lines = ['#EXTM3U', '#EXT-X-VERSION:7', '#EXT-X-INDEPENDENT-SEGMENTS'];
const text = fs.readFileSync(path.join(tmp, 'master.m3u8'), 'utf8').split('\n');
for (const q of [...QUALITIES].reverse()) {
  const avg = Math.round((bytes(path.join(tmp, q.name)) * 8) / seconds / 1000) * 1000;
  const codecs = /CODECS="([^"]+)"/.exec(text.find((l, i) => text[i + 1] === `${q.name}/index.m3u8`) ?? '')?.[1] ?? '';
  lines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${Math.round(avg * 1.3)},AVERAGE-BANDWIDTH=${avg},RESOLUTION=${size[q.name]},CODECS="${codecs}"`, `${q.name}/index.m3u8`);
}
fs.writeFileSync(path.join(tmp, 'master.m3u8'), `${lines.join('\n')}\n`);

// The single file: two passes, as large as the limit allows.
const kbps = Math.floor((22.8 * 1048576 * 8) / seconds / 1000 - 128);
const one = path.join(tmp, 'single.mp4');
const common = ['-vf', 'fps=30,scale=1280:720:flags=lanczos,hqdn3d=1.2:1.2:3:3', '-c:v', 'libx264', '-preset', 'slower', '-tune', 'film', '-b:v', `${kbps}k`, '-maxrate', '9000k', '-bufsize', '18000k', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.0', '-x264-params', 'aq-mode=3:aq-strength=0.9:keyint=60:min-keyint=30', '-passlogfile', path.join(tmp, 'pass')];
console.log(`encoding the single file (720p at ${kbps} kbit/s)`);
for (const pass of [1, 2]) {
  const extra = pass === 1 ? ['-an', '-f', 'null', '/dev/null'] : ['-af', 'aresample=192000,alimiter=limit=0.66:attack=0.4:release=60:level=disabled,aresample=48000', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-movflags', '+faststart', one];
  const r = spawnSync('nice', ['-n', '5', 'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', master, ...common, '-pass', String(pass), ...extra], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const singleBytes = fs.statSync(one).size;
if (singleBytes > 25 * 1024 * 1024) throw new Error(`the single file is ${singleBytes} bytes: over 25 MiB`);
fs.rmSync(path.join(tmp, 'pass-0.log'), { force: true });
fs.rmSync(path.join(tmp, 'pass-0.log.mbtree'), { force: true });
// It is kept beside the pieces, named after its content.
const singleName = `single-${crypto.createHash('sha256').update(fs.readFileSync(one)).digest('hex').slice(0, 8)}.mp4`;
fs.mkdirSync(ROOT, { recursive: true });
fs.copyFileSync(one, path.join(ROOT, singleName));
fs.rmSync(one);

const files = fs.readdirSync(tmp, { recursive: true }).filter((f) => fs.statSync(path.join(tmp, f)).isFile()).sort();
const hash = crypto.createHash('sha256');
let total = 0;
for (const f of files) {
  hash.update(f).update(fs.readFileSync(path.join(tmp, f)));
  total += fs.statSync(path.join(tmp, f)).size;
}
const largest = Math.max(...files.map((f) => fs.statSync(path.join(tmp, f)).size));
if (largest > 25 * 1024 * 1024) throw new Error(`a piece is ${largest} bytes: Cloudflare Pages refuses more than 25 MiB`);
const dir = `film-${hash.digest('hex').slice(0, 8)}`;
fs.mkdirSync(ROOT, { recursive: true });
fs.rmSync(path.join(ROOT, dir), { recursive: true, force: true });
fs.cpSync(tmp, path.join(ROOT, dir), { recursive: true });
fs.rmSync(tmp, { recursive: true, force: true });
fs.writeFileSync(path.join(ROOT, 'film.json'), JSON.stringify({ dir, single: singleName, seconds, qualities: QUALITIES.map((q) => q.name), pieces: files.length, bytes: total, source: path.basename(master) }, null, 2) + '\n');
// The folder this replaces stays until the next one, so a deploy can be gone back to; older ones go.
for (const f of fs.readdirSync(ROOT).filter((x) => /^single-[0-9a-f]{8}\.mp4$/.test(x) && x !== singleName)) fs.rmSync(path.join(ROOT, f), { force: true });
const old = fs.readdirSync(ROOT).filter((f) => /^film-[0-9a-f]{8}$/.test(f) && f !== dir);
for (const f of old.slice(1)) fs.rmSync(path.join(ROOT, f), { recursive: true, force: true });
console.log(`${dir}: ${files.length} files, ${(total / 1e6).toFixed(0)} MB (largest ${(largest / 1048576).toFixed(2)} MiB) in ${ROOT}`);
