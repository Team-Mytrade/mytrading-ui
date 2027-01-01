/**
 * For each of `count` small fields, how many share its row when at most `most` fit on one. The last two rows
 * share what is left when it is little (3 + 3, not 5 + 1), so none stands alone on a wide row.
 * RecordDetailDrawer.css reads it as --per-row.
 */
export function fieldsPerRow(count: number, most: number): number[] {
  const perRow = Math.ceil(count / Math.ceil(count / most));
  const shares: number[] = [];
  while (shares.length < count) {
    const left = count - shares.length;
    const row = left > perRow && left < perRow * 1.5 ? Math.ceil(left / 2) : Math.min(perRow, left);
    shares.push(...Array<number>(row).fill(row));
  }
  return shares;
}
