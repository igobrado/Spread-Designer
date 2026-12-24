# Spread Designer: arhitektura v1

Datum: 2026-12-22 · Status: **odobreno 2026-12-22**

Desktop aplikacija u Electronu, lokalna i bez servera: projekt je jedna datoteka na disku, originalne fotke se nikad ne mijenjaju, a sve teško (sličice, lica, izvoz) radi u pozadinskim procesima. Dokument pokriva MVP stavke iz [00-feature-list.md](../00-feature-list.md); ID-evi u zagradama (npr. A1) upućuju na njih.

## 1. Načela

1. **Lokalno i offline.** Nema servera ni računa; mreža služi samo za provjeru nove verzije i sve radi i bez nje (G5, G7). Jedan korisnik.
2. **Nedestruktivno.** Originali se samo čitaju; projekt pamti putanje, obreze i raspored.
3. **Model u milimetrima.** Sve dimenzije u projektu su mm; pikseli nastaju tek pri prikazu i izvozu (`px = mm / 25,4 × 300`).
4. **Sučelje nikad ne čeka.** Uvoz, prepoznavanje lica i izvoz rade izvan glavnog i UI procesa (G4, X4).
5. **Ispis ne ovisi o pregledniku.** Fotke za tisak slaže `sharp` iz originala, a ne snimka zaslona.
6. **Otvoreno za kasnije.** Licenca (G6), ažuriranja (G7) i drugi labovi (L6) nisu u MVP-u, ali ništa u modelu ih ne sprječava: lab je podatak (JSON), a ne kod.

## 2. Tehnologije

| Sloj | Izbor | Zašto |
| --- | --- | --- |
| Ljuska | Electron (aktualna stabilna verzija, zaključana u `package.json`) | Isti Chromium na macOS-u i Windowsu |
| Jezik | TypeScript (strict) u svim procesima | Zajednički tipovi modela za main, workere i UI |
| Build | `electron-vite` + `electron-builder` | Brz razvoj s HMR-om; instalacije za Windows (NSIS x64) i macOS (DMG, arm64 + x64) |
| UI | React + CSS varijable za tamnu i svijetlu temu | Bez UI frameworka; tema iz jednog skupa tokena |
| Stanje i undo | Zustand + Immer (patches) | Undo/redo kao niz zakrpa (E9), bez kopiranja cijelog projekta |
| Slike | `sharp` (libvips) | Sličice, pregledi i izvoz u JPG/TIFF s ICC profilima; brz i štedljiv s memorijom |
| EXIF | `exifr` | Vrijeme snimanja, fotoaparat, orijentacija (P5) |
| Lica | `onnxruntime-node` + mali model za detekciju lica (npr. YuNet ili UltraFace) | Pametni obrez (A5), radi lokalno na CPU-u |
| PDF | `pdf-lib` | Slaže izvezene JPG spreadove u PDF (X2, X8) |
| Fontovi | Local Font Access API (`queryLocalFonts`) | Popis sistemskih fontova bez dodatne biblioteke (T1) |
| Ažuriranja | `electron-updater` | Isti autori i format kao `electron-builder`; izdanja na GitHubu bez vlastitog servera (G7) |
| Log | `electron-log` + `crashReporter` bez slanja | Lokalni log i izvještaj o rušenju u datoteci (G8) |
| Testovi | Vitest za čistu logiku, Playwright za Electron e2e | Raspored se testira brojevima, sučelje klikovima |

Licencu modela za lica treba provjeriti prije ugradnje (mora dopuštati upotrebu u zatvorenom alatu).

## 3. Procesi

```
┌──────────────────────── Renderer (React UI) ────────────────────────┐
│ Editor spreada · Traka s fotkama · Pregled albuma · Postavke         │
│ Zustand store (projekt) + undo · Web Worker: layout engine (A1, A4)  │
└───────────────▲──────────────────────────────┬──────────────────────┘
                │ sdimg:// (sličice, pregledi)  │ IPC preko preload API-ja
┌───────────────┴──────────────────────────────▼──────────────────────┐
│ Main proces: prozori, izbornici, dijalozi, spremanje projekta,       │
│ cache, red poslova, lab profili                                      │
└──────────┬─────────────────────────────────────────┬────────────────┘
           │ utilityProcess                          │ utilityProcess
┌──────────▼──────────┐                   ┌──────────▼──────────────────┐
│ Import worker       │                   │ Export worker               │
│ EXIF, sličice,      │                   │ sharp: fotke + tekst →      │
│ pregledi, lica      │                   │ JPG/TIFF; pdf-lib → PDF     │
└─────────────────────┘                   └─────────────────────────────┘
```

