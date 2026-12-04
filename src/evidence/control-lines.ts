import { parseCharacterDate } from '../domain/mapping.ts';

export interface Region { x: number; y: number; width: number; height: number }
export interface PositionedTextLine { text: string; page: number; region: Region }
export interface ReportScope { branch: string; controlDate: string }
interface EvidenceSource {
  id: string;
  reportHash: string;
  page: number;
  region: Region;
  method: 'text-layer' | 'keyed';
}
export type ControlValue =
  | { kind: 'loan'; loanId: string; item: string; issueDate: string }
  | { kind: 'total'; total: number };
export type ControlProposal = EvidenceSource & ControlValue;
export type ControlLine = ControlProposal & { independence: 'parser-independent'; confirmedBy: string };

const iso = { format: 'YYYY-MM-DD' } as const;
export const validDate = (value: string) => parseCharacterDate(value, iso) !== null;
export const validBranch = (branch: string) => branch.trim().length > 0 && branch.length <= 80;
export function validRegion({ x, y, width, height }: Region): boolean {
  return [x, y, width, height].every(Number.isFinite)
    && x >= 0 && y >= 0 && width > 0 && height > 0
    && x + width <= 1 + 1e-8 && y + height <= 1 + 1e-8;
}

export function keyedProposal(
  reportHash: string, page: number, region: Region, value: ControlValue, id: string,
): ControlProposal {
  if (!Number.isSafeInteger(page) || page < 1 || !validRegion(region)) {
    throw new Error('Select a valid area of the report page.');
  }
  if (value.kind === 'total') {
    if (!Number.isSafeInteger(value.total) || value.total < 0) throw new Error('Enter a whole number of loans.');
  } else if (!value.loanId.trim() || !value.item.trim() || value.loanId.length > 96 || value.item.length > 96 || !validDate(value.issueDate)) {
    throw new Error('Enter a loan ID, item code and valid issue date.');
  }
  const source = { id, reportHash, page, region: { ...region }, method: 'keyed' as const };
  return value.kind === 'total' ? { ...source, ...value }
    : { ...source, ...value, loanId: value.loanId.trim(), item: value.item.trim() };
}

export function confirmControlLine(proposal: ControlProposal, actor: string): ControlLine {
  if (!actor.trim() || actor.length > 100) throw new Error('Enter a reviewer name or initials before confirming evidence.');
  return { ...proposal, region: { ...proposal.region }, independence: 'parser-independent', confirmedBy: actor.trim() };
}
