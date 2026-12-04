import { currentBuild } from '../domain/build.ts';
import { reviewLimits, unmappedCatalogueLimit } from '../domain/review-limits.ts';
import { isPassivePrintDocument, printContainsHandoffEvidence, printContainsHeldRows, printContainsSheetSample, printHandoff } from '../export/print.ts';
import { compareControl } from '../domain/control-comparison.ts';
import { sha256 } from '../domain/digests.ts';
import { reviewCsv } from '../export/csv.ts';
import { readDecisionRecords } from '../export/decision-records.ts';
import { jsonBytes, jsonlBytes, readJsonl, wireJson } from '../export/jsonl.ts';
import { outputs } from '../export/manifest.ts';
import type { Manifest } from '../export/manifest.ts';
import { validateDecisionBindings } from './decision-bindings.ts';
import { businessFingerprint, isCatalogue, isException, isLoan } from '../export/records.ts';
import type { BusinessRecords, ExceptionRecord } from '../export/records.ts';
import { packRelease, sameBytes, unpackRelease } from '../export/zip.ts';
import type { ReleaseFiles } from '../export/zip.ts';
import { readBasis, validApp } from '../persistence/case-basis.ts';
import type { ReleaseBasis } from '../persistence/case-basis.ts';
import { journalDigest } from '../persistence/journal.ts';
import { decodeUtf8, hasText, isEnum, isHash, isInteger, isObject, readJson, requireValue, textBytes } from '../persistence/validation.ts';
import type { Journal } from '../domain/review-types.ts';

export interface VerifiedRelease {
  releaseId: string;
  manifest: Manifest;
  basis: ReleaseBasis;
  journal: Journal;
  records: BusinessRecords;
  files: ReleaseFiles;
}

function readManifest(bytes: Uint8Array): Manifest {
  const value = readJson(bytes, 'manifest.json');
  requireValue(isObject(value) && value.schema === 'lastcopy.manifest/1' && validApp(value.app)
    && hasText(value.rulesVersion) && isHash(value.basisDigest) && isHash(value.decisionSetDigest) && isHash(value.businessDigest)
    && isObject(value.dates) && isObject(value.comparison) && isObject(value.ledger) && Array.isArray(value.limits)
    && value.limits.every(hasText) && Array.isArray(value.outputs) && value.outputs.length === outputs.length
    && isEnum(value.label, ['Source-only', 'Reviewed with holds', 'Reviewed, aggregate only', 'Reviewed and reconciled']),
    'Invalid manifest.json header.');
  const exactKeys = (item: Record<string, unknown>, keys: string[]) => Object.keys(item).length === keys.length
    && keys.every((key) => Object.hasOwn(item, key));
  requireValue(exactKeys(value, ['schema', 'app', 'rulesVersion', 'basisDigest', 'decisionSetDigest', 'businessDigest',
    'dates', 'comparison', 'ledger', 'rollForward', 'label', 'outputs', 'limits'])
    && exactKeys(value.dates, ['control', 'cutover']) && exactKeys(value.app as unknown as Record<string, unknown>, ['version', 'build']),
    'manifest.json has unrecognized fields.');
  const listed = value.outputs as unknown[];
  requireValue(outputs.every((path, i) => {
    const output = listed[i];
    return isObject(output) && exactKeys(output, ['path', 'sha256', 'bytes']) && output.path === path && isHash(output.sha256) && isInteger(output.bytes);
  }), 'manifest.json must enumerate every output exactly once.');
  requireValue(sameBytes(jsonBytes(value), bytes), 'manifest.json is not in canonical form.');
  return value as unknown as Manifest;
}

