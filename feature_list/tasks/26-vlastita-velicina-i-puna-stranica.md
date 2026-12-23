# Task 26: Vlastita veličina albuma, layout do ruba, puna prva i zadnja stranica

- **Faza:** 6. Sučelje
- **Ovisi o:** 25
- **Funkcionalnosti:** L1, L4, E1, E6, A1
- **Arhitektura:** §4, §5, §6

## Opseg

- **Custom size** u New Project i Change Format: širina i visina spreada u mm, s prikazom veličine stranice i datoteke.
- **Fill to the page edge** po spreadu: grid ispunjava tiskanu površinu do ruba, razmaci ostaju, fotke se režu na okvir. Vrijedi i nakon zamjene, dodavanja, uklanjanja, promjene rasporeda i formata. U slobodnom načinu okvir se lijepi za rub stranice.
- **First / Last spread uses both pages**: po albumu, u inspectoru i u Auto Design dijalogu.

## Nije u opsegu

- Layout do ruba za cijeli album odjednom; vlastita veličina u inčima.

## Kriteriji prihvaćanja

- [x] Izvoz vlastite veličine ima točne piksele za DPI laba.
- [x] Layout do ruba u izvozu doseže prvi i zadnji piksel.
- [x] Isključivanje vraća cijele fotke i marginu; svaka promjena je jedan undo korak.
- [x] Postojeći albumi se otvaraju nepromijenjeni.

## Verifikacija

- `npm run lint && npm run typecheck && npm test`, `npm run e2e`
