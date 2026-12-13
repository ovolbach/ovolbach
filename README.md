# O voľbách

[ovolbach.sk](https://ovolbach.sk) je otvorený, zdrojovaný a politicky neutrálny volebný sprievodca. Vydanie pre rok 2026 pokrýva 71 sídel všetkých 79 okresov, 39 mestských častí Bratislavy a Košíc a všetkých osem krajov. Pre každý zverejnený kontext sprístupňuje úradné kandidatúry a výsledky. Staršie roky zostávajú v archíve.

Web nehodnotí kandidátov a neposkytuje volebné odporúčania. Verejné tvrdenia oddeľuje podľa typu, pripája k nim zdroje a uvádza dátum kontroly. Otázky, opravy a žiadosti o odstránenie údajov posielajte na [info@ovolbach.sk](mailto:info@ovolbach.sk).

## Funkcie

- katalóg miest, rokov, kandidátov a kandidatúr,
- výber volebného obvodu,
- porovnanie kandidátov podľa rovnakých faktických kategórií,
- citácie a verejné tvrdenia s odkazmi na pôvodné zdroje,
- statické fulltextové vyhľadávanie cez Pagefind (globálne na úvodnej stránke, filtrované podľa mesta a roku v sprievodcovi),
- kontrola dát, odkazov, súkromia a redakčných pravidiel,
- responzívne a prístupné používateľské rozhranie,
- plne statický výstup bez databázy, analytiky, cookies a úložiska prehliadača.

## Technológie

- [Astro](https://astro.build/)
- TypeScript
- Pagefind
- Vitest
- Playwright

## Požiadavky

- Node.js `>=22.12.0 <25`
- npm

Verziu Node.js určuje aj súbor `.nvmrc`.

## Lokálne spustenie

```bash
npm ci
npm run dev
```

Vývojový server Astro zobrazí lokálnu adresu v termináli.

## Mestá, kraje a roky

Úvodný katalóg oddeľuje publikované kraje a mestá. Krajský prehľad na `/{kraj}/{rok}/`, napríklad `/zilinsky-kraj/2026/`, zobrazuje kandidátov na predsedu v poradí hlasovacieho lístka a výber na porovnanie. Spracované krajské obvody sú zoradené podľa čísla a odkazujú na mestské katalógy s `?volby=region-council`; prehľad označuje aktuálny rozsah pokrytia. Dátum volieb a kandidátne či obvodové údaje odkazujú na existujúce zdroje. Prehľad je indexovateľný, zahrnutý v sitemap a Pagefind. Krajské profily a porovnanie odkazujú na prehľad aj na jeho zoznam `#kandidati`, pričom výber kandidátov zostáva v adrese.

Úvodná stránka `/` uvádza iba publikované kraje, mestá a roky. Krajský zoznam `Mestá` obsahuje sídla okresov a samostatné prehľady Bratislavy I–V, Košíc I–IV a Košíc-okolia. Ďalšie krajské volebné obvody bežného okresu sú uvedené na prehľade jeho sídla. Mestský sprievodca má adresu `/{mesto}/{rok}/`; katalóg kandidátov, profil, porovnanie, návod na voľbu a podrobný register zdrojov sú pod touto adresou. Staré adresy bez mesta a roku statický výstup negeneruje; produkčný Nginx presmeruje vybrané historické adresy na aktuálny kontext. Metodika je na `/metodika/`; `/zdroje/` slúži ako rozcestník registrov podľa mesta a roku.

Údaje jedného kraja a roka sú v `src/data/elections/{rok}/{kraj}/`. Osoby, tvrdenia a výskumné pokrytie sú v rámci cyklu spoločné; každý kandidát môže mať viac kandidatúr. `regional/config.json` určuje spoločné krajské voľby. `municipalities/{mesto}/config.json` určuje mestské voľby, mestské obvody, príslušný krajský obvod, stav `draft` alebo `published` a dátum overeného snímku. Zdrojový register `src/data/sources.json` je spoločný pre všetky cykly.

Kandidáti na predsedu kraja majú jeden profil na `/{kraj}/{rok}/kandidat/{slug}/`. Profil spája všetky ich kandidatúry z publikovaných miest podľa ID; napríklad Martin Kapitulík má na `/zilinsky-kraj/2026/kandidat/martin-kapitulik/` aj mestskú a krajskú poslaneckú kandidatúru zo Žiliny. Ostatné profily používajú mestské adresy. Krajský kontext sa zostavuje iba z publikovaných miest a používa ich najnovší dátum snímku. Pri rozporných záznamoch s rovnakým ID zostavenie zlyhá. Verejné adresy sú uložené v `src/data/profile-canonical-paths.json` podľa roka, kraja a ID kandidáta. Pri pridaní kandidátov spustite `node --import tsx scripts/update-profile-paths.ts` a skontrolujte zmeny v registri. Menovci v rovnakom kontexte dostanú krátke číselné rozlíšenie; existujúce čitateľné adresy zostávajú v registri.

Krajské porovnanie na `/{kraj}/{rok}/porovnat/` obsahuje výber 2 až 4 kandidátov na predsedu kraja. Oficiálne údaje v ňom opisujú predsednícku kandidatúru; výskumné kategórie zostávajú spoločné. Mestské porovnanie používa miestny kontext. Výber sa zachováva pri navigácii v rovnakom kontexte; pri otvorení krajského profilu z mesta sa začína nový výber. Pagefind indexuje krajský profil raz a sprístupní ho aj pri hľadaní v každom publikovanom meste daného kraja. Porovnania majú `noindex,follow` a nie sú v sitemap.

Ružomberok 2026 obsahuje 79 osôb a 100 zaregistrovaných kandidatúr podľa úradných zoznamov: 4 na primátora, 62 do mestského zastupiteľstva, 27 do krajského zastupiteľstva v obvode č. 8 a 7 na predsedu kraja. Päť mestských obvodov má spolu 16 mandátov; krajský obvod má 5 mandátov. Snímok výskumu je k 3. 10. 2026, voľby sa konajú 24. 10. 2026. Sedem kandidátov na predsedu kraja je spoločných s Liptovským Mikulášom. Neskoršie vyjadrenia vrátane správy TASR o Lučanského oznámení vzdania sa kandidatúry sú v profiloch uvedené s vlastnými dátumami a atribúciou. Vyhľadávania, identifikačné spojenia, vylúčenia a hranice finančného overenia sú zaznamenané v [`research/ruzomberok-2026.json`](research/ruzomberok-2026.json); výsledky kontrol a obmedzenia sú v [`research/ruzomberok-2026-audit.md`](research/ruzomberok-2026-audit.md).

Doplňujúca mediálna kontrola k 3. 10. 2026 preverila všetkých 79 osôb a 82 existujúcich mediálnych a sporných tvrdení. Pridala 83 zdrojovaných tvrdení a zaznamenala 49 časových línií vrátane odpovedí a posledného overeného štádia. Nepotvrdené konečné výsledky zostávajú výslovne ohraničené. [Správa a výsledky kontrol](research/ruzomberok-media-review-2026.md), [podrobné záznamy vyhľadávania](research/ruzomberok-media-review-2026.json) a [nezávislá kontrola](research/ruzomberok-media-review-2026-review.md) nadväzujú na pôvodný audit.

Dolný Kubín 2026 obsahuje 59 osôb a 74 zaregistrovaných kandidatúr: 5 na primátora, 42 do mestského zastupiteľstva, 20 do krajského zastupiteľstva v obvode č. 3 a 7 na predsedu kraja. Štyri mestské obvody majú 5, 6, 4 a 1 mandát; krajský obvod má 3 mandáty. Mesto má 18 volebných miestností. Snímok výskumu je k 3. 10. 2026, voľby sa konajú 24. 10. 2026. Martin Stanovský vo veku 30 rokov a Martin Stanovský vo veku 53 rokov majú oddelené profily; tri kandidatúry Kataríny Brunckovej patria jednej overenej osobe. Sedem krajských predsedníckych kandidátov používa spoločné záznamy s pôvodnými dátumami overenia. Podrobné vyhľadávania, identifikačné spojenia a finančné overenie sú v [`research/dolny-kubin-2026.json`](research/dolny-kubin-2026.json); výsledky kontrol a obmedzenia sú v [`research/dolny-kubin-2026-audit.md`](research/dolny-kubin-2026-audit.md).

Martin 2026 obsahuje 124 osôb a 155 zaregistrovaných kandidatúr podľa úradných zoznamov: 9 na primátora, 94 do mestského zastupiteľstva, 45 do krajského zastupiteľstva v obvode č. 6 a 7 na predsedu kraja. Štyri mestské obvody majú 8, 5, 5 a 7 mandátov; krajský obvod má 8 mandátov. Voľby sa konajú 24. 10. 2026, snímok výskumu je k 3. 10. 2026. Pridaných je 117 nových osôb; sedem kandidátov na predsedu kraja je spoločných a Adam Lučanský má v Martine aj krajskú poslaneckú kandidatúru. Výskumné vyhľadávania, identifikačné spojenia, vylúčenia a hranice overenia financovania sú v [`research/martin-2026.json`](research/martin-2026.json), kontroly a obmedzenia v [`research/martin-2026-audit.md`](research/martin-2026-audit.md).

Žilina 2026 obsahuje 135 osôb a 192 zaregistrovaných kandidatúr: 8 na primátora, 94 do mestského zastupiteľstva, 83 do krajského zastupiteľstva v obvode č. 11 a 7 na predsedu kraja. Osem mestských obvodov má spolu 31 mandátov a 80 volebných miestností; krajský obvod má 12 mandátov. Snímok je k 3. 10. 2026 pre voľby 24. 10. 2026. Sedem kandidátov na predsedu kraja používa pôvodné spoločné záznamy. Individuálne vyhľadávania, zdroje, identifikačné spojenia a vylúčenia sú v [`research/zilina-2026.json`](research/zilina-2026.json); kontroly, finančné hranice a nedostupné originály sú v [`research/zilina-2026-audit.md`](research/zilina-2026-audit.md). Dodatočná mediálna kontrola 128 osôb bez siedmich spoločných kandidátov je v [`research/zilina-media-2026.json`](research/zilina-media-2026.json) a [`research/zilina-media-2026-audit.md`](research/zilina-media-2026-audit.md): 110 nových atómových tvrdení, 80 nových zdrojov a 70 časových osí k 3. 10. 2026.

Trnava, Trenčín, Nitra a Banská Bystrica majú samostatné krajské cykly so snímkou k 15. 10. 2026. Zahŕňajú všetky mestské obvody, všetkých kandidátov na predsedu príslušného kraja a úplný krajský obvod mesta vrátane obyvateľov ďalších obcí.

| Mesto | Osoby | Kandidatúry | Tvrdenia | Volebné okrsky |
| --- | ---: | ---: | ---: | ---: |
| Trnava | 135 | 174 | 300 | 47 |
| Trenčín | 114 | 138 | 366 | 52 |
| Nitra | 166 | 223 | 593 | 74 |
| Banská Bystrica | 131 | 177 | 412 | 79 |

Spolu ide o 546 osôb, 712 kandidatúr, 1 671 tvrdení a 4 368 záznamov pokrytia bez `pending`. Financie majú 546 samostatných záznamov. [Spoločný audit](research/four-cities-2026-audit.md) obsahuje výsledky kontrol, nezávislé posúdenia a prístupové obmedzenia vrátane starých nedostupných odkazov; individuálne denníky a audity sú v `research/{mesto}-2026.json` a `research/{mesto}-2026-audit.md`. Pôvodné údaje a dátumy snímok zostávajú zachované.

Pri pridaní mesta do existujúceho cyklu doplňte mestské voľby, obvody, kandidátov a kandidatúry do cyklových súborov a vytvorte jeho `config.json`. Pri novom roku vytvorte samostatný cyklus; neupravujte historický snímok. `contestId` a ID obvodov musia byť jedinečné, kým `electionId` označuje jeden zo štyroch druhov volieb. Nepriraďujte záznamy osobám podľa mena samotného.

Najdôležitejšie dátové súbory cyklu:

| Súbor | Obsah |
| --- | --- |
| `candidates.json` | osoby a ich verejné profily |
| `candidacies.json` | kandidatúry, čísla na hlasovacích lístkoch a obvody |
| `elections.json` | druhy volieb a pravidlá hlasovania |
| `districts.json` | volebné obvody, ulice a volebné miestnosti |
| `claims.json` | overiteľné tvrdenia a citácie |
| `src/data/sources.json` | spoločné zdroje, vydavatelia a dátumy kontroly |
| `research-coverage.json` | stav kontroly jednotlivých kategórií |
| `campaign-finance.json` | právne povinnosti, účty a hranice overenia financovania každého kandidáta |
| `campaign-finance-parties.json` | spoločné záznamy účtov a správ nominujúcich politických strán |

Schémy, väzby a redakčné obmedzenia sú definované v `src/lib/schemas.ts` a `src/lib/validate-dataset.ts`. Úplne spracované kontexty majú osem záznamov pokrytia na osobu. Pri kontextoch s `partialResearch: true` sa vydáva overená kategória `basic` a osobitne schválené doplnky. Ich schválenia a kontrolné súčty zdrojových záznamov sú v [audite vydania](research/2026-national-publication-approvals.json). Do verejných dát patria iba overené záznamy. Pri zmene dát zachovajte väzby na zdroje a presnú atribúciu citácií.

`npm run report:coverage` kontroluje verejný rozsah. Voľby `-- --include-drafts --summary` vykážu aj nezverejnené kategórie ako čakajúcu redakčnú prácu.

Financovanie má samostatný záznam na osobu a cyklus; nemení osem výskumných kategórií. Povinnosť osobitného účtu závisí od kandidatúry, počtu obyvateľov a vlastného financovania. Verejná správa má samostatnú povinnosť: nulové výdavky samy osebe neoslobodzujú nezávislého kandidáta na predsedu kraja alebo na starostu či primátora obce nad 5 000 obyvateľov. Stranícky kandidát vedúci vlastnú kampaň podlieha § 6 ods. 17. Pred oslobodením treba overiť ďalšie kandidatúry mimo miestneho katalógu. Pri neúplnom overení zostáva podmienka výslovná.

Odkazy na bankové účty sú zdrojované registrami MV SR a priamymi stránkami kampaní. Osobný účet vyžaduje meno a najmenej dve ďalšie overené identifikačné charakteristiky. Nominácia stranou nepreukazuje jej financovanie konkrétnej osoby. Stav `not_listed` znamená iba nenájdený záznam v kontrolovanom registri, nie neexistenciu účtu. Účty sú obyčajné vonkajšie odkazy; web nesťahuje transakcie ani nevkladá bankové rozhranie. `check:links` kontroluje aj tieto odkazy. Prvý prehľad nepublikuje peňažné súčty.

## Dostupné príkazy

| Príkaz | Účel |
| --- | --- |
| `npm run dev` | spustí lokálny vývojový server |
| `npm run check` | skontroluje projekt cez Astro |
| `npm test` | spustí unit a integračné testy |
| `npm run validate:data` | skontroluje pracovnú dátovú sadu |
| `npm run validate:release` | vykoná prísnu kontrolu dát pred vydaním |
| `npm run report:coverage` | vytvorí prehľad pokrytia všetkých publikovaných kontextov; možno pridať `-- --city=liptovsky-mikulas --year=2026` |
| `npm run check:links` | skontroluje dostupnosť externých zdrojov |
| `NGINX_BIN=/usr/sbin/nginx npm run check:redirects` | po builde overí produkčnú konfiguráciu Nginx nad skutočným `dist/`, staré krajské profily, zachovanie query a finálne odpovede 200/404 |
| `npm run check:storage` | overí, že web nepoužíva cookies ani úložisko prehliadača |
| `npm run test:e2e` | spustí end-to-end testy v Playwright |
| `npm run build` | validuje dáta, vytvorí produkčný web v `dist/` a vygeneruje sitemap |
| `npm run check:seo` | manuálny SEO audit metadát, štruktúrovaných údajov, canonical a sitemap |
| `npm run check:html` | manuálna kontrola všetkých HTML súborov pomocou W3C Nu Html Checker vrátane `404.html` |
| `npm run preview` | lokálne zobrazí produkčný build |
| `npm run verify` | spustí bežné testy, kontrolu vydania, build, úložiska, externých odkazov a E2E; SEO, HTML a `report:coverage` spustite osobitne |

Pred prvým end-to-end testom môže byť potrebné nainštalovať Chromium:

```bash
npx playwright install chromium
```

## Produkčný build

```bash
npm run build
npm run preview
```

Priečinok `dist/` je generovaný výstup. Neukladá sa do Git repozitára a pri každom nasadení sa vytvorí znova.

SEO a HTML audit spustite ručne po zostavení webu pred jeho prvým publikovaním: `npm run check:seo` a `npm run check:html`. Nie sú súčasťou `build` ani `verify`. Kontrola HTML používa [oficiálny W3C Nu Checker](https://github.com/validator/validator/releases/tag/latest). Prvý beh stiahne príslušný balík Windows, Linux alebo macOS do ignorovanej lokálnej cache; v ďalších behoch ho použije znova. V offline prostredí možno nastaviť `VNU_JAVA` na Java runtime z oficiálneho balíka alebo `VNU_JAR` na oficiálny `vnu.jar` pri dostupnej Jave 17+. Výstup vrátane upozornení sa uloží do `test-results/html-validation.json`.

## Nasadenie na hosting

Koreňový [`Dockerfile`](Dockerfile) zostaví obraz: Node.js 22 spustí `npm ci`, `npm run validate:release` a `npm run build`, potom Nginx publikuje výsledný priečinok `dist/`. Konfigurácia statického servera je v [`deploy/nginx/default.conf`](deploy/nginx/default.conf). Kontajner presmeruje `www` na hlavnú doménu, ak reverzný proxy zachová pôvodnú hlavičku `Host`; zároveň vynúti relatívne presmerovanie na koncovú lomku a zobrazí zostavenú `404.html` so stavom HTTP 404.

Hosting musí zostavovať obraz z tohto Dockerfile. Existujúca inštalácia vytvorila na serveri `/opt/app/ovolbach/Dockerfile` a `docker-compose.yml` mimo Git; pred ďalším nasadením overte, že pipeline použije súbory z repozitára a neprepíše ich vlastnou šablónou. Vonkajší reverzný proxy hostingu smeruje na port `172.17.0.1:3028`; jeho doménová a TLS konfigurácia nie je súčasťou tohto repozitára.

Migrácia siedmich predsedníckych profilov presmeruje všetkých 35 pôvodných mestských adries a 14 historických aliasov priamo na krajské profily cez HTTP 301. Pravidlá pokrývajú adresu s lomkou, bez lomky aj s `index.html`, zachovávajú query parametre a na `www` používajú priamo finálnu doménu. Nové HTML a `deploy/nginx/default.conf` treba nasadiť spolu v jednom obraze; samostatné nasadenie iba `dist/` nezabezpečí presmerovania. Neznámy kandidát zostáva HTTP 404. Po nasadení skontrolujte aj verejnú doménu a prípadné pravidlá vonkajšieho proxy.

## Štruktúra projektu

```text
src/components/   komponenty používateľského rozhrania
src/config/       verejná konfigurácia webu
src/data/         zdrojované volebné dáta
src/layouts/      spoločné rozloženia stránok
src/lib/          schémy, validácia a pomocné funkcie
src/pages/        verejné stránky a trasy
src/scripts/      klientské skripty
src/styles/       globálne štýly a dizajnové tokeny
scripts/          buildové a kontrolné nástroje
tests/            unit, integračné a end-to-end testy
```

## Zodpovedná práca s dátami

Pri vytváraní vlastnej verzie používajte iba údaje relevantné pre verejnú kandidatúru alebo verejnú funkciu. Každé publikované tvrdenie musí mať dohľadateľný zdroj. Nezverejňujte súkromné kontakty, adresy, osobné identifikátory ani nepotvrdené spojenia.

Externé články, dokumenty, fotografie a citácie zostávajú vlastníctvom príslušných autorov a vydavateľov. Licencia repozitára im neprideľuje novú licenciu.

## Licencia

Zdrojový kód je dostupný pod licenciou [MIT](LICENSE).

Doplňujúca mediálna kontrola Dolného Kubína k 3. 10. 2026 preverila všetkých 59 osôb a 82 existujúcich mediálnych alebo sporných tvrdení. Pridala 88 zdrojovaných tvrdení, 71 jedinečných zdrojov a zaznamenala 71 časových línií od prvého overeného štádia cez reakcie po posledné overené pokračovanie. [Správa a kontroly](research/dolny-kubin-media-review-2026.md), [podrobné vyhľadávania](research/dolny-kubin-media-review-2026.json) a [nezávislá kontrola](research/dolny-kubin-media-review-2026-review.md) dokumentujú aj neoverené výsledky a obmedzenia prístupu.
