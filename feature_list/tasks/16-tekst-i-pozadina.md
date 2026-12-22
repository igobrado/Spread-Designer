# Task 16: Tekst i boja pozadine

- **Faza:** 4. Editor
- **Ovisi o:** [12](12-editor-prikaz.md)
- **Funkcionalnosti:** T1, T2
- **Arhitektura:** §8

## Opseg

- Tekstualni okvir: font iz sistemskih fontova (`queryLocalFonts`), veličina u pt, prored, poravnanje, boja.
- Boja pozadine spreada ili cijelog projekta; pipeta koja uzima boju iz fotke.
- Upozorenje kad font iz projekta nije instaliran na računalu.

## Nije u opsegu

- Pozadinske slike (T4), obrub i sjena (T5).

## Kriteriji prihvaćanja

- [x] Tekst u editoru i u izvozu (task 18) ima istu poziciju i veličinu ± 0,5 mm. (Strana editora provjerena e2e testom; izvoz mora crtati preko `textBoxStyle` i to provjeriti u tasku 18.)
- [x] Pipeta vrati boju piksela pregleda ispod kursora.

## Verifikacija

- `npm run e2e`
