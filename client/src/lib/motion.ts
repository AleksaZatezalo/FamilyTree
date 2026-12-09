/** Length of an animated viewport change: none for people who ask for less motion. */
export function motionDuration(milliseconds: number): number {
  if (typeof window.matchMedia !== 'function') return 0;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : milliseconds;
}
