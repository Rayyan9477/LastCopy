import { parseCharacterDate } from '../domain/mapping.ts';
import { validBranch, validRegion } from './control-lines.ts';
import type { PositionedTextLine, ReportScope, ControlProposal } from './control-lines.ts';

// Only the documented printed template produces automatic proposals. Other reports can be keyed.
const headingPattern = /^\s*Loans outstanding\s*·\s*Branch\s+([^·]+?)\s*·\s*as at\s+(\d{2}\/\d{2}\/\d{4})\s*$/u;
const loanPattern = /^\s*(L-\d+)\s+([A-Z]-?\d+)\s+.+?\s+[A-Z]-\d+\s+(\d{2}\/\d{2}\/\d{4})\s*$/u;
const totalPattern = /^\s*Loans outstanding:\s*(\d+)\s*$/u;
const printedDate = { format: 'DD/MM/YYYY' } as const;

export function parseControlProposals(
  lines: readonly PositionedTextLine[], reportHash: string,
): { scope: ReportScope | null; proposals: ControlProposal[] } {
  let scope: ReportScope | null = null;
  let scopeAmbiguous = false;
  const proposals: ControlProposal[] = [];

  for (const [index, line] of lines.entries()) {
    if (!Number.isSafeInteger(line.page) || line.page < 1 || !validRegion(line.region)) continue;
    const heading = headingPattern.exec(line.text);
    if (heading) {
      const branch = heading[1].trim();
      const controlDate = parseCharacterDate(heading[2], printedDate);
      if (controlDate && validBranch(branch) && !scopeAmbiguous) {
        if (scope === null) scope = { branch, controlDate };
        else if (scope.branch !== branch || scope.controlDate !== controlDate) {
          scope = null;
          scopeAmbiguous = true;
        }
      }
      continue;
    }

    const source = {
      id: `${reportHash}:p${line.page}:line${index + 1}`, reportHash,
      page: line.page, region: { ...line.region }, method: 'text-layer' as const,
    };
    const loan = loanPattern.exec(line.text);
    if (loan) {
      const [, loanId, item, rawDate] = loan;
      const issueDate = parseCharacterDate(rawDate, printedDate);
      if (issueDate) proposals.push({ ...source, kind: 'loan', loanId, item, issueDate });
      continue;
    }

    const totalMatch = totalPattern.exec(line.text);
    const total = totalMatch ? Number(totalMatch[1]) : NaN;
    if (Number.isSafeInteger(total) && total >= 0) proposals.push({ ...source, kind: 'total', total });
  }
  return { scope, proposals };
}
