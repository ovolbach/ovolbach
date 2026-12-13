import { z } from 'zod';
import { isoDate, type CandidacyResult } from './schemas';
import bratislavsky from '../data/elections/2026/bratislavsky-kraj/results.json' with { type: 'json' };
import banskobystricky from '../data/elections/2026/banskobystricky-kraj/results.json' with { type: 'json' };
import kosicky from '../data/elections/2026/kosicky-kraj/results.json' with { type: 'json' };
import nitriansky from '../data/elections/2026/nitriansky-kraj/results.json' with { type: 'json' };
import presovsky from '../data/elections/2026/presovsky-kraj/results.json' with { type: 'json' };
import trenciansky from '../data/elections/2026/trenciansky-kraj/results.json' with { type: 'json' };
import trnavsky from '../data/elections/2026/trnavsky-kraj/results.json' with { type: 'json' };
import zilinsky from '../data/elections/2026/zilinsky-kraj/results.json' with { type: 'json' };

export const candidacyResultSchema = z.object({
  id: z.string().min(1),
  status: z.enum(['elected', 'not_elected', 'substitute', 'withdrawn', 'votes_only']),
  votes: z.number().int().nonnegative().optional(),
  percentage: z.string().regex(/^\d{1,3}\.\d{2}$/).optional(),
  sourceIds: z.array(z.string().min(1)).min(1),
  checkedAt: isoDate,
}).strict().refine((result) => result.status !== 'votes_only' || result.votes !== undefined, 'A votes-only result requires a vote count');

const rawResults: Record<string, unknown> = {
  'bratislavsky-kraj': bratislavsky,
  'banskobystricky-kraj': banskobystricky,
  'kosicky-kraj': kosicky,
  'nitriansky-kraj': nitriansky,
  'presovsky-kraj': presovsky,
  'trenciansky-kraj': trenciansky,
  'trnavsky-kraj': trnavsky,
  'zilinsky-kraj': zilinsky,
};

const results = Object.fromEntries(Object.entries(rawResults).map(([region, raw]) => {
  const records = z.array(candidacyResultSchema).parse(raw);
  const byId = new Map(records.map((record) => [record.id, record]));
  if (byId.size !== records.length) throw new Error(`Duplicate election result in ${region}`);
  return [region, byId];
}));

export function electionResult(year: number, region: string, candidacyId: string): CandidacyResult | undefined {
  if (year !== 2026) return undefined;
  return results[region]?.get(candidacyId);
}
