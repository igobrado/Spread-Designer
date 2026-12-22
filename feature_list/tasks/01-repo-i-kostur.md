# Task 01: Git repozitorij i kostur aplikacije

- **Faza:** 1. Temelj
- **Ovisi o:** nema
- **Funkcionalnosti:** G1
- **Arhitektura:** §2, §3, §11

## Opseg

- `git init` u korijenu; `.gitignore` za `node_modules`, `code/out`, `code/dist`, cache i `Fravero_Presets/` (izvorni dokumenti od 30 MB s fotkama klijenata; podaci su već u `feature_list/architecture/`).
- U `code/`: Electron + `electron-vite` + React + TypeScript (strict), struktura mapa iz arhitekture §11.
- Prozor s praznim ekranom "Spread Designer"; `contextIsolation`, `sandbox`, bez `nodeIntegration`.
- Preload s jednom tipiziranom funkcijom `app.getVersion()` kao uzorak IPC-a.
- ESLint + Prettier, `tsc --noEmit`, Vitest s jednim testom, Playwright za Electron s jednim e2e testom koji otvori prozor.
- npm skripte iz `CLAUDE.md`: `dev`, `test`, `e2e`, `lint`, `typecheck`, `build:win`, `build:mac`; `electron-builder.yml` za NSIS x64 i DMG arm64 + x64.

## Nije u opsegu

- Bilo kakvo sučelje osim praznog prozora.
- Potpisivanje aplikacije.

## Kriteriji prihvaćanja

- [x] `npm run dev` otvori prozor u WSLg-u.
- [x] `npm run lint`, `typecheck`, `test` i `e2e` prolaze.
- [x] `npm run build:win:wsl` proizvede instalaciju u `code/dist/`.
- [x] Renderer nema pristup `require` ni `process` (provjereno e2e testom).
- [x] Prvi commit sadrži `CLAUDE.md` i `feature_list/`.

## Verifikacija

- `npm run lint && npm run typecheck && npm test && npm run e2e`
- `npm run build:win:wsl`
