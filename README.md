# Spread Designer

Aplikacija za dizajn albuma vjenčanja (spreadovi za Fravero Prophoto), za macOS i Windows. Radi potpuno bez interneta.

## Instalacija

Aplikacija nije potpisana Appleovim ni Microsoftovim certifikatom, pa je oba sustava prvi put upozore. To je očekivano za vlastitu upotrebu.

### Windows 10/11

1. Pokreni `Spread Designer Setup <verzija>.exe`.
2. Ako se pojavi plavi prozor **„Windows protected your PC”**, klikni **More info** pa **Run anyway**.
3. Odaberi mapu instalacije i dovrši instalaciju. Aplikacija je u izborniku Start.

### macOS 12 ili noviji

1. Otvori `Spread Designer-<verzija>-arm64.dmg` (Apple Silicon, M1 i noviji) ili `…-x64.dmg` (Intel).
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

Automatskih ažuriranja nema: instaliraj novu verziju preko stare. Projekti i postavke ostaju.

## Gdje su podaci

| Što | macOS | Windows |
| --- | --- | --- |
| Postavke, cache sličica, vlastiti lab profili | `~/Library/Application Support/Spread Designer` | `%APPDATA%\Spread Designer` |
| Log i izvještaji o rušenju | ista mapa, podmapa `logs` (**Help → Show Logs**) | isto |

Projekti (`.sdalbum`) su gdje ih spremiš. Originalne fotke aplikacija samo čita i nikad ih ne mijenja. Za prijenos na drugo računalo koristi **File → Export Project Package…**: jedna ZIP datoteka s projektom i svim fotkama. Na drugom računalu ju otvori s **File → Open Project Package…**.

Ništa se ne šalje na internet, ni log ni izvještaji o rušenju. Ako nešto ne radi, pošalji datoteke iz **Help → Show Logs**.

## Izrada instalacije (za razvoj)

Sve naredbe se pokreću iz mape `code/`.

- **Windows** (iz WSL-a): `npm run build:win:wsl`. Instalacija je u `code/dist/`.
- **macOS** (na Macu): `npm ci`, pa `npm run build:mac`. Gradi DMG za Apple Silicon i Intel.
  - Za Intel DMG na Apple Silicon Macu `sharp` treba i Intel biblioteke. Ako Intel verzija ne može otvoriti fotke, prije builda pokreni `npm install --os=darwin --cpu=x64 sharp`.

Razvoj, testovi i pravila rada opisani su u `CLAUDE.md`.
