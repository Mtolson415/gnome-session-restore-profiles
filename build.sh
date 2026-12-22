#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
glib-compile-schemas --strict schemas
for file in *.js; do node --check "$file"; done
node tests/model.mjs
mkdir -p dist
archive=dist/session-restore@local.shell-extension.zip
rm -f "$archive"
zip -q "$archive" *.js metadata.json LICENSE schemas/*.xml schemas/gschemas.compiled tools/session-profiles
unzip -tq "$archive"
