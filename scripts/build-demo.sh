#!/usr/bin/env bash
# デモ用に、本物のカスタマイズ（src/）と、まねの kintone（demo/）を docs/js にそのまま写す
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p docs/js
cp src/lending-rules.js src/desktop.js src/desktop.css demo/fake-kintone.js demo/data.js docs/js/
echo "docs/js に写しました"
