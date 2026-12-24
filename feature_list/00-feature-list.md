# Spread Designer: popis funkcionalnosti v1

Datum: 2026-12-22 · Status: **odobreno 2026-12-22**

Prvo izdanje je desktop aplikacija za dizajn albuma koja pokriva ono što rade SmartAlbums (Pixellu) i Fundy Designer, ali brže radi na velikim projektima. Alat je zasad samo za vlastiti studio. Radi na macOS-u (Apple Silicon i Intel) i na Windowsu 10/11, s modernim sučeljem u tamnoj i svijetloj temi.

## Kako čitati i odobriti

- Svaka tablica pokriva jedno područje. ID (npr. A3) služi za pozivanje u komentarima.
- **Izvor** kaže tko to već ima: SA = SmartAlbums, Fundy, Oba, ili Novo (naš dodatak).
- **Faza** je moj prijedlog: `MVP` (prvo izdanje), `Kasnije` ili `Izbaci`. Promijeni vrijednost izravno u tablici.
- Primjedbe upiši u stupac **Napomena** ili na kraj datoteke, a kad završiš, javi da je popis odobren.

Izvor je naveden iz općeg poznavanja oba alata, nije provjeren na njihovim trenutnim verzijama.

## Projekt i uvoz fotografija

Projekt drži sve podatke o jednom albumu, a fotografije se samo povezuju, ne kopiraju.

| ID | Funkcionalnost | Opis | Izvor | Faza | Napomena |
| --- | --- | --- | --- | --- | --- |
| P1 | Novi projekt | Naziv, klijent, datum vjenčanja, veličina albuma i lab profil | Oba | MVP | |
| P2 | Uvoz fotografija | Povlačenje mapa ili datoteka; JPG, PNG, TIFF | Oba | MVP | |
| P3 | Uvoz iz Lightroom Classica | Slanje kolekcije iz Lightrooma ravno u projekt | Oba | Kasnije | |
| P4 | Traka s fotografijama | Sličice s oznakom korištenih i brojem korištenja u albumu | Oba | MVP | |
| P5 | Sortiranje i vrijeme snimanja | Po EXIF vremenu ili nazivu; usklađivanje sata više fotoaparata | Oba | MVP | |
| P6 | Filteri | Zvjezdice, boje, samo nekorištene, samo okomite ili vodoravne | Oba | MVP | |
| P7 | Ponovno povezivanje | Pronađe premještene datoteke; zamijeni fotku njezinom uređenom verzijom | Oba | MVP | |
| P8 | Automatsko spremanje | Spremanje svakih nekoliko sekundi i povijest verzija projekta | Oba | MVP | |
| P9 | Paket projekta | Projekt sa svim fotkama u jednoj datoteci, za prijenos na drugo računalo | Oba | MVP | |
| P10 | Grupiranje po trenucima | Automatske grupe (priprema, ceremonija, zabava) i oznaka sličnih fotki | Novo | Kasnije | |
| P11 | Uvoz HEIC i PSD | Dodatni dekoderi za HEIC i PSD datoteke | Oba | Kasnije | Odvojeno od P2 u arhitekturi (§13) |

## Automatski dizajn albuma

Iz odabranih fotografija program složi cijeli album, a fotograf zatim doteruje pojedine spreadove.

| ID | Funkcionalnost | Opis | Izvor | Faza | Napomena |
| --- | --- | --- | --- | --- | --- |
| A1 | Auto-dizajn cijelog albuma | Slaganje svih spreadova jednim klikom, kronološki | Oba | MVP | |
| A2 | Postavke auto-dizajna | Broj fotki po spreadu (min i max), razmak, margina, broj stranica | Oba | MVP | Zadana margina 10 mm od ruba platna; auto-dizajn ne stavlja fotke do ruba |
| A3 | Istaknute fotke | Fotka označena kao istaknuta dobije cijelu stranicu ili cijeli spread | Oba | MVP | |
| A4 | Varijante rasporeda | Za jedan spread prolistaš alternativne rasporede, ostali spreadovi ostaju | Oba | MVP | |
| A5 | Pametni obrez | Prepoznavanje lica da obrez ne reže glave, poštivanje okomitih i vodoravnih fotki | Oba | MVP | |
| A6 | Dizajn iz stila | Auto-dizajn prema spremljenom stilu (minimalistički, gusti, klasični) | Fundy | Kasnije | |

## Uređivanje spreadova

Dva načina rada u istom alatu: pametna rešetka za brzinu (kao SmartAlbums) i slobodno postavljanje za posebne spreadove (kao Fundy).

