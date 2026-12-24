# Spread Designer: upute za implementaciju

Desktop aplikacija za dizajn albuma vjenčanja (Electron + TypeScript + React), za macOS i Windows, za vlastiti studio. Radi se po korisnikovim zahtjevima; zasebnog popisa taskova nema.

## Gdje je što

| Mjesto | Sadržaj |
| --- | --- |
| `README.md` | Na engleskom: upute za korisnike, instalacija, izdavanje na GitHubu |
| `code/src/main`, `preload`, `renderer`, `workers` | Procesi aplikacije |
| `code/src/shared/` | Model, layout engine, lab profili, IPC tipovi, tekstovi sučelja (`strings.ts`) |
| `code/resources/presets/` | Ugrađeni lab profili: formati, dimenzije, margina, sigurna zona, pregib |

## Kako raditi

1. Prije izmjene pročitaj postojeći kod i testove za taj dio.
2. Implementiraj **samo ono što je zatraženo**.
3. Novo ponašanje pokrij testom i pokreni provjere. Ako nešto ne prolazi, popravi; ne označavaj kao gotovo.
4. Ako se mijenja nešto što korisnik vidi, uskladi `README.md`.
5. Jedan commit po zahtjevu, s kratkim opisom na hrvatskom.

## Pravila

- Kod aplikacije je u `code/`. Sve naredbe se pokreću iz te mape preko `npm run …` (popis dolje). Node je na hostu, verzija 24; Docker se ne koristi. Na Nodeu 26 padaju testovi uvoza i EXIF-a te `performance.spec` (greška u `exifr`), iako je kod ispravan.
- Ne uvodi nove ovisnosti bez razloga; ako moraš, obrazloži ih u poruci commita.
- Electron, `sharp`, `onnxruntime-node` i `electron-vite` se brzo mijenjaju. Za API koji nije trivijalan (utilityProcess, protokoli, `contextBridge`, sandbox, nativni moduli) provjeri dokumentaciju **instalirane** verzije (`node_modules/…`, electronjs.org/docs) prije pisanja.
- **Sigurnost renderera:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. Renderer ne čita disk; sve ide kroz tipizirani API u `preload` i protokol `sdimg://`.
- **Model je u milimetrima.** Pikseli samo pri prikazu i izvozu (`px = mm / 25,4 × dpi`). Dimenzije formata samo iz lab profila, nikad hardkodirane.
- **Originalne fotke se nikad ne mijenjaju.** Samo čitanje.
- Teški posao (EXIF, sličice, lica, izvoz) ide u `utilityProcess` workere, raspored albuma u Web Worker. Main i renderer ne blokiraju.
- Sučelje je **samo na engleskom**. Tekstovi su u jednoj datoteci s ključevima, ne razbacani po komponentama.
- Boje, razmaci i veličine fonta samo iz tokena teme (CSS varijable); tamna i svijetla tema moraju raditi.
- Ako je nešto u zahtjevu nejasno, odaberi najjednostavnije rješenje koje ga zadovoljava i reci korisniku što si odabrao. Ne izmišljaj nove funkcionalnosti.
- Prije commita: `npm run lint && npm run typecheck && npm test`.

## Testovi

- **Vitest** (`code/tests/`) za čistu logiku: layout engine, model, migracije, lab profili. Bug u logici dokazuj testom koji prvo pada.
- **Playwright za Electron** (`code/e2e/`) za tokove kroz sučelje: novi projekt, uvoz, auto-dizajn, izvoz.
- Testne fotke su male generirane slike u `code/tests/fixtures/`, ne prave fotke klijenata.

## Izdavanje

- Windows: `npm run build:win:wsl` iz WSL-a. Skripta `scripts/build-win.sh` kopira `code/` u `%TEMP%\sd-build` na Windowsu, tamo pokrene `npm ci` i `npm run build:win` s Windows Nodeom (NSIS ne radi u WSL-u bez `wine`) i vrati instalaciju u `code/dist/`. Zatim jedno pokretanje na pravom Windowsu.
- macOS: `npm run build:mac` na korisnikovom Macu.
- Build za izdanje i brisanje korisničkih podataka uvijek traže izričitu potvrdu korisnika.

## Agent harness

U `tools/agent-harness/` (lokalno, nije u gitu) su kopije skillova [agent-skills](https://github.com/addyosmani/agent-skills) i [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill). Služe kao referenca. **Ovaj CLAUDE.md ima prednost pred skillovima:** ne stvaraj `SPEC.md` ni `tasks/plan.md`, a palete i fontovi iz skillova ne zamjenjuju tokene teme. Pip/npx instalacije iz skillova ne pokreći.

## Naredbe (iz `code/`)

`npm run dev` · `npm test` · `npm run e2e` · `npm run lint` · `npm run typecheck` · `npm run build:win:wsl` · `npm run build:mac` (na Macu)
