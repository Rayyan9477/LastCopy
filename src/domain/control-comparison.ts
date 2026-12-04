export type CompareLevel = 'source-only' | 'row-keyed' | 'aggregate';
export type CompareState = 'not-provided' | 'incomparable' | 'matched' | 'discrepant';
export type DifferenceCode = 'REPORT_LINE_UNMATCHED' | 'NOT_ON_REPORT' | 'ATTRIBUTE_MISMATCH'
  | 'AGGREGATE_MISMATCH' | 'SCOPE_INCOMPARABLE';

interface ControlLoan { id: string; item: string; date: string; ordinal: number }
interface ControlHeld { id: string; ordinal: number }
interface ControlReportLine { id: string; loanId: string; item: string; issueDate: string }
export interface CompareControlInput {
  comparable: boolean;
  provided: boolean;
  loans: ControlLoan[];
  held: ControlHeld[];
  lines: ControlReportLine[];
  total?: number;
}
export interface CompareDifference {
  code: DifferenceCode;
  subject: string;
  ordinals: number[];
  lineIds: string[];
}
export interface CompareControlResult {
  level: CompareLevel;
  state: CompareState;
  reportCount: number | null;
  pending: string[];
  matchedOrdinals: number[];
  differences: CompareDifference[];
}

export function compareControl(input: CompareControlInput): CompareControlResult {
  const { provided, comparable, lines, total, loans, held } = input;
  const result: CompareControlResult = {
    level: 'source-only', state: 'not-provided', reportCount: null,
    pending: [], matchedOrdinals: [], differences: [],
  };
  if (!provided) return result;
  result.reportCount = total ?? lines.length;
  if (!comparable) {
    result.state = 'incomparable';
    result.differences.push({ code: 'SCOPE_INCOMPARABLE', subject: 'scope', ordinals: [], lineIds: [] });
    return result;
  }
  result.level = lines.length ? 'row-keyed' : 'aggregate';
  const differences = result.differences;
  if (total !== undefined && total !== (lines.length ? lines.length : loans.length)) {
    differences.push({ code: 'AGGREGATE_MISMATCH', subject: 'total', ordinals: [], lineIds: [] });
  }

  if (lines.length) {
    const byId = new Map<string, ControlLoan[]>();
    for (const loan of [...loans].sort((a, b) => a.ordinal - b.ordinal)) {
      const rows = byId.get(loan.id);
      if (rows) rows.push(loan);
      else byId.set(loan.id, [loan]);
    }
    const same = (loan: ControlLoan, line: ControlReportLine) => loan.item === line.item && loan.date === line.issueDate;
    const exact = (line: ControlReportLine) => !!byId.get(line.loanId)?.some((loan) => same(loan, line));
    const consumed = new Set<number>();
    const printed = new Set<string>();
    const unmatchedLines = new Map<string, CompareDifference>();
    const heldIds = new Set(held.map(({ id }) => id));
    const ordered = [...lines].sort((a, b) => Number(exact(b)) - Number(exact(a)) || a.id.localeCompare(b.id, 'en'));
    for (const line of ordered) {
      const rows = byId.get(line.loanId);
      if (!printed.has(line.loanId) && (rows || heldIds.has(line.loanId))) {
        printed.add(line.loanId);
        const loan = rows?.find((row) => same(row, line)) ?? rows?.[0];
        if (!loan) result.pending.push(line.id);
        else {
          consumed.add(loan.ordinal);
          if (same(loan, line)) result.matchedOrdinals.push(loan.ordinal);
          else differences.push({ code: 'ATTRIBUTE_MISMATCH', subject: line.loanId, ordinals: [loan.ordinal], lineIds: [line.id] });
        }
      } else {
        const existing = unmatchedLines.get(line.loanId);
        if (existing) existing.lineIds.push(line.id);
        else unmatchedLines.set(line.loanId, { code: 'REPORT_LINE_UNMATCHED', subject: line.loanId, ordinals: [], lineIds: [line.id] });
      }
    }
    for (const difference of unmatchedLines.values()) differences.push(difference);
    for (const [id, rows] of byId) {
      const ordinals = rows.filter(({ ordinal }) => !consumed.has(ordinal)).map(({ ordinal }) => ordinal);
      if (ordinals.length) differences.push({ code: 'NOT_ON_REPORT', subject: id, ordinals, lineIds: [] });
    }
  }
  result.state = differences.length || result.pending.length ? 'discrepant' : 'matched';
  return result;
}