| ID | Funkcionalnost | Opis | Izvor | Faza | Napomena |
| --- | --- | --- | --- | --- | --- |
| E1 | Pametna rešetka | Fotka povučena na spread sama se uklopi; razmaci ostaju jednaki | SA | MVP | |
| E2 | Zamjena fotki | Povlačenje jedne fotke na drugu zamijeni im mjesta | Oba | MVP | |
| E3 | Pomicanje razdjelnika | Povlačenje granice između dvije fotke, susjedne se prilagode | SA | MVP | |
| E4 | Pan, zoom i rotacija | Pomicanje i uvećanje fotke unutar okvira, rotacija | Oba | MVP | |
| E5 | Slobodni način | Okviri bilo gdje, slojevi, preklapanje, zaključavanje | Fundy | MVP | |
| E6 | Vodilice | Sigurna zona, pregib (gutter) i poravnanje s drugim okvirima | Oba | MVP | Sigurna zona 8 mm od ruba platna; upozorenje kad lice ili važan dio fotke uđe u nju. Fotka do ruba se ručno produži do ruba platna, ili se cijeli grid spread rastegne do ruba (task 26) |
| E7 | Upozorenje rezolucije | Oznaka na fotki kad DPI padne ispod praga laba | Oba | MVP | |
| E8 | Pregled albuma | Svi spreadovi u mreži; redoslijed se mijenja povlačenjem | Oba | MVP | |
| E9 | Undo i redo | Neograničeno, tijekom cijele sesije | Oba | MVP | |
| E10 | Vlastiti rasporedi | Spremanje rasporeda i primjena na drugi spread | Oba | MVP | |
| E11 | Prečaci tipkovnice | Prečac za svaku čestu radnju, s popisom u aplikaciji | Oba | MVP | |
| E12 | Crno-bijelo i sepija | Brzi filter na pojedinoj fotki u albumu | Oba | Kasnije | Crno-bijelo napravljeno (task 24); sepija nije |
| E13 | Vanjski editor | Otvaranje fotke u Photoshopu; album se osvježi nakon spremanja | Oba | Kasnije | |

## Tekst, pozadine i korice

Albumi vjenčanja su uglavnom čiste fotke na bijelom, pa prvo izdanje nosi samo osnovni tekst i boje pozadine. Korice se biraju u programu laba.

| ID | Funkcionalnost | Opis | Izvor | Faza | Napomena |
| --- | --- | --- | --- | --- | --- |
| T1 | Tekstualni okviri | Fontovi sustava, veličina, prored, poravnanje, boja | Oba | MVP | |
| T2 | Boja pozadine | Boja spreada ili stranice, pipeta koja uzima boju iz fotke | Oba | MVP | |
| T3 | Korice s hrptom | Dizajn prednje i stražnje korice; širina hrpta ovisi o broju stranica | Oba | Izbaci | Korice se biraju u programu laba |
| T4 | Pozadinske slike | Tekstura ili zamućena fotka kao pozadina spreada | Fundy | Kasnije | |
| T5 | Obrub i sjena | Obrub, sjena i zaobljeni kutovi okvira | Oba | Kasnije | Obrub i zaobljeni kutovi napravljeni (task 24); sjena nije |
| T6 | Oblici okvira | Krug, oval i maske za fotke | Fundy | Kasnije | |

## Veličine albuma i laboratoriji

Lab profil određuje dimenzije, bleed, pregib i format izvoza, pa je ispravan izvoz za tisak posljedica odabira profila.

| ID | Funkcionalnost | Opis | Izvor | Faza | Napomena |
| --- | --- | --- | --- | --- | --- |
| L1 | Katalog veličina | Uobičajene veličine (npr. 30×30, 30×20, 25×25 cm) u mm ili inčima | Oba | MVP | Uz formate laba i vlastita veličina spreada po albumu (task 26) |
| L2 | Lab profili | Dimenzije, bleed, pregib, DPI, prostor boja i imenovanje datoteka po labu | Oba | MVP | |
| L3 | Vlastiti profil | Fotograf sam unese veličinu i pravila svog laba | Oba | MVP | |
| L4 | Promjena veličine | Postojeći album prebaci se na drugu veličinu uz automatsku prilagodbu | Oba | MVP | |
| L5 | Više veličina iz jednog dizajna | Manji albumi za roditelje iz istog dizajna | Oba | Kasnije | |
| L6 | Online katalog labova | Profili labova se ažuriraju preko interneta | Oba | Kasnije | Treba tek ako alat ide drugim fotografima |
| L7 | Profil Fravero Prophoto | Gotov profil za lab koji koristim; specifikacije u `architecture/lab-fravero-prophoto.md` | Novo | MVP | |

