# Task 19: PDF za lab i PDF za klijenta

- **Faza:** 5. Izvoz i izdanje
- **Ovisi o:** [18](18-izvoz-jpg-tiff.md)
- **Funkcionalnosti:** X2, X8
- **Arhitektura:** §10

## Opseg

- PDF za lab: gotovi JPG spreadovi u `pdf-lib`, jedan spread po stranici, stvarna veličina u mm.
- PDF za klijenta: spreadovi na 150 DPI, JPG kvaliteta 80, jedan PDF.

## Nije u opsegu

- Zaštita PDF-a lozinkom.

## Kriteriji prihvaćanja

- [ ] Stranica PDF-a za lab ima točnu veličinu spreada u mm (± 0,1).
- [ ] PDF za klijenta albuma od 40 spreadova Soft book 30×20 manji je od 50 MB.

## Verifikacija

- `npm run e2e`
