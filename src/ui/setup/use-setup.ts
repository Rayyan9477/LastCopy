import { openReport } from '../../evidence/browser-report.ts';
import { useEffect, useRef, useState } from 'react';
import { declaredCodePage } from '../../formats/codepages/index.ts';
import { requireArchiveSizes } from '../../formats/input-limits.ts';
import type { Locator, MemoKind, TableRole } from '../../formats/types.ts';
import { mappingProblems } from '../../domain/mapping.ts';
import type { TableMapping } from '../../domain/mapping.ts';
import { comparisonReadiness, prepareComparison } from '../../domain/setup.ts';
import type { CaseScope, ComparisonControl, PreparedCase, PreparedSource } from '../../domain/setup.ts';
import { confirmControlLine, keyedProposal, validBranch, validDate } from '../../evidence/control-lines.ts';
import type { ControlLine, ControlProposal, ControlValue, Region, ReportScope } from '../../evidence/control-lines.ts';
import type { LocalReport } from '../../evidence/report.ts';
import { cedarStreetFiles } from '../../demo/cedar-street.ts';
import { IntakeHost } from '../../worker/host.ts';
import type { IntakeProgress, IntakeResult } from '../../worker/protocol.ts';

export const tableRoles = ['catalogue', 'loans'] as const;
export type Stage = 'sources' | 'mapping' | 'report' | 'review';
export type SavedMappings = Map<string, TableMapping>;
interface PairingConfirmation {
  tableHash: string; memoHash: string; checked: Locator; actor: string;
}
export interface SourceSlot {
  table?: File;
  companions: { file: File; kind: MemoKind }[];
  memoIndex?: number;
  result?: IntakeResult;
  pairing?: PairingConfirmation;
  failure?: string;
}
type Slots = Record<TableRole, SourceSlot>;
type Mappings = Partial<Record<TableRole, TableMapping>>;
const emptySlots = (): Slots => ({ catalogue: { companions: [] }, loans: { companions: [] } });
const emptyScope = (): CaseScope => ({ branch: '', controlDate: '', cutoverDate: '' });
function selectedFiles(slots: Slots, report?: File) {
  const tables = tableRoles.flatMap((role) => {
    const { table, companions } = slots[role];
    return table ? [table, ...companions.map(({ file }) => file)] : [];
  });
  return report ? [...tables, report] : tables;
}
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'The source could not be opened.';
const disposeReport = (report: LocalReport | null) => { if (report) void report.destroy().catch(() => {}); };
const key = (role: TableRole, fingerprint: string) => `${role}:${fingerprint}`;

function suggestedMapping(role: TableRole, result: IntakeResult, demo: boolean): TableMapping | undefined {
  if (!result.schemaFingerprint) return undefined;
  const has = (field: string) => result.adapter.fields.some((item) => item.name === field && item.supported && !item.system) ? field : '';
  const base = { schemaFingerprint: result.schemaFingerprint,
    codePage: declaredCodePage(result.adapter.header.codePageMark) || (demo ? 'cp850' : '') };
  const common = { itemCode: has('TOOLNO'), branch: has('BRANCH') };
  if (role === 'catalogue') return { ...base, role, fields: { ...common, branch: common.branch || undefined, displayLabel: has('DESCR') || undefined } };
  return {
    ...base, role, fields: { ...common, loanId: has('LOANNO'), borrowerRef: has('MEMBER'), issueDate: has('DATEOUT'), returnDate: has('DATEIN') },
    noRecordedReturn: { blank: demo, null: false, zeroDate: false },
  };
}

function companionsOf(files: File[]): SourceSlot['companions'] {
  return files.map((file) => {
    const extension = file.name.split('.').at(-1)?.toLowerCase();
    if (extension !== 'dbt' && extension !== 'fpt') throw new Error('Choose a .dbt or .fpt companion file.');
    return { file, kind: extension };
  });
}