## Online pregled s klijentom (proofing)

Izbačeno: album za pregled klijentu šaljem kao PDF (X8), pa web pregled i poslužitelj nisu potrebni.

| ID | Funkcionalnost | Opis | Izvor | Faza | Napomena |
| --- | --- | --- | --- | --- | --- |
| C1 | Objava na web link | Album kao listanje stranica u pregledniku, bez instalacije za klijenta | Oba | Izbaci | |
| C2 | Komentari klijenta | Komentar na cijeli spread ili na pojedinu fotku | Oba | Izbaci | |
| C3 | Komentari u aplikaciji | Komentari stoje uz spread; fotograf ih označi kao riješene | Oba | Izbaci | |
| C4 | Krugovi pregleda | Verzija 1, 2, 3; klijent vidi što se promijenilo od prošlog kruga | Oba | Izbaci | |
| C5 | Odobrenje albuma | Klijent odobri album jednim klikom; fotograf dobije e-mail | Oba | Izbaci | |
| C6 | Brend i lozinka | Logo i boje fotografa na stranici, link zaštićen lozinkom | Oba | Izbaci | |
| C7 | Pregled na mobitelu | Stranica za pregled prilagođena mobitelu | Oba | Izbaci | |
| C8 | Zahtjev za zamjenu fotke | Klijent iz galerije odabere fotku koju želi umjesto postojeće | Oba | Izbaci | |
| C9 | Više albuma na jednom linku | Glavni album i albumi za roditelje na istoj stranici | Fundy | Izbaci | |

## Zidne fotografije i prodaja uživo (IPS)

Ovo ima samo Fundy i nije potrebno, pa je cijelo područje izbačeno.

| ID | Funkcionalnost | Opis | Izvor | Faza | Napomena |
| --- | --- | --- | --- | --- | --- |
| W1 | Dizajn zidnih kolaža | Pojedinačni printovi i kolaži iz gotovih rasporeda | Fundy | Izbaci | |
| W2 | Prikaz u sobi klijenta | Fotka sobe s kalibracijom po poznatoj dimenziji; printovi u stvarnoj veličini | Fundy | Izbaci | |
| W3 | Prezentacijski način | Prikaz albuma i printova na cijelom zaslonu za prodajni sastanak | Fundy | Izbaci | |
| W4 | Cjenik i paketi | Cijene proizvoda, paketi i zbroj narudžbe tijekom sastanka | Fundy | Izbaci | |
| W5 | Slideshow | Fotke s glazbom za početak prodajnog sastanka | Fundy | Izbaci | |

## Izvoz i narudžba

Izvoz slijedi lab profil i radi u pozadini, pa fotograf može nastaviti s radom dok se datoteke generiraju.

| ID | Funkcionalnost | Opis | Izvor | Faza | Napomena |
| --- | --- | --- | --- | --- | --- |
| X1 | Izvoz u JPG | Spreadovi u točnim dimenzijama s bleedom; sRGB ili Adobe RGB, kvaliteta, DPI | Oba | MVP | |
| X2 | Izvoz u PDF i TIFF | Za labove koji traže PDF ili TIFF | Oba | MVP | |
| X8 | PDF za klijenta | Cijeli album u jednom PDF-u manje rezolucije za slanje klijentu na pregled | Oba | MVP | Zamjenjuje proofing |
| X3 | Stranice ili spreadovi | Izvoz po spreadu ili po stranici, imena datoteka po pravilu laba | Oba | MVP | |
| X4 | Izvoz u pozadini | Izvoz ne blokira uređivanje; više spreadova paralelno | Novo | MVP | |
| X5 | Izvoz za web i mreže | Spread kao manja slika za Instagram, blog ili galeriju | Oba | Kasnije | |
| X6 | ICC profil i soft-proof | Ugrađeni profil laba i pregled boja kakve će biti u tisku | Oba | Kasnije | |
| X7 | Narudžba iz aplikacije | Upload izvezenih datoteka ravno u lab | Oba | Kasnije | |

## Aplikacija općenito

Ovo su zahtjevi koji vrijede za cijelu aplikaciju, a ne za pojedinu funkciju.

