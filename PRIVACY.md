# Privacy

There is no telemetry, external service or network listener. State in the user's XDG state directory includes display connectors, serials, window geometry, application IDs, workspace names, optional document paths and optional title hashes. A hash can reveal a predictable title through guessing. Disable title matching to stop recording new hashes. Existing snapshots, revisions and backups may still contain old information.

The extension uses private file creation and atomic replacement. It stores preferences in GSettings. The files are not encrypted by the extension. Layout previews are schematic. The extension does not capture screen pixels, terminal buffers, clipboard contents or passwords. Repository screenshots were taken separately in a test environment.

Export omits paths, live IDs, title hashes and monitor IDs. It still includes workspace names, app IDs and coordinates. Review these before sharing. Disable the extension before removing state. See RECOVERY.md for locations. Same-user software can generally read these files. The agent API is off by default.

Version 0.3 adds window roles and optional private ChatGPT conversation links. A matching private URL in a ChatGPT title may be captured in local state. Links can also be entered in Preferences. Layout exports remove both fields. Agent responses omit them. Private conversation links can identify a conversation. Treat local backups as sensitive. No browser history or chat body is read.