function validateRecordBindings(records: BusinessRecords, basis: ReleaseBasis, journal: Journal) {
  const decisions = new Map(journal.decisions.map((decision) => [decision.id, decision]));
  const references = new Map(basis.originals.map(({ role, sha256: hash }) => [role, hash]));
  const physical = new Map([...records.catalogue, ...records.loans].map((row) => [row.key, row]));
  for (const [rows, role] of [[records.catalogue, 'catalogue'], [records.loans, 'loans']] as const) {
    for (const [index, row] of rows.entries()) {
      requireValue(row.key === role + ':' + (index + 1) && row.locators[0].role === role
        && row.locators[0].recordOrdinal === index + 1 && row.locators.every((ref) =>
          (ref.role === role || ref.role === role + '-memo') && references.get(ref.role) === ref.sourceSha256)
        && row.decisionRefs.every((id) => decisions.has(id)), role + ' record has a mismatched locator or decision reference.');
    }
  }
  const exceptions = new Set<string>();
  const issueKeys = new Set<string>();
  const positions = new Map([...physical.keys()].map((key, index) => [key, index]));
  const issuesByRow = new Map<string, Extract<ExceptionRecord, { kind: 'issue' }>[] >();
  let lastRow = -1;
  for (const row of records.exceptions) {
    if (row.kind === 'issue') {
      requireValue(!issueKeys.has(row.issueKey) && (!row.decisionRef || decisions.has(row.decisionRef))
        && (row.state === 'retired' || row.rows.every((key) => physical.has(key))), 'exceptions.jsonl has an invalid issue reference.');
      issueKeys.add(row.issueKey);
      if (row.state !== 'retired') for (const key of row.rows) {
        const issues = issuesByRow.get(key) ?? [];
        issues.push(row);
        issuesByRow.set(key, issues);
      }
    } else {
      const source = physical.get(row.key);
      const position = positions.get(row.key) ?? -1;
      requireValue(!issueKeys.size && position > lastRow, 'exceptions.jsonl has a misplaced physical row.');
      lastRow = position;
      requireValue(!exceptions.has(row.key) && source
        && (row.disposition === 'override' || source.disposition === row.disposition)
        && wireJson(row.locators) === wireJson(source.locators) && wireJson(row.decisionRefs) === wireJson(source.decisionRefs),
        'exceptions.jsonl has an invalid physical row reference.');
      exceptions.add(row.key);
    }
  }
  requireValue([...physical.values()].every((row) => (row.disposition !== 'held' && row.disposition !== 'excluded')
    || exceptions.has(row.key)), 'exceptions.jsonl omits a physical held or excluded row.');
  const legacy = basis.app.build !== currentBuild.build;
  for (const row of records.exceptions) {
    if (row.kind !== 'row') continue;
    const issues = issuesByRow.get(row.key) ?? [];
    const decisionFor = (issue: (typeof issues)[number]) => issue.decisionRef ? decisions.get(issue.decisionRef) : undefined;
    requireValue(wireJson(row.codes) === wireJson([...new Set(issues.map(({ code }) => code))]),
      row.key + ' exception codes differ from its issues.');
    if (row.disposition === 'override') {
      requireValue(legacy && issues.some((issue) => issue.code === 'ROW_OVERRIDE' && issue.state === 'resolved' && decisionFor(issue)),
        row.key + ' has an unsupported override exception.');
    }
    const outcome = row.disposition === 'held' ? 'hold' : 'exclude';
    const chosen = issues.find((issue) => (issue.state === 'held' || issue.state === 'resolved')
      && decisionFor(issue)?.outcomes.some((entry) => entry.key === row.key && entry.outcome === outcome));
    const matches = (issue: (typeof issues)[number]) => row.reason === issue.reason && row.nextAction === issue.nextAction;
    const previousChoice = legacy && (issues.find((issue) => issue.state === 'held' && decisionFor(issue))
      ?? issues.find((issue) => issue.state === 'resolved' && decisionFor(issue)));
    requireValue((chosen ? matches(chosen) : row.nextAction === null) || (previousChoice && matches(previousChoice)),
      row.key + ' exception reason or next action differs from the journal.');
  }
}

