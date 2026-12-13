import { administrativeDistricts } from './administrative-districts';
import type { ElectionContext } from './load-guide-data';

export function guideBallotCount(context: ElectionContext, parent?: ElectionContext, cityParts: readonly ElectionContext[] = []): number {
  if (!context.cityPartName) {
    const expectedParts = administrativeDistricts.filter((district) => district.regionSlug === context.regionSlug
      && district.citySlug === context.citySlug).flatMap((district) => district.cityParts);
    if (expectedParts.length === 0) return context.data.elections.length;
    if (context.year !== 2026) throw new Error(`Missing city-part boundaries for ${context.year}`);
    const publishedParts = cityParts.filter((part) => part.status === 'published' && part.year === context.year
      && part.regionSlug === context.regionSlug && part.parentCitySlug === context.citySlug)
      .map((part) => part.cityPartName);
    if (publishedParts.length !== expectedParts.length || expectedParts.some((name) => !publishedParts.includes(name))) {
      throw new Error(`Incomplete city parts: ${context.citySlug}`);
    }
    return context.data.elections.length + 2;
  }
  if (context.year !== 2026) throw new Error(`Missing city-part boundaries for ${context.year}`);
  if (!parent || parent.status !== 'published' || parent.citySlug !== context.parentCitySlug
    || parent.regionSlug !== context.regionSlug || parent.year !== context.year) {
    throw new Error(`Missing published parent city: ${context.parentCitySlug}`);
  }
  const citywide = parent.data.elections.filter((election) => election.id === 'mayor' || election.id === 'city-council');
  if (citywide.length !== 2 || new Set(citywide.map((election) => election.id)).size !== 2) {
    throw new Error(`Missing citywide ballots: ${parent.citySlug}`);
  }
  return context.data.elections.length + citywide.length;
}
