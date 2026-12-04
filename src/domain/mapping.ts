import { decodeFieldText } from '../formats/codepages/index.ts';
import { calendarDate } from '../formats/scalars.ts';
import type { AdapterResult, FieldObservation, Locator, RowObservation, TableRole, ValueState } from '../formats/types.ts';

export type CharacterDatePolicy =
  | { format: 'YYYY-MM-DD' }
  | { format: 'DD/MM/YYYY' | 'MM/DD/YYYY' }
  | { format: 'DD/MM/YY' | 'MM/DD/YY'; centuryPivot: number };

type MappingColumns = { itemCode: string; branch: string };
type ReturnConvention = { blank: boolean; null: boolean; zeroDate: boolean };

interface MappingBase {
  schemaFingerprint: string;
  codePage: string | 'leave-undecoded';
}

export type TableMapping = MappingBase & (
  | { role: 'catalogue'; fields: { itemCode: string; branch?: string; displayLabel?: string } }
  | {
      role: 'loans';
      fields: MappingColumns & { loanId: string; borrowerRef: string; issueDate: string; returnDate: string };
      characterDatePolicy?: CharacterDatePolicy;
      noRecordedReturn: ReturnConvention;
    }
);

export interface LocatedValue {
  sourceState: ValueState;
  state: ValueState;
  value?: string;
  locator: Locator;
}

export type MappedReturn = LocatedValue & { returnState: 'recorded' | 'none-recorded' | 'unknown' };

export interface NormalizedLoan {
  ordinal: number;
  deleted: boolean | null;
  beyondDeclaredCount: boolean;
  loanId: LocatedValue;
  itemCode: LocatedValue;
  borrowerRef: LocatedValue;
  branch: LocatedValue;
  issueDate: LocatedValue;
  returnDate: MappedReturn;
}

export const centuryPivotRange = { min: 0, max: 99 } as const;
export const validCenturyPivot = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= centuryPivotRange.min && value <= centuryPivotRange.max;

export const canReuseMapping = (mapping: TableMapping, schemaFingerprint: string | null, role: TableRole): boolean =>
  mapping.schemaFingerprint === schemaFingerprint && mapping.role === role;

export function mappingProblems(mapping: TableMapping, result: AdapterResult, schemaFingerprint: string | null): string[] {
  if (!canReuseMapping(mapping, schemaFingerprint, result.role)) return ['Mapping schema or source role changed.'];
  const problems: string[] = [];
  const required = mapping.role === 'loans'
    ? ['itemCode', 'branch', 'loanId', 'borrowerRef', 'issueDate', 'returnDate']
    : ['itemCode', ...(mapping.fields.branch ? ['branch'] : []), ...(mapping.fields.displayLabel ? ['displayLabel'] : [])];
  const columns: Record<string, string | undefined> = mapping.fields;
  for (const purpose of required) {
    const name = columns[purpose];
    const field = result.fields.find((field) => field.name === name && field.supported && !field.system);
    const date = purpose === 'issueDate' || purpose === 'returnDate';
    const compatible = date ? ['C', 'D'] : ['C', 'N', 'I'];
    if (!field || !compatible.includes(field.type)) {
      problems.push(`${purpose} must reference a compatible source field.`);
    } else if (date && field.type === 'C' && mapping.role === 'loans' && (
      !mapping.characterDatePolicy || ('centuryPivot' in mapping.characterDatePolicy
        && !validCenturyPivot(mapping.characterDatePolicy.centuryPivot))
    )) {
      problems.push(`${purpose} requires an explicit character date policy.`);
    }
  }
  return problems;
}

function getField(row: RowObservation, field: string): FieldObservation {
  const observation = row.fields.find((candidate) => candidate.field === field);
  if (!observation) throw new Error(`Source row does not contain mapped field ${field}.`);
  return observation;
}

function locate(result: AdapterResult, row: RowObservation, field: FieldObservation): Locator {
  return {
    sourceSha256: result.sourceSha256, role: result.role, recordOrdinal: row.ordinal,
    field: field.field, byteRange: field.byteRange,
  };
}