- **Renderer** nema pristup Node-u (`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`). Sve ide kroz tipizirani API u `preload` skripti.
- **Main** drži jedinu kopiju projekta na disku, ali ne radi teški posao; samo raspoređuje poslove workerima i javlja napredak UI-ju.
- **Workeri** su `utilityProcess`: ako se jedan sruši na pokvarenoj datoteci, aplikacija radi dalje i posao se ponovi ili preskoči.
- **`sdimg://` protokol** poslužuje sličice i preglede iz cachea, pa renderer nikad ne čita `file://` putanje.

## 4. Model podataka

Sve u `src/shared/model.ts`, isti tipovi u svim procesima. Skraćeno:

```ts
type Mm = number;

interface Project {
  schemaVersion: 1;
  id: string;
  name: string; client?: string; weddingDate?: string;          // P1
  lab: { profileId: string; productId: string; formatId: string; paper?: string }; // L1–L4
  settings: {
    marginMm: Mm; gapMm: Mm; safeZoneMm: Mm; gutterZoneMm: Mm;  // A2, E6
    background: string;                                          // T2
    photosPerSpread: { min: number; max: number };               // A2
  };
  photos: Photo[];
  spreads: Spread[];                                             // redoslijed = redoslijed u albumu (E8)
  savedLayouts: LayoutTemplate[];                                // E10
}

interface Photo {
  id: string;
  path: string; size: number; mtime: number; quickHash: string;  // P7 ponovno povezivanje
  widthPx: number; heightPx: number;                             // nakon EXIF orijentacije
  takenAt?: string; camera?: string;                             // P5
  rating?: 0|1|2|3|4|5; color?: string;                          // P6
  hero?: boolean;                                                // A3
  faces: { x: number; y: number; w: number; h: number }[];       // A5, normalizirano 0–1
}

interface Spread {
  id: string;
  background?: string;                                           // T2, nadjačava projekt
  mode: 'grid' | 'free';                                         // E1 / E5
  tree?: LayoutNode;                                             // samo u 'grid'
  toEdge?: boolean;                                              // grid ispunjava stranicu do ruba, fotke se režu
  frames: Frame[];
  texts: TextBox[];                                              // T1
}

type LayoutNode =
  | { kind: 'split'; dir: 'row' | 'column'; ratios: number[]; children: LayoutNode[] } // E3
  | { kind: 'cell'; frameId: string };

interface Frame {
  id: string; photoId?: string;
  rect: { x: Mm; y: Mm; w: Mm; h: Mm };                          // izračunato iz stabla ili slobodno
  crop: { zoom: number; cx: number; cy: number; rotation: number }; // E4, centar u 0–1
  filter?: 'bw' | 'sepia';                                       // E12 (sepija kasnije)
  border?: { widthMm: Mm; color: string }; radiusMm?: Mm;        // T5, obrub unutar ruba okvira
  z?: number; locked?: boolean;                                  // E5
}
```

Pravila:

- U načinu `grid` stablo je izvor istine, a `rect` se računa iz njega. Prelazak u `free` samo zadrži izračunate `rect` i odbaci stablo; povratak u `grid` pokrene auto-raspored tog spreada.
- `schemaVersion` + migracije pri otvaranju starijeg projekta.

## 5. Lab profili

- Profili su JSON datoteke u `resources/presets/` (prvi: `fravero-prophoto.json`, prema [lab-fravero-prophoto.md](lab-fravero-prophoto.md)) i, za vlastite profile (L3), u mapi korisničkih podataka.
- Profil daje: proizvode, uvez (`magazine` ili `layflat`), formate s točnom veličinom spreada u px i mm, raspon spreadova, papire i zadane vrijednosti margine, sigurne zone i pregiba.
- Promjena formata (L4): stara i nova veličina spreada daju faktor skaliranja; stablo ostaje, a `rect` se računa iznova. U načinu `free` okviri se skaliraju proporcionalno i ograniče na sigurnu zonu.
- Album može imati vlastitu veličinu spreada (`lab.formatId = '$custom'`, `lab.customMm`); px se računa iz DPI-ja profila, a uvez, papiri i raspon spreadova ostaju od odabranog proizvoda. Format se uvijek čita preko `chosenFormat`.
- Prvi spread ima samo desnu, a zadnji samo lijevu stranicu, osim uz `settings.firstSpreadFull` / `lastSpreadFull`.
- Broj spreadova izvan raspona proizvoda daje upozorenje, ne blokadu.

## 6. Layout engine

Čista TypeScript biblioteka u `src/shared/layout/`, bez ovisnosti o Electronu ili DOM-u, pa se testira Vitestom i izvršava u Web Workeru.