function verifySummary(manifest: Manifest, basis: ReleaseBasis, records: BusinessRecords, journal: Journal) {
  const { control, scope } = basis.prepared;
  const lines = control.kind === 'report' ? control.confirmed.filter((line) => line.kind === 'loan') : [];
  const printedIds = new Set(lines.map(({ loanId }) => loanId));
  const total = control.kind === 'report' ? control.confirmed.find((line) => line.kind === 'total')?.total : undefined;
  const open = (row: BusinessRecords['loans'][number]) => !!row.issueDate && row.issueDate <= scope.controlDate
    && (row.returnState === 'none-recorded' || (!!row.returnDate && row.returnDate > scope.controlDate));
  const cohort = records.loans.filter(({ controlMember }) => controlMember);
  const held = records.loans.filter((row) => row.disposition === 'held' && open(row));
  requireValue(records.loans.every((row) => row.controlMember === ((row.disposition === 'accepted-open' || row.disposition === 'historical')
    && (open(row) || (row.returnState === 'closed-by-evidence' && !!row.issueDate && row.issueDate <= scope.controlDate
      && basis.prepared.scopeComparison === 'equal' && !!row.loanId && printedIds.has(row.loanId))))),
    'loans.jsonl contains an invalid control-cohort membership.');
  const comparison = compareControl({ provided: control.kind === 'report', comparable: basis.prepared.scopeComparison === 'equal',
    lines, total, loans: cohort.map((row) => ({ id: row.loanId!, item: row.itemCode!, date: row.issueDate!, ordinal: row.locators[0].recordOrdinal! })),
    held: held.filter(({ loanId }) => loanId).map((row) => ({ id: row.loanId!, ordinal: row.locators[0].recordOrdinal! })),
  });
  const cohortIds = new Set(cohort.map(({ loanId }) => loanId));
  const possibleCount = new Set(held.filter(({ loanId }) => !cohortIds.has(loanId)).map((row) => row.loanId ?? row.key)).size;
  const issues = records.exceptions.filter((row) => row.kind === 'issue');
  const differences = new Map(comparison.differences.map((difference) => [difference.code + '/' + difference.subject, difference]));
  const bound = (issue: (typeof issues)[number]) => {
    const difference = differences.get(issue.code + '/' + issue.subject);
    const expected = difference?.ordinals.map((ordinal) => 'loans:' + ordinal).sort().join(',');
    return difference && expected === [...issue.rows].sort().join(',') ? difference : undefined;
  };
  const reportedDifferences = new Set(issues.filter((issue) => issue.role === 'report' && issue.state !== 'retired')
    .map(bound).filter((difference) => difference !== undefined));
  requireValue(comparison.differences.every((difference) => reportedDifferences.has(difference)),
    'exceptions.jsonl omits a required report comparison issue.');
  const explanations = issues.filter((issue) => issue.role === 'report' && issue.state === 'resolved');
  const decisions = new Map(journal.decisions.map((decision) => [decision.id, decision]));
  const evidence = new Map(journal.evidence.map((entry) => [entry.id, entry]));
  const explained = new Set(explanations.map((issue) => {
    const decision = issue.decisionRef && decisions.get(issue.decisionRef);
    const difference = bound(issue);
    requireValue(difference, 'exceptions.jsonl has an unsupported report explanation.');
    const accepted = cohort.find((row) => row.key === 'loans:' + difference.ordinals[0]);
    requireValue(decision && decision.issueKey === issue.issueKey && decision.code === issue.code
      && decision.role === 'report' && decision.subject === issue.subject && !decision.outcomes.length
      && decision.citations.some((citation) => {
        const proof = citation.kind === 'evidence' && evidence.get(citation.id);
        return proof && proof.kind === 'borrower-confirmation' && proof.result === 'confirmed-out'
          && proof.subject === issue.subject && proof.checkedOn >= scope.controlDate
          && (issue.code === 'NOT_ON_REPORT' || (issue.code === 'ATTRIBUTE_MISMATCH'
            && proof.confirmedItem === accepted?.itemCode && proof.confirmedIssueDate === accepted?.issueDate));
      }), 'exceptions.jsonl has an unsupported report explanation.');
    return issue.code + '/' + issue.subject;
  })).size;
  const matched = new Set(comparison.matchedOrdinals);
  const independent = new Set(explanations.flatMap(({ rows }) => rows));
  for (const row of [...records.catalogue, ...records.loans]) {
    const expected = row.kind !== 'loan' || !row.controlMember ? 'none'
      : matched.has(row.locators[0].recordOrdinal!) ? 'row-keyed'
        : independent.has(row.key) ? 'independent' : comparison.level === 'aggregate' ? 'aggregate' : 'none';
    requireValue(row.corroboration === expected, row.key + ' corroboration differs from the verified comparison.');
  }
  const state = comparison.state === 'discrepant' && !comparison.pending.length && explained === differences.size ? 'explained' : comparison.state;
  const expectedComparison: Manifest['comparison'] = { report: comparison.reportCount, level: comparison.level, state,
    accepted: cohort.length, possibleRange: [cohort.length, cohort.length + possibleCount], explainedDifferences: explained };
  requireValue(wireJson(manifest.comparison) === wireJson(expectedComparison), 'manifest.json control comparison differs from the typed records.');
  const tally = (rows: (BusinessRecords['loans'][number] | BusinessRecords['catalogue'][number])[], state: string) =>
    rows.filter(({ disposition }) => disposition === state).length;
  const loans = { physical: records.loans.length, accepted: tally(records.loans, 'accepted-open'), historical: tally(records.loans, 'historical'),
    excluded: tally(records.loans, 'excluded'), held: tally(records.loans, 'held'), unreadBytes: basis.unreadBytes.loans };
  const catalogue = { physical: records.catalogue.length, accepted: tally(records.catalogue, 'accepted'),
    excluded: tally(records.catalogue, 'excluded'), held: tally(records.catalogue, 'held'), unreadBytes: basis.unreadBytes.catalogue };
  requireValue(wireJson(manifest.ledger) === wireJson({ loans, catalogue }), 'manifest.json counts differ from the typed records.');
  const unresolved = issues.some(({ state }) => state === 'open' || state === 'held' || state === 'stale');
  const label = comparison.level === 'source-only' ? 'Source-only' : unresolved || state === 'discrepant' || loans.held || catalogue.held
    ? 'Reviewed with holds' : comparison.level === 'aggregate' ? 'Reviewed, aggregate only' : 'Reviewed and reconciled';
  requireValue(manifest.label === label, 'manifest.json label differs from the disposition and comparison state.');
  const closed = cohort.filter(({ returnState }) => returnState === 'closed-by-evidence').map(({ key }) => key);
  const included = records.loans.filter(({ disposition }) => disposition === 'accepted-open' || disposition === 'historical');
  const rollForward = scope.controlDate !== scope.cutoverDate || closed.length ? {
    opening: cohort.length, closing: loans.accepted, closedByEvidence: closed,
    issued: included.filter((row) => row.returnState !== 'closed-by-evidence' && row.issueDate && row.issueDate > scope.controlDate).map(({ key }) => key),
    returned: included.filter((row) => row.returnDate && row.returnDate > scope.controlDate && row.returnDate <= scope.cutoverDate).map(({ key }) => key),
  } : null;
  requireValue(wireJson(manifest.rollForward) === wireJson(rollForward), 'manifest.json roll-forward differs from the typed records.');
  const limits = reviewLimits(basis.prepared, comparison.level, {
    closures: included.some(({ returnState }) => returnState === 'closed-by-evidence'),
    issued: included.filter((row) => row.returnState !== 'closed-by-evidence' && row.issueDate && row.issueDate > scope.controlDate).length,
    omissions: explanations.filter(({ code }) => code === 'NOT_ON_REPORT').length,
  });
  if (control.kind === 'report') limits.push('The control report is independent of the archive parser and reflects the legacy system’s printed view.');
  // Releases from before the disclosure was added can still pass bundle-only integrity.
  const expectedLimits = manifest.app.build !== currentBuild.build && !manifest.limits.includes(unmappedCatalogueLimit)
    ? limits.filter((limit) => limit !== unmappedCatalogueLimit) : limits;
  requireValue(wireJson(manifest.limits) === wireJson(expectedLimits), 'manifest.json limits differ from the typed records.');
}

