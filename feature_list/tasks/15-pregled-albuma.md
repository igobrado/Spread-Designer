# Task 15: Pregled albuma i vlastiti rasporedi

- **Faza:** 4. Editor
- **Ovisi o:** [13](13-pametna-resetka.md)
- **Funkcionalnosti:** E8, E10
- **Arhitektura:** §8

## Opseg

- Mreža svih spreadova iz sličica; promjena redoslijeda povlačenjem; dodavanje i brisanje spreada.
- Spremanje rasporeda spreada kao predloška i primjena na drugi spread s istim brojem fotki.

## Nije u opsegu

- Dijeljenje predložaka između projekata.

## Kriteriji prihvaćanja

- [ ] Promjena redoslijeda je jedan undo korak.
- [ ] Predložak primijenjen na spread s drugim omjerima fotki i dalje popuni zonu.

## Verifikacija

- `npm run e2e`
