# Task 09: Layout engine: stablo, uklapanje, obrez

- **Faza:** 3. Layout engine
- **Ovisi o:** [02](02-model-i-lab-profili.md)
- **Funkcionalnosti:** E7 (izračun)
- **Arhitektura:** §6 točke 1, 2, 6, 7

## Opseg

- Čista biblioteka u `src/shared/layout/`: afini opis `α·h + β` za list, red i stupac s razmakom.
- Uklapanje stabla u zonu (platno − margina) i širenje dimenzija do listova; rezultat su `rect` u mm.
- Prilagodba omjera ćelija s obrezom do 15 % da zona bude popunjena.
- Obrez fotke u ćeliji (`scale`, centar, lica ako postoje) i efektivni DPI.

## Nije u opsegu

- Odabir kandidata i ocjena (task 10).
- Ikakav UI.

## Kriteriji prihvaćanja

- [ ] Primjer iz arhitekture (3 fotke, red, 580 mm, gap 5) daje h = 201,2 mm ± 0,1.
- [ ] Za nasumična stabla (property test) zbroj širina i razmaka u svakom redu jednak je širini roditelja ± 0,01 mm.
- [ ] Nijedna ćelija nema obrez veći od 15 %.
- [ ] Jedan spread se izračuna ispod 1 ms.

## Verifikacija

- `npm test`
