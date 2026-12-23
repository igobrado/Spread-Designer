# Task 25: Zoom odabrane fotke i promjenjiva visina fotki

- **Faza:** 6. Sučelje
- **Ovisi o:** 24
- **Funkcionalnosti:** E4, E7, P4
- **Arhitektura:** §8

## Opseg

- Pinch ili Ctrl/Cmd + kotačić na platnu: s odabranom fotkom zumira fotku u njezinu okviru, bez odabrane fotke spread.
- Gornji rub mreže fotki u Design modulu povlači se gore i dolje, najmanje do alatne trake; dvoklik vraća zadano. Visina se pamti.
- Spread se povećava i smanjuje s prostorom, i kad je korisnik prije toga zumirao ili pomicao.

## Nije u opsegu

- Gumbi +/− i Fit te Zoom In/Out u izborniku i dalje mijenjaju prikaz spreada.

## Kriteriji prihvaćanja

- [x] Zoom odabrane fotke ne mijenja prikaz spreada i jedan potez je jedan undo korak.
- [x] Klik na prazno, pa zoom, zumira spread, a fotka ostaje ista.
- [x] Manja mreža fotki daje veći spread, visina ostaje nakon ponovnog pokretanja.

## Verifikacija

- `npm run lint && npm run typecheck && npm test`, `npm run e2e`
