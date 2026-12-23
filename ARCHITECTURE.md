# Architecture

The Shell extension owns Mutter window operations, the top-bar menu, a display stabilization timer, preview and countdown, pre-switch undo and login placement. Each display key has an independent group of layouts. Exact live UUIDs take precedence over unique title hashes and then unique app IDs. The matching logic lives in model.js alongside migration, validation and revision handling.

store.js reads a versioned private file and uses atomic replacement with entity tags. Preferences run in a separate process. Conflicting edits require a refresh. Only explicit updates add revisions. Periodic snapshots are stored separately. The layout count comes from the workspace manager, excluding the holding desk.

preferences.js builds the GTK4 and Libadwaita pages. options.js and the GSettings schema define the available controls. agent.js exports a restricted session-bus object only while enabled. The CLI and MCP adapter are optional clients.

layout.js contains pure functions for screen labels, matching constraints, distance scoring, private link validation and workspace permutations. Reordering uses Mutter workspace objects for live moves and immutable permutations for saved edits. Groups are within one layout. Labels derive from workspace number and screen position. IDs do not depend on labels.
