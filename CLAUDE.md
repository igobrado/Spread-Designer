# Spread Designer: upute za implementaciju

Desktop aplikacija za dizajn albuma vjenčanja (Electron + TypeScript + React), za macOS i Windows, za vlastiti studio. Popis funkcionalnosti i arhitektura su odobreni; tvoj posao je implementirati taskove iz `feature_list/tasks/` jedan po jedan.

## Dokumenti

| Dokument | Sadržaj |
| --- | --- |
| `feature_list/00-feature-list.md` | Odobrene funkcionalnosti s ID-evima (P1, A3, E6…) i fazom (MVP, Kasnije, Izbaci) |
| `feature_list/architecture/00-architecture.md` | Arhitektura: procesi, model, layout engine, izvoz, struktura koda |
| `feature_list/architecture/lab-fravero-prophoto.md` | Lab profil: formati, dimenzije, margina, sigurna zona, pregib |
| `feature_list/architecture/presets/fravero-prophoto.json` | Isti profil kao podatak za aplikaciju |
| `feature_list/tasks/00-INDEX.md` | Popis taskova po fazama, statusi, odstupanja |

## Kako raditi

1. Otvori `feature_list/tasks/00-INDEX.md` i uzmi **prvi task sa statusom** `todo` čije su ovisnosti `done`.
2. Pročitaj cijeli task, zatim sekcije arhitekture na koje se poziva.
3. U indeksu postavi status na `in-progress`.
4. Implementiraj **samo opseg tog taska**. Ono što task navodi pod "Nije u opsegu" ne diraj.
5. Prođi sve "Kriterije prihvaćanja" i pokreni naredbe iz "Verifikacije". Ako nešto ne prolazi, popravi; ne označavaj kao gotovo.
6. Postavi status na `done`, dopiši kratku bilješku (1–3 retka, što je bitno za sljedeće taskove) i napravi **jedan commit**: `Task NN: <kratak opis>`.

## Pravila

- Kod aplikacije je u `code/`. Sve naredbe se pokreću iz te mape preko `npm run …` (popis dolje). Node je na hostu (WSL2, nvm); Docker se ne koristi.
- Ne uvodi nove ovisnosti mimo arhitekture §2 bez razloga; ako moraš, zapiši ih u "Odstupanja" u indeksu taskova.
- Electron, `sharp`, `onnxruntime-node` i `electron-vite` se brzo mijenjaju. Za API koji nije trivijalan (utilityProcess, protokoli, `contextBridge`, sandbox, nativni moduli) provjeri dokumentaciju **instalirane** verzije (`node_modules/…`, electronjs.org/docs) prije pisanja.
- **Sigurnost renderera:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. Renderer ne čita disk; sve ide kroz tipizirani API u `preload` i protokol `sdimg://`.
- **Model je u milimetrima.** Pikseli samo pri prikazu i izvozu (`px = mm / 25,4 × dpi`). Dimenzije formata samo iz lab profila, nikad hardkodirane.
- **Originalne fotke se nikad ne mijenjaju.** Samo čitanje.
- Teški posao (EXIF, sličice, lica, izvoz) ide u `utilityProcess` workere, raspored albuma u Web Worker. Main i renderer ne blokiraju.
- Sučelje je **samo na engleskom**. Tekstovi su u jednoj datoteci s ključevima, ne razbacani po komponentama.
- Boje, razmaci i veličine fonta samo iz tokena teme (CSS varijable); tamna i svijetla tema moraju raditi.
- Ako je nešto u tasku nejasno ili kontradiktorno, odaberi najjednostavnije rješenje koje zadovoljava kriterije prihvaćanja i zapiši ga u "Odstupanja" indeksa. Ne izmišljaj nove funkcionalnosti.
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

U `tools/agent-harness/` (lokalno, nije u gitu) su kopije skillova [agent-skills](https://github.com/addyosmani/agent-skills) i [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill). Služe kao referenca. **Ovaj CLAUDE.md i `feature_list/` imaju prednost pred skillovima:** spec je arhitektura, plan je indeks taskova (ne stvaraj `SPEC.md` ni `tasks/plan.md`), jedan commit po tasku, a palete i fontovi iz skillova ne zamjenjuju tokene teme. Pip/npx instalacije iz skillova ne pokreći.

## Naredbe (iz `code/`)

`npm run dev` · `npm test` · `npm run e2e` · `npm run lint` · `npm run typecheck` · `npm run build:win:wsl` · `npm run build:mac` (na Macu)
