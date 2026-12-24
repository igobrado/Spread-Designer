# Spread Designer

Aplikacija za dizajn albuma vjenčanja za macOS i Windows. Uvezeš fotke, aplikacija složi cijeli album, ti ga doradiš i izvezeš datoteke spremne za lab. Radi potpuno bez interneta, a originalne fotke samo čita i nikad ih ne mijenja.

**[Preuzmi zadnju verziju](https://github.com/igobrado/Spread-Designer/releases/latest)** · [Instalacija](#instalacija) · [Kako se koristi](#kako-se-koristi) · [Prečaci](#prečaci) · [Za razvoj](#za-razvoj)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/app-light.png">
  <img alt="Spread Designer: spread na sredini, svojstva desno, spreadovi i fotke dolje" src="docs/images/app-dark.png">
</picture>

Slike i fotke u ovim uputama su nacrtane za primjer.

## Pojmovi

| Pojam | Značenje |
| --- | --- |
| **Spread** | Dvije stranice otvorenog albuma, lijeva i desna zajedno. |
| **Bleed** | Rub koji lab odreže. Na platnu je rez crvena linija, a sigurna zona plava isprekidana: lica i tekst drži unutar nje. |
| **Fold / gutter** | Pregib u sredini, žuta traka. Ne stavljaj lice preko njega. |
| **Effective PPI** | Koliko piksela fotke dolazi na inč otisnute slike. Što je fotka veća na stranici ili više zumirana, broj je manji. Kad padne prenisko, aplikacija upozori. |
| **Grid / Free** | U Grid načinu aplikacija slaže fotke i drži jednake razmake. U Free načinu svaki okvir pomičeš sam. |

Aplikacija ima tri dijela, u sredini gornje trake: **Library** (pregled i ocjenjivanje fotki), **Design** (slaganje) i **Review** (cijeli album i provjera prije izvoza).

## Kako se koristi

### 1. Novi album i uvoz fotki

![Novi projekt i uvoz fotki](docs/images/01-new-album.gif)

**New Project…** → upiši ime, odaberi proizvod i format laba. Ako tvog formata nema, u polju **Lab** odaberi **Custom size…**: proizvod se tada ne bira, nego upisuješ širinu i visinu cijelog spreada s bleedom, u milimetrima.

Fotke dodaš gumbom **Import** ili ih dovučeš u prozor. Projekt se sprema sam.

### 2. Auto Design složi cijeli album

![Auto Design](docs/images/02-auto-design.gif)

**Auto Design** rasporedi fotke redom kojim su snimljene. Biraš broj spreadova, najmanje i najviše fotki po spreadu, marginu i razmak. Fotke ostaju cijele, ne režu se.

Prvi spread standardno koristi samo desnu stranicu, a zadnji samo lijevu. Ako tvoj lab tiska i te dvije stranice, uključi **Use both pages**.

### 3. Promijeni raspored

![Izbor rasporeda, zamjena fotki i pomicanje granice](docs/images/03-layouts.gif)

- **Drugi raspored:** odaberi ga desno, u sekciji **Layouts**.
- **Zamjena dviju fotki:** povuci jednu na drugu.
- **Veća ili manja fotka:** povuci granicu između fotki.
- **Vlastiti raspored:** spremi ga gumbom **Save Layout as Template** i koristi na drugim spreadovima.

### 4. Dotjeraj fotku

![Zoom, pomicanje, crno-bijelo, obrub i zaobljeni kutovi](docs/images/04-photo.gif)

Klikni fotku na spreadu, pa:

- **Zoom:** pinch na trackpadu, Ctrl/Cmd + kotačić ili klizač **Zoom**. Ako nijedna fotka nije odabrana, zumira se cijeli spread.
- **Što se vidi u okviru:** pomiči fotku u panelu gore desno, ili je dvaput klikni na spreadu i pomiči tamo.
- **Izgled:** crno-bijelo, obrub i zaobljeni kutovi su u sekciji **Style**.

### 5. Do ruba stranice i preko obje stranice

![Fotka do ruba i preko cijelog prvog spreada](docs/images/05-page.gif)

U sekciji **Page**, za otvoreni spread:

- **Fill to the page edge** rastegne raspored do ruba. Fotke se pritom malo režu; isključivanjem se vraćaju cijele.
- **First / Last spread uses both pages** pokazuje se samo na prvom i zadnjem spreadu. Prije narudžbe provjeri s labom tiska li te stranice.

### 6. Premjesti fotke između spreadova

![Premještanje fotke i smanjivanje dijela s fotkama](docs/images/06-photos.gif)

Povuci fotku iz trake spreadova na drugi spread i ona se preseli. Povučena iz mreže fotki na dnu, dodaje se, pa ista fotka može biti u albumu više puta. Broj na fotki kaže koliko je puta iskorištena, a **Unused** pokazuje one koje još nisu u albumu.

Kad povučeš gornji rub mreže fotki prema dolje, spread dobije više mjesta.

### 7. Provjeri i izvezi

![Pregled albuma i izvoz](docs/images/07-export.gif)

**Review** prikazuje cijeli album i upozori na preniski PPI, neiskorištene ili izgubljene fotke i broj spreadova koji proizvod ne podržava. Spreadove ovdje možeš i presložiti povlačenjem.

**Export…** nudi JPEG, TIFF ili PDF za lab te manji PDF za klijenta. JPEG i TIFF mogu biti jedna datoteka po spreadu ili po stranici.

### Još ponešto

- **Tekst:** **Add Text** iznad platna, pa dvoklik za tipkanje.
- **Boja pozadine:** sekcija **Background**, za jedan spread ili cijeli album; pipetom je uzmeš iz fotke.
- **Glavna fotka:** označi je kao **hero** (tipka `H`) i Auto Design će joj dati cijelu stranicu ili spread.
- **Fotke uređene u Lightroomu:** **Photo → Replace with Edited Version** zamijeni odabrane, raspored ostaje.
- **Premještene fotke:** **Photo → Relink Missing Photos…** pronađe ih u novoj mapi.
- **Drugi format:** **Album → Change Format…** prilagodi cijeli album.
- **Svijetla i tamna tema:** gumb sunca ili mjeseca gore desno.

## Prečaci

Na Macu je `Ctrl` tipka `Cmd`. Cijeli popis je u aplikaciji: **Help → Keyboard Shortcuts** (`Ctrl+/`).

| Radnja | Tipka |
| --- | --- |
| Library / Design / Review | `Ctrl+1` / `Ctrl+2` / `Ctrl+3` |
| Prethodni / sljedeći spread | `Page Up` / `Page Down` |
| Sljedeći / prethodni raspored | `Ctrl+L` / `Ctrl+Shift+L` |
| Auto Design | `Ctrl+Shift+D` |
| Grid / Free | `Ctrl+Shift+F` |
| Dodaj tekst | `Ctrl+T` |
| Dodaj spread | `Ctrl+Shift+N` |
| Ocjena, oznaka u boji, hero | `0–5`, `6–9`, `H` |
| Ukloni fotku sa spreada | `Delete` |
| Cijeli spread u prozoru | `Ctrl+0` |
| Undo / Redo | `Ctrl+Z` / `Ctrl+Shift+Z` |
| Uvoz / izvoz | `Ctrl+Shift+I` / `Ctrl+E` |

## Instalacija

Instalacije su na stranici **[Releases](https://github.com/igobrado/Spread-Designer/releases/latest)**, u dnu izdanja pod **Assets**:

| Računalo | Datoteka |
| --- | --- |
| Windows 10/11 | `Spread-Designer-Setup-<verzija>.exe` |
| Mac s Apple čipom (M1 i noviji) | `Spread-Designer-<verzija>-arm64.dmg` |
| Mac s Intelom | `Spread-Designer-<verzija>-x64.dmg` (bez prepoznavanja lica) |

Aplikacija nije potpisana Appleovim ni Microsoftovim certifikatom, pa je oba sustava prvi put upozore. To je očekivano za vlastitu upotrebu.

### Windows 10/11

1. Pokreni `Spread-Designer-Setup-<verzija>.exe`.
2. Ako se pojavi plavi prozor **„Windows protected your PC”**, klikni **More info** pa **Run anyway**.
3. Odaberi mapu instalacije i dovrši instalaciju. Aplikacija je u izborniku Start.

### macOS 12 ili noviji

1. Otvori preuzetu `.dmg` datoteku.
2. Povuci **Spread Designer** u mapu **Applications**.
3. Prvo otvaranje:
   - **macOS 15 i noviji:** dvoklik na aplikaciju, zatvori upozorenje, otvori **System Settings → Privacy & Security**, dolje kod poruke o Spread Designeru klikni **Open Anyway** i potvrdi.
   - **macOS 12–14:** desni klik (ili Control-klik) na aplikaciju → **Open** → **Open**.
4. Nakon toga se aplikacija otvara normalno.

Ako macOS javi da je aplikacija „damaged”, pokreni u Terminalu:

```sh
xattr -dr com.apple.quarantine "/Applications/Spread Designer.app"
```

### Nova verzija

Aplikacija pri pokretanju provjeri postoji li nova verzija. Provjeriti možeš i sam: **Help → Check for Updates…**. Projekti i postavke ostaju.

- **Windows:** nova verzija se preuzme u pozadini. Klikni **Restart to Update**, ili samo zatvori aplikaciju kad završiš, pa će se instalirati tada.
- **Mac:** klikni **Download**, zatvori aplikaciju i povuci novu u **Applications** preko stare. Prvo otvaranje je kao kod instalacije.

Verzije 0.1.0 i starije ne provjeravaju ažuriranja; preko njih novu verziju instaliraj ručno.

## Gdje su podaci

| Što | macOS | Windows |
| --- | --- | --- |
| Postavke, cache sličica, vlastiti lab profili | `~/Library/Application Support/Spread Designer` | `%APPDATA%\Spread Designer` |
| Log i izvještaji o rušenju | ista mapa, podmapa `logs` (**Help → Show Logs**) | isto |

Projekti (`.sdalbum`) su gdje ih spremiš. Originalne fotke aplikacija samo čita i nikad ih ne mijenja. Za prijenos na drugo računalo koristi **File → Export Project Package…**: jedna ZIP datoteka s projektom i svim fotkama. Na drugom računalu ju otvori s **File → Open Project Package…**.

Fotke, projekti, log i izvještaji o rušenju se ne šalju na internet. Aplikacija se spaja samo na GitHub, radi provjere i preuzimanja nove verzije. Ako nešto ne radi, pošalji datoteke iz **Help → Show Logs**.

## Za razvoj

Sve naredbe se pokreću iz mape `code/`, s Nodeom 24. Pravila rada su u `CLAUDE.md`.

```sh
npm ci
npm run dev        # aplikacija s automatskim osvježavanjem
npm test           # testovi logike
npm run e2e        # testovi kroz sučelje
npm run docs:gifs  # ponovno snimi slike i GIF-ove iz ovih uputa (miš zasad ne diraj)
```

### Novo izdanje na GitHubu

1. Podigni `version` u `code/package.json` i commitaj, npr. s `npm version 1.0.0 --no-git-tag-version`.
2. Napravi tag iste verzije i pošalji ga:

   ```sh
   git tag v1.0.0
   git push origin main v1.0.0
   ```

3. GitHub Actions pokrene testove, složi instalacije za Windows, Apple i Intel Mac, provjeri da se svaka aplikacija pokreće i priloži ih izdanju u **skici** (draft).
4. Na stranici **Releases** otvori skicu, isprobaj instalaciju, uredi opis i klikni **Publish release**. Do tada je ne vidi nitko osim tebe.

Za probu bez izdanja: **Actions → Release → Run workflow**; instalacije su na dnu tog pokretanja, pod **Artifacts**.

### Instalacija na vlastitom računalu

- **Windows** (iz WSL-a): `npm run build:win:wsl`. Instalacija je u `code/dist/`.
- **macOS**: `npm run build:mac`. Gradi DMG za Apple Silicon i Intel. Za Intel DMG na Apple Silicon Macu prije toga pokreni `npm install --no-save --os=darwin --cpu=x64 sharp`, inače ta verzija ne može otvoriti fotke.
