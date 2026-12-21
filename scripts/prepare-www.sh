#!/bin/sh
# Prepara a pasta www/ para o Capacitor (Android) sem precisar de bundler:
# copia os arquivos estáticos e os módulos ES exatamente como rodam no navegador/PWA.
set -eu
ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
OUT="$ROOT/www"
rm -rf "$OUT"
mkdir -p "$OUT"
cp "$ROOT/index.html" "$OUT/index.html"
cp "$ROOT/manifest.webmanifest" "$OUT/manifest.webmanifest"
cp "$ROOT/sw.js" "$OUT/sw.js"
cp -R "$ROOT/src" "$OUT/src"
cp -R "$ROOT/vendor" "$OUT/vendor"
cp -R "$ROOT/icons" "$OUT/icons"
echo "www/ pronto em $OUT"
