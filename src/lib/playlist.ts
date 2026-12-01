// Server-side: builds the playlist from /public/audio at build time (or on each dev request).
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { site, type Track } from '../site.config';

const AUDIO = /\.(mp3|ogg|oga|m4a|aac|wav|flac|opus)$/i;
const base = (src: string) => decodeURIComponent(src.split('/').pop() ?? '').replace(AUDIO, '');
const pretty = (name: string) => name.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());

export function buildPlaylist(): Track[] {
  let files: string[] = [];
  try {
    files = readdirSync(join(process.cwd(), 'public', 'audio')).filter((f) => AUDIO.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  } catch {}
  const exists = new Set(files.map((f) => `/audio/${f}`));
  // listed tracks first (in config order, only if the file is there), then any other files
  const listed = site.tracks.filter((t) => exists.has(t.src) || !files.length);
  const known = new Set(listed.map((t) => t.src));
  const found: Track[] = files
    .filter((f) => !known.has(`/audio/${f}`))
    .map((f) => ({ src: `/audio/${encodeURIComponent(f)}`, title: pretty(f.replace(AUDIO, '')), artist: '', bpm: site.defaultBpm }));
  const all = [...listed, ...found];
  // the file named "Intro" always goes first
  const i = all.findIndex((t) => base(t.src).toLowerCase() === 'intro');
  if (i > 0) all.unshift(...all.splice(i, 1));
  return all;
}

export const trackMeta = (t: Track) => [t.artist, `${t.bpm} BPM`].filter(Boolean).join(' · ');
