# Taskovi: Spread Designer v1

Pravila rada su u `CLAUDE.md`. Uzima se prvi task sa statusom `todo` čije su ovisnosti `done`. Statusi: `todo`, `in-progress`, `done`.


## 1. Temelj

| # | Task | Ovisi o | Funkcionalnosti | Status | Bilješka |
| --- | --- | --- | --- | --- | --- |
| 01 | [Git repozitorij i kostur aplikacije](01-repo-i-kostur.md) | – | G1 | done | Electron 45, electron-vite 6 (Vite 8), React 19, TS 6.0. Preload je CJS (`out/preload/index.cjs`) zbog sandboxa; sigurnosne postavke prozora su u `src/main/security.ts`. Electron binarija se skida pri prvom pokretanju. |
| 02 | [Model podataka i lab profili](02-model-i-lab-profili.md) | 01 | L1, L2, L7 | done | Model u `src/shared/model.ts`, profili u `src/shared/lab.ts` (validacija s putanjom polja, px↔mm). Profil i formati imaju `id` (npr. `soft-book` / `30x20`). Aplikacija čita `code/resources/presets/`; kopija u `feature_list/architecture/presets/` je samo dokumentacija. IPC: `window.api.lab.listProfiles()`. |
| 03 | [Ljuska sučelja, tema i prečaci](03-ljuska-i-tema.md) | 01 | G2, G3, E11 | done | Tokeni u `styles/tokens.css` (jedino mjesto za boje i px; test to provjerava). Radnje i prečaci u `src/shared/actions.ts`, tekstovi u `src/shared/strings.ts`; izbornik i popis prečaca se generiraju iz njih. Nova radnja = redak u `actions` + tekst u `strings.actions` + handler u `useActions`. Tema: main šalje `dark`/`light`, CSS čita `data-theme`. e2e pokreće app s praznim profilom (`e2e/launch.ts`, `SD_USER_DATA_DIR`). |

## 2. Projekt i fotke

| # | Task | Ovisi o | Funkcionalnosti | Status | Bilješka |
| --- | --- | --- | --- | --- | --- |
| 04 | [Novi projekt, otvaranje i automatsko spremanje](04-projekt-spremanje.md) | 02, 03 | P1, P8 | done | Projekt je u Zustand storeu (`renderer/src/project/store.ts`); svaka izmjena ide kroz `update(recipe)`, što povećava `revision` i pokreće autosave (2 s). Main sprema samo na putanje odabrane u dijalogu ili otvorene u sesiji. Oporavak: noviji, ispravan `<file>.tmp` nudi se pri otvaranju. Povijest je u `<file>-history/`. |
| 05 | [Uvoz fotki, sličice, pregledi i cache](05-uvoz-i-cache.md) | 04 | P2 | done | Uvoz u `utilityProcess` poolu (jezgre−1); cache `userData/cache/<h2>/<hash>/thumb\|preview.jpg`, renderer ih čita preko `sdimg://`. Fotke ulaze u projekt u serijama od 200 ms (`addImportedPhotos`, dedupe po putanji). Fixture fotke: `tests/fixtures/images.ts`. `PhotosPanel` je privremena mreža, zamjenjuje je task 06. |
| 06 | [Traka s fotkama, sortiranje i filteri](06-traka-s-fotkama.md) | 05 | P4, P5, P6 | done | Logika trake u `shared/photoBrowser.ts` (`photoUsage`, `sortPhotos`, `filterPhotos`, `markPhotos`, `setCameraOffsets`); pomaci sata u `settings.cameraOffsetsSec`. `VirtualGrid` montira samo vidljive redove; e2e čita redoslijed preko `stripNames`. `store.update` ne povećava reviziju kad recept vrati isti projekt. |
| 07 | [Ponovno povezivanje i zamjena uređenom verzijom](07-ponovno-povezivanje.md) | 05 | P7 | done | Disk u `main/relink.ts` (`missingPaths`, `findRelinks` po imenu+veličini s preslikavanjem prefiksa mape, `findEditedVersions`); model u `shared/photos.ts` (`relinkPhotos`, `replacePhotoFile` zadržava id). **Task 18:** prije izvoza pozovi `missingExportMessage(project, useFileStore.missing)` i blokiraj ako vrati poruku. `ImportService.process()` obrađuje datoteke bez događaja uvoza. |
| 08 | [Prepoznavanje lica](08-lica.md) | 05 | A5 (podaci) | done | Model **UltraFace RFB-640** (`resources/models/ultraface-rfb-640.onnx`, licenca **MIT**, © 2019 linzai, tekst u `ultraface-LICENSE.txt`). Detekcija u `workers/faceDetection.ts` na pregledu, rezultat u cacheu `faces.json`; `ImportService` pokreće lica tek kad nijedna sličica nije u redu ni u obradi. Renderer (`useFaces`) traži lica za sve fotke pri otvaranju projekta. Na fixtureima 26/27 lica, 0 lažnih. |

