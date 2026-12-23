# Task 27: Izdanje na GitHubu i README s GIF-ovima

- **Faza:** 5. Izvoz i izdanje
- **Ovisi o:** 26
- **Funkcionalnosti:** G1
- **Arhitektura:** §14

## Opseg

- GitHub Actions `release.yml`: tag `vX.Y.Z` pokrene testove, složi Windows x64, macOS arm64 i macOS x64 instalaciju, provjeri zapakiranu aplikaciju e2e testom i priloži instalacije uz izdanje u skici. Ručno pokretanje samo gradi.
- README: upute za korištenje s GIF-ovima, instalacija s GitHuba, postupak izdanja.
- `npm run docs:gifs`: GIF-ovi se snimaju iz aplikacije, s nacrtanim fotkama.

## Nije u opsegu

- Potpisivanje certifikatom, automatska ažuriranja (G7), ikona aplikacije.

## Kriteriji prihvaćanja

- [x] Zapakirana aplikacija (macOS arm64) prolazi `autoDesign.spec` i `faces.spec`.
- [x] Svaki GIF prikazuje radnju koju README opisuje.
- [ ] Prvo pokretanje na GitHubu složi sve tri instalacije (nakon pusha, uz potvrdu korisnika).

## Verifikacija

- `npm run lint && npm run typecheck && npm test && npm run e2e`, `npm run docs:gifs`
- GitHub: **Actions → Release → Run workflow**
