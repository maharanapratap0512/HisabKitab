#!/usr/bin/env bash
set -euo pipefail

# Manual-only pull of the `packages/` folder from Sutram-Eco-System GitHub repo.
# Usage: npm run sutram:pull            (pulls `main`)
#        npm run sutram:pull -- v1.2.0  (pulls a specific branch/tag)

REPO_URL="https://github.com/maharanapratap0512/Sutram-Eco-System.git"
REF="${1:-main}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HK_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
TARGET_DIR="$HK_ROOT/packages"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/sutram-pull.XXXXXX")"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

echo "[sutram:pull] Fetching 'packages/' from $REPO_URL ($REF)..."
git clone --depth 1 --filter=blob:none --sparse --branch "$REF" "$REPO_URL" "$TMP_DIR/repo"
git -C "$TMP_DIR/repo" sparse-checkout set packages

if [ ! -d "$TMP_DIR/repo/packages" ]; then
  echo "[sutram:pull] ERROR: 'packages/' directory not found in $REF" >&2
  exit 1
fi

COMMIT_SHA="$(git -C "$TMP_DIR/repo" rev-parse HEAD)"
COMMIT_DATE="$(git -C "$TMP_DIR/repo" show -s --format=%ci HEAD)"

mkdir -p "$TARGET_DIR"
rsync -a --delete \
  --exclude='node_modules' \
  --exclude='out-tsc' \
  --exclude='.DS_Store' \
  "$TMP_DIR/repo/packages/" "$TARGET_DIR/"

cat > "$TARGET_DIR/.sutram-version" <<EOF
repo=$REPO_URL
ref=$REF
commit=$COMMIT_SHA
commit_date=$COMMIT_DATE
pulled_at=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
EOF

echo "[sutram:pull] Done! Synced packages/ at commit ${COMMIT_SHA:0:8} ($COMMIT_DATE)"
echo "[sutram:pull] Packages present:"
ls -1 "$TARGET_DIR"
