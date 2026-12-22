# Compatibility

- Targets GNOME 51. Dynamic workspaces are held while a layout is active. GNOME can add a trailing empty workspace. Fixed workspace counts follow the GNOME limit of 36. A review desk may add one temporary workspace. GNOME's primary-only workspace policy may keep secondary windows visible regardless of pinning.
- Saved UUIDs track live windows. After logout the matcher tries title hashes and unique app matches. Browser tabs and terminal commands are app-managed. Ambiguous windows can require manual rearrangement. A stopped app normally launches once. Assign a local document explicitly for supporting apps. No general API guarantees detection of unsaved work.
- Monitor matching uses exact connector, product, serial, logical geometry, primary and scale. A different port or mode may require saving another setup. The extension does not reconfigure monitors. Application size constraints and Wayland placement can affect final geometry.
- Shortcut checks cover known GNOME bindings plus registration failures. Apps may have private shortcuts. Clear individual fields to unassign.
- An automatic switch may be interrupted by a lock or display event. Review results after waking. Undo is limited to the same hardware configuration and surviving windows.
