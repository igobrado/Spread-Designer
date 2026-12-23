# Task 24: Crno-bijelo, obrub, zaobljeni kutovi i gumb za temu

- **Faza:** 6. Sučelje
- **Ovisi o:** 23
- **Funkcionalnosti:** E12 (crno-bijelo), T5 (obrub, zaobljeni kutovi), G2 (tema)
- **Arhitektura:** §4, §8, §10

## Opseg

- Sekcija **Style** u inspectoru za odabranu fotku: crno-bijelo, širina i boja obruba, zaobljeni kutovi, svaki s uklanjanjem.
- Izgled se crta svugdje gdje i okvir: otvoreni i susjedni spreadovi, traka, panel za obrez, Review.
- Izvoz (JPG, TIFF, PDF) izgleda isto kao editor.
- Izgled ide s fotkom pri zamjeni, promjeni rasporeda i premještanju na drugi spread.
- Gumb za svijetlu i tamnu temu u gornjoj traci, vidljiv i bez projekta.

## Nije u opsegu

- Sepija, sjena, prozirnost, svjetlina i kontrast; primjena izgleda na više fotki odjednom.

## Kriteriji prihvaćanja

- [x] Svaki potez klizača je jedan undo korak.
- [x] Obrub ne mijenja veličinu okvira ni razmake.
- [x] Sivi tonovi, obrub i kutovi u izvozu odgovaraju editoru; originalna fotka se ne mijenja.
- [x] Gumb mijenja temu bez ponovnog pokretanja, izbor se pamti i oznaka u View › Theme ga prati.

## Verifikacija

- `npm run lint && npm run typecheck && npm test`, `npm run e2e`
- Screenshotovi u obje teme i na 1024 px.
