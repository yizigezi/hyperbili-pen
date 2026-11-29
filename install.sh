#!/bin/bash
# 构建生产包并安装到词典笔（需已连接 adb）
set -e

# Build the credential JSAPI required by the encrypted login vault.
if [ ! -f libs/libjsapi_hypercredential.so ]; then
  bash native/build-credential-armv7.sh
fi

npm run build:prod
amr_file=$(ls *.amr | head -n1)
base_name="${amr_file%%.*}"

adb push "$amr_file" /userdisk/Favorite/
# Falcon may keep an existing native libs/ extraction for the same appid.
# Uninstall the app manually before reinstalling when updating libjsapi_hypercredential.so.
adb shell "miniapp_cli install /userdisk/Favorite/$amr_file"
adb shell "miniapp_cli start $base_name"
rm -f *.amr
