# Task 04: Novi projekt, otvaranje i automatsko spremanje

- **Faza:** 2. Projekt i fotke
- **Ovisi o:** [02](02-model-i-lab-profili.md), [03](03-ljuska-i-tema.md)
- **Funkcionalnosti:** P1, P8
- **Arhitektura:** §9

## Opseg

- Dijalog "New project": naziv, klijent, datum, lab, proizvod, format (iz profila), papir.
- Projekt kao `.sdalbum` JSON; Otvori, Spremi, Spremi kao, nedavni projekti.
- Automatsko spremanje 2 s nakon promjene, atomski zapis; snimka u `.sdalbum-history/` svakih 10 min, čuva se zadnjih 20.
- Oporavak: ako je aplikacija pala, pri otvaranju ponudi zadnje automatski spremljeno stanje.

## Nije u opsegu

- Uvoz fotki (task 05).
- Promjena formata postojećeg projekta (task 19).

## Kriteriji prihvaćanja

- [ ] Novi projekt pa zatvori i otvori daje isti sadržaj (usporedba JSON-a).
- [ ] Prekid zapisa (simuliran u testu) ne ošteti postojeću datoteku.
- [ ] Povijest nikad nema više od 20 snimki.
- [ ] Projekt starije `schemaVersion` prođe kroz migraciju.

## Verifikacija

- `npm test`
- `npm run e2e` (novi projekt → spremi → otvori)
