# Task 18: Izvoz za lab: JPG i TIFF

- **Faza:** 5. Izvoz i izdanje
- **Ovisi o:** [13](13-pametna-resetka.md), [16](16-tekst-i-pozadina.md)
- **Funkcionalnosti:** X1, X2, X3, X4
- **Arhitektura:** §10

## Opseg

- Export worker: platno točne veličine iz profila, pozadina, fotke iz originala (izrez, skaliranje, rotacija, sRGB), JPG 95 ili TIFF, 300 DPI u metapodacima.
- Tekst: renderer crta transparentni PNG u punoj rezoluciji, worker ga stavlja preko.
- Izvoz po spreadu ili po stranici; imena `{projekt}_{NN}.jpg`.
- Paralelni izvoz u pozadini, napredak i greške po spreadu; uređivanje radi dalje.

## Nije u opsegu

- PDF (task 19).
- Adobe RGB, soft-proof i narudžba (Kasnije).

## Kriteriji prihvaćanja

- [x] Soft book 30×20 daje JPG od točno 6780 × 2551 px na 300 DPI (usporedba sa SmartAlbums izvozom).
- [x] Izvezeni spread odgovara editoru: razlika položaja okvira najviše 1 px na 300 DPI (test usporedbom).
- [x] Izvoz 40 spreadova ne blokira sučelje.
- [x] Nedostajuća fotka zaustavi samo taj spread s porukom.

## Verifikacija

- `npm test`
- `npm run e2e` (auto-dizajn → izvoz → provjera dimenzija)
