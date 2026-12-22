# Task 12: Editor: store, undo, prikaz spreada i vodilice

- **Faza:** 4. Editor
- **Ovisi o:** [04](04-projekt-spremanje.md), [09](09-layout-jezgra.md)
- **Funkcionalnosti:** E6, E7, E9, G4
- **Arhitektura:** §4, §8

## Opseg

- Zustand store za projekt s Immer zakrpama; undo i redo neograničeno u sesiji.
- Prikaz spreada u mm (DOM + CSS transform), pregledi preko `sdimg://`, pan i zoom.
- Vodilice: rub reza, sigurna zona 8 mm, zona pregiba (magazine), sredina spreada.
- Oznaka niskog DPI-ja na okviru (ispod 200 DPI).
- Donja traka sa spreadovima za kretanje kroz album.

## Nije u opsegu

- Uređivanje rasporeda (task 13).

## Kriteriji prihvaćanja

- [ ] Pan i zoom na spreadu s 10 fotki bez trzanja (Performance snimka bez okvira duljih od 16 ms).
- [ ] Undo i redo vraćaju točno prethodno stanje (test nad storeom).
- [ ] Vodilice odgovaraju vrijednostima iz profila i postavki projekta.

## Verifikacija

- `npm test`
- `npm run e2e`
