# Task 08: Prepoznavanje lica

- **Faza:** 2. Projekt i fotke
- **Ovisi o:** [05](05-uvoz-i-cache.md)
- **Funkcionalnosti:** A5 (podaci)
- **Arhitektura:** §2, §7

## Opseg

- Odabir modela za detekciju lica s licencom koja dopušta upotrebu; model u `resources/models/`, licenca zapisana u indeksu.
- Detekcija u import workeru preko `onnxruntime-node` na pregledu (2560 px), nakon sličica, u pozadini.
- Rezultat u `Photo.faces` (normalizirano 0–1); prikaz okvira lica u razvojnom načinu.

## Nije u opsegu

- Upotreba lica u rasporedu (taskovi 09–11).

## Kriteriji prihvaćanja

- [ ] Na fixtureima s licima pronađe barem 90 % lica, bez lažnih pogodaka na fotkama bez ljudi.
- [ ] Uvoz 1000 fotki ne kasni zbog lica: sličice su gotove prije nego lica.
- [ ] Aplikacija radi i ako model nije dostupan (lica prazna, upozorenje u logu).

## Verifikacija

- `npm test`
- `npm run build:win` (provjera da se nativni modul pakira)
