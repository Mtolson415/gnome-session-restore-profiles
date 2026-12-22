# Recovery

Choose Undo last switch on the same displays to restore positions of surviving windows. Check Review windows for extra windows. The undo record is separate from the three saved revisions. Restore a revision by unlocking the layout and expanding it in Preferences.

If login restoration causes trouble, run `gnome-extensions disable session-restore@local` from the graphical session. Back up the following before changing files.

- ~/.local/share/gnome-shell/extensions/session-restore@local/
- ~/.local/state/session-restore-v2.json
- ~/.local/state/session-restore-profiles.json
- ~/.local/state/session-restore.json

These are default XDG locations. Move the v2 file aside while disabled to reimport the older state on next enable. To revert, restore the prior extension directory and log out and in. Never overwrite a working backup. The old files are read only for migration. Do not publish your local state.
