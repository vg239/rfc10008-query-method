#!/usr/bin/env bash
# Generate shareable handoff PDF and DOCX from pdf/handoff.md
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/pdf/handoff.md"
OUT="$ROOT/pdf"
LAUNCH='{"args":["--no-sandbox","--disable-setuid-sandbox"]}'
PDF_OPTS='{"format":"A4","margin":{"top":"18mm","bottom":"18mm","left":"18mm","right":"18mm"},"printBackground":true}'

mkdir -p "$OUT"

echo "Generating handoff.pdf ..."
npx --yes md-to-pdf "$SRC" \
  --launch-options "$LAUNCH" \
  --pdf-options "$PDF_OPTS"
mv "$OUT/handoff.pdf" "$OUT/handoff.pdf" 2>/dev/null || true

echo "Generating handoff.docx ..."
if [ ! -d "$ROOT/.venv" ]; then
  python3 -m venv "$ROOT/.venv"
  "$ROOT/.venv/bin/pip" install python-docx -q
fi

"$ROOT/.venv/bin/python" "$ROOT/scripts/md-to-docx.py"

echo "Done:"
ls -lh "$OUT/handoff.pdf" "$OUT/handoff.docx"
