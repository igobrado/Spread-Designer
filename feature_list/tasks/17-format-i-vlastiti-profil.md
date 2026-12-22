# Task 17: Promjena formata i vlastiti lab profil

- **Faza:** 4. Editor
- **Ovisi o:** [13](13-pametna-resetka.md)
- **Funkcionalnosti:** L3, L4
- **Arhitektura:** §5

## Opseg

- Promjena proizvoda ili formata postojećeg projekta: stablo ostaje, okviri se računaju iznova; u `free` načinu proporcionalno skaliranje.
- Uređivač vlastitog profila: proizvod, uvez, formati (px i mm), raspon spreadova, margina, sigurna zona, pregib; spremanje u mapu korisničkih podataka.

## Nije u opsegu

- Online katalog labova (L6, Kasnije).

## Kriteriji prihvaćanja

- [ ] Promjena 30×20 u 20×20 ne ostavi nijedan okvir izvan sigurne zone.
- [ ] Vlastiti profil prođe istu validaciju kao ugrađeni.

## Verifikacija

- `npm test`
- `npm run e2e`