| ID | Funkcionalnost | Opis | Izvor | Faza | Napomena |
| --- | --- | --- | --- | --- | --- |
| G1 | macOS i Windows | macOS 12+ (Apple Silicon nativno i Intel), Windows 10/11 x64 | Oba | MVP | |
| G2 | Moderno sučelje | Tamna i svijetla tema, ploče koje se mogu sakriti, minimalno izbornika | Novo | MVP | |
| G3 | Jezik sučelja | Samo engleski | Novo | MVP | |
| G4 | Brzo iscrtavanje | GPU iscrtavanje, predmemorija sličica, glatko pomicanje i zumiranje | Novo | MVP | |
| G5 | Rad bez interneta | Sve osim proofinga i aktivacije licence radi offline | Oba | MVP | |
| G6 | Licenca i aktivacija | Aktivacija na više računala i naplata | Oba | Kasnije | Alat je zasad samo za mene; arhitektura ne smije zatvoriti put prodaji |
| G7 | Automatska ažuriranja | Aplikacija sama dohvaća i instalira nove verzije | Oba | Kasnije | Windows napravljen, Mac samo obavijest i preuzimanje dok nema Apple potpisa (task 29) |
| G8 | Dnevnik grešaka | Lokalni log i izvještaj o rušenju u datoteci, bez slanja na internet | Oba | MVP | |
| G9 | Uvodni vodič | Primjer projekta i kratki obilazak sučelja pri prvom pokretanju | Oba | Kasnije | Treba tek ako alat ide drugim fotografima |

## Gdje smo bolji od SmartAlbumsa i Fundyja

"Optimalniji" znači pet konkretnih stvari. Brojke su predloženi ciljevi koje ćemo mjeriti, a ne obećanja.

| Prednost | Cilj (prijedlog) |
| --- | --- |
| Jedan alat umjesto dva | Brza rešetka (SA) i slobodni način (Fundy) u istom projektu, bez prebacivanja |
| Brzina na velikim projektima | Projekt s 2.000 fotki otvara se za manje od 3 s; pomicanje i zum na 60 fps |
| Brži auto-dizajn | Album od 40 spreadova složi se za manje od 5 s |
| Bez čekanja na izvoz | Izvoz u pozadini; uređivanje se nastavlja |
| Pametniji auto-dizajn | Lica, kronologija i grupe trenutaka ulaze u raspored od početka |

## Odluke

| # | Pitanje | Odluka |
| --- | --- | --- |
| 1 | Za koga je alat | Zasad samo za mene, bez naplate. Prodaja drugim fotografima je moguća kasnije, pa licenca (G6), online katalog (L6) i vodič (G9) ostaju u fazi Kasnije. |
| 2 | Zidne fotografije i prodaja uživo | Izbačeno (W1–W5). |
| 3 | Labovi | Jedan lab, Fravero Prophoto; profil je u MVP-u (L7). Izvor specifikacija je cjenik 2025, korice se biraju u programu laba. |
| 5 | Proofing | Izbačeno (C1–C9); klijentu šaljem PDF (X8). |
| 6 | Jezik sučelja | Samo engleski (G3). |
| 7 | Bleed | Točan bleed se ne mjeri. Auto-dizajn drži fotke 10 mm od ruba platna, sigurna zona je 8 mm, a izvoz je uvijek cijelo platno iz cjenika. |
| 8 | Proizvodi | Dimenzije iz tablica "Formati" u brošuri (Photobook, Photobook Leather, Soft book, Editorial book, Wedding book, Coffee table book, Pocket book), raspon spreadova iz cjenika 2025. Preset za aplikaciju: `architecture/presets/fravero-prophoto.json`. Kod magazine uveza pregib ima zonu od 10 mm sa svake strane sredine. |
| 4 | Tehnologija | Electron (vidi dolje). |

## Otvorena pitanja

Nema otvorenih pitanja koja blokiraju odobrenje. Profil laba je u `architecture/lab-fravero-prophoto.md` (izvor: brošura, tablice "Formati"); Točan bleed nije potreban (vidi odluku 7).

## Tehnologija: Electron

Electron je dobar izbor za ovaj alat:

- Isti Chromium na macOS-u i Windowsu, pa canvas, WebGL i boje izgledaju jednako na oba sustava. Tauri koristi sistemski WebView (WebKit na Macu, WebView2 na Windowsu) i tu se razlikuje.
- Node u pozadini daje gotove biblioteke za teški posao sa slikama: `sharp` (libvips) za sličice i izvoz s ICC profilima i ONNX Runtime za prepoznavanje lica (A5).
- Veća instalacija i potrošnja memorije nisu problem za alat koji koristi jedna osoba.

Predloženi sloj: Electron + TypeScript + React za sučelje, Canvas 2D ili WebGL za iscrtavanje spreada, `sharp` za sličice i izvoz, SQLite za projekte. Detalji idu u arhitekturni dokument.
