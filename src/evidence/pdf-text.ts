import type { PositionedTextLine } from './control-lines.ts';

interface TextItem {
  str: string;
  width: number;
  height: number;
  transform: number[];
}
interface Viewport {
  width: number;
  height: number;
  convertToViewportPoint(x: number, y: number): number[];
}

export function groupPageText(items: readonly (TextItem | object)[], view: Viewport, page: number): PositionedTextLine[] {
  type Cell = { text: string; x: number; y: number; right: number; top: number; bottom: number };
  const cells: Cell[] = [];
  for (const item of items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const [, , , , x, y] = item.transform;
    const [left, baseline] = view.convertToViewportPoint(x, y);
    const [right] = view.convertToViewportPoint(x + item.width, y);
    const height = Math.abs(item.height) || 8;
    if (![left, baseline, right, height].every(Number.isFinite) || right <= left) continue;
    cells.push({ text: item.str.trim(), x: left, y: baseline, right, top: baseline - height, bottom: baseline + height * 0.24 });
  }
  cells.sort((a, b) => a.y - b.y || a.x - b.x);
  const groups: Cell[][] = [];
  for (const cell of cells) {
    const last = groups.at(-1);
    if (last && Math.abs(last[0].y - cell.y) <= 2) last.push(cell);
    else groups.push([cell]);
  }
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return groups.flatMap((row) => {
    row.sort((a, b) => a.x - b.x);
    const x = clamp(row[0].x / view.width);
    const y = clamp(Math.min(...row.map((cell) => cell.top)) / view.height);
    const width = clamp(Math.max(...row.map((cell) => cell.right)) / view.width) - x;
    const height = clamp(Math.max(...row.map((cell) => cell.bottom)) / view.height) - y;
    return width > 0 && height > 0 ? [{ text: row.map((cell) => cell.text).join(' '), page, region: { x, y, width, height } }] : [];
  });
}
