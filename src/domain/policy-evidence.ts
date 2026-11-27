import { normalizeLoans, parseCharacterDate } from './mapping.ts';
import type { CharacterDatePolicy, NormalizedLoan, TableMapping } from './mapping.ts';
import type { AdapterResult } from '../formats/types.ts';

function temporalState(row: NormalizedLoan, date: string): 'open' | 'returned' | 'future' | 'unknown' {
  const issue = row.issueDate.value;
  if (!issue) return 'unknown';
  if (issue > date) return 'future';
  if (row.returnDate.returnState === 'unknown') return 'unknown';
  if (row.returnDate.value && row.returnDate.value <= date) return 'returned';
  return 'open';
}

export function compareDatePolicies(input: {
  result: AdapterResult;
  mapping: Extract<TableMapping, { role: 'loans' }>;
  schemaFingerprint: string;
  policies: readonly [CharacterDatePolicy, CharacterDatePolicy];
  controlDate: string;
  cutoverDate: string;
}) {
  const { result, mapping, schemaFingerprint, policies, controlDate, cutoverDate } = input;
  const calendar = { format: 'YYYY-MM-DD' } as const;
  if (!parseCharacterDate(controlDate, calendar) || !parseCharacterDate(cutoverDate, calendar) || controlDate > cutoverDate) {
    throw new Error('The control date and cutover date must be valid and ordered.');
  }
  const [first, alternative] = policies.map((policy) =>
    normalizeLoans(result, { ...mapping, characterDatePolicy: policy }, schemaFingerprint));
  const invalidDates = [first, alternative].map((values) => values.reduce((count, row) =>
    count + Number(row.issueDate.state === 'malformed') + Number(row.returnDate.state === 'malformed'), 0));
  const differingRows = first.flatMap((row, index) => {
    const other = alternative[index];
    const controlChanged = (temporalState(row, controlDate) === 'open') !== (temporalState(other, controlDate) === 'open');
    const cutoverChanged = temporalState(row, cutoverDate) !== temporalState(other, cutoverDate);
    return controlChanged || cutoverChanged ? [{ ordinal: row.ordinal, loanId: row.loanId.value, controlChanged, cutoverChanged }] : [];
  });
  return { invalidDates, differingRows };
}
