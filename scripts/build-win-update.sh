#!/usr/bin/env bash
set -euo pipefail

# Build a Windows-ready HisabKitab update archive (.7z) from macOS.
# Usage:
#   npm run build:win
#   npm run build:win -- --skip-ng-build
#   npm run build:win -- --out HisabKitab-update.7z

SKIP_NG_BUILD=false
CUSTOM_OUT=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-ng-build|--no-build)
      SKIP_NG_BUILD=true
      shift
      ;;
    --out)
      if [[ $# -lt 2 ]]; then
        echo "[build:win] ERROR: --out requires a file name or path." >&2
        exit 1
      fi
      CUSTOM_OUT="$2"
      shift 2
      ;;
    -h|--help)
      cat <<'EOF'
Usage: build-win-update.sh [options]

Options:
  --skip-ng-build, --no-build   Skip running Angular production build before packaging
  --out <path>                  Output archive name or path (defaults to HisabKitab/HisabKitab-update-v<version>-win.7z)
  -h, --help                    Show this help message
EOF
      exit 0
      ;;
    *)
      echo "[build:win] ERROR: Unknown argument '$1'" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HK_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PREBUILDS_DIR="$HK_ROOT/win-prebuilds/node_modules"
UPDATES_JSON="$HK_ROOT/frontend/src/assets/updates.json"

# Locate 7-Zip binary (Homebrew sevenzip -> 7zz, or 7z/7za)
SEVENZ_BIN=""
for candidate in 7zz 7z 7za; do
  if command -v "$candidate" >/dev/null 2>&1; then
    SEVENZ_BIN="$(command -v "$candidate")"
    break
  fi
done

if [[ -z "$SEVENZ_BIN" ]]; then
  echo "[build:win] ERROR: 7-Zip CLI (7zz / 7z / 7za) not found. Install via: brew install sevenzip" >&2
  exit 1
fi

# Verify Windows prebuilds exist
if [[ ! -d "$PREBUILDS_DIR/better-sqlite3" ]]; then
  echo "[build:win] ERROR: Windows prebuild folder missing: $PREBUILDS_DIR/better-sqlite3" >&2
  exit 1
fi

# Resolve version from frontend/src/assets/updates.json
APP_VERSION="latest"
if [[ -f "$UPDATES_JSON" ]]; then
  APP_VERSION="$(node -e "
    const fs = require('fs');
    const data = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
    const ver = Array.isArray(data) && data[0] && data[0].version ? String(data[0].version).trim() : 'latest';
    process.stdout.write(ver.replace(/[^a-zA-Z0-9._-]/g, '_'));
  " "$UPDATES_JSON")"
fi

if [[ -n "$CUSTOM_OUT" ]]; then
  case "$CUSTOM_OUT" in
    /*) OUT_PATH="$CUSTOM_OUT" ;;
    *) OUT_PATH="$HK_ROOT/$CUSTOM_OUT" ;;
  esac
else
  OUT_PATH="$HK_ROOT/HisabKitab-update-v${APP_VERSION}-win.7z"
fi

# Step 1: Angular production build (outputs to HisabKitab/dist/)
if [[ "$SKIP_NG_BUILD" == "false" ]]; then
  echo "[build:win] Running Angular production build..."
  (cd "$HK_ROOT/frontend" && npx ng build --configuration production --no-progress)
else
  echo "[build:win] Skipping Angular build (--skip-ng-build)."
fi

# Verify required root artifacts exist before staging
for req_dir in backend dist packages; do
  if [[ ! -d "$HK_ROOT/$req_dir" ]]; then
    echo "[build:win] ERROR: Required directory missing: $HK_ROOT/$req_dir" >&2
    exit 1
  fi
done

for req_file in package.json package-lock.json server.js; do
  if [[ ! -f "$HK_ROOT/$req_file" ]]; then
    echo "[build:win] ERROR: Required file missing: $HK_ROOT/$req_file" >&2
    exit 1
  fi
done

STAGE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/hk-win-update.XXXXXX")"
cleanup() {
  rm -rf "$STAGE_DIR"
}
trap cleanup EXIT

echo "[build:win] Staging update payload in temporary directory..."

# Copy root entry files
cp -f "$HK_ROOT/package.json" "$STAGE_DIR/package.json"
cp -f "$HK_ROOT/package-lock.json" "$STAGE_DIR/package-lock.json"
cp -f "$HK_ROOT/server.js" "$STAGE_DIR/server.js"

# Copy frontend build output (dist/)
rsync -a \
  --exclude='.DS_Store' \
  --exclude='*.log' \
  "$HK_ROOT/dist/" "$STAGE_DIR/dist/"

# Copy Sutram packages/ (excluding local dev/build artifacts)
rsync -a \
  --exclude='.DS_Store' \
  --exclude='node_modules' \
  --exclude='out-tsc' \
  --exclude='playground' \
  --exclude='*.log' \
  "$HK_ROOT/packages/" "$STAGE_DIR/packages/"

# Copy backend/ with symlink dereferencing (-L) so Windows gets real directories
# instead of POSIX symlinks, while excluding macOS sqlite native modules & dev DB.
BACKEND_RSYNC_EXCLUDES=(
  "--exclude=.DS_Store"
  "--exclude=*.log"
  "--exclude=/Database.db"
  "--exclude=/Database.db-*"
  "--exclude=/sutram"
)

for mod_dir in "$PREBUILDS_DIR"/*; do
  if [[ -d "$mod_dir" ]]; then
    mod_name="$(basename "$mod_dir")"
    BACKEND_RSYNC_EXCLUDES+=("--exclude=/node_modules/${mod_name}")
  fi
done

rsync -aL \
  "${BACKEND_RSYNC_EXCLUDES[@]}" \
  "$HK_ROOT/backend/" "$STAGE_DIR/backend/"

# Overlay Windows native modules into staged backend/node_modules/
echo "[build:win] Injecting Windows native node_modules from win-prebuilds..."
mkdir -p "$STAGE_DIR/backend/node_modules"
for mod_dir in "$PREBUILDS_DIR"/*; do
  if [[ -d "$mod_dir" ]]; then
    mod_name="$(basename "$mod_dir")"
    echo "  + backend/node_modules/$mod_name"
    rsync -a --exclude='.DS_Store' "$mod_dir/" "$STAGE_DIR/backend/node_modules/$mod_name/"
  fi
done

# Sanity checks inside staging directory
find "$STAGE_DIR" -name '.DS_Store' -delete

REMAINING_LINKS="$(find "$STAGE_DIR" -type l || true)"
if [[ -n "$REMAINING_LINKS" ]]; then
  echo "[build:win] ERROR: Symlinks remain in staged directory:" >&2
  echo "$REMAINING_LINKS" >&2
  exit 1
fi

if [[ ! -f "$STAGE_DIR/backend/node_modules/better-sqlite3/build/Release/better_sqlite3.node" ]]; then
  echo "[build:win] ERROR: better_sqlite3.node missing in staged backend/node_modules!" >&2
  exit 1
fi

# Create final .7z archive in HisabKitab directory
rm -f "$OUT_PATH"
echo "[build:win] Compressing archive with $SEVENZ_BIN -> $OUT_PATH"
(cd "$STAGE_DIR" && "$SEVENZ_BIN" a -t7z -mx=7 -mmt=on "$OUT_PATH" . >/dev/null)

ARCHIVE_SIZE="$(du -h "$OUT_PATH" | awk '{print $1}')"
echo "[build:win] Done! Created: $OUT_PATH ($ARCHIVE_SIZE)"