export async function verifyReleaseFiles(files: ReleaseFiles, expectedReleaseId?: string): Promise<VerifiedRelease> {
  requireValue(Object.keys(files).length === outputs.length + 1 && files['manifest.json'] instanceof Uint8Array, 'Release file inventory is incomplete.');
  const manifest = readManifest(files['manifest.json']);
  const releaseId = await sha256(files['manifest.json']);
  if (expectedReleaseId) requireValue(releaseId === expectedReleaseId, 'manifest.json does not match the expected release ID.');
  for (const output of manifest.outputs) {
    const bytes = files[output.path];
    requireValue(bytes instanceof Uint8Array && bytes.length === output.bytes && await sha256(bytes) === output.sha256,
      output.path + ' does not match the manifest length or SHA-256.');
  }
  const basis = await readBasis(readJson(files['basis.json'], 'basis.json'));
  requireValue(sameBytes(jsonBytes(basis), files['basis.json']) && basis.basisDigest === manifest.basisDigest
    && wireJson(basis.app) === wireJson(manifest.app) && basis.rulesVersion === manifest.rulesVersion
    && basis.prepared.scope.controlDate === manifest.dates.control && basis.prepared.scope.cutoverDate === manifest.dates.cutover,
    'basis.json and manifest.json disagree.');
  const journal = await readDecisionRecords(basis, files['decisions.jsonl']);
  requireValue(await journalDigest(basis, journal) === manifest.decisionSetDigest, 'decisions.jsonl has a mismatched decision-set digest.');
  const records = { catalogue: readJsonl(files['catalogue.jsonl'], isCatalogue, 'catalogue.jsonl'),
    loans: readJsonl(files['loans.jsonl'], isLoan, 'loans.jsonl'),
    exceptions: readJsonl(files['exceptions.jsonl'], isException, 'exceptions.jsonl') };
  for (const [key, path] of [['catalogue', 'catalogue.jsonl'], ['loans', 'loans.jsonl'], ['exceptions', 'exceptions.jsonl']] as const) {
    requireValue(sameBytes(jsonlBytes(records[key]), files[path]), path + ' is not in canonical form.');
  }
  validateRecordBindings(records, basis, journal);
  await validateDecisionBindings(records, basis, journal);
  requireValue(await businessFingerprint(records) === manifest.businessDigest, 'The typed records do not match the business digest.');
  requireValue(sameBytes(reviewCsv(records), files['review.csv']), 'review.csv differs from the typed register.');
  verifySummary(manifest, basis, records, journal);
  for (const [path, title] of [['handoff.html', 'Archive handoff'], ['verification-sheet.html', 'Shelf-check verification sheet']] as const) {
    const html = decodeUtf8(files[path]);
    requireValue(sameBytes(textBytes.encode(html), files[path]) && isPassivePrintDocument(html, title, manifest),
      path + ' differs from the safe printable structure.');
    requireValue(printContainsHeldRows(html, records, path === 'verification-sheet.html'),
      path + ' omits a held row or its recorded next action.');
    if (path === 'verification-sheet.html') {
      requireValue(printContainsSheetSample(html, records, manifest.dates.control),
        'verification-sheet.html has an incomplete or inconsistent sample of open loans.');
    }
  }
  if (manifest.app.build === currentBuild.build) {
    requireValue(sameBytes(printHandoff(manifest, records, basis, journal), files['handoff.html']),
      'handoff.html differs from the typed release.');
  } else {
    requireValue(printContainsHandoffEvidence(decodeUtf8(files['handoff.html']), manifest, records, journal),
      'handoff.html limits, next owner or open issues differ from the typed release.');
  }
  return { releaseId, manifest, basis, journal, records, files };
}

export async function verifyRelease(zip: Uint8Array, expectedReleaseId?: string): Promise<VerifiedRelease> {
  const result = await verifyReleaseFiles(unpackRelease(zip), expectedReleaseId);
  requireValue(sameBytes(packRelease(result.files), zip), 'The release ZIP container bytes differ from the canonical archive.');
  return result;
}


