# Task 02: Model podataka i lab profili

- **Faza:** 1. Temelj
- **Ovisi o:** [01](01-repo-i-kostur.md)
- **Funkcionalnosti:** L1, L2, L7
- **Arhitektura:** §4, §5

## Opseg

- Tipovi iz arhitekture §4 u `src/shared/model.ts` (`Project`, `Photo`, `Spread`, `LayoutNode`, `Frame`, `TextBox`).
- Tip i validacija lab profila (bez dodatne biblioteke za sheme); `resources/presets/fravero-prophoto.json` kopiran iz `feature_list/architecture/presets/`.
- Učitavanje profila u mainu: ugrađeni iz `resources/presets/` + vlastiti iz mape korisničkih podataka.
- Pomoćne funkcije: `mmToPx`, `pxToMm`, `getFormat(profile, productId, formatId)`, `spreadSizeMm`, `isSpreadCountInRange`.
- Migracije projekta: okvir za `schemaVersion` (za sada samo v1).

## Nije u opsegu

- Sučelje za odabir formata (task 05).
- Vlastiti profil u sučelju (task 19).

## Kriteriji prihvaćanja

- [ ] Fravero profil se učita i prođe validaciju; pokvaren JSON daje jasnu grešku s putanjom polja.
- [ ] Za svih 22 formata `mmToPx(spreadMm, 300)` odstupa od `spreadPx` najviše 1 px.
- [ ] Testovi pokrivaju validaciju, pretvorbe i raspon spreadova.

## Verifikacija

- `npm test`
- `npm run typecheck`
