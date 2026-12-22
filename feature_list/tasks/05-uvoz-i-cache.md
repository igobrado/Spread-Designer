# Task 05: Uvoz fotki, sličice, pregledi i cache

- **Faza:** 2. Projekt i fotke
- **Ovisi o:** [04](04-projekt-spremanje.md)
- **Funkcionalnosti:** P2
- **Arhitektura:** §3, §7

## Opseg

- Uvoz povlačenjem mapa ili datoteka i preko dijaloga; JPG, PNG, TIFF.
- Import worker (`utilityProcess`): EXIF (`exifr`), orijentacija, sličica 320 px i pregled 2560 px (`sharp`), `quickHash`.
- Cache u mapi korisničkih podataka po `quickHash`; protokol `sdimg://thumb/<hash>` i `sdimg://preview/<hash>`.
- Paralelni uvoz (jezgre − 1), napredak u UI-ju, pokvarene datoteke se preskoče i prijave.
- Fotke se dodaju u projekt (`Photo`) čim im je sličica gotova.

## Nije u opsegu

- Prepoznavanje lica (task 08).
- Traka s filterima (task 06).
- HEIC i PSD (P11, Kasnije).

## Kriteriji prihvaćanja

- [ ] 1000 generiranih JPG-ova se uveze bez blokiranja sučelja (UI odgovara na klik tijekom uvoza).
- [ ] Ponovni uvoz iste fotke ne pravi novu sličicu.
- [ ] Pokvarena datoteka ne zaustavi uvoz i vidi se u popisu grešaka.
- [ ] Renderer dobiva slike samo preko `sdimg://`.

## Verifikacija

- `npm test`
- `npm run e2e` (uvoz mape s fixtureima)
