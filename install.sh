#!/bin/bash
# Build and install the production package to the dictionary pen (requires adb).
set -e

# Build native JSAPI modules used by the app.
if [ ! -f libs/libjsapi_hypercredential.so ]; then
  bash native/build-credential-armv7.sh
fi
if [ ! -f libs/libjsapi_fs.so ]; then
  bash native/build-fs-armv7.sh
fi
if [ ! -f libs/libjsapi_hyperhttp.so ]; then
  bash native/build-http-armv7.sh
fi

npm run build:prod
amr_file=$(ls *.amr | head -n1)
base_name="${amr_file%%.*}"

adb push "$amr_file" /userdisk/Favorite/
# Falcon may keep extracted native libs for an existing appid.
# Uninstall the app manually before reinstalling updated native JSAPI modules.
adb shell "miniapp_cli install /userdisk/Favorite/$amr_file"
adb shell "miniapp_cli start $base_name"
rm -f *.amr
