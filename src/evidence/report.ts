import { AbortException, getDocument, PasswordException, version } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { ControlProposal, ReportScope, PositionedTextLine } from './control-lines.ts';
import { groupPageText, readableTextItems, unplacedPagesNotice, unproposedTextNotice } from './pdf-text.ts';
import { parseControlProposals } from './proposals.ts';
import { identifyScan } from './scan.ts';

export const reportPdfVersion = version;
export const reportPdfOptions = {
  isEvalSupported: false, enableXfa: false, useWasm: false, useSystemFonts: true, maxImageSize: 16_000_000,
} as const;
export const maxReportBytes = 32 * 1024 * 1024;
const maxPages = 60;
const maxTextItems = 40_000;
const maxTextCharacters = 2_000_000;

interface AttachedReport {
  name: string;
  sourceSha256: string;
  pageCount: number;
  scope: ReportScope | null;
  proposals: ControlProposal[];
  notice?: string;
  destroy: () => Promise<void>;
}
export type LocalReport = AttachedReport & (
  | { kind: 'pdf'; document: PDFDocumentProxy }
  | { kind: 'scan'; imageUrl: string; width: number; height: number }
);

const hasPdfHeader = (bytes: Uint8Array) => new TextDecoder().decode(bytes.subarray(0, 1024)).includes('%PDF-');

async function fingerprint(bytes: Uint8Array<ArrayBuffer>) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function boundedPageText(page: PDFPageProxy, budget: { items: number; characters: number }, signal?: AbortSignal) {
  const reader = page.streamTextContent().getReader();
  const accumulated: Awaited<ReturnType<PDFPageProxy['getTextContent']>>['items'] = [];
  try {
    for (;;) {
      signal?.throwIfAborted();
      const part = await reader.read();
      if (part.done) return accumulated;
      const items = part.value.items as typeof accumulated;
      budget.items += items.length;
      for (const item of items) if ('str' in item) budget.characters += item.str.length;
      if (budget.items > maxTextItems || budget.characters > maxTextCharacters) return null;
      for (const item of items) accumulated.push(item);
    }
  } finally {
    void reader.cancel(new AbortException('Report text extraction stopped.')).catch(() => {});
    reader.releaseLock();
  }
}

export async function readReport(file: File, signal?: AbortSignal): Promise<LocalReport> {
  if (file.size === 0 || file.size > maxReportBytes) throw new Error('Choose a PDF, PNG or JPEG up to 32 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  signal?.throwIfAborted();
  const sourceSha256 = await fingerprint(bytes);
  signal?.throwIfAborted();
  if (!hasPdfHeader(bytes)) {
    const image = identifyScan(bytes);
    if (!image || image.width < 1 || image.height < 1 || image.width * image.height > 16_000_000) {
      throw new Error('Choose a PDF or a PNG or JPEG scan within 16 megapixels.');
    }
    const blob = new Blob([bytes], { type: image.type });
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob);
        bitmap.close();
      } catch { throw new Error('The selected scan could not be drawn. Choose a complete PNG or JPEG.'); }
      signal?.throwIfAborted();
    }
    const imageUrl = URL.createObjectURL(blob);
    return {
      kind: 'scan', name: file.name, sourceSha256, pageCount: 1, scope: null, proposals: [], imageUrl,
      width: image.width, height: image.height, destroy: async () => URL.revokeObjectURL(imageUrl),
    };
  }

  const task = getDocument({ ...reportPdfOptions, data: bytes });
  let disposal: Promise<void> | undefined;
  async function destroy() {
    signal?.removeEventListener('abort', abort);
    disposal ??= task.destroy();
    return disposal;
  }
  const abort = () => { void destroy().catch(() => {}); };
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const document = await task.promise;
    signal?.throwIfAborted();
    if (document.numPages > maxPages) throw new Error('This report exceeds 60 pages. Attach the relevant excerpt.');
    const lines: PositionedTextLine[] = [];
    let notice: string | undefined;
    const unplaced: number[] = [];
    const readablePages: number[] = [];
    const budget = { items: 0, characters: 0 };
    for (let pageNo = 1; pageNo <= document.numPages; pageNo += 1) {
      signal?.throwIfAborted();
      let page: PDFPageProxy | undefined;
      try {
        page = await document.getPage(pageNo);
        const items = await boundedPageText(page, budget, signal);
        if (!items) {
          lines.length = 0;
          notice = 'The text layer exceeds the extraction limit. Select page regions and key the control lines.';
          break;
        }
        const display = page.getViewport({ scale: 1 });
        // Group in the page's unrotated frame, then map each box to the displayed (rotated) frame.
        const rotated = ((page.rotate % 360) + 360) % 360 !== 0;
        const placed = groupPageText(items, display, pageNo, rotated ? page.getViewport({ scale: 1, rotation: 0 }) : undefined);
        const readableCount = readableTextItems(items);
        if (readableCount > 0) readablePages.push(pageNo);
        if (placed.length === 0 && readableCount > 0) unplaced.push(pageNo);
        lines.push(...placed);
      } catch {
        signal?.throwIfAborted();
        notice = 'Part of the text layer could not be read. Inspect the pages and key any missing evidence.';
      } finally {
        page?.cleanup();
      }
    }
    const { scope, proposals } = parseControlProposals(lines, sourceSha256);
    if (!notice && unplaced.length > 0) notice = unplacedPagesNotice(unplaced);
    else if (!notice && readablePages.length > 0 && scope === null && proposals.length === 0) {
      notice = unproposedTextNotice(readablePages);
    }
    return { kind: 'pdf', document, destroy, name: file.name, sourceSha256, pageCount: document.numPages, scope, proposals, notice };
  } catch (error) {
    await destroy().catch(() => {});
    if (!signal?.aborted && (error instanceof PasswordException || (error instanceof Error && error.name === 'PasswordException'))) {
      throw new Error('This PDF is password-protected. Remove the password or attach a scan.');
    }
    throw error;
  }
}
