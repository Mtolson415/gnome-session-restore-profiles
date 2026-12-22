#!/usr/bin/env bash
# Isolated GNOME Shell only. Do not run the probe in a regular desktop session.
set -eu
cd "$(dirname "$0")/.."
glib-compile-schemas --strict schemas
T=$(mktemp -d /tmp/session-test.XXXXXX)
echo "Test files in $T"
d=$T/data/gnome-shell/extensions
mkdir -p "$d/probe@local" "$T/config/glib-2.0/settings" "$T/state" "$T/cache" "$T/home"
ln -s "$PWD" "$d/session-restore@local"
echo '{"name":"Probe","description":"Test only","uuid":"probe@local","shell-version":["51"]}' > "$d/probe@local/metadata.json"
cp tests/switch.py "$T/home/"
cp tests/probe.js "$d/probe@local/extension.js"
printf "%s\n" "[org/gnome/shell]" "enabled-extensions=['session-restore@local','probe@local']" "welcome-dialog-last-shown-version='999'" > "$T/config/glib-2.0/settings/keyfile"
echo '[{"app":"org.gnome.Calculator.desktop","ws":0,"max":false,"rect":[50,100,420,640]},{"app":"org.gnome.TextEditor.desktop","ws":0,"max":false,"rect":[490,100,620,640]}]' > "$T/state/session-restore.json"
env -i TEST_ROOT="$PWD" GSETTINGS_SCHEMA_DIR="$PWD/schemas" GTK_A11Y=none HOME="$T/home" PATH="$PATH" USER="$USER" LANG=C.UTF-8 XDG_DATA_HOME="$T/data" XDG_CONFIG_HOME="$T/config" XDG_STATE_HOME="$T/state" XDG_CACHE_HOME="$T/cache" XDG_RUNTIME_DIR="$T" GSETTINGS_BACKEND=keyfile dbus-run-session -- timeout 55 gnome-shell --headless --wayland --virtual-monitor 1440x960 --virtual-monitor 1280x800 --virtual-monitor 1024x768 --wayland-display test-shell > "$T/log" 2>&1 || test $? -eq 124
python3 tests/verify-session.py "$T/log"
