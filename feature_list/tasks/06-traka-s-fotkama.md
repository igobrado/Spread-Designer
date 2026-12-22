# Task 06: Traka s fotkama, sortiranje i filteri

- **Faza:** 2. Projekt i fotke
- **Ovisi o:** [05](05-uvoz-i-cache.md)
- **Funkcionalnosti:** P4, P5, P6
- **Arhitektura:** §7

## Opseg

- Virtualizirana mreža sličica u lijevoj ploči; veličina sličica se mijenja.
- Oznaka korištenih fotki i broj korištenja u albumu.
- Sortiranje po vremenu snimanja ili nazivu; pomak sata po fotoaparatu (P5).
- Zvjezdice i boje (tipke 0–5, 6–9) i filteri: ocjena, boja, nekorištene, okomite, vodoravne.
- Oznaka istaknute fotke (A3) kao zastavica na fotki.

## Nije u opsegu

- Povlačenje na spread (task 13).

## Kriteriji prihvaćanja

- [x] 2000 fotki se pomiče glatko (provjera: nema dugih zadataka iznad 50 ms u Performance snimci).
- [x] Pomak sata za jedan fotoaparat promijeni redoslijed samo njegovih fotki.
- [x] Filteri se kombiniraju (npr. 4+ zvjezdice i nekorištene).

## Verifikacija

- `npm test`
- `npm run e2e`
