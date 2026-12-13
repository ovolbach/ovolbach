import type { AdministrativeDistrict } from './administrative-districts';
import metropolitanMap from '../../research/metropolitan-2026-city-council-map.json' with { type: 'json' };

export const metropolitanCityCouncilDistricts2026 = metropolitanMap.districts;

export function metropolitanCityCouncilDistrictsForAdministrativeDistrict(district: AdministrativeDistrict, year: number) {
  if (year !== 2026) return [];
  return metropolitanCityCouncilDistricts2026.filter((ballot) => ballot.citySlug === district.citySlug
    && ballot.cityParts.some((part) => district.cityParts.includes(part)))
    .toSorted((left, right) => left.number - right.number);
}

export function publishedMetropolitanCityCouncilDistricts(
  district: AdministrativeDistrict,
  city: import('./load-guide-data').ElectionContext,
) {
  if (city.status !== 'published' || city.citySlug !== district.citySlug || city.regionSlug !== district.regionSlug) return [];
  return metropolitanCityCouncilDistrictsForAdministrativeDistrict(district, city.year).map((ballot) => {
    const matching = city.data.districts.filter((row) => row.kind === 'city' && row.number === ballot.number);
    if (matching.length !== 1) throw new Error(`Missing city council ballot: ${city.citySlug}/${ballot.number}`);
    if (matching[0]!.seats !== ballot.seats) throw new Error(`Conflicting city council seats: ${city.citySlug}/${ballot.number}`);
    return ballot;
  });
}

export function citywideElectionLinks(
  part: import('./load-guide-data').ElectionContext,
  parent?: import('./load-guide-data').ElectionContext,
) {
  if (!part.cityPartName || part.year !== 2026) return undefined;
  if (!parent || parent.status !== 'published' || parent.citySlug !== part.parentCitySlug
    || parent.regionSlug !== part.regionSlug || parent.year !== part.year) {
    throw new Error(`Missing published parent city: ${part.parentCitySlug}`);
  }
  const choices = metropolitanCityCouncilDistricts2026.filter((ballot) => ballot.citySlug === parent.citySlug
    && (ballot.voterCityParts ?? ballot.cityParts).includes(part.cityPartName!));
  if (choices.length !== 1) throw new Error(`Unknown citywide ballot for city part: ${part.cityPartName}`);
  const ballot = choices[0]!;
  const actual = parent.data.districts.filter((district) => district.kind === 'city' && district.number === ballot.number);
  if (actual.length !== 1) throw new Error(`Missing city council ballot: ${parent.citySlug}/${ballot.number}`);
  if (actual[0]!.seats !== ballot.seats) throw new Error(`Conflicting city council seats: ${parent.citySlug}/${ballot.number}`);
  return {
    mayorHref: `${parent.basePath}kandidati/?volby=mayor`,
    council: [{ number: ballot.number,
      href: `${parent.basePath}kandidati/?volby=city-council&obvod=district-${ballot.number}#district-${ballot.number}` }],
  };
}
