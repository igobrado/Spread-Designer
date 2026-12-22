# Task 03: Ljuska sučelja, tema i prečaci

- **Faza:** 1. Temelj
- **Ovisi o:** [01](01-repo-i-kostur.md)
- **Funkcionalnosti:** G2, G3, E11
- **Arhitektura:** §8

## Opseg

- Tokeni teme kao CSS varijable (boje, razmaci, veličine fonta, radijusi) za tamnu i svijetlu temu; tema prati sustav, uz ručni odabir.
- Raspored prozora: gornja traka, lijeva ploča (fotke), sredina (spread), desna ploča (svojstva), donja traka (spreadovi); ploče se mogu sakriti.
- Sustav tekstova: svi tekstovi u jednoj datoteci s ključevima (engleski).
- Registar radnji i prečaca: jedna tablica (radnja, tipka za Mac i Windows); izbornik aplikacije i popis prečaca (`?`) se generiraju iz nje.

## Nije u opsegu

- Sadržaj ploča (kasniji taskovi).
- Prijevodi na druge jezike.

## Kriteriji prihvaćanja

- [ ] Prebacivanje teme radi bez ponovnog pokretanja.
- [ ] Nema boje ni veličine fonta mimo tokena (pretraga `#[0-9a-f]{3,6}` i `px` u CSS-u komponenti vraća samo tokene).
- [ ] Prečac sakrije i prikaže ploču; popis prečaca se otvori na `?`.
- [ ] e2e test: promjena teme i sakrivanje ploče.

## Verifikacija

- `npm run lint && npm run typecheck && npm run e2e`