function decodeMappedText(field: FieldObservation, page: TableMapping['codePage']): Pick<LocatedValue, 'state' | 'value'> {
  if (field.state === 'value' && typeof field.value === 'string') return { state: 'value', value: field.value };
  if (field.state !== 'undecoded') return { state: field.state };
  if (page === 'leave-undecoded' && field.rawBytes.some((byte) => byte >= 128)) return { state: 'undecoded' };
  try {
    const value = decodeFieldText(field.rawBytes, page === 'leave-undecoded' ? 'windows-1252' : page, true);
    return { state: 'value', value };
  } catch {
    return { state: 'malformed' };
  }
}

export function parseCharacterDate(text: string, policy: CharacterDatePolicy): string | null {
  if (policy.format === 'YYYY-MM-DD') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(text);
    return match ? calendarDate(Number(match[1]), Number(match[2]), Number(match[3])) : null;
  }
  const width = 'centuryPivot' in policy ? 2 : 4;
  const match = /^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/u.exec(text);
  if (!match || match[3].length !== width) return null;
  let year = Number(match[3]);
  if ('centuryPivot' in policy) {
    const pivot = policy.centuryPivot;
    if (!validCenturyPivot(pivot)) return null;
    year += year < pivot ? 2000 : 1900;
  }
  const monthFirst = policy.format.startsWith('MM');
  return calendarDate(year, Number(match[monthFirst ? 1 : 2]), Number(match[monthFirst ? 2 : 1]));
}

export function locateMappedField(result: AdapterResult, row: RowObservation, name: string, page: TableMapping['codePage']): LocatedValue {
  const field = getField(row, name);
  return { ...decodeMappedText(field, page), sourceState: field.state, locator: locate(result, row, field) };
}

export function locateMappedDate(
  result: AdapterResult, row: RowObservation, name: string,
  page: TableMapping['codePage'], policy?: CharacterDatePolicy,
): LocatedValue {
  const field = getField(row, name);
  const located = { ...decodeMappedText(field, page), sourceState: field.state, locator: locate(result, row, field) };
  if (field.type !== 'C' || located.state !== 'value') return located;
  if (!policy) return { locator: located.locator, sourceState: located.sourceState, state: 'undecoded' };
  const value = parseCharacterDate(located.value!, policy);
  return value === null
    ? { locator: located.locator, sourceState: located.sourceState, state: 'malformed' }
    : { ...located, value };
}

function isSerializedZero(bytes: Uint8Array, page: TableMapping['codePage']): boolean {
  if (bytes.length && bytes.every((byte) => byte === 0)) return true;
  try {
    const content = decodeFieldText(bytes, page === 'leave-undecoded' ? 'windows-1252' : page, true);
    return /^(?:00000000|0000-00-00|00\/00\/(?:00|0000))$/u.test(content);
  } catch {
    return false;
  }
}

export function normalizeLoans(
  result: AdapterResult, mapping: Extract<TableMapping, { role: 'loans' }>, schemaFingerprint: string | null,
): NormalizedLoan[] {
  const problems = mappingProblems(mapping, result, schemaFingerprint);
  if (problems.length) throw new Error(problems.join(' '));
  const { fields, codePage, characterDatePolicy, noRecordedReturn } = mapping;
  return result.rows.map((row) => {
    const text = (name: string) => locateMappedField(result, row, name, codePage);
    const date = (name: string) => locateMappedDate(result, row, name, codePage, characterDatePolicy);
    const returned = date(fields.returnDate);
    const explicitlyEmpty =
      (returned.state === 'blank' && noRecordedReturn.blank)
      || (returned.state === 'null' && noRecordedReturn.null)
      || ((returned.state === 'malformed' || returned.state === 'blank') && noRecordedReturn.zeroDate
          && isSerializedZero(getField(row, fields.returnDate).rawBytes, codePage));
    return {
      ordinal: row.ordinal, deleted: row.deleted, beyondDeclaredCount: row.beyondDeclaredCount,
      loanId: text(fields.loanId), itemCode: text(fields.itemCode), borrowerRef: text(fields.borrowerRef),
      branch: text(fields.branch), issueDate: date(fields.issueDate),
      returnDate: { ...returned, returnState: returned.state === 'value' ? 'recorded' : explicitlyEmpty ? 'none-recorded' : 'unknown' },
    };
  });
}