## 3. Layout engine

| # | Task | Ovisi o | Funkcionalnosti | Status | Bilješka |
| --- | --- | --- | --- | --- | --- |
| 09 | [Layout engine: stablo, uklapanje, obrez](09-layout-jezgra.md) | 02 | E7 (izračun) | done | `shared/layout`: `affineOf`, `fitTree(tree, aspectOf, zone, gap)` → `rects` po frameId + stablo s `ratios`, `cropForCell`, `effectiveDpi`, `LOW_DPI`. Popuna zone: zajednički faktor omjera svih ćelija (bisekcija) unutar ±15 %; inače centrirano (`filled: false`). Primjer iz kriterija: 3:2 + 2:3 + 2:3. |
| 10 | [Layout engine: kandidati, ocjena i varijante](10-layout-kandidati.md) | 09 | A3, A4, A5 | done | `layoutSpread(photos, zone, {gapMm, gutterZoneMm, maxCandidates})` → kandidati po ocjeni (`tree` s id-evima fotki, `rects`, `crops`, `parts`). Biblioteka: `topologies(n)` (sva uređena stabla, ≤4 dijela po čvoru, memoizirano); za n>6 predizbor 300 po brzoj procjeni popune. 8 fotki ~10–20 ms. |
| 11 | [Auto-dizajn cijelog albuma](11-auto-dizajn.md) | 06, 10 | A1, A2 | done | `autoDesign(photos, options)` u `shared/layout/album.ts` (DP raspodjela `planSpreads`, `suggestedSpreads`); renderer: `album/AutoDesignDialog` → Web Worker `autoDesign.worker.ts` → jedan `update` (postavke + spreadovi). Spread s istaknutom fotkom je `mode: 'free'` (dvije stranice). Ploča Spreads zasad prikazuje samo sažetak (`SpreadsSummary`) do faze 4. |

## 4. Editor

| # | Task | Ovisi o | Funkcionalnosti | Status | Bilješka |
| --- | --- | --- | --- | --- | --- |
| 12 | [Editor: store, undo, prikaz spreada i vodilice](12-editor-prikaz.md) | 04, 09 | E6, E7, E9, G4 | done | Undo: `History` (Immer patches) u `project/store`; `update(recipe, {record:false})` za pozadinske promjene. Vodilice iz `shared/guides.ts`. Canvas u mm, zoom kao CSS transform na stageu (`--inv-zoom` za UI unutar spreada). |
| 13 | [Pametna rešetka: dodavanje, zamjena, razdjelnici, obrez](13-pametna-resetka.md) | 11, 12 | E1, E2, E3, E4, A4 | done | Uređivanje u `shared/spreadEdit.ts` (čiste funkcije) i `layout/grid.ts` (`layoutByRatios`, `moveDivider`, `clampCrop`, `photoPlacement` za izvoz). Gesta = jedan undo korak preko `update(…, {merge})`. Slobodni spread zasad: zamjena, obrez, brisanje. |
| 14 | [Slobodni način](14-slobodni-nacin.md) | 13 | E5 | done | Logika u `shared/freeEdit.ts` (`toFreeMode`/`toGridMode`, `setFrameRect`, `moveLayer`, `setLocked`, `addFreeFrame`, `snapMove`/`resizeRect`, `SNAP_MM = 2`). E2e pomoćnici za spreadove su u `e2e/spreads.ts`. |
| 15 | [Pregled albuma i vlastiti rasporedi](15-pregled-albuma.md) | 13 | E8, E10 | done | `shared/albumEdit.ts` (`moveSpread`, `addSpread`, `deleteSpread`, `saveTemplate`, `applyTemplate`, `templatesFor`). Pregled je `album/AlbumOverview.tsx` (View → Album Overview); sličica spreada je `editor/SpreadThumbPaper.tsx`. E2e `openAlbum` u `e2e/spreads.ts` gradi više spreadova. |
| 16 | [Tekst i boja pozadine](16-tekst-i-pozadina.md) | 12 | T1, T2 | done | `shared/text.ts`: `textBoxStyle` (mm, pt → mm) je jedini opis crtanja teksta; **izvoz (task 18) ga mora koristiti** i provjeriti ±0,5 mm. Pipeta: IPC `photos:sample-pixel` čita piksel pregleda preko `sharp` u mainu. Fontovi: `editor/fonts.ts` (`queryLocalFonts`). |
| 17 | [Promjena formata i vlastiti lab profil](17-format-i-vlastiti-profil.md) | 13 | L3, L4 | done | `changeFormat` (shared/formatChange.ts): grid spreadovi se ponovno slože u novu zonu, slobodni okviri i tekstovi se skaliraju i stisnu u sigurnu zonu; jedan undo korak. Vlastiti profili su `userData/lab-profiles/user-*.json`, prolaze `validateLabProfile`; px se računa iz mm i DPI. |

