import { expect, it } from 'vitest';
import { canOverrideRow, reconcile } from '../../src/domain/reconcile.ts';
import { appendDecision } from '../../src/domain/review-actions.ts';
import { issueIdentity, openAt, overrideSeed } from '../../src/domain/review-rules.ts';
import type { Journal, ReviewBase, RowKey } from '../../src/domain/review-types.ts';
import { actor, decide, fixture, out, reviewed, row } from './review-fixture.ts';

// Feature: review-round-4, R2 (Q6). Cedar Street originals in memory, Profile A (DBT) and Profile B (FPT).
const target = 'loans:7' satisfies RowKey;
const memo = { kind: 'memo', key: target } as const;
const profiles = ['a', 'b'] as const;

/** Confirm pairing, hold loans:7 citing its memo, then reopen on an unpaired basis. */
async function staleMemoOverride(profile: 'a' | 'b') {
  const confirmed = await fixture(profile, undefined, { confirmPairing: true });
  const base = await reviewed(confirmed);
  const held = await decide(confirmed, base, 'ROW_OVERRIDE', target, [out(target, 'hold')], [memo], { override: target });
  const unpaired = await fixture(profile);
  return { confirmed, unpaired, journal: held, run: await reconcile(unpaired, held) };
}

const issueFor = (run: Awaited<ReturnType<typeof reconcile>>, code: string, key: RowKey = target) =>
  run.issues.find((issue) => issue.code === code && issue.rows.includes(key));

async function recover(unpaired: ReviewBase, journal: Journal, outcome: 'hold' | 'accept-open' | 'accept-historical' | 'exclude') {
  return decide(unpaired, journal, 'ROW_OVERRIDE', target, [out(target, outcome)], [row(target)], { override: target });
}

it.each(profiles)('R2 setup: the memo override goes stale beside a synthetic memo notice in profile %s', async (profile) => {
  const { run } = await staleMemoOverride(profile);
  expect(issueFor(run, 'ROW_OVERRIDE')?.state).toBe('stale');
  expect(issueFor(run, 'MEMO_PAIRING_UNVERIFIED')).toMatchObject({ state: 'open', key: expect.stringMatching(/\/memo$/u) });
  expect(run.issues.find(({ subject }) => subject === 'L-1020')?.state).toBe('held');
});

it.each(profiles)('R2.1 canOverrideRow allows recovery when only the memo notice remains in profile %s', async (profile) => {
  const { unpaired, run } = await staleMemoOverride(profile);
  expect(canOverrideRow(unpaired, run, target)).toBe(true);
});

it.each(profiles)('R2.1 recovery supersedes the stale memo override and resolves it in profile %s', async (profile) => {
  const { unpaired, journal } = await staleMemoOverride(profile);
  const before = journal.decisions.findLast((decision) => decision.code === 'ROW_OVERRIDE')!;
  const next = await recover(unpaired, journal, 'hold');
  const recovered = next.decisions.findLast((decision) => decision.code === 'ROW_OVERRIDE')!;
  expect(recovered.supersedes).toBe(before.id);
  expect(recovered.citations).toEqual([row(target)]);
  const run = await reconcile(unpaired, next);
  const override = issueFor(run, 'ROW_OVERRIDE')!;
  expect(override.state).toBe('held');
  expect(override.decision?.id).toBe(recovered.id);
  expect(run.rows.find(({ key }) => key === target)?.disposition).toBe('held');
  expect(run.issues.find(({ subject }) => subject === 'L-1020')?.state).toBe('held');
  expect(run.loans.held).toBeGreaterThanOrEqual(2);
});

it.each(profiles)('R2.1 recovery can return the row to its source disposition in profile %s', async (profile) => {
  const { unpaired, journal } = await staleMemoOverride(profile);
  const source = unpaired.rowIndex.get(target)!;
  const outcome = openAt(source, unpaired.prepared.scope.cutoverDate) ? 'accept-open' : 'accept-historical';
  const run = await reconcile(unpaired, await recover(unpaired, journal, outcome));
  expect(issueFor(run, 'ROW_OVERRIDE')?.state).toBe('resolved');
  expect(run.rows.find(({ key }) => key === target)?.disposition).toBe(outcome === 'accept-open' ? 'accepted-open' : 'historical');
  expect(run.issues.find(({ subject }) => subject === 'L-1020')?.state).toBe('held');
});

