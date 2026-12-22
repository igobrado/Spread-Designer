# Task 20: Paket projekta

- **Faza:** 5. Izvoz i izdanje
- **Ovisi o:** [07](07-ponovno-povezivanje.md)
- **Funkcionalnosti:** P9
- **Arhitektura:** §9

## Opseg

- Izvoz paketa: ZIP s projektom i svim originalnim fotkama; putanje u projektu postaju relativne.
- Otvaranje paketa: raspakiraj u odabranu mapu i otvori projekt.

## Nije u opsegu

- Sinkronizacija između računala.

## Kriteriji prihvaćanja

- [ ] Paket napravljen na Windowsu otvori se na Macu bez ponovnog povezivanja (provjera na oba sustava). — *Automatski provjereno (Windows putanje → `photos/…`, otvaranje u novoj instalaciji bez originala i cachea); ručna provjera Windows → Mac čeka izdanje (task 21).*
- [x] Originali u paketu su bajt-identični izvornima.

## Verifikacija

- `npm test`
- `npm run e2e`
