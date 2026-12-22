# Session Restore Profiles

Save a window layout for each desk and switch between named arrangements from the GNOME top bar. Built for GNOME Shell 51 on Wayland.

| Writing | Focus |
| --- | --- |
| ![Choosing a saved profile with overlapping windows](docs/writing.png) | ![Restored side-by-side windows and locked Focus profile](docs/focus.png) |

These screenshots show Calculator and Text Editor in an isolated GNOME Shell 51.2 session. Loading Focus restored the editor to 620 × 640 at (490, 100).

## Install

Download the extension ZIP from [Releases](https://github.com/Mtolson415/gnome-session-restore-profiles/releases). From the download directory run

```sh
gnome-extensions install ./session-restore@local.shell-extension.zip
```

Log out, log in and run `gnome-extensions enable session-restore@local`. This fork shares the original extension ID. If upgrading, back up the original extension directory and state file first, then use the install command with `--force`. A fresh login loads the new JavaScript.

## Set up your desk

1. Connect your monitors and arrange your windows. Open the grid icon on the top bar, type **Docked** and choose **Save as new profile**.
2. Disconnect the monitors. After the display settles, arrange the laptop screen and save **Mobile**.
3. Leave **Automatic switching** enabled. The last profile selected for each configuration loads after a display change. You can create several named layouts for the same screens and choose one under **Load profile**.
4. New profiles start locked. To change one, unlock it, arrange the windows, select **Update current profile**, then lock it again. Unlocking alone never overwrites it.
5. Select **Last session on these displays** to resume the rolling snapshot for that configuration. Snapshots run every minute and skip empty desktops. Turning off automatic switching leaves manual loading and login restoration available.

## Automatic display switching

With two virtual displays active, the Docked profile restored Text Editor to the right screen. Switching back to one display restored the Mobile profile at (60, 200) with a 720 × 500 editor window. Both captures are from GNOME Shell 51.2.

![Docked profile across two displays](docs/docked.png)

![Mobile profile on one display](docs/mobile.png)

## Behavior and limits

- Each configuration includes monitor connectors, product and serial when available, logical bounds, scale and primary display. Changing ports, resolution, scale or arrangement may require selecting a profile again. The extension moves windows without changing your display settings.
- Saved windows include the desktop app ID, workspace, monitor, logical frame, maximized state and fullscreen state. Missing screens fall back to the primary display. Window size constraints and GNOME workspace policies still apply.
- Loading repositions matching windows and starts stopped apps once. Extra windows are left open. Multiple windows of one app match in order. Apps control their own tabs, documents and additional windows. Unsaved work is not backed up.
- Local state lives in `~/.local/state/session-restore-profiles.json` by default. On first use the original `session-restore.json` is read without modifying it. Keep state files private as they include app IDs and display identifiers.

## Credits

Based on [Ruisi Lu's Session Restore](https://github.com/Ruisi-Lu/session-restore). The original MIT license is included.
