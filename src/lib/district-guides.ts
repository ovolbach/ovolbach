import { districtGuidePath, districtsForPublishedCities, publishedCityPartsForDistrict, type AdministrativeDistrict } from './administrative-districts';
import { getCityDistrictUrlMappings } from './district-url';
import type { ElectionContext } from './load-guide-data';
import { publishedMetropolitanCityCouncilDistricts } from './metropolitan-electoral-districts';
import { publishedRegionalDistrictsForAdministrativeDistrict } from './regional-context';
import { getBallotsForDistrict, getRegionalCouncilBallots, type BallotView } from './selectors';
import type { District } from './schemas';

export function districtGuideCatalogue(cities: readonly ElectionContext[]) {
  const seatDistricts = districtsForPublishedCities(cities);
  const mappedSeats = new Set(seatDistricts.map(({ city }) => city));
  const cityNames = cities.filter((city) => city.status === 'published' && !city.parentCitySlug && !mappedSeats.has(city))
    .map((city) => ({ name: city.cityName, href: city.basePath, regionSlug: city.regionSlug, year: city.year }));
  return [...cityNames, ...seatDistricts.map(({ district, city }) => ({
    name: district.id === city.citySlug ? city.cityName : district.name,
    href: districtGuidePath(district, city.year),
    regionSlug: city.regionSlug,
    year: city.year,
  }))].sort((a, b) => a.name.localeCompare(b.name, 'sk'));
}

export function additionalDistrictBallotLinks(district: AdministrativeDistrict, city: ElectionContext, cities: readonly ElectionContext[]) {
  const municipal = new Set(city.municipalityRegionalDistrictIds ?? [city.regionalDistrictId]);
  const available = city.regionalDistrictIds ?? [city.regionalDistrictId];
  return publishedRegionalDistrictsForAdministrativeDistrict(district, city.year, cities)
    .filter(({ district: ballot }) => !municipal.has(ballot.id))
    .map(({ city: source, district: ballot }) => {
      const catalogue = available.includes(ballot.id) ? city : source;
      const multiple = (catalogue.regionalDistrictIds?.length ?? 1) > 1;
      return {
        ballot,
        href: `${catalogue.basePath}kandidati/?volby=region-council${multiple ? `&krajsky-obvod=region-${ballot.number}` : ''}`,
        sources: catalogue.data.sources,
      };
    });
}

interface DistrictBallot {
  ballot: BallotView;
  context: ElectionContext;
}

function regionalDistrictBallot(context: ElectionContext, district: District): DistrictBallot {
  const cityDistrictId = getCityDistrictUrlMappings(context.data.districts)[0]!.internalId;
  const [ballot] = getRegionalCouncilBallots(context.data, cityDistrictId, [district.id]);
  return { ballot: ballot!, context };
}

export function buildDistrictGuide(district: AdministrativeDistrict, city: ElectionContext, cities: readonly ElectionContext[]) {
  const cityParts = publishedCityPartsForDistrict(district, cities.filter((context) => context.year === city.year));
  if (cityParts.length !== district.cityParts.length) throw new Error(`Incomplete published city parts: ${district.id}`);
  const regional = publishedRegionalDistrictsForAdministrativeDistrict(district, city.year, cities)
    .map(({ city: context, district: ballot }) => regionalDistrictBallot(context, ballot));
  const councilDistricts = publishedMetropolitanCityCouncilDistricts(district, city);
  const council = councilDistricts.map((record) => {
    const districtId = city.data.districts.find((item) => item.kind === 'city' && item.number === record.number)!.id;
    const ballot = getBallotsForDistrict(city.data, districtId, city.regionalDistrictId)
      .find((item) => item.election.id === 'city-council')!;
    return { ballot, record };
  });

  // A district without city parts has no shared municipal ballot.
  const atLarge = council.length ? getBallotsForDistrict(city.data, council[0]!.ballot.district!.id, city.regionalDistrictId) : [];
  return {
    district, city, cityParts, council, regional,
    mayor: atLarge.find((ballot) => ballot.election.id === 'mayor'),
    chair: atLarge.find((ballot) => ballot.election.id === 'region-chair'),
  };
}
