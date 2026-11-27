# LC-04 AGY row comparison draft

AGY CLI completed successfully in conversation `fd23df0a-cc47-4666-80b0-fe58615d48a3`. Codex reviewed the draft against the frozen contract. The integrated comparator uses indexed matching, treats pending report lines separately, and keeps an incomparable report at source-only confidence.

```ts
export type CompareLevel = 'source-only' | 'row-keyed' | 'aggregate';
export type CompareState = 'not-provided' | 'incomparable' | 'matched' | 'discrepant';
export type DifferenceCode =
  | 'REPORT_LINE_UNMATCHED'
  | 'NOT_ON_REPORT'
  | 'ATTRIBUTE_MISMATCH'
  | 'AGGREGATE_MISMATCH'
  | 'SCOPE_INCOMPARABLE';

export interface ControlLoan {
  id: string;
  item: string;
  date: string;
  ordinal: number;
}

export interface ControlHeld {
  id: string;
  ordinal: number;
}

export interface ControlReportLine {
  id: string;
  loanId: string;
  item: string;
  issueDate: string;
}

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

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function uniqueSortedNumbers(values: number[]): number[] {
  return Array.from(new Set(values)).sort((a, b) => a - b);
}

function uniqueSortedStrings(values: string[]): string[] {
  return Array.from(new Set(values)).sort(compareStrings);
}

function addDifference(
  map: Map<string, CompareDifference>,
  code: DifferenceCode,
  subject: string,
  ordinals: number[],
  lineIds: string[],
): void {
  const key = `${code}\0${subject}`;
  const existing = map.get(key);
  if (existing) {
    existing.ordinals = uniqueSortedNumbers([...existing.ordinals, ...ordinals]);
    existing.lineIds = uniqueSortedStrings([...existing.lineIds, ...lineIds]);
  } else {
    map.set(key, {
      code,
      subject,
      ordinals: uniqueSortedNumbers(ordinals),
      lineIds: uniqueSortedStrings(lineIds),
    });
  }
}

function finalizeDifferences(map: Map<string, CompareDifference>): CompareDifference[] {
  return Array.from(map.values()).sort(
    (a, b) => compareStrings(a.code, b.code) || compareStrings(a.subject, b.subject),
  );
}

export function compareControl(input: CompareControlInput): CompareControlResult {
  if (!input.provided) {
    return {
      level: 'source-only',
      state: 'not-provided',
      reportCount: null,
      pending: [],
      matchedOrdinals: [],
      differences: [],
    };
  }

  const hasLines = input.lines.length > 0;
  const hasTotal = input.total !== undefined;
  const reportCount = hasLines ? input.lines.length : (input.total ?? 0);

  if (!input.comparable) {
    const level: CompareLevel = hasLines ? 'row-keyed' : hasTotal ? 'aggregate' : 'source-only';
    return {
      level,
      state: 'incomparable',
      reportCount,
      pending: [],
      matchedOrdinals: [],
      differences: [
        {
          code: 'SCOPE_INCOMPARABLE',
          subject: 'scope',
          ordinals: [],
          lineIds: [],
        },
      ],
    };
  }

  if (!hasLines && hasTotal) {
    const differences: CompareDifference[] =
      input.total === input.loans.length
        ? []
        : [
            {
              code: 'AGGREGATE_MISMATCH',
              subject: 'total',
              ordinals: [],
              lineIds: [],
            },
          ];

    return {
      level: 'aggregate',
      state: differences.length === 0 ? 'matched' : 'discrepant',
      reportCount,
      pending: [],
      matchedOrdinals: [],
      differences,
    };
  }

  const sortedLoans = [...input.loans].sort(
    (a, b) => compareStrings(a.id, b.id) || a.ordinal - b.ordinal,
  );
  const sortedLines = [...input.lines].sort(
    (a, b) => compareStrings(a.loanId, b.loanId) || compareStrings(a.id, b.id),
  );

  const acceptedOrdinalsById = new Map<string, Set<number>>();
  for (const loan of sortedLoans) {
    let set = acceptedOrdinalsById.get(loan.id);
    if (!set) {
      set = new Set<number>();
      acceptedOrdinalsById.set(loan.id, set);
    }
    set.add(loan.ordinal);
  }

  const heldOnlyOrdinalsById = new Map<string, number[]>();
  for (const h of [...input.held].sort(
    (a, b) => compareStrings(a.id, b.id) || a.ordinal - b.ordinal,
  )) {
    if (acceptedOrdinalsById.get(h.id)?.has(h.ordinal)) {
      continue;
    }
    const list = heldOnlyOrdinalsById.get(h.id) ?? [];
    if (!list.includes(h.ordinal)) {
      list.push(h.ordinal);
      heldOnlyOrdinalsById.set(h.id, list);
    }
  }

  const loanMatched = new Array<boolean>(sortedLoans.length).fill(false);
  const lineMatched = new Array<boolean>(sortedLines.length).fill(false);
  const matchedOrdinals: number[] = [];

  // Pass 1: Prioritize exact matches (same loan ID, item, and date).
  for (let i = 0; i < sortedLoans.length; i++) {
    const loan = sortedLoans[i];
    for (let j = 0; j < sortedLines.length; j++) {
      if (lineMatched[j]) continue;
      const line = sortedLines[j];
      if (line.loanId === loan.id && line.item === loan.item && line.issueDate === loan.date) {
        loanMatched[i] = true;
        lineMatched[j] = true;
        matchedOrdinals.push(loan.ordinal);
        break;
      }
    }
  }

  const unmatchedLoansById = new Map<string, number[]>();
  for (let i = 0; i < sortedLoans.length; i++) {
    if (loanMatched[i]) continue;
    const loan = sortedLoans[i];
    const indices = unmatchedLoansById.get(loan.id) ?? [];
    indices.push(i);
    unmatchedLoansById.set(loan.id, indices);
  }

  const pending: string[] = [];
  const diffMap = new Map<string, CompareDifference>();

  // Pass 2: Evaluate remaining printed lines against unmatched accepted loans, held-only ordinals, or as unmatched.
  for (let j = 0; j < sortedLines.length; j++) {
    if (lineMatched[j]) continue;
    const line = sortedLines[j];
    const unmatchedLoanIndices = unmatchedLoansById.get(line.loanId);

    if (unmatchedLoanIndices && unmatchedLoanIndices.length > 0) {
      const loanIndex = unmatchedLoanIndices.shift()!;
      loanMatched[loanIndex] = true;
      addDifference(
        diffMap,
        'ATTRIBUTE_MISMATCH',
        line.loanId,
        [sortedLoans[loanIndex].ordinal],
        [line.id],
      );
      continue;
    }

    const heldOrdinals = heldOnlyOrdinalsById.get(line.loanId);
    if (heldOrdinals && heldOrdinals.length > 0) {
      heldOrdinals.shift();
      pending.push(line.id);
      continue;
    }

    addDifference(diffMap, 'REPORT_LINE_UNMATCHED', line.loanId || line.id, [], [line.id]);
  }

  // Remaining unmatched accepted loans have no printed representation.
  for (let i = 0; i < sortedLoans.length; i++) {
    if (loanMatched[i]) continue;
    const loan = sortedLoans[i];
    addDifference(diffMap, 'NOT_ON_REPORT', loan.id, [loan.ordinal], []);
  }

  // Printed total inconsistent with its own row count is an aggregate difference.
  if (hasTotal && input.total !== input.lines.length) {
    addDifference(diffMap, 'AGGREGATE_MISMATCH', 'total', [], []);
  }

  const differences = finalizeDifferences(diffMap);

  return {
    level: 'row-keyed',
    state: differences.length === 0 ? 'matched' : 'discrepant',
    reportCount,
    pending: uniqueSortedStrings(pending),
    matchedOrdinals: uniqueSortedNumbers(matchedOrdinals),
    differences,
  };
}
```

