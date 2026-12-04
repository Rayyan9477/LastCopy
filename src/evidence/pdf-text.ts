import type { PositionedTextLine, Region } from './control-lines.ts';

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
// The unrotated viewport also maps its own pixels back to PDF user space.
interface BaseViewport extends Viewport {
  convertToPdfPoint(x: number, y: number): number[];
}

const isText = (item: TextItem | object): item is TextItem => 'str' in item && typeof item.str === 'string';

/** Count of items that carry visible text, whether or not they can be placed on the page. */
export function readableTextItems(items: readonly (TextItem | object)[]): number {
  let count = 0;
  for (const item of items) if (isText(item) && item.str.trim()) count += 1;
  return count;
}

export function unplacedPagesNotice(pages: readonly number[]): string {
  const label = pages.length === 1 ? `page ${pages[0]}` : `pages ${pages.join(', ')}`;
  return `Text was found on ${label}, but its position could not be placed. Select page regions and key the control lines.`;
}

export function unproposedTextNotice(pages: readonly number[]): string {
  const label = pages.length === 1 ? `page ${pages[0]}` : `pages ${pages.join(', ')}`;
  return `Text was found on ${label}, but no scope or control lines could be proposed. Select page regions and key the control lines.`;
}

/**
 * Groups page text into rows in each text run's local reading frame (where its advance vector `transform[0..1]`
 * is horizontal left-to-right), then projects each row's bounding box into `display`.
 */
export function groupPageText(
  items: readonly (TextItem | object)[], display: Viewport, page: number, base?: BaseViewport,
): PositionedTextLine[] {
  if (!base) {
    const [ox] = display.convertToViewportPoint(0, 0);
    const [ax] = display.convertToViewportPoint(1, 0);
    if (!Number.isFinite(ox) || !Number.isFinite(ax) || ax <= ox) return [];
  }
  type Cell = {
    text: string;
    leadingSpace: boolean;
    trailingSpace: boolean;
    left: number;
    right: number;
    baseline: number;
    top: number;
    bottom: number;
    height: number;
  };
  type Bucket = { ux: number; uy: number; cells: Cell[] };
  const buckets = new Map<number, Bucket>();
  for (const item of items) {
    if (!isText(item)) continue;
    const text = item.str.trim();
    if (!text) continue;
    const [a, b, c, d, x, y] = item.transform;
    const len = Math.hypot(a, b);
    if (!Number.isFinite(len) || len === 0) continue;
    const ux = a / len;
    const uy = b / len;
    const left = x * ux + y * uy;
    const right = left + item.width;
    const baseline = x * uy - y * ux;
    const height = Math.abs(item.height) || Math.hypot(c, d) || 8;
    if (![left, right, baseline, height].every(Number.isFinite) || right <= left) continue;
    const rawAngle = Math.round((Math.atan2(uy, ux) * 180) / Math.PI);
    const angleKey = rawAngle === -180 ? 180 : rawAngle;
    let bucket = buckets.get(angleKey);
    if (!bucket) {
      bucket = { ux, uy, cells: [] };
      buckets.set(angleKey, bucket);
    }
    bucket.cells.push({
      text,
      leadingSpace: /^\s/u.test(item.str),
      trailingSpace: /\s$/u.test(item.str),
      left,
      right,
      baseline,
      top: baseline - height,
      bottom: baseline + height * 0.24,
      height,
    });
  }
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  function projectBox(minLeft: number, minTop: number, maxRight: number, maxBottom: number, ux: number, uy: number): Region | null {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const [cu, cv] of [
      [minLeft, minTop], [maxRight, minTop],
      [minLeft, maxBottom], [maxRight, maxBottom],
    ]) {
      const pdfX = cu * ux + cv * uy;
      const pdfY = cu * uy - cv * ux;
      const [dx, dy] = display.convertToViewportPoint(pdfX, pdfY);
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
      xs.push(clamp(dx / display.width));
      ys.push(clamp(dy / display.height));
    }
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  }
  const lines: PositionedTextLine[] = [];
  for (const { ux, uy, cells } of buckets.values()) {
    cells.sort((a, b) => a.baseline - b.baseline || a.left - b.left);
    const groups: Cell[][] = [];
    for (const cell of cells) {
      const last = groups.at(-1);
      const anchor = last?.[0];
      if (!last || !anchor) { groups.push([cell]); continue; }
      // Fragments can sit a quarter of a text height on either side of the nominal baseline.
      // Compare against the first fragment so a chain of small gaps cannot consume a second row.
      const height = Math.min(anchor.height, cell.height);
      const drift = cell.baseline - anchor.baseline;
      const overlap = Math.min(anchor.right, cell.right) - Math.max(anchor.left, cell.left);
      const narrowerWidth = Math.min(anchor.right - anchor.left, cell.right - cell.left);
      if (drift <= Math.min(8, Math.max(2, height * 0.45))
          || (drift <= Math.min(8, Math.max(2, height * 0.5)) && overlap <= narrowerWidth / 2)) last.push(cell);
      else groups.push([cell]);
    }
    for (const row of groups) {
      row.sort((a, b) => a.left - b.left);
      const first = row[0];
      let text = first.text;
      let top = first.top;
      let right = first.right;
      let bottom = first.bottom;
      for (let i = 1; i < row.length; i += 1) {
        const prev = row[i - 1];
        const curr = row[i];
        const gap = curr.left - prev.right;
        const refHeight = Math.min(prev.height, curr.height);
        const joinDirectly = !prev.trailingSpace && !curr.leadingSpace && gap < refHeight * 0.2;
        text += (joinDirectly ? '' : ' ') + curr.text;
        top = Math.min(top, curr.top);
        right = Math.max(right, curr.right);
        bottom = Math.max(bottom, curr.bottom);
      }
      const region = projectBox(first.left, top, right, bottom, ux, uy);
      if (region && region.width > 0 && region.height > 0) lines.push({ text, page, region });
    }
  }
  return lines;
}
