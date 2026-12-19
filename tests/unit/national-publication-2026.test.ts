import { expect, it } from 'vitest';
import approvals from '../../research/2026-national-publication-approvals.json';
import { districtsForPublishedCities, publishedCityPartsForDistrict } from '../../src/lib/administrative-districts';
import { additionalDistrictBallotLinks, buildDistrictGuide, districtGuideCatalogue } from '../../src/lib/district-guides';
import { electionResult } from '../../src/lib/election-results';
import { listPublishedElectionContexts } from '../../src/lib/load-guide-data';
import { getOfficialCandidacies } from '../../src/lib/official-facts';
import { publishedProfileRoutes, regionalContexts } from '../../src/lib/regional-context';

it('publishes the complete 2026 district-seat, city-part and regional roster with official results', async () => {
  const contexts = (await listPublishedElectionContexts()).filter((row) => row.year === 2026);
  expect(contexts).toHaveLength(110);
  expect(contexts.filter((row) => !row.parentCitySlug)).toHaveLength(71);
  expect(regionalContexts(contexts)).toHaveLength(8);
  const districts = districtsForPublishedCities(contexts);
  expect(districts).toHaveLength(79);
  expect(new Set(districts.flatMap(({ district }) => publishedCityPartsForDistrict(district, contexts)
    .map((part) => part.citySlug))).size).toBe(39);
  const guides = districtGuideCatalogue(contexts);
  expect(guides).toHaveLength(79);
  expect(new Set(guides.map((guide) => guide.href)).size).toBe(79);
  expect(guides.find((guide) => guide.name === 'Liptovský Mikuláš')?.href).toBe('/liptovsky-mikulas/2026/');
  expect(guides.find((guide) => guide.name === 'Bratislava I')?.href).toBe('/bratislava-i/2026/');
  expect(guides.some((guide) => guide.href === '/bratislava/2026/' || guide.href === '/kosice/2026/')).toBe(false);

  const districtGuide = (id: string) => {
    const { district, city } = districts.find(({ district }) => district.id === id)!;
    return buildDistrictGuide(district, city, contexts);
  };
  const sharedBallot = (id: string) => districtGuide(id).council.find(({ record }) => record.number === 13)?.ballot;
  expect(sharedBallot('kosice-iii')?.candidates.length).toBeGreaterThan(0);
  expect(sharedBallot('kosice-iii')).toEqual(sharedBallot('kosice-iv'));
  const outskirts = districtGuide('kosice-okolie');
  expect(outskirts.mayor).toBeUndefined();
  expect(outskirts.chair).toBeUndefined();
  expect(outskirts.council).toEqual([]);
  expect(outskirts.regional.map(({ ballot }) => ballot.district?.number)).toEqual([5, 6]);

  const trencin = districts.find(({ district }) => district.id === 'trencin')!;
  expect(additionalDistrictBallotLinks(trencin.district, trencin.city, contexts).map(({ href }) => href))
    .toEqual(['/banovce-nad-bebravou/2026/kandidati/?volby=region-council']);
  expect(publishedProfileRoutes(contexts)).toHaveLength(7465);
  const candidacies = new Map(contexts.flatMap(({ regionSlug, data }) => data.candidacies
    .map((row) => [row.id, { regionSlug, row }] as const)));
  expect(candidacies.size).toBe(9052);
  for (const { regionSlug, row } of candidacies.values()) expect(electionResult(2026, regionSlug, row.id), row.id).toBeDefined();
  expect([...candidacies.values()].filter(({ row }) => row.ballotNumber === undefined).map(({ row }) => row.id).sort())
    .toEqual(approvals.withheldBallotNumbers.map((record) => record.candidacyId).sort());

  const knm = contexts.find((row) => row.citySlug === 'kysucke-nove-mesto')!;
  for (const { candidacyId } of approvals.withheldBallotNumbers) {
    const { row } = candidacies.get(candidacyId)!;
    expect(getOfficialCandidacies(knm.data, row.candidateId).find((fact) => fact.id === candidacyId)?.ballotNumber)
      .toBeUndefined();
  }

  const cityUpdates = new Map([
    ['krupina', 64],
    ['ilava', 22],
    ['partizanske', 42],
    ['zarnovica', 20],
    ['poltar', 15],
    ['myjava', 24],
    ['turcianske-teplice', 7],
    ['brezno', 19],
    ['sabinov', 9],
    ['snina', 23],
    ['levoca', 53],
    ['sobrance', 14],
    ['ziar-nad-hronom', 20],
    ['banovce-nad-bebravou', 16],
    ['zlate-moravce', 8],
    ['stropkov', 21],
    ['medzilaborce', 13],
    ['skalica', 15],
    ['detva', 26],
    ['komarno', 26],
    ['dunajska-streda', 22],
    ['lucenec', 22],
    ['nove-mesto-nad-vahom', 23],
    ['rimavska-sobota', 20],
    ['piestany', 21],
    ['galanta', 14],
    ['malacky', 14],
    ['gelnica', 15],
    ['stara-lubovna', 17],
    ['bytca', 12],
    ['zvolen', 18],
    ['roznava', 13],
    ['pezinok', 15],
    ['senec', 21],
    ['humenne', 18],
    ['cadca', 24],
    ['svidnik', 10],
    ['povazska-bystrica', 26],
    ['prievidza', 20],
    ['puchov', 18],
    ['levice', 9],
    ['michalovce', 2],
    ['hlohovec', 30],
    ['kezmarok', 23],
    ['bardejov', 7],
    ['spisska-nova-ves', 10],
    ['trebisov', 21],
    ['tvrdosin', 14],
    ['revuca', 14],
    ['bratislava', 29],
    ['kosice', 31],
    ['bratislava-petrzalka', 34],
    ['bratislava-devinska-nova-ves', 12],
    ['bratislava-vajnory', 9],
    ['kosice-sidlisko-kvp', 1],
    ['kosice-kavecany', 5],
    ['kysucke-nove-mesto', 21],
    ['namestovo', 13],
    ['nove-zamky', 1],
    ['sala', 16],
    ['vranov-nad-toplou', 25],
    ['topolcany', 21],
    ['velky-krtis', 11],
    ['senica', 18],
    ['banska-stiavnica', 1],
    ['kosice-barca', 1],
    ['kosice-dzungla', 1],
    ['kosice-juh', 1],
    ['kosice-kosicka-nova-ves', 1],
    ['kosice-zapad', 1],
    ['kosice-myslava', 1],
    ['kosice-saca', 1],
    ['kosice-nad-jazerom', 1],
    ['kosice-tahanovce', 1],
    ['kosice-stare-mesto', 1],
    ['kosice-sever', 2],
    ['kosice-vysne-opatske', 1],
    ['bratislava-devin', 1],
    ['bratislava-dubravka', 1],
    ['bratislava-zahorska-bystrica', 1],
    ['bratislava-nove-mesto', 1],
    ['bratislava-raca', 1],
    ['bratislava-stare-mesto', 1],
    ['bratislava-karlova-ves', 1],
    ['bratislava-vrakuna', 1],
    ['kosice-dargovskych-hrdinov', 14],
    ['kosice-sidlisko-tahanovce', 11],
    ['bratislava-cunovo', 7],
    ['kosice-peres', 1],
    ['kosice-polov', 1],
    ['kosice-lunik-ix', 1],
    ['bratislava-lamac', 2],
    ['bratislava-jarovce', 3],
    ['bratislava-podunajske-biskupice', 16],
    ['bratislava-ruzinov', 33],
    ['bratislava-rusovce', 1],
    ['kosice-sebastovce', 1],
    ['kosice-krasna', 8],
    ['kosice-lorincik', 1],
  ]);
  const historyFollowups: [string, number][] = [
    ['snina', 10],
    ['zvolen', 24],
    ['povazska-bystrica', 28],
    ['stara-lubovna', 16],
    ['malacky', 16],
    ['roznava', 5],
    ['gelnica', 7],
    ['svidnik', 13],
    ['medzilaborce', 6],
    ['skalica', 8],
    ['nove-zamky', 18],
    ['bytca', 4],
    ['pezinok', 16],
    ['dunajska-streda', 16],
    ['komarno', 25],
    ['rimavska-sobota', 16],
    ['sobrance', 7],
    ['ziar-nad-hronom', 18],
    ['nove-mesto-nad-vahom', 19],
    ['levice', 23],
    ['humenne', 20],
    ['lucenec', 12],
    ['puchov', 17],
    ['prievidza', 11],
    ['kezmarok', 2],
    ['revuca', 10],
    ['cadca', 13],
    ['senec', 14],
    ['michalovce', 18],
    ['banovce-nad-bebravou', 14],
    ['namestovo', 12],
    ['galanta', 18],
    ['tvrdosin', 16],
    ['piestany', 12],
    ['banska-stiavnica', 15],
    ['brezno', 10],
    ['sabinov', 13],
    ['bratislava', 31],
    ['kosice', 31],
    ['partizanske', 2],
    ['krupina', 8],
  ];
  const releases = [
    { city: 'kosice-zapad', count: 2, receipt: 'kosice-zapad-2026-borough-reviewed-followup.json' },
    { city: 'kosice-vysne-opatske', count: 3, receipt: 'kosice-vysne-opatske-2026-borough-reviewed-followup.json' },
    { city: 'kosice-tahanovce', count: 2, receipt: 'kosice-tahanovce-2026-borough-reviewed-followup.json' },
    { city: 'kosice-stare-mesto', count: 3, receipt: 'kosice-stare-mesto-2026-borough-reviewed-followup.json' },
    { city: 'kosice-sidlisko-tahanovce', count: 3, receipt: 'kosice-sidlisko-tahanovce-2026-borough-reviewed-followup.json' },
    { city: 'kosice-sever', count: 1, receipt: 'kosice-sever-2026-borough-reviewed-followup.json' },
    { city: 'kosice-saca', count: 3, receipt: 'kosice-saca-2026-borough-reviewed-followup.json' },
    { city: 'kosice-polov', count: 2, receipt: 'kosice-polov-2026-borough-reviewed-followup.json' },
    { city: 'kosice-peres', count: 1, receipt: 'kosice-peres-2026-borough-reviewed-followup.json' },
    { city: 'kosice-nad-jazerom', count: 4, receipt: 'kosice-nad-jazerom-2026-borough-reviewed-followup.json' },
    { city: 'kosice-myslava', count: 1, receipt: 'kosice-myslava-2026-borough-reviewed-followup.json' },
    { city: 'kosice-lunik-ix', count: 3, receipt: 'kosice-lunik-ix-2026-borough-reviewed-followup.json' },
    { city: 'kosice-krasna', count: 4, receipt: 'kosice-krasna-2026-borough-reviewed-followup.json' },
    { city: 'kosice-kosicka-nova-ves', count: 1, receipt: 'kosice-kosicka-nova-ves-2026-borough-reviewed-followup.json' },
    { city: 'kosice-juh', count: 1, receipt: 'kosice-juh-2026-borough-reviewed-followup.json' },
    { city: 'kosice-dzungla', count: 2, receipt: 'kosice-dzungla-2026-borough-reviewed-followup.json' },
    { city: 'kosice-dargovskych-hrdinov', count: 1, receipt: 'kosice-dargovskych-hrdinov-2026-borough-reviewed-followup.json' },
    { city: 'kosice-barca', count: 2, receipt: 'kosice-barca-2026-borough-reviewed-followup.json' },
    { city: 'bratislava-zahorska-bystrica', count: 4, receipt: 'bratislava-zahorska-bystrica-2026-borough-reviewed-followup.json' },
    { city: 'bratislava-vrakuna', count: 2, receipt: 'bratislava-vrakuna-2026-borough-reviewed-followup.json' },
    { city: 'bratislava-stare-mesto', count: 21, receipt: 'bratislava-stare-mesto-2026-borough-reviewed-followup.json' },
    { city: 'bratislava-rusovce', count: 6, receipt: 'bratislava-rusovce-2026-borough-reviewed-followup.json' },
    { city: 'bratislava-raca', count: 3, receipt: 'bratislava-raca-2026-borough-reviewed-followup.json' },
    { city: 'bratislava-nove-mesto', count: 3, receipt: 'bratislava-nove-mesto-2026-borough-reviewed-followup.json' },
    { city: 'bratislava-karlova-ves', count: 17, receipt: 'bratislava-karlova-ves-2026-borough-reviewed-followup.json' },
    { city: 'bratislava-dubravka', count: 15, receipt: 'bratislava-dubravka-2026-borough-reviewed-followup.json' },
    { city: 'bratislava-devin', count: 3, receipt: 'bratislava-devin-2026-borough-reviewed-followup.json' },
    { city: 'bratislava-cunovo', count: 3, receipt: 'bratislava-cunovo-2026-borough-reviewed-followup.json' },
    { city: 'bratislava', count: 17, receipt: 'bratislava-2026-office-followup.json' },
    { city: 'kosice', count: 21, receipt: 'kosice-2026-office-followup.json' },
    { city: 'kosice-sidlisko-kvp', count: 13, receipt: 'kosice-sidlisko-kvp-2026-office-followup.json' },
    { city: 'bardejov', count: 27, receipt: 'bardejov-2026-office-followup.json' },
    { city: 'bytca', count: 6, receipt: 'bytca-2026-office-followup.json' },
    { city: 'spisska-nova-ves', count: 15, receipt: 'spisska-nova-ves-2026-office-followup.json' },
    { city: 'velky-krtis', count: 11, receipt: 'velky-krtis-2026-office-followup.json' },
    { city: 'vranov-nad-toplou', count: 30, receipt: 'vranov-nad-toplou-2026-office-followup.json' },
    { city: 'kysucke-nove-mesto', count: 22, receipt: 'kysucke-nove-mesto-2026-office-followup.json' },
    { city: 'sala', count: 27, receipt: 'sala-2026-office-followup.json' },
    { city: 'senica', count: 21, receipt: 'senica-2026-office-followup.json' },
    { city: 'topolcany', count: 23, receipt: 'topolcany-2026-office-followup.json' },
    { city: 'zvolen', count: 13, receipt: 'zvolen-2026-office-followup.json' },
    { city: 'trebisov', count: 15, receipt: 'trebisov-2026-office-followup.json' },
    { city: 'bardejov', count: 13, receipt: 'bardejov-2026-history-archive-followup.json' },
    { city: 'bytca', count: 5, receipt: 'bytca-2026-history-final-followup.json' },
    { city: 'bratislava-petrzalka', count: 8, receipt: 'bratislava-petrzalka-2026-history-archive-followup.json' },
    { city: 'kosice-sidlisko-kvp', count: 2, receipt: 'kosice-sidlisko-kvp-2026-history-archive-followup.json' },
    { city: 'kosice-kavecany', count: 4, receipt: 'kosice-kavecany-2026-history-archive-followup.json' },
    { city: 'svidnik', count: 5, receipt: 'svidnik-2026-history-archive-followup.json' },
    { city: 'bytca', count: 18, receipt: 'bytca-2026-history-next-followup.json' },
    { city: 'levice', count: 2, receipt: 'levice-2026-history-archive-followup.json' },
    { city: 'bratislava-devinska-nova-ves', count: 6, receipt: 'bratislava-devinska-nova-ves-2026-history-archive-followup.json' },
    { city: 'bratislava-vajnory', count: 5, receipt: 'bratislava-vajnory-2026-history-archive-followup.json' },
    { city: 'skalica', count: 1, receipt: 'skalica-2026-history-archive-followup.json' },
    { city: 'povazska-bystrica', count: 7, receipt: 'povazska-bystrica-2026-office-archive-followup.json' },
    { city: 'humenne', count: 3, receipt: 'humenne-2026-history-archive-followup.json' },
    { city: 'topolcany', count: 1, receipt: 'topolcany-2026-history-archive-followup.json' },
    { city: 'spisska-nova-ves', count: 1, receipt: 'spisska-nova-ves-2026-history-archive-followup.json' },
    { city: 'roznava', count: 1, receipt: 'roznava-2026-history-archive-followup.json' },
    { city: 'povazska-bystrica', count: 5, receipt: 'povazska-bystrica-2026-office-followup.json' },
    { city: 'puchov', count: 8, receipt: 'puchov-2026-office-followup.json' },
    { city: 'nove-zamky', count: 1, receipt: 'nove-zamky-2026-history-archive-followup.json' },
    { city: 'poltar', count: 1, receipt: 'poltar-2026-history-archive-followup.json' },
    { city: 'turcianske-teplice', count: 1, receipt: 'turcianske-teplice-2026-history-archive-followup.json' },
    { city: 'pezinok', count: 7, receipt: 'pezinok-2026-office-followup.json' },
    { city: 'bratislava-vajnory', count: 1, receipt: 'bratislava-vajnory-2026-office-followup.json' },
    { city: 'puchov', count: 5, receipt: 'puchov-2026-history-archive-followup.json' },
    { city: 'povazska-bystrica', count: 5, receipt: 'povazska-bystrica-2026-history-archive-followup.json' },
    { city: 'dunajska-streda', count: 2, receipt: 'dunajska-streda-2026-history-archive-followup.json' },
    { city: 'myjava', count: 2, receipt: 'myjava-2026-history-archive-followup.json' },
    { city: 'stara-lubovna', count: 2, receipt: 'stara-lubovna-2026-history-archive-followup.json' },
    { city: 'levice', count: 5, receipt: 'levice-2026-office-followup.json' },
    { city: 'svidnik', count: 4, receipt: 'svidnik-2026-office-followup.json' },
    { city: 'stara-lubovna', count: 4, receipt: 'stara-lubovna-2026-office-followup.json' },
    { city: 'humenne', count: 6, receipt: 'humenne-2026-office-followup.json' },
    { city: 'partizanske', count: 4, receipt: 'partizanske-2026-history-archive-followup.json' },
    { city: 'krupina', count: 1, receipt: 'krupina-2026-history-archive-followup.json' },
    { city: 'stropkov', count: 1, receipt: 'stropkov-2026-history-archive-followup.json' },
    { city: 'snina', count: 3, receipt: 'snina-2026-history-archive-followup.json' },
    { city: 'malacky', count: 5, receipt: 'malacky-2026-office-followup.json' },
    { city: 'roznava', count: 1, receipt: 'roznava-2026-office-followup.json' },
    { city: 'kezmarok', count: 1, receipt: 'kezmarok-2026-office-followup.json' },
    { city: 'namestovo', count: 1, receipt: 'namestovo-2026-office-followup.json' },
    { city: 'medzilaborce', count: 1, receipt: 'medzilaborce-2026-history-archive-followup.json' },
    { city: 'lucenec', count: 1, receipt: 'lucenec-2026-history-archive-followup.json' },
    { city: 'cadca', count: 1, receipt: 'cadca-2026-history-archive-followup.json' },
    { city: 'bytca', count: 6, receipt: 'bytca-2026-history-archive-followup.json' },
    { city: 'galanta', count: 10, receipt: 'galanta-2026-office-followup.json' },
    { city: 'skalica', count: 3, receipt: 'skalica-2026-office-followup.json' },
    { city: 'turcianske-teplice', count: 4, receipt: 'turcianske-teplice-2026-office-followup.json' },
    { city: 'poltar', count: 8, receipt: 'poltar-2026-office-followup.json' },
    { city: 'banska-stiavnica', count: 2, receipt: 'banska-stiavnica-2026-history-2018-followup.json' },
    ...[...cityUpdates].map(([city, count]) => ({ city, count, receipt: `${city}-2026-city-update.json` })),
    ...historyFollowups.map(([city, count]) => ({ city, count, receipt: `${city}-2026-history-followup.json` })),
  ];
  for (const { city, count: claimCount, receipt } of releases) {
    const context = contexts.find((row) => row.citySlug === city)!;
    const municipal = new Set(context.data.candidacies
      .filter((row) => row.electionId === 'mayor' || row.electionId === 'city-council')
      .map((row) => row.candidateId));
    const citySections = approvals.additionalSections.filter((row) => row.receipt === receipt);
    const cityClaimIds = new Set(citySections.flatMap((row) => row.claimIds ?? []));
    const cityKeys = new Set(citySections.map((row) => `${row.candidateId}/${row.category}`));
    const publicClaims = context.data.claims.filter((row) => cityClaimIds.has(row.id));
    const publicCoverage = context.data.researchCoverage.filter((row) => cityKeys.has(`${row.candidateId}/${row.category}`));

    expect(publicClaims, city).toHaveLength(claimCount);
    expect(publicClaims.every((row) => municipal.has(row.candidateId))).toBe(true);
    expect(publicClaims.map((row) => row.id).sort()).toEqual([...cityClaimIds].sort());
    expect(publicCoverage.map((row) => `${row.candidateId}/${row.category}`).sort()).toEqual([...cityKeys].sort());
    expect(publicCoverage.every((row) => row.status === 'found')).toBe(true);
    expect(publicClaims.every((row) => row.category === 'public_office' || row.category === 'previous_elections')).toBe(true);
    if (city === 'krupina') expect(context.data.campaignFinance.filter((row) => municipal.has(row.candidateId))).toEqual([]);
  }
}, 30_000);