## 5. Izvoz i izdanje

| # | Task | Ovisi o | Funkcionalnosti | Status | Bilješka |
| --- | --- | --- | --- | --- | --- |
| 18 | [Izvoz za lab: JPG i TIFF](18-izvoz-jpg-tiff.md) | 13, 16 | X1, X2, X3, X4 | done | `planSpread` (shared/exportPlan.ts) daje piksele iz `spreadPx` profila; `renderSpread` (workers/exportSpread.ts) slaže spread u `sharp`-u; `ExportService` drži do 4 `exportWorker` procesa samo dok izvoz traje. Tekst: `textLayerSvg` → PNG u rendereru. Task 19 može PDF složiti iz `renderSpread` izlaza. |
| 19 | [PDF za lab i PDF za klijenta](19-izvoz-pdf.md) | 18 | X2, X8 | done | Vrste izvoza `pdf` i `client-pdf` u istom dijalogu; spreadovi idu kao JPG u privremenu mapu, zatim export worker slaže PDF (`writePdf`, `pdf-lib`) i briše mapu. Stranica = `spreadMm` u pt. PDF klijenta 40 spreadova s detaljnim fotkama ≈ 36 MB. |
| 20 | [Paket projekta](20-paket-projekta.md) | 07 | P9 | done | ZIP (`yazl`/`yauzl`, ZIP64): `project.sdalbum` s putanjama `photos/…` + originali bez kompresije. Otvaranje raspakira u odabranu mapu, vrati `mtime` (quickHash ostaje isti) i napravi preglede. `readProject` općenito razrješava relativne putanje. **Ručna provjera Windows → Mac otvorena, napraviti uz task 21.** |
| 21 | [Log, rušenja i izdanje 1.0](21-log-i-izdanje.md) | 18, 19, 20 | G1, G5, G8 | in-progress | Log, rušenja, offline e2e i README gotovi. Mjereno u aplikaciji (e2e `performance.spec.ts`, WSL2): projekt s 2000 fotki otvoren za 1,7–1,8 s, auto-dizajn 40 spreadova 0,9–1,0 s. Čeka build i instalaciju na Windowsu i Macu (uz potvrdu korisnika). |

## 6. Sučelje

| # | Task | Ovisi o | Funkcionalnosti | Status | Bilješka |
| --- | --- | --- | --- | --- | --- |
| 22 | [Redizajn sučelja](22-redizajn-sucelja.md) | 18, 19, 20 | G2, E6, E8, P4–P6 | done | Moduli u `editorStore.module`; Design: `CanvasToolbar`, `FrameBar`, inspector (`SpreadProperties`, varijante preko `loadVariants`/`applyVariant`), dock (`SpreadDock` + `PhotoStrip` s `VirtualRow`). Library: `PhotoLibrary`/`LibraryPanel`/`PhotoInfo`; Review: `AlbumOverview` + `ReviewPanel`. Provjere albuma u `shared/albumCheck.ts`. |
| 23 | [Raspored po uzoru na Smart Albums](23-raspored-smart-albums.md) | 22 | E1, E4, E7, E8, P4 | done | `CropPanel` (fotka u inspectoru), `SpreadPeek` (susjedni spreadovi na istom platnu), `SpreadStrip` (fotke po spreadovima), `PhotoBrowser` + `VirtualFlow`, `PanelSection` (sklapanje). Premještanje: `movePhoto` u `shared/albumEdit.ts`, `addPhotoToSpread(…, { fromSpreadId })`. `FrameBar`, `SpreadDock`, `PhotoStrip` i `VirtualRow` su uklonjeni. |
| 24 | [Crno-bijelo, obrub, kutovi i gumb za temu](24-izgled-okvira-i-tema.md) | 23 | E12, T5, G2 | done | Izgled okvira u `shared/frameLook.ts` (`drawnLook` koriste i editor i izvoz), promjena preko `setFrameLook`. Okvir s izgledom crta `FramePicture`; nova mjesta crtanja neka koriste njega ili `lookStyles`. Tema u rendereru: `lib/theme.ts`, `api.theme.set`. |
| 25 | [Zoom odabrane fotke i visina fotki](25-zoom-fotke-i-visina-fotki.md) | 24 | E4, E7, P4 | done | Zoom na platnu bira metu u `onWheel` (`SpreadCanvas`); `onResize` skalira prikaz s prostorom. Visina: `PhotosResizer` + `browserStore.designHeight`. |
| 26 | [Vlastita veličina, layout do ruba, pune krajnje stranice](26-vlastita-velicina-i-puna-stranica.md) | 25 | L1, L4, E1, E6, A1 | done | Format projekta uvijek preko `chosenFormat`/`chosenSizeMm` (ne `getFormat`). `printedSide`/`printedPages` traže `project.settings`. Do ruba: `spread.toEdge` → `gridContext().fill` → `fitGrid`/`layoutSpread({ fill })`; novi kod koji slaže grid mora proslijediti `fill`. |
| 27 | [Izdanje na GitHubu i README](27-github-izdanje-i-readme.md) | 26 | G1 | in-progress | `.github/workflows/release.yml` (tag mora odgovarati verziji u `package.json`; izdanje ostaje skica dok ga korisnik ne objavi). `SD_APP_PATH` pokreće e2e na zapakiranoj aplikaciji. GIF-ovi: `code/demo/`; ponovno snimiti kad se sučelje promijeni. Čeka prvo pokretanje na GitHubu. |
| 28 | [Vlastita veličina u polju Lab](28-vlastita-velicina-u-polju-lab.md) | 26 | L1, L4, P1 | done | Proizvod za prikaz i provjere uvijek preko `chosenProduct` (za vlastitu veličinu vraća `undefined`), ne `getProduct`. Format datoteke projekta je isti. GIF-ove iz `code/demo/` treba ponovno snimiti ako prikazuju stari dijalog. |
| 29 | [Automatska ažuriranja, prvi korak](29-automatska-azuriranja.md) | 27 | G7, G5 | in-progress | `UpdateService` (main) + `UpdateNotice`; test s lokalnim izvorom preko `SD_UPDATE_FEED` (samo nezapakirana aplikacija). Spremanje prije gašenja: `flushProject` vraća uspjeh. Repozitorij u `electron-builder.yml` i `shared/updates.ts` mora biti isti i javan. Čeka probu na Windowsu s dva objavljena izdanja. |

