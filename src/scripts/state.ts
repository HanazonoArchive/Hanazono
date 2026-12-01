/**
 * Root classes that describe app state (playing, muted, intro).
 * Astro's router replaces <html> attributes on every navigation,
 * so they are re-applied after each swap.
 */
const on = new Set<string>();
const root = document.documentElement;
export function flag(name: string, value: boolean) {
  value ? on.add(name) : on.delete(name);
  root.classList.toggle(name, value);
}
export const has = (name: string) => on.has(name);
document.addEventListener('astro:after-swap', () => on.forEach((c) => root.classList.add(c)));
// pick up flags set by the inline head script
['pre-intro', 'booting'].forEach((c) => { if (root.classList.contains(c)) on.add(c); });
