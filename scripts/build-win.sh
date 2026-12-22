#!/usr/bin/env bash
# Builds the Windows installer with Windows Node (NSIS needs Windows; WSL has no wine).
# Copies code/ to %TEMP%\sd-build on Windows, runs `npm ci` + `npm run build:win` there,
# then copies the installer back to code/dist/.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd /mnt/c # Windows tools refuse to start from a WSL (UNC) working directory.

WIN_TEMP="$(powershell.exe -NoProfile -Command '(Get-Item $env:TEMP).FullName' | tr -d '\r')"
WIN_DIR="${WIN_TEMP}\\sd-build"
WSL_DIR="$(wslpath -u "$WIN_TEMP")/sd-build"

mkdir -p "$WSL_DIR"
rsync -a --delete \
  --exclude node_modules --exclude out --exclude dist \
  --exclude test-results --exclude playwright-report \
  "$ROOT/code/" "$WSL_DIR/"

powershell.exe -NoProfile -Command \
  "Set-Location '$WIN_DIR'; npm ci --no-audit --no-fund; if (\$LASTEXITCODE) { exit \$LASTEXITCODE }; npm run build:win; exit \$LASTEXITCODE"

mkdir -p "$ROOT/code/dist"
cp "$WSL_DIR"/dist/*.exe "$ROOT/code/dist/"
ls -la "$ROOT/code/dist/"*.exe
