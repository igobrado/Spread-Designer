# Task 23: Raspored Design modula po uzoru na Smart Albums

- **Faza:** 6. Sučelje
- **Ovisi o:** 22
- **Funkcionalnosti:** E1, E4, E7, P4, E8 (novi raspored), premještanje fotke između spreadova
- **Arhitektura:** §8
- **Odobreni prototip:** Design canvas "Spread Designer – Smart Albums layout" (claude.ai artifact `4c5333ad-1b2d-47d3-bdf2-a6ae81345790`), korisnik odobrio 23. 12. 2026.

## Opseg

- **Desni panel** pune visine; na vrhu odabrana fotka velika: povlačenje pomiče, kotačić i klizači Zoom i Angle (svaki s resetom), odrezani dio zatamnjen. Ispod sekcije koje se sklapaju: Layouts (i spremljeni), Background, Photo Information, Spread.
- **Spreadovi u nizu:** susjedni vire sa strane; klik ili pomicanje kotačićem ih otvara.
- **Traka fotki po spreadovima** umjesto trake malih spreadova.
- **Mreža svih fotki** ispod, s Import, Auto Design, filtrima i veličinom sličica; klik na iskorištenu fotku otvara njezin spread.
- Gumbi za skrivanje fotki i panela u gornjoj traci.
- Fotka se povlačenjem premješta na drugi spread (traka i platno), jedan undo korak.
- "DPI" fotke u sučelju postaje "PPI" (Effective PPI); DPI ostaje za izvoz i lab profil.

## Nije u opsegu

- Crno-bijelo (E12), obrub i zaobljeni kutovi (T5), prozirnost, svjetlina i kontrast. Library i Review ostaju isti.

## Kriteriji prihvaćanja

- [x] Pomicanje i zoom fotke u panelu rade, svaki potez je jedan undo korak.
- [x] Premještanje fotke između spreadova je jedan undo korak i čuva zoom i rotaciju; zaključana fotka ostaje.
- [x] Mreža montira samo vidljive retke (2000 fotki bez dugih zadataka).
- [x] Tamna i svijetla tema, najmanji prozor 1024 px bez preklapanja.

## Verifikacija

- `npm run lint && npm run typecheck && npm test`, `npm run e2e`
- Screenshotovi Design modula u obje teme i na najmanjoj veličini.
