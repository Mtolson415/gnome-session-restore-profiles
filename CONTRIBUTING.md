# Development

Run `node tests/model.mjs` with a current Node runtime, then `bash build.sh`. The build requires glib-compile-schemas, zip and unzip.

Use an isolated GNOME 51 Wayland session. Exercise three displays with four workspaces and one display with six. Check a matching layout name, disconnect during countdown, preview and cancel, Review and Undo, locked updates, blocked shortcuts and agent access with the switch off and on. Use only disposable windows and test files. Do not submit real state files or private screenshots.

Run `bash tests/session.sh` with dbus-run-session, Calculator, Text Editor, Python GI, GJS and GNOME 51 installed. The isolated test uses temporary data, not the desktop session. It prints the directory containing screenshots and logs.
