#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="arm-linux-gnueabihf.2.23"

if command -v zig >/dev/null 2>&1; then
  ZIG_CMD=(zig)
elif python3 -c "import ziglang" >/dev/null 2>&1; then
  ZIG_CMD=(python3 -m ziglang)
else
  echo "zig is required (install with: python3 -m pip install ziglang)" >&2
  exit 1
fi

mkdir -p "$ROOT/libs"
"${ZIG_CMD[@]}" cc -target "$TARGET" -O2 -fPIC -fvisibility=hidden -Wall -Wextra \
  -shared -Wl,-soname,libjsapi_fs.so \
  -I"$ROOT/native/quickjs" \
  "$ROOT/native/fs_plugin.c" \
  -o "$ROOT/libs/libjsapi_fs.so"

SO="$ROOT/libs/libjsapi_fs.so"
readelf -h "$SO" | grep -q 'Machine:.*ARM'
readelf -A "$SO" | grep -q 'Tag_ABI_VFP_args: VFP registers'
GLIBC_MAX="$(readelf -V "$SO" | grep -o 'GLIBC_[0-9.]*' | sort -Vu | tail -1 || true)"
if [ -n "$GLIBC_MAX" ]; then
  GLIBC_VER="${GLIBC_MAX#GLIBC_}"
  if [ "$(printf '%s\n%s\n' "2.23" "$GLIBC_VER" | sort -V | tail -1)" != "2.23" ]; then
    echo "glibc symbol version too new: $GLIBC_MAX" >&2
    exit 1
  fi
fi
readelf --dyn-syms "$SO" | grep -q 'custom_init_jsapis'
echo "Built filesystem JSAPI: libs/libjsapi_fs.so"
