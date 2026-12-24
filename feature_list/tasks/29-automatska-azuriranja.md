# Task 29: Automatska ažuriranja, prvi korak

- **Faza:** 6. Sučelje
- **Ovisi o:** 27
- **Funkcionalnosti:** G7, G5
- **Arhitektura:** §1, §12

## Opseg

- Provjera nove verzije na GitHub Releases preko `electron-updater`: tiho pri pokretanju i na zahtjev (**Help → Check for Updates…**).
- **Windows:** preuzimanje u pozadini, zatim **Restart to Update**; inače se instalira pri zatvaranju aplikacije.
- **macOS:** obavijest i gumb **Download** koji otvara `.dmg` za taj Mac.
- Prije ponovnog pokretanja projekt se sprema; za vrijeme izvoza ili rada s paketom nema ponovnog pokretanja.
- `release.yml` u izdanje dodaje `latest.yml` i `latest-mac.yml`.

## Nije u opsegu

- Potpisivanje aplikacije i automatska instalacija na macOS-u (drugi korak, treba Apple Developer račun).
- Objava izdanja; postavka za isključivanje provjere.

## Kriteriji prihvaćanja

- [x] Bez interneta aplikacija radi kao prije i ne prikazuje grešku pri pokretanju.
- [x] Provjera na zahtjev javlja svaki ishod.
- [x] Projekt se spremi prije nego što se instalacija pokrene; ako spremanje ne uspije, nema ponovnog pokretanja.
- [ ] Na pravom Windowsu instalirana verzija prijeđe na sljedeću objavljenu.

## Verifikacija

- `npm run lint && npm run typecheck && npm test`, `npm run e2e`
- Ručno, nakon dva objavljena izdanja: ažuriranje na Windowsu i obavijest na Macu
