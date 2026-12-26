#!/bin/bash
# Builds "Stem Decks.app" for a Mac, on Linux or macOS. Usage: mac/build.sh arm64|x64 [output folder]
# Needs: node with playwright (draws the icon), python3, zip, unzip, curl, and rcodesign (cargo install apple-codesign).
set -euo pipefail
ARCH=$1; OUT=$(mkdir -p "${2:-dist}" && cd "${2:-dist}" && pwd); HERE=$(cd "$(dirname "$0")" && pwd); V=45.8.2
W=$OUT/work-$ARCH; rm -rf "$W"; mkdir -p "$W" "$OUT/cache"; C=$OUT/cache
get(){ [ -f "$C/$1" ] || curl -fsSL -o "$C/$1" "$2"; echo "$3  $C/$1" | sha256sum -c --quiet; }
case $ARCH in
  arm64) SUM=4b70082b29acbb746d1a0d4f20290ca7f988f2c07a29a2082b2b3b88bac79b1e;;
  x64) SUM=5f24b6b10fdc4c40ca1ff4927cc4f7f29a3743f63230a4970d10c282f5b8ab2f;;
esac
get electron-$ARCH.zip https://github.com/electron/electron/releases/download/v$V/electron-v$V-darwin-$ARCH.zip $SUM
get scnet.onnx https://huggingface.co/audiojs/scnet/resolve/e71bcdb42bce1d62b7fae25ba90fcbcf90f73f46/scnet.int8.onnx 98228931494151762a1c4ab1ec7899a894b1f81fd4a509921a9d2f9bacc50845
[ -f "$C/ort.wasm" ] || curl -fsSL https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz | tar xzO package/dist/ort-wasm-simd-threaded.wasm > "$C/ort.wasm"
echo "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d  $C/ort.wasm" | sha256sum -c --quiet
unzip -q "$C/electron-$ARCH.zip" -d "$W"
APP="$W/Stem Decks.app"; mv "$W/Electron.app" "$APP"; R=$APP/Contents/Resources
rm -f "$R/default_app.asar"; cp -R "$HERE/app" "$R/app"; cp "$HERE/../index.html" "$R/app/"; mkdir "$R/app/pack"; cp "$C/scnet.onnx" "$C/ort.wasm" "$R/app/pack/"
mv "$W/LICENSE" "$R/ELECTRON-LICENSE.txt"; mv "$W/LICENSES.chromium.html" "$R/"
node "$HERE/icon.js" "$HERE/icon.svg" "$R/electron.icns"
python3 "$HERE/plist.py" "$APP"
rcodesign sign "$APP" > "$W/sign.log" 2>&1 || { tail -20 "$W/sign.log"; exit 1; }
python3 - "$APP/Contents" <<'P'
import os, plistlib, sys
c = sys.argv[1]; f = plistlib.load(open(c + '/_CodeSignature/CodeResources', 'rb'))['files2']
gone = [n for n in os.listdir(c + '/Frameworks') if 'cdhash' not in f.get('Frameworks/' + n, {})]
if gone: sys.exit('Not covered by the signature: ' + ', '.join(gone))
P
rm -f "$OUT/Stem-Decks-$ARCH.zip"; (cd "$W" && zip -qry9 "$OUT/Stem-Decks-$ARCH.zip" "Stem Decks.app")
ls -l "$OUT/Stem-Decks-$ARCH.zip"
