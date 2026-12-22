# Lab profil: Fravero Prophoto

Izvor dimenzija: tablice "Formati" u brošuri `Fravero_Presets/FRAVERO-Brosura-2022-HRV.pdf` (stranice 11–22), provjerene na samim stranicama. Raspon broja spreadova je iz `Fravero_Presets/Fravero PRICELIST 2025.pdf`, stranica 4. Isti podaci su za aplikaciju u [presets/fravero-prophoto.json](presets/fravero-prophoto.json).

- "Priprema PX" i "Priprema MM" su veličina cijelog spreada (lijeva + desna stranica) za pripremu datoteke, s bleedom. Datoteka se izvozi točno u toj veličini.
- Svi formati su na **300 DPI**; px i mm se slažu u svakom retku.
- Korice se ne rade u ovoj aplikaciji; biraju se u programu laba.

## Formati

| Proizvod | Uvez | Format (cm) | Priprema px | Priprema mm | Spreadova (min–max) |
| --- | --- | --- | --- | --- | --- |
| Photobook | Magazine style | A5 | 4677 × 1831 | 396 × 155 | 12–40 |
| Photobook | Magazine style | A4 | 6780 × 2551 | 574 × 216 | 12–40 |
| Photobook | Magazine style | A3 | 9685 × 3579 | 820 × 303 | 12–40 |
| Photobook Leather | Magazine style | A4 | 6413 × 2551 | 543 × 216 | 40–100 |
| Photobook Leather | Magazine style | A3 | 9213 × 3626 | 780 × 307 | 40–100 |
| Soft book | Magazine style | 20×15 | 4677 × 1831 | 396 × 155 | 12–60 |
| Soft book | Magazine style | 20×20 | 4535 × 2480 | 384 × 210 | 12–60 |
| Soft book | Magazine style | 30×20 | 6780 × 2551 | 574 × 216 | 12–60 |
| Soft book | Magazine style | 30×30 | 6945 × 3650 | 588 × 309 | 12–60 |
| Editorial book | Magazine style | 25×32 | 5858 × 3850 | 496 × 326 | 40–100 |
| Editorial book | Magazine style | 20×26 | 4701 × 3094 | 398 × 262 | 40–100 |
| Wedding book | Lay flat | 15×10 | 3567 × 1205 | 302 × 102 | 15–45 |
| Wedding book | Lay flat | 20×15 | 4772 × 1795 | 404 × 152 | 15–45 |
| Wedding book | Lay flat | 30×20 | 6378 × 2398 | 540 × 203 | 15–45 |
| Wedding book | Lay flat | 40×30 | 9520 × 3602 | 806 × 305 | 15–45 |
| Coffee table book | Lay flat | 10×10 | 2398 × 1205 | 203 × 102 | 15–45 |
| Coffee table book | Lay flat | 15×15 | 3567 × 1795 | 302 × 152 | 15–45 |
| Coffee table book | Lay flat | 20×20 | 4760 × 2398 | 403 × 203 | 15–45 |
| Coffee table book | Lay flat | 25×25 | 6000 × 3000 | 508 × 254 | 15–45 |
| Coffee table book | Lay flat | 30×30 | 7122 × 3602 | 603 × 305 | 15–45 |
| Pocket book | Lay flat | 10×10 | 2398 × 1205 | 203 × 102 | 10–15 |
| Pocket book | Lay flat | 15×10 | 3567 × 1205 | 302 × 102 | 10–15 |

## Papiri

| Uvez | Proizvodi | Papiri |
| --- | --- | --- |
| Magazine style | Photobook, Photobook Leather, Soft book, Editorial book | Felix Schoeller lustre 190–260 g/m², Felix Schoeller matte 190–260 g/m², Fine Art / extrarough structure 174 g/m² |
| Lay flat | Wedding book, Coffee table book, Pocket book | Felix Schoeller Lustre 250 g/m², Felix Schoeller Silk 250 g/m², Felix Schoeller Fine art 230 g/m², Pure 100% cotton 240 g/m² |

Papir ne mijenja dimenzije spreada, pa ga aplikacija zasad samo bilježi u projektu.

## Margina, sigurna zona i pregib

Brošura ne navodi bleed po rubu, pa aplikacija ne ovisi o točnom bleedu:

| Pravilo | Vrijednost | Zašto |
| --- | --- | --- |
| Platno za izvoz | Točno "Priprema px" iz tablice | Priprema već sadrži bleed |
| Margina auto-dizajna | 10 mm od ruba platna | Fotke su daleko od reza za bilo koji bleed od 2 do 5 mm |
| Sigurna zona | 8 mm od ruba platna | Upozorenje kad lice ili važan dio fotke uđe u zonu |
| Fotka do ruba (ručno) | Produži se do ruba platna | Rez odnosi samo rub fotke |
| Pozadina | Pokriva cijelo platno | Nema bijelog ruba nakon reza |
| Zona pregiba, magazine style | 10 mm sa svake strane sredine | Dio spreada nestaje u pregibu; auto-dizajn radije stavlja razmak između fotki na sredinu, ne stavlja lica u zonu, a fotka preko sredine dobije upozorenje |
| Zona pregiba, lay flat | Nema | Lay flat se otvara ravno, bez pregiba |

Sve vrijednosti su polja profila (`defaults` u JSON-u) i lako se mijenjaju.

## Napomene

1. Izvoz iz SmartAlbumsa (`Fravero_Presets/My New Project_2.jpg`, 6780 × 2551 px) poklapa se sa Soft bookom 30×20 iz brošure.
2. Spread nije uvijek nominalna veličina + fiksni bleed (npr. Wedding 30×20 je 540 mm, Coffee table 25×25 je 508 mm), pa profil sprema točne vrijednosti iz tablice za svaki format.
3. Cjenik 2025 ima i proizvode i formate kojih nema u brošuri (Portrait book, Twin book, Wedding 33×25, Editorial 15×20 i 30×40), a za Editorial 20×26 i 25×32 navodi malo drukčije mjere (396 × 258 i 490 × 320 mm). Oni nisu u profilu; mogu se dodati kad zatrebaju.
