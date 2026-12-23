<p align="center"><img src="docs/mark.svg" width="72" alt=""></p>
<h1 align="center">G-Spaces</h1>
<p align="center">Save every workspace. Restore a different layout for each display setup.</p>
<p align="center"><strong>GNOME 51</strong> &nbsp; · &nbsp; v0.3.0 &nbsp; · &nbsp; <a href="https://mtolson415.github.io/gnome-session-restore-profiles/">Interactive gallery</a> &nbsp; · &nbsp; <a href="#install">Install</a> &nbsp; · &nbsp; <a href="https://github.com/Mtolson415/gnome-session-restore-profiles/issues">Report an issue</a></p>

Save a complete GNOME desktop arrangement for each display setup. A **Workstation** can have Development and Study layouts, and **Mobile** can have its own versions with different windows, positions and workspace counts.

[Download the GNOME 51 extension](https://github.com/Mtolson415/gnome-session-restore-profiles/releases/latest) · [Recovery](RECOVERY.md) · [Privacy](PRIVACY.md) · [Agent integration](AI_INTEGRATION.md)

## Quick start

1. Arrange your windows across all workspaces. Open the grid icon in the top bar, type a name like **Development**, then choose **Save new layout**. The first save creates a setup for the connected displays.
2. Undock, arrange the laptop screen and save **Development** there too. Choose another name for a different activity. Change setup names in **Preferences → Layouts**.
3. Reconnect your displays. After five stable seconds, the menu previews the proposed switch for ten seconds. Choose **Switch now** or **Cancel**. A new display change cancels the old countdown. An unfamiliar setup leaves the session alone.
4. To change a layout, turn off **Lock layout**, choose **Update layout**, then lock it again. The last three revisions are in Preferences. Editing a layout never requires enabling shortcuts.

![Three virtual monitors running the Workstation layout](docs/docked.png)

| Single display | Switch preview |
| --- | --- |
| ![Mobile dropdown](docs/mobile.png) | ![Review the proposed switch](docs/confirm.png) |

## Arrange workspaces

Choose **Arrange workspaces** in the grid menu to move or swap the current workspace. Undo the last reorder from the same menu. Live moves leave locked layouts intact. Save a new layout or update an unlocked one to keep the change.

![Moving a workspace on three displays](docs/order.png)

In **Preferences → Layouts**, expand an unlocked layout, then **Workspace order**. Drag a row or use the arrows. You can name, insert, duplicate and transfer desks between unlocked layouts in the same setup. Give several desks a shared group name to move them together. Load the edited layout to apply the new order.

**Window assignments** shows automatic labels such as W1S1 (workspace one, leftmost screen) and I2 for a second instance. These labels change when the saved layout changes. The underlying assignment IDs stay private.

For ChatGPT, the extension accepts an exact private conversation URL when exposed as a window title. If unavailable, you can optionally assign a private chat URL in Preferences. Use an ordinary conversation link, never a public share link. The app decides whether to create a separate window. For Spotify, open Mini Player in Spotify if it is missing. The extension distinguishes its role and dimensions from the main window.

## Install

Download the extension ZIP from Releases and run in its directory

```sh
gnome-extensions install ./session-restore@local.shell-extension.zip
```

Log out and back in, then run `gnome-extensions enable session-restore@local`. Upgrading uses the same UUID as the original. Back up the directory and state files before using `--force`. A fresh login loads the new code.

## Decisions and controls

- Automatic selection tries the same layout name, then the last selection in the destination setup, then its default. The menu shows the selected layout even if the windows have since moved.
- **Restore layout** offers a full switch, layout only, launch only, preview or a single app. Preview waits for confirmation. **Undo** repositions windows still open on the same display setup. It cannot resurrect a closed process or unsaved data.
- **Review windows** keeps unmatched windows available. A normal close request is opt-in for explicitly trusted apps. Review any unsaved changes yourself. Apps shared across a setup or globally stay open. Excluded apps are skipped.
- **Preferences → Layouts** lets you rename, duplicate, delete, export and import layouts. Expand a layout to see a schematic of up to six workspaces and assign an existing local document path to a saved window. Unlock first. Check app IDs before loading an import.
- **Preferences → Switching** controls timers and default behavior. **Apps** controls exclusions, review and local document launching. **Controls** contains optional shortcuts and agent access. Both start off.

![Layout management in native preferences](docs/prefs.png)

## Tested scope

GNOME Shell 51.2 on Wayland, using isolated virtual monitors, Calculator and Text Editor. The screenshots show test data. Hardware docks, app-specific session recovery and all GNOME variants are not certified. See [compatibility](COMPATIBILITY.md).

Based on [Ruisi Lu's Session Restore](https://github.com/Ruisi-Lu/session-restore), MIT licensed. [Architecture](ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Roadmap](ROADMAP.md) · [Changes](CHANGELOG.md)

---

[Michael Tolson](https://github.com/Mtolson415) · [Portfolio](https://miketolson.com/)
