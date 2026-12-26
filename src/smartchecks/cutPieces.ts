/** "3 × 45 m, 2 x 20.5, 60" → [{ length: 45, count: 3 }, { length: 20.5, count: 2 }, { length: 60, count: 1 }]; what can't be read comes back too. */
export interface Piece { length: number; count: number }

const NUMBER = "\\d+(?:\\.\\d+)?";
const UNIT = "(?:\\s*(?:m|mtr|mtrs|metres?|meters?|م|متر|أمتار))?";
const TIMES = new RegExp(`^(\\d+)\\s*[x×*]\\s*(${NUMBER})${UNIT}(?:\\s+(?:from|on|من)\\s.*)?$`, "i");
const ONE = new RegExp(`^(${NUMBER})${UNIT}(?:\\s+(?:from|on|من)\\s.*)?$`, "i");

export function readPieces(text: string): { pieces: Piece[]; unread: string[] } {
  const plain = text
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/٫/g, ".");
  const pieces: Piece[] = [], unread: string[] = [];
  for (const part of plain.split(/[\n,،;؛+]+/).map((p) => p.trim()).filter(Boolean)) {
    const times = TIMES.exec(part), one = ONE.exec(part);
    const piece = times ? { count: Number(times[1]), length: Number(times[2]) } : one ? { count: 1, length: Number(one[1]) } : null;
    if (piece && piece.count > 0 && piece.length > 0) pieces.push(piece);
    else unread.push(part);
  }
  return { pieces, unread };
}
