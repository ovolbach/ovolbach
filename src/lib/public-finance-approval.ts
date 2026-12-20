import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

export interface FinanceApproval {
  region: string;
  candidateId: string;
  financeId: string;
  receipt: string;
  reviewState?: string;
}

type FinanceRecord = { id: string; candidateId: string };

function containsRecord(value: unknown, record: FinanceRecord): boolean {
  if (Array.isArray(value)) return value.some((entry) => containsRecord(entry, record));
  if (value === null || typeof value !== 'object') return false;
  if (isDeepStrictEqual(value, record)) return true;
  return Object.values(value).some((entry) => containsRecord(entry, record));
}

export function isApprovedPublicFinance(
  region: string,
  record: FinanceRecord,
  approvals: readonly FinanceApproval[],
  digests: Readonly<Record<string, string>>,
  researchRoot = resolve('research'),
): boolean {
  const matching = approvals.filter((item) => item.region === region
    && item.candidateId === record.candidateId && item.financeId === record.id);
  if (matching.length !== 1) return false;
  const { receipt, reviewState } = matching[0]!;
  if (reviewState !== undefined && reviewState !== 'draft_verified') return false;
  if (!/^[a-z0-9][a-z0-9-]*\.json$/u.test(receipt)) return false;
  const expected = digests[receipt];
  if (!expected || !/^[a-f0-9]{64}$/u.test(expected)) return false;
  try {
    const bytes = readFileSync(resolve(researchRoot, receipt));
    if (createHash('sha256').update(bytes).digest('hex') !== expected) return false;
    const evidence = JSON.parse(bytes.toString('utf8')) as unknown;
    if (evidence === null || typeof evidence !== 'object' || Array.isArray(evidence)
      || !('state' in evidence) || evidence.state !== (reviewState ?? 'draft_independently_reviewed')) return false;
    return containsRecord(evidence, record);
  } catch {
    return false;
  }
}
