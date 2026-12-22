# Task 10: Layout engine: kandidati, ocjena i varijante

- **Faza:** 3. Layout engine
- **Ovisi o:** [09](09-layout-jezgra.md)
- **Funkcionalnosti:** A3, A4, A5
- **Arhitektura:** §6 točke 3, 4

## Opseg

- Biblioteka topologija za 1–8 fotki.
- Generiranje kandidata koji čuvaju kronologiju.
- Ocjena: obrez (lice skuplje), prazan prostor, zona pregiba (magazine), istaknuta fotka najveća, redoslijed, ravnoteža.
- API `layoutSpread(photos, zone, options) → kandidati sortirani po ocjeni` (prvi je raspored, ostali su varijante).

## Nije u opsegu

- Raspodjela fotki po spreadovima (task 11).

## Kriteriji prihvaćanja

- [x] Kod magazine uveza nijedno lice nije u zoni pregiba ako postoji kandidat bez toga (test).
- [x] Istaknuta fotka je najveća ćelija u najboljem kandidatu.
- [x] Isti ulaz uvijek daje isti rezultat.
- [x] Spread od 8 fotki ispod 50 ms.

## Verifikacija

- `npm test`
