# Task 13: Pametna rešetka: dodavanje, zamjena, razdjelnici, obrez

- **Faza:** 4. Editor
- **Ovisi o:** [11](11-auto-dizajn.md), [12](12-editor-prikaz.md)
- **Funkcionalnosti:** E1, E2, E3, E4, A4
- **Arhitektura:** §6, §8

## Opseg

- Povlačenje fotke iz trake na spread: dodaje list i ponovno računa raspored.
- Povlačenje fotke na drugu fotku: zamjena mjesta.
- Povlačenje razdjelnika: mijenja `ratios` jednog čvora, susjedi se prilagode.
- Pan, zoom i rotacija fotke u okviru; uklanjanje fotke sa spreada.
- Varijante rasporeda (A4): listanje kandidata za trenutni spread prečacem.

## Nije u opsegu

- Slobodni način (task 14).

## Kriteriji prihvaćanja

- [ ] Razmaci ostaju jednaki nakon svake radnje (test nad izračunatim `rect`).
- [ ] Fotka u okviru nikad ne ostavlja prazninu (pan je ograničen).
- [ ] Svaka radnja je jedan undo korak.

## Verifikacija

- `npm test`
- `npm run e2e` (povuci, zamijeni, razdjelnik, undo)