it.each(profiles)('R2.4 the memo notice cannot be decided on its own in profile %s', async (profile) => {
  const { unpaired, journal, run } = await staleMemoOverride(profile);
  const notice = issueFor(run, 'MEMO_PAIRING_UNVERIFIED')!;
  await expect(appendDecision(unpaired, journal, run, {
    actor, rationale: 'Try to decide the notice.', issueKey: notice.key, outcomes: [out(target, 'hold')], citations: [row(target)],
    nextAction: 'Shelf check.',
  })).rejects.toThrow(/unavailable for a decision/u);
});

it.each(profiles)('NC-Q6-MEMO-CITE rejects a recovery that cites the unconfirmed memo in profile %s', async (profile) => {
  const { unpaired, journal } = await staleMemoOverride(profile);
  await expect(decide(unpaired, journal, 'ROW_OVERRIDE', target, [out(target, 'hold')], [memo], { override: target }))
    .rejects.toThrow(/Confirm the cited memo pairing first/u);
});

it.each(profiles)('NC-Q6-OTHER keeps a stale source issue blocking the override in profile %s', async (profile) => {
  const confirmed = await fixture(profile, undefined, { confirmPairing: true });
  const reviewedJournal = await reviewed(confirmed);
  const original = reviewedJournal.decisions.find(({ code }) => code === 'DUPLICATE_LOAN_ID')!;
  const journal = await decide(confirmed, reviewedJournal, original.code, original.subject, original.outcomes, [memo]);
  const unpaired = await fixture(profile);
  const run = await reconcile(unpaired, journal);
  const duplicate = run.issues.find(({ code, subject }) => code === 'DUPLICATE_LOAN_ID' && subject === 'L-1018')!;
  expect(duplicate.state).toBe('stale');
  const key = 'loans:19' satisfies RowKey;
  expect(issueFor(run, 'MEMO_PAIRING_UNVERIFIED', key)).toBeDefined();
  expect(canOverrideRow(unpaired, run, key)).toBe(false);
  await expect(decide(unpaired, journal, 'ROW_OVERRIDE', key, [out(key, 'exclude')], [row(key)], { override: key }))
    .rejects.toThrow(/Resolve this row through its existing issues/u);
});

it.each(profiles)('NC-Q6-OTHER keeps an open source issue blocking a held orphan in profile %s', async (profile) => {
  const { unpaired, run } = await staleMemoOverride(profile);
  expect(canOverrideRow(unpaired, run, 'loans:20')).toBe(false);
  expect(canOverrideRow(unpaired, run, 'catalogue:32')).toBe(false);
});

it.each(profiles)('NC-Q6-FIRST-ACCEPT still rejects a first-ever accept in profile %s', async (profile) => {
  const { unpaired, journal } = await staleMemoOverride(profile);
  const key = 'loans:16' satisfies RowKey;
  await expect(decide(unpaired, journal, 'ROW_OVERRIDE', key, [out(key, 'accept-open')], [row(key)], { override: key }))
    .rejects.toThrow(/Return an existing hold or exclusion/u);
});

it.each(profiles)('NC-Q6-ACCEPT-HIST still rejects an evidence closure override in profile %s', async (profile) => {
  const { unpaired, journal } = await staleMemoOverride(profile);
  const current = await reconcile(unpaired, journal);
  const issue = overrideSeed(unpaired.rowIndex.get(target)!);
  await expect(appendDecision(unpaired, journal, current, {
    actor, rationale: 'Attempt an evidence closure.', issueKey: await issueIdentity(issue),
    outcomes: [{ key: target, outcome: 'accept-historical', closedByEvidence: true }], citations: [row(target)], override: target,
  })).rejects.toThrow(/Return an existing hold or exclusion/u);
});
