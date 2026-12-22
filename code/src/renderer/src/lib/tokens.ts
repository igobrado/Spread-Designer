/** Reads a pixel token from tokens.css, for layout maths that has to happen in script. */
export function tokenPx(name: `--${string}`, fallback: number): number {
  const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(value) ? value : fallback;
}
