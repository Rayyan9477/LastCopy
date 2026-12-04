import { normalizeLoans } from './mapping.ts';
import type { CharacterDatePolicy } from './mapping.ts';
import { normalizeCatalogue } from './normalize.ts';
import { compareDatePolicies } from './policy-evidence.ts';
import { sha256 } from './digests.ts';
import { basisDigests } from './basis.ts';
import type { AdapterResult, RowObservation } from '../formats/types.ts';
import { declaredCodePage, decodeFieldText } from '../formats/codepages/index.ts';
import type { PreparedCase } from './setup.ts';
import type { ReviewBase, ReviewRow } from './review-types.ts';

export async function createReviewBase(prepared: PreparedCase, inputs: [AdapterResult, AdapterResult]): Promise<ReviewBase> {
  const [catalogue, loans] = prepared.sources;
  if (catalogue.mapping.role !== 'catalogue' || loans.mapping.role !== 'loans'
      || inputs.some((input, index) => input.role !== prepared.sources[index].role || input.sourceSha256 !== prepared.sources[index].sha256)) {
    throw new Error('The prepared mappings no longer match the archive sources.');
  }
  const items = normalizeCatalogue(inputs[0], catalogue.mapping, catalogue.schemaFingerprint);
  const loanRows = normalizeLoans(inputs[1], loans.mapping, loans.schemaFingerprint);
  const lines = prepared.control.kind === 'report' ? prepared.control.confirmed : [];
  const { controlDate, cutoverDate } = prepared.scope;
  const chosen = loans.mapping.characterDatePolicy;
  const datePolicies: CharacterDatePolicy[] = [];
  const policySensitive = new Set<number>();
  if (chosen && chosen.format !== 'YYYY-MM-DD') {
    const dayFirst = chosen.format.startsWith('DD');
    const alternative: CharacterDatePolicy = 'centuryPivot' in chosen
      ? { format: dayFirst ? 'MM/DD/YY' : 'DD/MM/YY', centuryPivot: chosen.centuryPivot }
      : { format: dayFirst ? 'MM/DD/YYYY' : 'DD/MM/YYYY' };
    datePolicies.push(chosen, alternative);
    for (const row of compareDatePolicies({ result: inputs[1], mapping: loans.mapping,
      schemaFingerprint: loans.schemaFingerprint, policies: [chosen, alternative], controlDate, cutoverDate }).differingRows) {
      policySensitive.add(row.ordinal);
    }
  }

  async function physical(input: AdapterResult, row: RowObservation, codePage: string) {
    const bytes = input.sourceBytes.subarray(row.byteRange.start, row.byteRange.start + row.byteRange.length);
    const memo = row.fields.find((field) => field.memo)?.memo;
    let memoText: string | undefined;
    if (memo) {
      const addressable = codePage !== 'leave-undecoded' || !memo.bytes.some((byte) => byte >= 128);
      try { if (addressable) memoText = decodeFieldText(memo.bytes, codePage === 'leave-undecoded' ? 'windows-1252' : codePage); }
      catch { memoText = undefined; }
    }
    return {
      key: `${input.role}:${row.ordinal}` as const, role: input.role, ordinal: row.ordinal,
      deleted: row.deleted, beyondDeclared: row.beyondDeclaredCount, bytes, rawSha256: await sha256(bytes),
      fields: row.fields.map((field) => ({ name: field.field, offset: field.byteRange.start - row.byteRange.start, length: field.byteRange.length, type: field.type })),
      locator: { role: input.role, sourceSha256: input.sourceSha256, recordOrdinal: row.ordinal, byteRange: row.byteRange },
      memo: memo && { locator: memo.locator, bytes: memo.bytes, digest: await sha256(memo.bytes), text: memoText },
      memoLimited: row.fields.some(({ state }) => state === 'memo-limited') || undefined,
      // Risky when the confirmed decoder is not the page the header declares. An absent or unsupported mark declares none.
      highBitUndeclared: codePage !== 'leave-undecoded' && declaredCodePage(input.header.codePageMark) !== codePage
        && ((memo?.bytes.some((byte) => byte >= 128) ?? false)
          || row.fields.some((field) => field.type === 'C' && field.rawBytes.some((byte) => byte >= 128))),
    };
  }
  const rows: ReviewRow[] = [];
  for (let index = 0; index < items.length; index += 128) {
    rows.push(...await Promise.all(items.slice(index, index + 128).map(async (item) => {
      // An unmapped catalogue branch is intentionally absent: it is neither a gap nor VALUE_UNKNOWN.
      // A mapped branch with no value is a gap, and only blank or null marks it as a branch-only gap.
      const branchGap = !!item.branch && !item.branch.value;
      return {
        ...await physical(inputs[0], inputs[0].rows[item.ordinal - 1], catalogue.mapping.codePage),
        id: item.itemCode.value, item: item.itemCode.value, branch: item.branch?.value, label: item.displayLabel?.value,
        catalogueBranchMissing: (branchGap && (item.branch!.state === 'blank' || item.branch!.state === 'null')) || undefined,
        missing: [!item.itemCode.value && 'item', branchGap && 'branch'].filter((name): name is string => !!name),
      };
    })));
  }
  for (let index = 0; index < loanRows.length; index += 128) {
    rows.push(...await Promise.all(loanRows.slice(index, index + 128).map(async (row) => ({
      ...await physical(inputs[1], inputs[1].rows[row.ordinal - 1], loans.mapping.codePage),
      id: row.loanId.value, item: row.itemCode.value, branch: row.branch.value, borrower: row.borrowerRef.value,
      borrowerBlank: (row.borrowerRef.state === 'blank' || row.borrowerRef.state === 'null') || undefined,
      issueDate: row.issueDate.value, returnDate: row.returnDate.value, returnState: row.returnDate.returnState,
      missing: [!row.loanId.value && 'id', !row.itemCode.value && 'item', !row.branch.value && 'branch',
        !row.borrowerRef.value && 'borrower', !row.issueDate.value && 'issueDate', row.returnDate.returnState === 'unknown' && 'returnDate']
        .filter((name): name is string => !!name),
    }))));
  }
  return {
    prepared, rows, rowIndex: new Map(rows.map((row) => [row.key, row])), lines, policySensitive, datePolicies,
    basisDigest: (await basisDigests(prepared)).basisDigest,
  };
}



