# Task 22: Redizajn sučelja

- **Faza:** 6. Sučelje
- **Ovisi o:** 18, 19, 20
- **Funkcionalnosti:** G2 (tema), E6, E8, P4–P6 (novi raspored), bez novih funkcionalnosti
- **Arhitektura:** §8
- **Odobreni prototip:** Design canvas "Spread Designer — UI redesign" (claude.ai artifact `a73a157d-7e33-473c-b6f5-a7dda97ecef3`), korisnik odobrio 22. 12. 2026.

## Opseg

- Tamna "darkroom" tema kao zadana (neutralne sive, jedan mesingani naglasak), svijetla i dalje radi.
- Gornja traka: projekt i format, moduli **Library / Design / Review**, stanje spremanja, Undo/Redo, Auto Design, Export.
- **Design:** platno s alatnom trakom (Grid/Free, Add Text, prethodni/sljedeći spread, vodilice, zoom); mala traka iznad odabrane fotke; desno inspector (Photo, Text, Layouts s varijantama, Background, Saved layouts, Spread); dolje traka spreadova pa traka fotki (vodoravna, virtualizirana; fotke otvorenog spreada istaknute).
- **Library:** lijevo filteri, sredina velika mreža fotki, desno podaci o odabranoj fotki.
- **Review:** pregled albuma (postojeći, premještanje i brisanje), desno provjere prije izvoza i gumbi za izvoz.
- Filtar upotrebe: All / Unused / Used umjesto kvačice "Unused only".

## Nije u opsegu

- Nove funkcije editora (alati, predlošci pozadine, swatchevi boja), vlastiti font sučelja.

## Kriteriji prihvaćanja

- [x] Svi postojeći tokovi rade kroz novo sučelje (e2e prolaze, prilagođeni samo gdje se raspored promijenio). 39/39 bez dva poznata nestabilna testa; novi e2e za varijante u inspectoru, traku nad fotkom, module i panele.
- [x] Traka fotki montira samo vidljive sličice i pomiče 2000 fotki bez dugih zadataka.
- [x] Varijante layouta u inspectoru mijenjaju samo otvoreni spread, jedan undo korak.
- [x] Tamna i svijetla tema; boje i veličine samo iz tokena.

## Verifikacija

- `npm run lint && npm run typecheck && npm test`, `npm run e2e`
- Screenshotovi sva tri modula u obje teme.
