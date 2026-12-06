#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="arm-linux-gnueabihf.2.23"
if command -v zig >/dev/null 2>&1; then ZIG_CMD=(zig)
elif python3 -c "import ziglang" >/dev/null 2>&1; then ZIG_CMD=(python3 -m ziglang)
else echo "zig is required" >&2; exit 1; fi

# Embed a pinned Mozilla-derived CA bundle. The system curl then uses this
# bundle through --cacert, so X5 does not need a populated /etc/ssl/certs.
CA_URL="https://raw.githubusercontent.com/composer/ca-bundle/024ad1476500f7593a6c08061b1273fd44f35158/res/cacert.pem"
CA_EXPECTED_BLOB="c5818b24d021b6244cdc0ee865f997acd627f4fc"
CA_FILE="$(mktemp)"
CA_HEADER="$ROOT/native/ca_bundle_generated.h"
cleanup() { rm -f "$CA_FILE" "$CA_HEADER"; }
trap cleanup EXIT
curl -fsSL "$CA_URL" -o "$CA_FILE"
CA_ACTUAL_BLOB="$(git hash-object "$CA_FILE")"
if [ "$CA_ACTUAL_BLOB" != "$CA_EXPECTED_BLOB" ]; then
  echo "CA bundle blob mismatch: expected $CA_EXPECTED_BLOB, got $CA_ACTUAL_BLOB" >&2
  exit 1
fi
python3 - "$CA_FILE" "$CA_HEADER" <<'PY'
import json, sys
source, target = sys.argv[1], sys.argv[2]
with open(source, "r", encoding="ascii", newline="") as f:
    lines = f.readlines()
with open(target, "w", encoding="ascii", newline="\n") as f:
    f.write("#ifndef HYPERHTTP_CA_BUNDLE_GENERATED_H\\n#define HYPERHTTP_CA_BUNDLE_GENERATED_H\\n")
    f.write("static const char HYPERHTTP_CA_BUNDLE[] =\\n")
    for line in lines:
        f.write("  " + json.dumps(line) + "\\n")
    f.write(";\\n#endif\\n")
PY

mkdir -p "$ROOT/libs"
"${ZIG_CMD[@]}" cc -target "$TARGET" -O2 -fPIC -fvisibility=hidden -Wall -Wextra -pthread \\
  -shared -Wl,-soname,libjsapi_hyperhttp.so -I"$ROOT/native/quickjs" \\
  "$ROOT/native/http_plugin.c" -o "$ROOT/libs/libjsapi_hyperhttp.so" -pthread
SO="$ROOT/libs/libjsapi_hyperhttp.so"
readelf -h "$SO" | grep -q 'Machine:.*ARM'
readelf -A "$SO" | grep -q 'Tag_ABI_VFP_args: VFP registers'
GLIBC_MAX="$(readelf -V "$SO" | grep -o 'GLIBC_[0-9.]*' | sort -Vu | tail -1 || true)"
if [ -n "$GLIBC_MAX" ]; then
  GLIBC_VER="${GLIBC_MAX#GLIBC_}"
  if [ "$(printf '%s\\n%s\\n' "2.23" "$GLIBC_VER" | sort -V | tail -1)" != "2.23" ]; then
    echo "glibc symbol version too new: $GLIBC_MAX" >&2; exit 1
  fi
fi
readelf --dyn-syms "$SO" | grep -q 'custom_init_jsapis'
echo "Built native HTTP JSAPI with pinned CA bundle: libs/libjsapi_hyperhttp.so"