1. **Stablo podjele (slicing tree).** Svaki podraspored opisan je kao `širina = α·visina + β`, što ostaje točno i s razmacima:
   - list: `α = omjer fotke`, `β = 0`
   - red (jedno pored drugog): `α = Σαᵢ`, `β = Σβᵢ + (n−1)·gap`
   - stupac (jedno ispod drugog): `α = 1 / Σ(1/αᵢ)`, `β = α·(Σ(βᵢ/αᵢ) − (n−1)·gap)`
2. **Uklapanje.** Zona je platno minus margina. Stablo se uklopi po visini ili širini i centrira. Ćelija uvijek ima točan omjer svoje fotke: fotke se nikad ne režu automatski, pa uz rubove smije ostati prazan prostor.
3. **Kandidati.** Biblioteka ručno složenih topologija za 1–8 fotki, svaka s rasporedima koji čuvaju kronologiju.
4. **Ocjena.** Zbroj kazni: prazan prostor, lice ili rez fotke u zoni pregiba kod magazine uveza, istaknuta fotka koja nije najveća (A3), redoslijed, ravnoteža lijeve i desne strane. Najbolji kandidat je raspored, a sljedeći su varijante (A4).
5. **Cijeli album (A1).** Fotke se, po vremenu snimanja, podijele u spreadove prema `photosPerSpread` i ciljnom broju spreadova; istaknute fotke dobiju vlastitu stranicu ili spread. Zatim se svaki spread složi gornjim koracima. Prvi spread ima samo desnu, a zadnji samo lijevu stranicu; druga polovica je uz korice i ostaje prazna (`layout/pages.ts`).
6. **Obrez unutar ćelije.** `scale = max(ćelija_w / slika_w, ćelija_h / slika_h) × zoom`; centar je središte lica ako ih ima, inače sredina fotke.
7. **Efektivni DPI (E7).** `slika_px / (ćelija_mm / 25,4 × zoom)`; ispod 200 DPI upozorenje.

Cilj: cijeli album od 40 spreadova ispod 5 s, jedan spread ispod 50 ms.

## 7. Fotke: uvoz i cache

| Korak | Gdje | Rezultat |
| --- | --- | --- |
| Čitanje datoteke i EXIF-a | Import worker | Dimenzije, orijentacija, vrijeme, fotoaparat |
| Sličica | Import worker, `sharp` | 320 px po duljoj strani, JPG, za traku i pregled albuma |
| Pregled | Import worker, `sharp` | 2560 px po duljoj strani, JPG, za editor |
| Lica | Import worker, ONNX | Pravokutnici lica, spremljeni u `Photo.faces` |

- Cache je u mapi korisničkih podataka, ključ je `quickHash` (veličina + mtime + hash prvih i zadnjih 64 KB), pa premještena datoteka ne gubi cache.
- Uvoz 1000 fotki ide paralelno (broj workera = broj jezgri − 1); fotke se pojavljuju u traci čim im je sličica gotova.
- Traka s fotkama je virtualizirana: crta se samo ono što je vidljivo, pa 2000 fotki ne usporava sučelje.
- Ponovno povezivanje (P7): traži se po imenu datoteke i veličini u mapi koju korisnik odabere. Zamjena uređenom verzijom traži datoteku istog imena bez nastavka (npr. `IMG_1234-Edit.jpg`).

## 8. Editor

- Spread se crta kao DOM: okviri su `div` elementi s pregledom kao pozadinom, pozicionirani u mm preko CSS `transform`. Pan i zoom mijenjaju jednu transformaciju roditelja, pa ih GPU crta glatko (G4).
- Vodilice (E6): rub reza, sigurna zona (8 mm), zona pregiba (10 mm sa svake strane sredine, samo magazine) i poravnanja s drugim okvirima.
- Pametna rešetka (E1–E3): povlačenje fotke na spread dodaje list u stablo i ponovno računa raspored; povlačenje razdjelnika mijenja `ratios` jednog čvora.
- Tekst (T1): `contenteditable` u editoru, isti font i veličina u mm kao pri izvozu.
- Pregled albuma (E8): mreža svih spreadova iz sličica; povlačenjem se mijenja redoslijed.
- Prečaci (E11): jedna tablica radnji i tipki, iz koje se generira i popis u aplikaciji.

## 9. Spremanje projekta

- Projekt je **jedna JSON datoteka** (`.sdalbum`), mala (oko 1 MB za 2000 fotki) i čitljiva. Sličice i pregledi su u cacheu, ne u projektu.
- Automatsko spremanje (P8): 2 s nakon zadnje promjene, atomski (zapis u privremenu datoteku pa preimenovanje). Svakih 10 minuta snimka u `.sdalbum-history/`, čuva se zadnjih 20.
- Paket projekta (P9): ZIP s projektom i svim originalnim fotkama; putanje u projektu postaju relativne.

## 10. Izvoz

