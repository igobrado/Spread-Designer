# Task 28: Vlastita veličina u polju Lab

- **Faza:** 6. Sučelje
- **Ovisi o:** 26
- **Funkcionalnosti:** L1, L4, P1
- **Arhitektura:** §5

## Opseg

- **Custom size…** je izbor u polju **Lab** (New Project i Change Format), a ne na dnu popisa formata.
- Uz vlastitu veličinu se ne biraju proizvod, format ni papir; upisuju se samo širina i visina spreada.
- Album vlastite veličine nigdje ne prikazuje proizvod ni njegov raspon spreadova (gornja traka, Review, Auto Design).

## Nije u opsegu

- Izbor DPI-ja i uveza za vlastitu veličinu; promjena formata datoteke projekta.

## Kriteriji prihvaćanja

- [x] Custom size u polju Lab sakrije proizvod, format i papir; povratak na lab ih vraća.
- [x] Popis formata više nema Custom size.
- [x] Postojeći albumi vlastite veličine se otvaraju nepromijenjeni.

## Verifikacija

- `npm run lint && npm run typecheck && npm test`, `npm run e2e`
