// Client-side: the playlist the server built (embedded in the page by Shell.astro).
import type { Track } from '../site.config';

const el = document.getElementById('hz-playlist');
export const playlist: Track[] = el ? JSON.parse(el.textContent || '[]') : [];
