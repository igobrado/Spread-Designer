# Task 11: Auto-dizajn cijelog albuma

- **Faza:** 3. Layout engine
- **Ovisi o:** [06](06-traka-s-fotkama.md), [10](10-layout-kandidati.md)
- **Funkcionalnosti:** A1, A2
- **Arhitektura:** §6 točka 5

## Opseg

- Raspodjela fotki po vremenu u spreadove prema `photosPerSpread` i ciljnom broju spreadova (u rasponu proizvoda).
- Istaknute fotke dobiju vlastitu stranicu ili spread.
- Izvršavanje u Web Workeru; postavke auto-dizajna u dijalogu (min i max fotki po spreadu, margina 10 mm, razmak, broj spreadova).
- Rezultat se upiše u projekt kao jedna radnja (jedan undo).

## Nije u opsegu

- Ručno uređivanje (faza 4).

## Kriteriji prihvaćanja

- [ ] Album od 300 fotki u 40 spreadova složi se ispod 5 s.
- [ ] Redoslijed fotki u albumu prati vrijeme snimanja.
- [ ] Broj spreadova je unutar raspona proizvoda ili korisnik dobije upozorenje.
- [ ] Nijedna fotka nije bliže rubu platna od margine.

## Verifikacija

- `npm test`
- `npm run e2e` (uvoz → auto-dizajn)
