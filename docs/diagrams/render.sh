#!/usr/bin/env bash
# Render (or lint) the diagrams-as-code figures under docs/diagrams/.
#   render.sh [dir|script ...] [--lint]
# Finds the library through $DIAGRAMS_AS_CODE (a checkout, run with uv) or an
# installed `diagrams-as-code` / `diagrams_as_code` package.
set -euo pipefail
export PYTHONDONTWRITEBYTECODE=1
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
lint=0; targets=()
for a in "$@"; do
  if [ "$a" = "--lint" ]; then lint=1; else targets+=("$a"); fi
done
[ ${#targets[@]} -gt 0 ] || targets=("$here")

if [ -n "${DIAGRAMS_AS_CODE:-}" ]; then
  dac() { uv run --project "$DIAGRAMS_AS_CODE" diagrams-as-code "$@"; }
elif command -v diagrams-as-code >/dev/null 2>&1; then
  dac() { diagrams-as-code "$@"; }
elif python3 -c 'import diagrams_as_code' >/dev/null 2>&1; then
  dac() { python3 -m diagrams_as_code "$@"; }
else
  echo "render.sh: set DIAGRAMS_AS_CODE to a diagrams-as-code checkout, or install the package" >&2
  exit 2
fi

scripts=()
for t in "${targets[@]}"; do
  if [ -d "$t" ]; then
    while IFS= read -r f; do scripts+=("$f"); done < <(find "$t" -name '[0-9][0-9]_*.py' | sort)
  else scripts+=("$t"); fi
done
[ ${#scripts[@]} -gt 0 ] || { echo "render.sh: no diagram scripts found" >&2; exit 1; }

rc=0
for s in "${scripts[@]}"; do
  if [ "$lint" = 1 ]; then dac lint "$s" || rc=1
  else dac render "$s" --out "$(dirname "$s")" --format svg,png; fi
done
exit $rc