export function useSetup(demo: boolean, saved: SavedMappings) {
  const hosts = useRef({ catalogue: new IntakeHost(), loans: new IntakeHost() }).current;
  const archiveRun = useRef(0);
  const demoSeed = useRef<AbortController | null>(null);
  const pendingReport = useRef<AbortController | null>(null);
  const currentReport = useRef<LocalReport | null>(null);
  const reportFile = useRef<File | undefined>(undefined);
  const [slots, setSlots] = useState<Slots>(emptySlots);
  const [mappings, setMappings] = useState<Mappings>({});
  const [reused, setReused] = useState<TableRole[]>([]);
  const [mappingConfirmed, setMappingConfirmed] = useState(false);
  const [scope, setScope] = useState<CaseScope>(demo ? { branch: 'MAIN', controlDate: '2026-04-18', cutoverDate: '2026-04-18' } : emptyScope());
  const [scopeConfirmed, setScopeConfirmed] = useState(false);
  const [actor, setActor] = useState(demo ? 'Demo operator' : '');
  const [report, setReport] = useState<LocalReport | null>(null);
  const [reportScope, setReportScope] = useState<ReportScope>({ branch: '', controlDate: '' });
  const [reportScopeConfirmed, setReportScopeConfirmed] = useState(false);
  const [proposals, setProposals] = useState<ControlProposal[]>([]);
  const [confirmed, setConfirmed] = useState<ControlLine[]>([]);
  const [sourceOnly, setSourceOnly] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [progress, setProgress] = useState<IntakeProgress>();
  const [readNotice, setReadNotice] = useState('');
  const [error, setError] = useState('');
  const [stage, setStage] = useState<Stage>('sources');
  const [prepared, setPrepared] = useState<PreparedCase | null>(null);

  function cancelDemoSeed() {
    if (!demoSeed.current) return;
    demoSeed.current.abort();
    demoSeed.current = null;
    setArchiveBusy(false);
  }

  function cancelArchive() {
    cancelDemoSeed();
    archiveRun.current += 1;
    tableRoles.forEach((role) => hosts[role].cancel());
    setArchiveBusy(false);
    setProgress(undefined);
  }

  function setSource(role: TableRole, change: Partial<SourceSlot>) {
    cancelArchive();
    setError('');
    setSlots((previous) => ({ ...previous, [role]: { ...previous[role], ...change, result: undefined, pairing: undefined, failure: undefined } }));
    setMappings((previous) => ({ ...previous, [role]: undefined }));
    setReused((previous) => previous.filter((item) => item !== role));
    setMappingConfirmed(false);
    setPrepared(null);
  }

  async function readArchive(selection: Slots, paced = false) {
    try { requireArchiveSizes(selectedFiles(selection, reportFile.current)); }
    catch (error) {
      setError(messageOf(error));
      setArchiveBusy(false);
      return;
    }
    const run = ++archiveRun.current;
    setReadNotice('');
    setArchiveBusy(true);
    setProgress(undefined);
    setError('');
    setMappingConfirmed(false);
    setPrepared(null);
    const next: Partial<Slots> = {};
    const fresh: Mappings = {};
    const restored: TableRole[] = [];
    await Promise.all(tableRoles.map(async (role) => {
      const slot = selection[role];
      if (!slot.table) return;
      if (slot.result) return;
      try {
        const result = await hosts[role].read({
          basisDigest: `setup-${run}-${role}`, role, table: slot.table, companions: slot.companions, selectedMemoIndex: slot.memoIndex,
          pace: paced ? 'synthetic-demo' : undefined,
        }, (event) => { if (run === archiveRun.current) setProgress(event); });
        if (run !== archiveRun.current) return;
        next[role] = { ...slot, result, pairing: undefined, failure: undefined };
        const existing = result.schemaFingerprint && saved.get(key(role, result.schemaFingerprint));
        fresh[role] = existing || suggestedMapping(role, result, demo);
        if (existing) restored.push(role);
      } catch (error) {
        if (run === archiveRun.current) next[role] = { ...slot, result: undefined, pairing: undefined, failure: messageOf(error) };
      }
    }));
    if (run !== archiveRun.current) return;
    setSlots((previous) => ({ ...previous, ...next }));
    setMappings((previous) => ({ ...previous, ...fresh }));
    setReused((previous) => [...new Set([...previous, ...restored])]);
    setArchiveBusy(false);
    setProgress(undefined);
  }

  async function attachReport(file: File, selection = slots) {
    try { requireArchiveSizes(selectedFiles(selection, file)); }
    catch (error) { setError(messageOf(error)); return; }
    cancelDemoSeed();
    pendingReport.current?.abort();
    reportFile.current = file;
    const controller = new AbortController();
    pendingReport.current = controller;
    disposeReport(currentReport.current);
    currentReport.current = null;
    setReport(null);
    setProposals([]);
    setConfirmed([]);
    setReportScope({ branch: '', controlDate: '' });
    setReportScopeConfirmed(false);
    setSourceOnly(false);
    setPrepared(null);
    setReportBusy(true);
    setError('');
    try {
      if (controller.signal.aborted) return;
      const next = await openReport(file, controller.signal);
      if (controller.signal.aborted) {
        disposeReport(next);
        return;
      }
      currentReport.current = next;
      setReport(next);
      setProposals(next.proposals);
      if (next.scope) setReportScope(next.scope);
    } catch (error) {
      if (!controller.signal.aborted) {
        reportFile.current = undefined;
        setError(messageOf(error));
      }
    } finally {
      if (pendingReport.current === controller) {
        pendingReport.current = null;
        setReportBusy(false);
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    if (demo) {
      demoSeed.current = controller;
      setArchiveBusy(true);
      void cedarStreetFiles(controller.signal).then(async (files) => {
        if (controller.signal.aborted) return;
        demoSeed.current = null;
        const selection: Slots = {
          catalogue: { table: files.catalogue, companions: companionsOf([files.catalogueMemo]) },
          loans: { table: files.loans, companions: companionsOf([files.loansMemo]) },
        };
        setSlots(selection);
        await Promise.all([attachReport(files.report, selection), readArchive(selection)]);
      }).catch((error) => {
        if (!controller.signal.aborted) {
          setError(messageOf(error));
          setArchiveBusy(false);
        }
      });
    }
    return () => {
      controller.abort();
      archiveRun.current += 1;
      tableRoles.forEach((role) => hosts[role].cancel());
      const reportJob = pendingReport.current;
      pendingReport.current = null;
      reportJob?.abort();
      disposeReport(currentReport.current);
      currentReport.current = null;
      reportFile.current = undefined;
    };
    // Case lifetime owns the two intake hosts and attached report.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const problems: string[] = [];
  for (const role of tableRoles) {
    const result = slots[role].result;
    const mapping = mappings[role];
    if (!result || !mapping) problems.push(`Read a supported ${role === 'loans' ? 'loan table' : 'catalogue'}.`);
    else {
      if (!mapping.codePage) problems.push(`Choose a code page for the ${role === 'loans' ? 'loan table' : 'catalogue'}.`);
      problems.push(...mappingProblems(mapping, result.adapter, result.schemaFingerprint));
    }
  }
  const validScope = validBranch(scope.branch) && validDate(scope.controlDate) && validDate(scope.cutoverDate)
    && scope.controlDate <= scope.cutoverDate;
  const validReportScope = validBranch(reportScope.branch) && validDate(reportScope.controlDate);
  const control: ComparisonControl = sourceOnly ? { kind: 'source-only' } : report ? {
    kind: 'report', hash: report.sourceSha256, scope: reportScopeConfirmed ? reportScope : null,
    pageCount: report.pageCount, expectedLineIds: proposals.map((item) => item.id), confirmed,
  } : { kind: 'pending' };
  const comparison = { mappingConfirmed: mappingConfirmed && problems.length === 0, scopeConfirmed, scope, control };
  const readiness = comparisonReadiness(comparison);

  function confirmMappings() {
    if (problems.length) return;
    for (const role of tableRoles) {
      const mapping = mappings[role]!;
      saved.set(key(role, mapping.schemaFingerprint), mapping);
    }
    setMappingConfirmed(true);
    setStage('report');
  }

  function confirmProposals(items: ControlProposal[]) {
    try {
      const replacements = items.map((item) => confirmControlLine(item, actor));
      setConfirmed((previous) => {
        const ids = new Set(replacements.map((item) => item.id));
        return [...previous.filter((item) => !ids.has(item.id)), ...replacements];
      });
      setError('');
      setPrepared(null);
    } catch (error) { setError(messageOf(error)); }
  }

  return {
    demo, slots, mappings, reused, scope, reportScope, actor, report, proposals, confirmed, sourceOnly,
    scopeConfirmed, reportScopeConfirmed, mappingConfirmed, archiveBusy, reportBusy, progress, readNotice, error, stage, prepared,
    problems, validScope, validReportScope, readiness,
    setStage, setActor, setSource, attachReport, confirmMappings, confirmProposals,
    cancelReading() {
      setReadNotice(progress ? 'Reading stopped at ' + progress.bytesRead.toLocaleString() + ' bytes. Nothing from this attempt was kept.'
        : 'Reading stopped. Nothing from this attempt was kept.');
      cancelArchive();
    },
    slowReadDemo() {
      if (!demo || !slots.catalogue.table || !slots.loans.table || archiveBusy) return;
      const selection: Slots = {
        catalogue: { ...slots.catalogue, result: undefined, pairing: undefined, failure: undefined },
        loans: { ...slots.loans, result: undefined, pairing: undefined, failure: undefined },
      };
      setSlots(selection);
      void readArchive(selection, true);
    },
    openArchive: () => readArchive(slots),
    setCompanions(role: TableRole, files: File[]) {
      try { setSource(role, { companions: companionsOf(files), memoIndex: undefined }); }
      catch (error) { setError(messageOf(error)); }
    },
    setMapping(mapping: TableMapping) {
      setMappings((previous) => ({ ...previous, [mapping.role]: mapping }));
      setReused((previous) => previous.filter((role) => role !== mapping.role));
      setMappingConfirmed(false);
      setPrepared(null);
    },
    setCaseScope(next: CaseScope) {
      setScope(next);
      setScopeConfirmed(false);
      setPrepared(null);
    },
    setPrintedScope(next: ReportScope) {
      setReportScope(next);
      setReportScopeConfirmed(false);
      setPrepared(null);
    },
    confirmScope() { if (validScope) setScopeConfirmed(true); },
    confirmReportScope() { if (validReportScope && report) setReportScopeConfirmed(true); },
    markSourceOnly(next: boolean) {
      setSourceOnly(next);
      setPrepared(null);
    },
    confirmPairing(role: TableRole, checked: Locator) {
      const result = slots[role].result?.adapter;
      const memo = result?.memo;
      if (!actor.trim()) { setError('Enter a reviewer name or initials before confirming the memo.'); return; }
      if (!result || !memo?.sourceSha256 || memo.pairing !== 'structurally-consistent' || checked.sourceSha256 !== memo.sourceSha256) {
        setError('The memo source changed. Read the archive and check a note again.');
        return;
      }
      setSlots((previous) => ({ ...previous, [role]: { ...previous[role], pairing: {
        tableHash: result.sourceSha256, memoHash: checked.sourceSha256, checked, actor: actor.trim(),
      } } }));
      setPrepared(null);
    },
    addKeyed(page: number, region: Region, value: ControlValue) {
      if (!report) return false;
      try {
        const line = keyedProposal(report.sourceSha256, page, region, value, `keyed-${crypto.randomUUID()}`);
        setProposals((previous) => [...previous, line]);
        setPrepared(null);
        setError('');
        return true;
      } catch (error) {
        setError(messageOf(error));
        return false;
      }
    },
    unconfirm(id: string) { setConfirmed((previous) => previous.filter((item) => item.id !== id)); setPrepared(null); },
    omitProposal(id: string) {
      setProposals((previous) => previous.filter((item) => item.id !== id));
      setConfirmed((previous) => previous.filter((item) => item.id !== id));
      setPrepared(null);
    },
    prepare() {
      if (!readiness.ready) return;
      function source(role: TableRole): PreparedSource {
        const { result, pairing } = slots[role];
        const archive = result!.adapter;
        const validPairing = pairing && pairing.tableHash === archive.sourceSha256 && pairing.memoHash === archive.memo?.sourceSha256;
        return {
          role, sha256: archive.sourceSha256, schemaFingerprint: result!.schemaFingerprint!, mapping: mappings[role]!,
          memo: archive.memo && {
            hash: archive.memo.sourceSha256, state: validPairing ? 'confirmed' : archive.memo.pairing,
            checked: validPairing ? { locator: pairing.checked, actor: pairing.actor } : undefined,
          },
        };
      }
      try {
        requireArchiveSizes(selectedFiles(slots, sourceOnly ? undefined : reportFile.current));
        setPrepared(prepareComparison(comparison, [source('catalogue'), source('loans')]));
        setStage('review');
      }
      catch (error) { setError(messageOf(error)); }
    },
  };
}

export type Setup = ReturnType<typeof useSetup>;




