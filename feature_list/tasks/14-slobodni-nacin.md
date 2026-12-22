# Task 14: Slobodni način

- **Faza:** 4. Editor
- **Ovisi o:** [13](13-pametna-resetka.md)
- **Funkcionalnosti:** E5
- **Arhitektura:** §4, §8

## Opseg

- Prebacivanje spreada u način `free` (zadrži izračunate okvire) i natrag u `grid` (novi auto-raspored).
- Pomicanje i promjena veličine okvira, slojevi (naprijed/natrag), zaključavanje.
- Poravnanje uz rubove drugih okvira, sredinu i sigurnu zonu.

## Nije u opsegu

- Oblici okvira i maske (T6, Kasnije).

## Kriteriji prihvaćanja

- [x] Prelazak u `free` ne pomakne nijedan okvir.
- [x] Zaključan okvir se ne može pomaknuti ni obrisati.
- [x] Poravnanje se uključi na 2 mm od vodilice.

## Verifikacija

- `npm run e2e`
