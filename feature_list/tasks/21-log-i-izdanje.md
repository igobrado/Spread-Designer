# Task 21: Log, rušenja i izdanje 1.0

- **Faza:** 5. Izvoz i izdanje
- **Ovisi o:** [18](18-izvoz-jpg-tiff.md), [19](19-izvoz-pdf.md), [20](20-paket-projekta.md)
- **Funkcionalnosti:** G1, G5, G8
- **Arhitektura:** §1, §12, §14

## Opseg

- `electron-log` u datoteku i `crashReporter` bez slanja; "Show logs" u izborniku Help.
- Mjerenje ciljeva iz popisa: projekt s 2000 fotki otvara se ispod 3 s, auto-dizajn 40 spreadova ispod 5 s; rezultati upisani u bilješku taska.
- Build za Windows (iz WSL-a) i macOS (na Macu); uputa za instalaciju bez potpisa u `README.md`.

## Nije u opsegu

- Automatska ažuriranja (G7) i licenca (G6), obje Kasnije.

## Kriteriji prihvaćanja

- [ ] Rušenje workera upiše zapis u log i aplikacija nastavi raditi.
- [ ] Oba cilja brzine su zadovoljena ili zapisana kao odstupanje s brojevima.
- [ ] Instalacija radi na Windowsu i na Macu: novi projekt, uvoz, auto-dizajn, izvoz.
- [ ] Cijeli tok radi s isključenom mrežom; aplikacija ne otvara nijednu mrežnu vezu (provjera u e2e testu).

## Verifikacija

- `npm run lint && npm run typecheck && npm test && npm run e2e`
- `npm run build:win`, `npm run build:mac` (uz potvrdu korisnika)