| Izvoz | Kako |
| --- | --- |
| JPG za lab (X1, X3) | Export worker za svaki spread: platno točne veličine iz profila (npr. 6780 × 2551 px), pozadina, fotke iz originala (izrez, skaliranje, rotacija, sRGB), tekst; JPG kvalitete 95 na 300 DPI |
| TIFF (X2) | Isti postupak, izlaz TIFF |
| PDF za lab (X2) | Gotovi JPG spreadovi složeni u PDF (`pdf-lib`), jedan spread po stranici, stvarna veličina u mm |
| PDF za klijenta (X8) | Isti spreadovi na 150 DPI i JPG kvalitete 80, jedan PDF za slanje mailom |

- **Tekst** se crta u rendereru na transparentni PNG u punoj rezoluciji izvoza (isti fontovi kao u editoru, dakle WYSIWYG), a worker ga stavlja preko fotki. Ostatak spreada slaže `sharp` iz originala.
- Spreadovi se izvoze paralelno; napredak i greške po spreadu vide se u UI-ju dok korisnik radi dalje (X4).
- Imena datoteka: `{projekt}_{broj spreada, 2 znamenke}.jpg`, dok lab ne traži drukčije.
- Prostor boja: sRGB s ugrađenim profilom. Adobe RGB i soft-proof (X6) su kasnije.

## 11. Struktura repozitorija

```
spread_designer/
  CLAUDE.md
  feature_list/    popis funkcionalnosti, arhitektura, taskovi
  Fravero_Presets/ izvorni dokumenti laba
  scripts/         pomoćne skripte
  code/            aplikacija
    package.json, electron.vite.config.ts, electron-builder.yml
    src/
      main/        prozori, IPC, spremanje, cache, red poslova
      preload/     tipizirani API za renderer
      renderer/    React UI, editor, store
      workers/     import (EXIF, sličice, lica), export
      shared/      model, layout engine, lab profili (tipovi + validacija)
    resources/
      presets/     fravero-prophoto.json
      models/      model za detekciju lica
    tests/         Vitest (layout, model, profili)
    e2e/           Playwright za Electron
```

## 12. Razvoj i izdavanje

- **Razvoj u WSL2.** Electron se pokreće kroz WSLg (Windows 11); Node je instaliran u WSL-u. Pravila rada su u `CLAUDE.md` u korijenu projekta.
- **Windows instalacija** se gradi Windows Nodeom: `npm run build:win:wsl` (skripta `scripts/build-win.sh`) kopira kod u `%TEMP%` na Windowsu, tamo pokrene build i vrati instalaciju. NSIS u WSL-u bez `wine` ne radi. Prije svakog izdanja aplikacija se jednom pokrene na pravom Windowsu.
- **macOS instalacija** se gradi i testira na korisnikovom Macu (`electron-builder --mac`, arm64 + x64). Bez Apple potpisa aplikacija se prvi put otvara desnim klikom → Otvori; za vlastitu upotrebu to je dovoljno.
- **Ažuriranja (G7).** `electron-updater` provjerava GitHub Releases (`main/updateService.ts`). Windows preuzme i instalira novu verziju; macOS samo ponudi preuzimanje, jer zamjena aplikacije traži Apple potpis. Repozitorij s izdanjima mora biti javan.

## 13. Odstupanja od popisa funkcionalnosti

| Stavka | Odstupanje | Razlog |
| --- | --- | --- |
| P2 (HEIC, PSD) | MVP čita JPG, PNG i TIFF. HEIC i PSD idu u fazu Kasnije | `sharp` u gotovim binarnim paketima ne čita HEIC ni PSD; za njih treba dodatni dekoder |
| Testovi | Uz Playwright se uvodi i Vitest | Layout engine je matematika koju je brže i preciznije testirati bez sučelja |

## 14. Rizici

| Rizik | Utjecaj | Mjera |
| --- | --- | --- |
| Prepoznavanje lica je sporo na starijem računalu | Uvoz traje dulje | Lica se računaju nakon sličica, u pozadini; obrez radi i bez njih |
| `sharp` i ONNX su nativni moduli | Build za drugu platformu ne radi | `electron-builder` instalira binarije za ciljnu platformu; build za Mac samo na Macu |
| Tekst u izvozu se razlikuje od editora | Pogrešan tekst u tisku | Tekst se crta istim Chromiumom kao u editoru; e2e test usporedi izvoz s referencom |
| Fontovi drugačiji na Macu i Windowsu | Projekt otvoren na drugom računalu izgleda drukčije | Upozorenje kad font iz projekta nije instaliran |

## 15. Odluke

| # | Pitanje | Odluka |
| --- | --- | --- |
| 1 | Mac za macOS verziju | Postoji; macOS build i testiranje rade se na njemu. |
| 2 | HEIC i PSD | Faza Kasnije (§13); MVP čita JPG, PNG i TIFF. |
