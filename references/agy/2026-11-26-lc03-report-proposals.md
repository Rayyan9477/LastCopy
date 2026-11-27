# LC-03 AGY report parser contribution

AGY CLI conversation `78a4188b-4789-45b7-9898-8c4ea2a9fc81` returned SUCCESS after 47.4349742 seconds. AGY drafted template recognition, ambiguity handling and the proposal loop. Codex corrected the item capture (the draft captured the description), reused the domain date parser for ISO output, and replaced the custom ID hash with a direct report-hash/page/row locator key.

## Sanitized brief

```text
Write one TypeScript module for a browser-local legacy tool-library control-report intake. Work only from this synthetic interface. No browsing, tools, shell, or files. Return only the implementation of parseControlProposals and local helpers, with import type { PositionedTextLine, ReportScope, ControlProposal } from './control-lines.ts'; use the type below.
PositionedTextLine={text:string; page:number; region:{x:number;y:number;width:number;height:number}} with normalized top-left region, 1-based page. ReportScope={branch:string; controlDate:string}. ControlProposal is a union: {kind:'loan'; id:string; reportHash:string; page:number; region:{x:number;y:number;width:number;height:number}; method:'text-layer'|'keyed'; loanId:string; item:string; issueDate:string} or {kind:'total'; same common properties; total:number}. Signature parseControlProposals(lines: readonly PositionedTextLine[], reportHash: string): { scope:ReportScope|null; proposals:ControlProposal[] }. Source lines are already grouped by page and geometry by a separate PDF.js step, in report order. Example heading "Loans outstanding · Branch MAIN · as at 18/04/2026"; another fixture is Branch ANNEX. Row examples "L-1001 T-001 Claw hammer M-0001 28/03/2026", "L-1017 T7 Cordless drill 18V M-0017 17/04/2026". Total "Loans outstanding: 18"; aggregate-only reports contain no loan rows. Parse only this documented template. Validate DD/MM/YYYY as a real Gregorian date, safe nonnegative integer totals, scope only when one consistent unambiguous heading (repeats of identical scope okay). Exact rows should preserve source spelling of ID and item. Ignore unrecognizable lines so they can be keyed by a person. Use stable unique IDs tied to position and hash; never dedupe potentially duplicated loan records or fill in data. Return proposals only; no confirmed authority or I/O. Prefer a small clear implementation.
```

## Original response

```ts
import type { PositionedTextLine, ReportScope, ControlProposal } from './control-lines.ts';

const HEADING_PATTERN =
  /^\s*Loans outstanding\s*·\s*Branch\s+([^\s·]+(?:\s+[^\s·]+)*?)\s*·\s*as at\s+(\d{2}\/\d{2}\/\d{4})\s*$/;
const LOAN_ROW_PATTERN =
  /^\s*(L-\d+)\s+T-?\d+\s+(.+?)\s+M-\d+\s+(\d{2}\/\d{2}\/\d{4})\s*$/;
const TOTAL_ROW_PATTERN = /^\s*Loans outstanding:\s*(\d+)\s*$/;

function isValidGregorianDate(value: string): boolean {
  const parts = value.split('/');
  if (parts.length !== 3) return false;

  const day = Number(parts[0]);
  const month = Number(parts[1]);
  const year = Number(parts[2]);

  if (
    !Number.isInteger(day) ||
    !Number.isInteger(month) ||
    !Number.isInteger(year) ||
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1
  ) {
    return false;
  }

  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [
    31,
    isLeapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ][month - 1];

  return day <= daysInMonth;
}

function fnv1a32(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function createProposalId(
  kind: ControlProposal['kind'],
  reportHash: string,
  line: PositionedTextLine,
  index: number,
): string {
  const key = [
    kind,
    reportHash,
    line.page,
    line.region.x,
    line.region.y,
    line.region.width,
    line.region.height,
    index,
  ].join('|');

  return `${kind}-${fnv1a32(key, 0x811c9dc5)}${fnv1a32(key, 0x01000193)}`;
}

export function parseControlProposals(
  lines: readonly PositionedTextLine[],
  reportHash: string,
): { scope: ReportScope | null; proposals: ControlProposal[] } {
  let scope: ReportScope | null = null;
  let scopeAmbiguous = false;
  const proposals: ControlProposal[] = [];

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const headingMatch = HEADING_PATTERN.exec(line.text);
    if (headingMatch) {
      const [, branch, controlDate] = headingMatch;
      if (isValidGregorianDate(controlDate) && !scopeAmbiguous) {
        if (scope === null) {
          scope = { branch, controlDate };
        } else if (scope.branch !== branch || scope.controlDate !== controlDate) {
          scope = null;
          scopeAmbiguous = true;
        }
      }
      continue;
    }

    const loanMatch = LOAN_ROW_PATTERN.exec(line.text);
    if (loanMatch) {
      const [, loanId, item, issueDate] = loanMatch;
      if (!isValidGregorianDate(issueDate)) continue;

      proposals.push({
        kind: 'loan',
        id: createProposalId('loan', reportHash, line, index),
        reportHash,
        page: line.page,
        region: { ...line.region },
        method: 'text-layer',
        loanId,
        item,
        issueDate,
      });
      continue;
    }

    const totalMatch = TOTAL_ROW_PATTERN.exec(line.text);
    if (totalMatch) {
      const total = Number(totalMatch[1]);
      if (!Number.isSafeInteger(total) || total < 0) continue;

      proposals.push({
        kind: 'total',
        id: createProposalId('total', reportHash, line, index),
        reportHash,
        page: line.page,
        region: { ...line.region },
        method: 'text-layer',
        total,
      });
    }
  }

  return { scope, proposals };
}
```
