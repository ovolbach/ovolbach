/** Administrative divisions for the 2026 election under government regulation 258/1996 Z. z. */
export interface AdministrativeDistrict {
  id: string;
  name: string;
  regionSlug: string;
  citySlug: string;
  cityParts: string[];
}

const regions: Array<{ slug: string; districts: Array<[string, string, string?, string[]?]> }> = [
  { slug: 'bratislavsky-kraj', districts: [
    ['bratislava-i', 'Bratislava I', 'bratislava', ['Staré Mesto']],
    ['bratislava-ii', 'Bratislava II', 'bratislava', ['Podunajské Biskupice', 'Ružinov', 'Vrakuňa']],
    ['bratislava-iii', 'Bratislava III', 'bratislava', ['Nové Mesto', 'Rača', 'Vajnory']],
    ['bratislava-iv', 'Bratislava IV', 'bratislava', ['Devín', 'Devínska Nová Ves', 'Dúbravka', 'Karlova Ves', 'Lamač', 'Záhorská Bystrica']],
    ['bratislava-v', 'Bratislava V', 'bratislava', ['Čunovo', 'Jarovce', 'Petržalka', 'Rusovce']],
    ['malacky', 'Malacky'], ['pezinok', 'Pezinok'], ['senec', 'Senec'],
  ] },
  { slug: 'trnavsky-kraj', districts: [
    ['trnava', 'Trnava'], ['dunajska-streda', 'Dunajská Streda'], ['galanta', 'Galanta'],
    ['hlohovec', 'Hlohovec'], ['piestany', 'Piešťany'], ['senica', 'Senica'], ['skalica', 'Skalica'],
  ] },
  { slug: 'trenciansky-kraj', districts: [
    ['trencin', 'Trenčín'], ['banovce-nad-bebravou', 'Bánovce nad Bebravou'], ['ilava', 'Ilava'],
    ['myjava', 'Myjava'], ['nove-mesto-nad-vahom', 'Nové Mesto nad Váhom'], ['partizanske', 'Partizánske'],
    ['povazska-bystrica', 'Považská Bystrica'], ['prievidza', 'Prievidza'], ['puchov', 'Púchov'],
  ] },
  { slug: 'nitriansky-kraj', districts: [
    ['nitra', 'Nitra'], ['komarno', 'Komárno'], ['levice', 'Levice'], ['nove-zamky', 'Nové Zámky'],
    ['sala', 'Šaľa'], ['topolcany', 'Topoľčany'], ['zlate-moravce', 'Zlaté Moravce'],
  ] },
  { slug: 'zilinsky-kraj', districts: [
    ['zilina', 'Žilina'], ['bytca', 'Bytča'], ['cadca', 'Čadca'], ['dolny-kubin', 'Dolný Kubín'],
    ['kysucke-nove-mesto', 'Kysucké Nové Mesto'], ['liptovsky-mikulas', 'Liptovský Mikuláš'],
    ['martin', 'Martin'], ['namestovo', 'Námestovo'], ['ruzomberok', 'Ružomberok'],
    ['turcianske-teplice', 'Turčianske Teplice'], ['tvrdosin', 'Tvrdošín'],
  ] },
  { slug: 'banskobystricky-kraj', districts: [
    ['banska-bystrica', 'Banská Bystrica'], ['banska-stiavnica', 'Banská Štiavnica'], ['brezno', 'Brezno'],
    ['detva', 'Detva'], ['krupina', 'Krupina'], ['lucenec', 'Lučenec'], ['poltar', 'Poltár'],
    ['revuca', 'Revúca'], ['rimavska-sobota', 'Rimavská Sobota'], ['velky-krtis', 'Veľký Krtíš'],
    ['zvolen', 'Zvolen'], ['zarnovica', 'Žarnovica'], ['ziar-nad-hronom', 'Žiar nad Hronom'],
  ] },
  { slug: 'presovsky-kraj', districts: [
    ['presov', 'Prešov'], ['bardejov', 'Bardejov'], ['humenne', 'Humenné'], ['kezmarok', 'Kežmarok'],
    ['levoca', 'Levoča'], ['medzilaborce', 'Medzilaborce'], ['poprad', 'Poprad'], ['sabinov', 'Sabinov'],
    ['snina', 'Snina'], ['stara-lubovna', 'Stará Ľubovňa'], ['stropkov', 'Stropkov'],
    ['svidnik', 'Svidník'], ['vranov-nad-toplou', 'Vranov nad Topľou'],
  ] },
  { slug: 'kosicky-kraj', districts: [
    ['kosice-i', 'Košice I', 'kosice', ['Džungľa', 'Kavečany', 'Sever', 'Sídlisko Ťahanovce', 'Staré Mesto', 'Ťahanovce']],
    ['kosice-ii', 'Košice II', 'kosice', ['Lorinčík', 'Luník IX', 'Myslava', 'Pereš', 'Poľov', 'Sídlisko KVP', 'Šaca', 'Západ']],
    ['kosice-iii', 'Košice III', 'kosice', ['Dargovských hrdinov', 'Košická Nová Ves']],
    ['kosice-iv', 'Košice IV', 'kosice', ['Barca', 'Juh', 'Krásna', 'Nad jazerom', 'Šebastovce', 'Vyšné Opátske']],
    ['kosice-okolie', 'Košice-okolie', 'kosice'], ['gelnica', 'Gelnica'], ['michalovce', 'Michalovce'],
    ['roznava', 'Rožňava'], ['sobrance', 'Sobrance'], ['spisska-nova-ves', 'Spišská Nová Ves'], ['trebisov', 'Trebišov'],
  ] },
];

export const administrativeDistricts: AdministrativeDistrict[] = regions.flatMap((region) =>
  region.districts.map(([id, name, citySlug = id, cityParts = []]) => ({
    id, name, regionSlug: region.slug, citySlug, cityParts,
  })),
);

export function districtsForPublishedCities<T extends {
  citySlug: string;
  regionSlug: string;
  year: number;
  status: 'draft' | 'published';
}>(cities: readonly T[]): Array<{ district: AdministrativeDistrict; city: T }> {
  return cities.filter((city) => city.status === 'published' && city.year === 2026).flatMap((city) =>
    administrativeDistricts
      .filter((district) => district.regionSlug === city.regionSlug && district.citySlug === city.citySlug)
      .map((district) => ({ district, city })),
  );
}

export function districtPath(district: AdministrativeDistrict, year: number): string {
  return `/okres/${district.id}/${year}/`;
}

export function publishedCityPartsForDistrict<T extends {
  cityPartName?: string;
  parentCitySlug?: string;
  regionSlug: string;
  status: 'draft' | 'published';
}>(district: AdministrativeDistrict, contexts: readonly T[]): T[] {
  return contexts.filter((context) => context.status === 'published'
    && context.regionSlug === district.regionSlug
    && context.parentCitySlug === district.citySlug
    && context.cityPartName !== undefined
    && district.cityParts.includes(context.cityPartName))
    .toSorted((left, right) => left.cityPartName!.localeCompare(right.cityPartName!, 'sk'));
}
