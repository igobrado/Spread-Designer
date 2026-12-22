# Task 07: Ponovno povezivanje i zamjena uređenom verzijom

- **Faza:** 2. Projekt i fotke
- **Ovisi o:** [05](05-uvoz-i-cache.md)
- **Funkcionalnosti:** P7
- **Arhitektura:** §7

## Opseg

- Pri otvaranju projekta provjera postoje li datoteke; nedostajuće su označene.
- "Relink": korisnik odabere mapu, traži se po imenu i veličini; jedna pronađena povuče ostale iz iste mape.
- "Replace with edited": za odabrane fotke traži datoteku istog imena s dodatkom (npr. `-Edit`) i zamijeni je, zadržavajući obrez.

## Nije u opsegu

- Automatsko praćenje promjena na disku.

## Kriteriji prihvaćanja

- [x] Premještena mapa s 100 fotki poveže se jednim odabirom.
- [x] Zamjena uređenom verzijom zadrži položaj i obrez u okviru.
- [x] Fotka koja nedostaje ne ruši izvoz, nego ga blokira s jasnom porukom.

## Verifikacija

- `npm test`
- `npm run e2e`
