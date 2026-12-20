import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isApprovedPublicFinance, type FinanceApproval } from '../../src/lib/public-finance-approval';

describe('public finance approval', () => {
  const dirs: string[] = [];
  afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

  function fixture() {
    const root = mkdtempSync(join(tmpdir(), 'finance-approval-'));
    dirs.push(root);
    const record = { id: 'finance-1', candidateId: 'candidate-1', account: { status: 'verified' }, otherCandidacies: 'not_exhaustive' };
    const approval: FinanceApproval = { region: 'region-a', candidateId: 'candidate-1', financeId: 'finance-1', receipt: 'review.json' };
    const text = JSON.stringify({ state: 'draft_independently_reviewed', people: [{ financeAfter: record }] });
    writeFileSync(join(root, approval.receipt), text);
    const digests = { [approval.receipt]: createHash('sha256').update(text).digest('hex') };
    return { root, record, approval, digests };
  }

  it('accepts only the exact independently reviewed record in the hashed receipt', () => {
    const { root, record, approval, digests } = fixture();
    expect(isApprovedPublicFinance('region-a', record, [approval], digests, root)).toBe(true);
    expect(isApprovedPublicFinance('region-b', record, [approval], digests, root)).toBe(false);
    expect(isApprovedPublicFinance('region-a', { ...record, candidateId: 'other' }, [approval], digests, root)).toBe(false);
    expect(isApprovedPublicFinance('region-a', { ...record, id: 'other' }, [approval], digests, root)).toBe(false);
    const alteredRecord = { ...record, otherCandidacies: 'exhaustive' };
    expect(isApprovedPublicFinance('region-a', alteredRecord, [approval], digests, root)).toBe(false);
    expect(isApprovedPublicFinance('region-a', record, [approval, approval], digests, root)).toBe(false);
  });

  it('rejects missing, modified, unreviewed and path-escaping receipts', () => {
    const { root, record, approval, digests } = fixture();
    expect(isApprovedPublicFinance('region-a', record, [{ ...approval, receipt: '../review.json' }], digests, root)).toBe(false);
    expect(isApprovedPublicFinance('region-a', record, [approval], {}, root)).toBe(false);
    writeFileSync(join(root, approval.receipt), '{}');
    expect(isApprovedPublicFinance('region-a', record, [approval], digests, root)).toBe(false);
    const unreviewed = JSON.stringify({ state: 'pending_review', record });
    writeFileSync(join(root, approval.receipt), unreviewed);
    expect(isApprovedPublicFinance('region-a', record, [approval], { [approval.receipt]: createHash('sha256').update(unreviewed).digest('hex') }, root)).toBe(false);
    rmSync(join(root, approval.receipt));
    expect(isApprovedPublicFinance('region-a', record, [approval], digests, root)).toBe(false);
  });

  it.each(['draft_verified'] as const)('accepts explicitly approved %s records only from matching hashed receipts', (state) => {
    const { root, record, approval } = fixture();
    const text = JSON.stringify({ state, finance: record });
    writeFileSync(join(root, approval.receipt), text);
    const digests = { [approval.receipt]: createHash('sha256').update(text).digest('hex') };
    expect(isApprovedPublicFinance('region-a', record, [{ ...approval, reviewState: state }], digests, root)).toBe(true);
    expect(isApprovedPublicFinance('region-a', record, [approval], digests, root)).toBe(false);
    const alteredRecord = { ...record, otherCandidacies: 'exhaustive' };
    expect(isApprovedPublicFinance('region-a', alteredRecord, [{ ...approval, reviewState: state }], digests, root)).toBe(false);
  });

  it.each(['pending_review', 'draft_only', 'identity_and_account_reviewed', 'candidate_site_account_verified_other_finance_pending_draft_only'] as const)('rejects non-release state %s even with explicit approval', (state) => {
    const { root, record, approval } = fixture();
    const text = JSON.stringify({ state, finance: record });
    writeFileSync(join(root, approval.receipt), text);
    const digests = { [approval.receipt]: createHash('sha256').update(text).digest('hex') };
    expect(isApprovedPublicFinance('region-a', record, [{ ...approval, reviewState: state } as unknown as FinanceApproval], digests, root)).toBe(false);
  });
});
