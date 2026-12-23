/** Anything shorter is a browser bar coming or going, not a keyboard. */
const SMALLEST = 120;

/** How much of the page the on-screen keyboard covers, in CSS px; 0 when it's closed. Pinch zoom doesn't count. */
export function keyboardHeight(page: number, visible: { height: number; scale: number }): number {
  const covered = Math.round(page - visible.height * visible.scale);
  return covered >= SMALLEST ? covered : 0;
}