## Odstupanja

Ovdje se upisuju odluke donesene tijekom implementacije koje odstupaju od arhitekture ili taska (nova ovisnost, pojednostavljenje, nejasnoća).

| Task | Odstupanje | Razlog |
| --- | --- | --- |
| 01 | TypeScript 6.0 umjesto 7 | `typescript-eslint` podržava TypeScript samo do < 6.1 |
| 01 | Windows instalacija se gradi Windows Nodeom preko `scripts/build-win.sh` | NSIS na Linuxu traži `wine`, a instalacija traži sudo; odluka korisnika |
| 04 | Zustand uveden u tasku 04 umjesto 12 | Projekt treba stanje u rendereru čim se može otvoriti; undo (Immer) i dalje ide u task 12 |
| 04 | Povijest u mapi `<ime>.sdalbum-history/` | Arhitektura navodi `.sdalbum-history/`; ime projekta u nazivu mape razlikuje povijest više albuma u istoj mapi |
| 03 | Tema se prenosi atributom `data-theme` umjesto `prefers-color-scheme` | Na Linuxu (WSLg) `nativeTheme.themeSource` ne mijenja `prefers-color-scheme` u rendereru |
| 01 | Sigurnost prozora provjerena Vitest testom nad `secureWebPreferences` | Electron 45 nema API za čitanje webPreferences iz e2e testa; e2e i dalje provjerava da renderer nema `require` ni `process` |
| 05 | Dijalog za uvoz bira samo mape; pojedinačne datoteke idu povlačenjem | Jedan dijalog ne može birati i mape i datoteke na Windowsu/Linuxu; povlačenje pokriva datoteke |
| 06 | Virtualizirana mreža je vlastita komponenta (`VirtualGrid`), bez nove ovisnosti | Kvadratne ćelije su jednostavne; 2000 fotki pomiče se bez dugih zadataka |
| 06 | Oznake boja su četiri (crvena, žuta, zelena, plava, tipke 6–9) kao u Lightroomu; `Photo.color` je taj skup umjesto slobodnog stringa | Task traži tipke 6–9; četiri tipke daju četiri boje |
| 06 | Tipke 0–9 i H su radnje bez stavke u meniju (`menu` je opcionalan); obrađuje ih renderer na odabranim fotkama | Jednoslovni akceleratori u meniju bi gutali tipkanje u poljima |
| 06 | Sortiranje, filteri i veličina sličica nisu spremljeni u projekt | Stanje prikaza, ne podatak albuma |
| 07 | Kriterij "nedostajuća fotka blokira izvoz" pokriven funkcijom `missingExportMessage` i Vitest testom; spajanje s izvozom u tasku 18 | Izvoz još ne postoji |
| 07 | Uređena verzija je datoteka u istoj mapi čije ime počinje imenom originala i nastavlja s `-`, `_`, razmakom, `.` ili `(`; uzima se najnovija | Pokriva `-Edit`, `-Edit-2`, ` copy`, `_edited` bez lažnih pogodaka (`IMG_12` ≠ `IMG_123`) |
| 08 | Fixturei za lica su javno dostupne NASA fotke (Wikimedia Commons, public domain), `tests/fixtures/faces/SOURCES.md` | Detektor se ne može provjeriti na generiranim slikama; nisu fotke klijenata |
| 08 | Uz model ide provjera boje kože u okviru (crno-bijeli okviri prolaze) | Model daje 0,99 Zemlji i gumbima na odijelu; provjera kože ih uklanja bez gubitka lica |
| 08 | `onnxruntime-node` postinstall zabranjen u `allowScripts` | Skida samo CUDA binarije; CPU binarije su u paketu |
| 08 | `onnxruntime-node` 1.31 nema binarije za Intel Mac (samo arm64) | Na Intel Macu lica ostaju prazna uz upozorenje u logu, ostalo radi |
| 08 | Nema novog polja u modelu za "lica obrađena"; pri otvaranju se traže lica za sve fotke, a cache (`faces.json`) odgovara odmah | Jednostavnije od zastavice; ponovno računa samo ako je cache obrisan |
| 08 | Instalacija za Windows narasla na 154 MB (ONNX Runtime ~66 MB, samo win32/x64) | Binarije drugih platformi su isključene u `electron-builder.yml` |
| 09, 10, 15 | Fotke se nikad ne režu automatski: `fitTree` više nema `stretch` ni granicu od 15 %, ocjena nema kazne za obrez, a predložak zadržava raspored (stablo), ali ne i omjere. Režu samo ručni zahvati (razdjelnik, zum, slobodni okvir) | Zahtjev korisnika (2026-12-22): format fotke mora ostati isti; cijena je više praznog prostora |
| 09 | Property test koristi vlastiti generator sa sjemenom, bez `fast-check` | Bez nove ovisnosti |
| 10 | Biblioteka topologija je generirana (sva uređena stabla do 8 fotki, najviše 4 dijela po čvoru), ne ručno složena | Pokriva sve ručne rasporede; ocjena bira dobre, a kronologija je očuvana po konstrukciji |
| 10 | Lice u pregibu ima prednost pred pravilom "istaknuta je najveća" | Kad se pravila sukobe, lice u pregibu je greška u tisku; test provjerava istaknutu kad god je to moguće bez lica u pregibu |
| 10 | Dodana kazna za premale ćelije (ispod 35 % prosjeka) | Bez nje su rasporedi imali jednu ogromnu i sitne fotke; spada pod "ravnotežu" |
| 11 | Spread s istaknutom fotkom ima `mode: 'free'` (bez stabla): istaknuta sama na stranici, ostale na drugoj | Dvije neovisne stranice nisu jedno stablo podjele preko spreada |
| 11 | Ako min…max fotki po spreadu ne može točno stati, min se spušta na 1 | Inače bi album ostao prazan (npr. 30 fotki po točno 4) |
| 11 | Auto-dizajn koristi sve fotke projekta | Opseg ne traži odabir; fotke se biraju pri uvozu |
| 11 | `layoutSpread` ubrzan (afini izračun bez alokacija, jedna brza procjena, 30 koraka bisekcije): 8 fotki ~19 ms umjesto ~58 ms | Kriterij taska 10 (50 ms) nije vrijedio za sve ulaze; test sada mjeri više ulaza |
| 12 | Nova ovisnost `immer` (undo preko patcheva); čisti recepti se `reconcile`aju u draft da patchevi budu sitni | Arhitektura traži undo kroz patcheve, a model se mijenja čistim funkcijama |
| 12 | Uvoz i lica nisu undo koraci (`record: false`) | Undo uvoza bi izbrisao fotke koje su već na disku i u predmemoriji |
| 12 | Edit meni koristi vlastite Undo/Redo akcije; u tekstnim poljima pozivaju `execCommand` | Ugrađene uloge bi zaobišle store |
| 12 | Glatkoća pan/zooma mjeri se u e2e testu (razmaci rAF okvira p95 < 18 ms, bez long taskova) umjesto ručne Performance snimke | Ponovljivo u CI-u; 16,7 ms je jedan okvir na 60 Hz |
| 13 | Povlačenje iz trake uvijek dodaje fotku (ponovni auto-raspored); povlačenje okvira na okvir mijenja mjesta. Ispuštanje iz trake na okvir ne zamjenjuje fotku | Najjednostavnije za kriterije; task ne traži zamjenu iz trake |
| 13 | Obrez: dvoklik ulazi u način obreza (povlačenje pomiče, kotačić zumira); zum i rotacija (±45°) i u panelu svojstava | Task ne propisuje geste |
| 13 | Rotacija pokriva okvir preko omeđujućeg pravokutnika rotiranog okvira (konzervativno, nikad prazan kut) | Jednostavno i točno za kriterij "nikad praznina" |
| 13 | Swap i brisanje u rešetki ponovno uklapaju stablo u zonu (`fitTree`); ručni pomaci razdjelnika se tada gube | Fotke mijenjaju omjer, stablo se mora ponovno uklopiti |
| 13 | Varijante (A4) i dodavanje rade samo za `grid` spreadove; spread s istaknutom fotkom (`free`) čeka task 14 | Slobodni način nije u opsegu |
| 13 | `sortPhotos` računa ključeve jednom po fotki (brže za 2000 fotki) | Usput: traka se pregledava pri svakoj promjeni projekta |
| 13 | Poznat problem: e2e "scrolls 2000 photos without long tasks" je nestabilan i na commitu taska 12 (dugi zadatak 50–78 ms kad uvoz završi brzo; povremeno visi dok prozor nije vidljiv) | Nije uzrokovano taskom 13; treba zaseban popravak |
| 14 | U slobodnom načinu povlačenje okvira ga pomiče (nema zamjene); Alt isključuje poravnanje | Zamjena povlačenjem je ponašanje rešetke; Alt je uobičajen u alatima za dizajn |
| 14 | Ispuštena fotka u slobodnom spreadu postaje novi okvir na vrhu, pola visine sigurne zone, unutar nje | Task 13 je dodavanje u slobodni spread ostavio za ovaj task |
| 14 | Poravnanje: rubovi drugih okvira, sredina spreada (x i y) i rubovi sigurne zone; pri pomicanju lijevo/sredina/desno, pri promjeni veličine samo rub koji se miče | "Sredina" shvaćena kao sredina spreada |
| 14 | Prelazak u `grid` briše slojeve i zaključavanja; spread s više od 8 fotki ne može u `grid` (poruka) | Rešetka nema slojeve; topologije idu do 8 fotki |
| 14 | Prečaci: Ctrl/⌘+Shift+F (grid/free), Ctrl/⌘+] i [ (slojevi), Ctrl/⌘+K (zaključavanje) | Task ne propisuje prečace |
| 14 | Poznat problem: e2e "imports 1000 photos…" i "scrolls 2000 photos…" povremeno vise na `app.close()` dok prepoznavanje lica nakon velikog uvoza još radi (isto i na commitu taska 13) | Nije uzrokovano taskovima 13–14; treba zaseban popravak gašenja workera |
| 15 | Predlošci se imenuju automatski ("3 photos · Layout 1"), bez dijaloga za ime | Task ne traži imenovanje |
| 15 | Novi spread se dodaje iza otvorenog kao prazan `grid`; brisanje bez potvrde (undo postoji) | Najjednostavnije |
| 16 | Main sada odbija sve dozvole renderera osim `local-fonts` (`restrictPermissions`) | Electron bez rukovatelja dopušta sve; `queryLocalFonts` traži `local-fonts` |
| 16 | Pipeta ne koristi `EyeDropper` API ni canvas: main čita piksel spremljenog pregleda (`sharp`), a renderer preračuna točku kroz obrez, zum i rotaciju okvira | Kriterij traži piksel pregleda; `sdimg://` slike bi zagadile canvas |
| 16 | Tekst se upisuje dvoklikom (`contenteditable="plaintext-only"`), a sprema kad okvir izgubi fokus (jedan undo korak); novi tekst dobiva Georgiju ako je instalirana, inače prvi instalirani font | Jednostavno i bez sukoba s Reactom pri tipkanju |
| 16 | Upozorenje za font koji nije instaliran prikazuje se u panelu svojstava teksta | Task ne kaže gdje |
| 17 | Pri promjeni formata slobodni okviri i tekstovi zadržavaju omjer stranica (skala = min(sx, sy)), središte se skalira po osima, pa se okvir stisne u sigurnu zonu | Najjednostavnije bez izobličenja fotke |
| 17 | Vlastiti profil se uređuje kao kopija (ugrađenog ili postojećeg vlastitog); id mu dobiva prefiks `user-` da ne pregazi ugrađeni; brisanje profila nije u sučelju | Task traži samo stvaranje i validaciju |
| 18 | Tekst se rasterizira kao SVG `foreignObject` (isti `textBoxStyle`, mm skalirani `viewBox`-om) u `OffscreenCanvas`; e2e mjeri otisak teksta u izvozu prema snimci editora (±0,5 mm) | Isti preglednik i iste stilove kao editor, bez vlastitog prijeloma redaka |
| 18 | Izvoz po stranici reže spread na pola (`round(širina/2)`); datoteke se broje po stranicama: spread 1 → `_01`, `_02` | Task ne kaže kako se broje stranice |
| 18 | Mapu izvoza bira main (dijalog), renderer ne može zadati putanju; `missingExportMessage` se ne koristi jer kriterij traži da nedostajuća fotka zaustavi samo svoj spread | Sigurnost renderera; kriterij taska |
| 18 | Okvir bez fotke (prazan) se ne izvozi, ostaje pozadina; filtri okvira (`bw`/`sepia`) se ne primjenjuju jer ih ni editor ne prikazuje | WYSIWYG |
| 18 | e2e „pan and zoom … stay smooth” pada otprilike 1 od 10 puta i bez promjena ovog taska (dugi zadatak > 50 ms ili spor „Create…”); u istu skupinu s ranije zapisanim nestabilnim testovima | Provjereno s 10 ponavljanja prije i poslije |
| 19 | PDF klijenta ima proračun od 45 MB: spread koji prijeđe svoj udio (45 MB / broj spreadova) ponovno se kodira s kvalitetom nižom za 5, najniže 50; uobičajeno ostaje 80. JPG za klijenta je 4:2:0, mozjpeg, progresivni | Kriterij < 50 MB mora vrijediti i za vrlo detaljne fotke; testne fotke s teksturom daju ~1,2 MB po spreadu na q80 |
| 19 | Ako ijedan spread ne uspije, PDF se ne zapisuje (poruka u ploči izvoza), a privremeni JPG-ovi se brišu | PDF s rupama ne bi smio otići u lab |
| 19 | PDF se uvijek izvozi po spreadu (izbor „Files” je onemogućen); imena `{projekt}.pdf` i `{projekt}_preview.pdf` | Jedan spread po stranici prema arhitekturi |
| 20 | Nove ovisnosti `yazl` i `yauzl` (+ tipovi) | Arhitektura §2 ne navodi ZIP; paketi vjenčanja imaju više GB pa treba ZIP64 i strujanje, što ove male biblioteke bez ovisnosti rade pouzdano |
| 20 | Fotke s istim imenom iz različitih mapa dobivaju ` (2)`, ` (3)`… (usporedba bez obzira na velika i mala slova); paket se ne piše ako neka fotka nedostaje | Mac i Windows obično ne razlikuju velika i mala slova; paket bez originala nema smisla |
| 20 | Otvoreni paket se raspakira u `<odabrana mapa>/<ime ZIP-a>` (ili ` (2)` ako postoji); unosi izvan `project.sdalbum` i `photos/<datoteka>` se preskaču | Zaštita od putanja koje izlaze iz mape |
| 20 | Jednom je e2e dobio „Griddan” umjesto „Grid”: tipkanje korisnika ušlo je u testni prozor (WSLg prozor se otvara na ekranu). Ponovljeno čisto | Nije greška aplikacije |
| 21 | Kod taska 21 je commitan prije redizajna kao „Task 21 (dio 1)”; task ostaje `in-progress` do buildova na Windowsu i Macu | Da redizajn (task 22) ima vlastiti, čisti commit |
| 22 | Novi task izvan prvotnog plana: redizajn sučelja prema odobrenom interaktivnom prototipu (Library / Design / Review, traka fotki ispod spreadova) | Zahtjev korisnika |
| 22 | Zadana tema je tamna (`settings.theme = 'dark'`) umjesto „system”; izbornik View › Theme i dalje nudi sve tri | Darkroom tema kao u Lightroomu; neutralna tamna pozadina ne utječe na doživljaj boja fotki |
| 22 | Filtar „Unused only” zamijenjen s All / Unused / Used (`PhotoFilter.usage`) | Prototip; „Used” pomaže pri provjeri albuma |
| 22 | Font sučelja ostaje sistemski (nije dodan Inter iz prototipa) | Bez novih datoteka i ovisnosti |
| 22 | e2e „2000 photos” mjeri pomicanje u Library mreži nakon 1 s mirovanja; prvi prikaz mreže od ~90 sličica zna dati jedan zadatak > 50 ms. Test ostaje u skupini nestabilnih (5/6 prolaza, kao i prije) | Mjeri se pomicanje, ne otvaranje modula |
| 10, 11, 13, 14, 15, 17 | Prvi spread koristi samo desnu, a zadnji samo lijevu stranicu, za sve uveze. Auto-dizajn, varijante, predlošci, vodilice i promjena formata poštuju to; kad se promijeni koji je spread prvi ili zadnji, `settleEnds` ga ponovno složi (isti undo korak). Izvoz i dalje daje cijelo platno s praznom polovicom | Zahtjev korisnika (2026-12-22). Brošura i web laba to ne navode; za lay flat potvrditi s labom |
| 23 | Novi task izvan prvotnog plana: raspored Design modula po uzoru na Smart Albums, uz premještanje fotke povlačenjem na drugi spread | Zahtjev korisnika (2026-12-23) |
| 23 | Fotka povučena iz mreže se dodaje (i ako je već u albumu), a povučena iz trake ili s platna se premješta | Zadržava ponašanje iz taska 13; premještanje je uvijek s poznatog spreada |
| 23 | Brojevi stranica u traci broje tiskane stranice (spread 1 = stranica 1), a izvoz po stranici i dalje broji i praznu polovicu (spread 1 → `_01`, `_02`) | Kao u Smart Albumsu; imena datoteka za lab nisu mijenjana |
| 23 | Popravak: na Macu Cmd+Q je zatvarao prozor, ali aplikacija je ostajala pokrenuta (spremanje prije zatvaranja poništilo je gašenje) | Zbog toga je i e2e visio na `app.close()`; vjerojatno i dio ranije zapisanih nestabilnih testova na Macu |
| 23 | Tri e2e testa (vodilice, snap, tekst u izvozu) prilagođena praznoj polovici prvog spreada | Bili su zastarjeli od commita 833ab87 |
| 23 | Na hostu s Nodeom 26 `npm test` pada u EXIF testu, a `performance.spec` u pripremi fotki (`exifr` ne zatvara `FileHandle`). S Nodeom 24 iz Electrona (`ELECTRON_RUN_AS_NODE=1`) sve prolazi | Aplikacija koristi Electronov Node 24, pa nije pogođena; za testove koristiti Node 24 |
| 24 | Novi task izvan prvotnog plana: E12 i T5 su bili „Kasnije”; bez sepije i sjene | Zahtjev korisnika (2026-12-23) |
| 24 | Obrub se crta unutar ruba okvira (0–10 mm), pa prekriva rub fotke; zadana boja je crna | Okvir i razmaci ostaju isti; bijeli obrub se na bijeloj pozadini ne bi vidio |
| 24 | Gumb za temu bira samo svijetlu ili tamnu; „System” ostaje u View › Theme | Jedan klik, bez trećeg stanja |
| 24 | Popravak: Undo nije radio dok je fokus na klizaču, kvačici ili izboru boje (`isEditingText`); okvir odabira na platnu crta se iznad fotke | Nađeno e2e testom i na screenshotovima |
| 24 | e2e „pan and zoom … stay smooth” na ovom Macu prelazi granicu od 18 ms u 2 od 5 pokretanja, jednako prije i poslije taska (16,8–18,2 prema 17,2–18,3 ms) | Izmjereno naizmjence; granica nije mijenjana |
| 25 | Novi task izvan prvotnog plana | Zahtjev korisnika (2026-12-23) |
| 25 | S odabranom fotkom pinch zumira fotku gdje god je pokazivač na platnu; spread se tada zumira gumbima +/− ili nakon klika na prazno | Doslovno kako je korisnik tražio |
| 25 | Visina mreže fotki se sprema u `localStorage` renderera, ne u projekt | Postavka prikaza na tom računalu |
| 26 | Novi task izvan prvotnog plana | Zahtjev korisnika (2026-12-23) |
| 26 | Vlastita veličina odstupa od pravila „dimenzije samo iz lab profila”: sprema se u projekt, a DPI, uvez i raspon spreadova i dalje su iz profila | Korisnik želi slobodne dimenzije bez izrade lab profila |
| 26 | Upisuje se veličina cijelog spreada s bleedom, ne stranice | Tako je navode lab i postojeći popis formata |
| 26 | „Fotke se nikad ne režu automatski” ostaje zadano; do ruba se režu samo na spreadu gdje je korisnik to uključio | Bez rezanja fotke ne mogu ispuniti stranicu drugog omjera |
| 26 | Pune krajnje stranice su isključene u novim albumima | Dosadašnje ponašanje; treba potvrditi s labom za svaki proizvod |
| 27 | Novi task izvan prvotnog plana | Zahtjev korisnika (2026-12-23) |
| 27 | Tri zasebna GitHub računala umjesto `build:mac` za obje arhitekture | `sharp` instalira biblioteke samo za računalo na kojem se instalira |
| 27 | Na GitHubu (`CI`) test brzine rasporeda ima 5× veću granicu, a unit testovi timeout od 60 s | Dijeljena računala su sporija; lokalne granice su iste |
| 27 | Intel Mac verzija nema prepoznavanje lica | `onnxruntime-node` 1.31 nema binarnu datoteku za `darwin/x64`; aplikacija radi bez lica |
| 28 | Novi task izvan prvotnog plana | Zahtjev korisnika (2026-12-24) |
| 28 | Vlastita veličina i dalje u projektu pamti profil i proizvod: novi album uzima prvi profil i njegov prvi proizvod, a Change Format zadržava postojeće. Iz njih dolaze DPI i zone, ali se proizvod ne prikazuje | Bez promjene modela i migracije |
| 28 | Raspon broja spreadova se ne provjerava za vlastitu veličinu; Auto Design koristi 1–100 | Bez proizvoda nema ni raspona laba |
| 29 | Novi task izvan prvotnog plana; nova ovisnost `electron-updater`. Kreće prije nego što je task 27 `done` | Zahtjev korisnika (2026-12-24) |
| 29 | Projekt se sprema prije pokretanja instalacije, a ne pri gašenju | NSIS instalacija u načinu ažuriranja nakon ~1,3 s nasilno zatvori aplikaciju |
| 29 | Obje Mac verzije daju `latest-mac.yml`, a u izdanje ide samo onaj s arm64 | Aplikacija iz njega čita samo verziju; za automatski Mac treba spojiti obje datoteke i dodati `zip` |
