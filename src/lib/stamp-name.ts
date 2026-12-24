/** Widths of Geist Bold capitals in em, for the letters that stray from the usual 0.7. */
const WIDE: Record<string, number> = { I: 0.31, J: 0.6, L: 0.6, E: 0.63, F: 0.6, T: 0.65, M: 0.88, W: 1, O: 0.77, Q: 0.77, G: 0.75, " ": 0.27, "-": 0.45, ".": 0.3, "'": 0.3 };
const LETTER = 0.72;
/** Letter spacing in em: the stamp's own, and a tighter one for names that have to shrink. */
const LOOSE = 0.14, TIGHT = 0.05;
/** What fits across a stamp at its full type size, in em. */
const ROOM = 5;
const MOST_LINES = 3;

const width = (line: string, spacing: number) => [...line.toUpperCase()].reduce((n, c) => n + (WIDE[c] ?? LETTER) + spacing, 0);

const join = (parts: string[]) => parts.join("").trim();

/** Every way to put the parts on at most `lines` lines, in order. */
function breaks(parts: string[], lines: number): string[][] {
  if (parts.length <= 1 || lines === 1) return [[join(parts)]];
  return [[join(parts)], ...parts.slice(1).flatMap((_, i) => breaks(parts.slice(i + 1), lines - 1).map((rest) => [join(parts.slice(0, i + 1)), ...rest]))];
}

/**
 * How a name sits on a stamp: the line breaks that let it print biggest, and its width in em, which the stamp divides
 * its own width by to get the type size. Among equals, the fewest lines and then the most even.
 */
export function stampName(name: string): { lines: string[]; em: number; spacing: number } {
  const widest = (ls: string[], spacing: number) => Math.max(...ls.map((l) => width(l, spacing)));
  // Words, and the pieces of a hyphenated one, each with what follows it.
  const options = breaks(name.match(/[^\s-]+[\s-]*/g) ?? [name], MOST_LINES);
  const loose = options.filter((ls) => widest(ls, LOOSE) <= ROOM);
  const spacing = loose.length ? LOOSE : TIGHT;
  const [lines] = [...(loose.length ? loose : options)].sort((a, b) =>
    (loose.length ? a.length - b.length : 0) || widest(a, spacing) - widest(b, spacing) || a.length - b.length);
  return { lines, em: Math.round(widest(lines, spacing) * 100) / 100, spacing };
}
