#!/bin/bash
# Tosser on the MacBook. Safe to run again: it updates and keeps the key.
set -euo pipefail
FROM="${TOSSER_FROM:-https://raw.githubusercontent.com/markh1984-spec/WebDevCo/claude/lucid-johnson-gtx574/tosser/mac}"
URL="${TOSSER_URL:-https://tosser-lime.vercel.app}"
DATA="$HOME/Library/Application Support/Tosser"
APP="$HOME/Applications/Tosser.app"
ID="uk.tosser.mac"
AGENT="$HOME/Library/LaunchAgents/$ID.plist"

if ! xcode-select -p >/dev/null 2>&1; then
  xcode-select --install || true
  echo "Apple's free developer tools are needed. Click Install in the window, wait for it to finish, then run this again."
  exit 1
fi

mkdir -p "$DATA" "$HOME/Library/LaunchAgents"
chmod 700 "$DATA"
if [ ! -f "$DATA/config.json" ] || [ -n "${TOSSER_KEY:-}" ]; then
  KEY="${TOSSER_KEY:-}"
  if [ -z "$KEY" ]; then read -r -p "Your photo key: " KEY </dev/tty; fi
  KEY="$(printf '%s' "$KEY" | tr -cd 'A-Za-z0-9_-')"
  (umask 077; printf '{"url":"%s","key":"%s"}\n' "$URL" "$KEY" >"$DATA/config.json")
fi

CODE="$(curl -s -o /dev/null -w '%{http_code}' -H "x-photo-key: $(sed 's/.*"key":"\([^"]*\)".*/\1/' "$DATA/config.json")" "$URL/api/status" || true)"
if [ "$CODE" = 401 ]; then rm "$DATA/config.json"; echo "That key was not accepted. Run this again."; exit 1; fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
if [ -d "$FROM" ]; then cp "$FROM/Tosser.swift" "$WORK/"; else curl -fsSL "$FROM/Tosser.swift" -o "$WORK/Tosser.swift"; fi

# Rebuilding makes macOS ask for photo access again, so only do it when the program changed.
NEW="$(shasum -a 256 <"$WORK/Tosser.swift" | cut -d' ' -f1)"
if [ ! -d "$APP" ] || [ "$(cat "$DATA/version" 2>/dev/null || true)" != "$NEW" ]; then
  echo "Building Tosser..."
  swiftc -O "$WORK/Tosser.swift" -o "$WORK/Tosser"
  rm -rf "$APP"
  mkdir -p "$APP/Contents/MacOS"
  mv "$WORK/Tosser" "$APP/Contents/MacOS/Tosser"
  cat >"$APP/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>$ID</string>
<key>CFBundleName</key><string>Tosser</string>
<key>CFBundleExecutable</key><string>Tosser</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSUIElement</key><true/>
<key>NSPhotoLibraryUsageDescription</key><string>Tosser finds photos taken at your events and sends only those.</string>
</dict></plist>
P
  codesign --force --sign - "$APP"
  printf '%s' "$NEW" >"$DATA/version"
fi

cat >"$AGENT" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>$ID</string>
<key>ProgramArguments</key><array><string>$APP/Contents/MacOS/Tosser</string></array>
<key>StartInterval</key><integer>3600</integer>
<key>RunAtLoad</key><true/>
</dict></plist>
P
touch "$DATA/tosser.log"
BEFORE="$(wc -l <"$DATA/tosser.log")"
launchctl bootout "gui/$(id -u)/$ID" 2>/dev/null || true
for _ in 1 2 3 4 5; do launchctl bootstrap "gui/$(id -u)" "$AGENT" 2>/dev/null && break; sleep 1; done
launchctl print "gui/$(id -u)/$ID" >/dev/null

echo "Started. If your Mac asks about your photos, choose Allow Full Access."
for _ in $(seq "${TOSSER_WAIT:-300}"); do
  LINE="$(tail -n "+$((BEFORE + 1))" "$DATA/tosser.log" | grep -E ' (Done|Stopped)' | tail -1 || true)"
  if [ -n "$LINE" ]; then
    echo "$LINE"
    case "$LINE" in *" Done"*) echo "All set. Tosser now runs by itself every hour."; exit 0 ;; *) exit 1 ;; esac
  fi
  sleep 1
done
echo "Still going: a first run with lots of photos takes a while. It will carry on by itself."
