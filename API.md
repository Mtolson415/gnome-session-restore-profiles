# Session bus API

Bus name `org.gnome.Shell`, object `/org/gnome/Shell/SessionProfiles`, interface `org.gnome.Shell.SessionProfiles`, method `Call(s) → s`. The payload is a JSON string limited to 512 characters.

| Action | Input | Output |
| --- | --- | --- |
| list | {"action":"list"} | Array of id, name, active |
| preview | {"action":"preview","id":"…"} | Matched, stopped, extra and workspace counts |
| request | {"action":"request","id":"…"} | confirmationRequired, never a claim of completion |

The client must handle error objects and the interface being absent. Calls are rejected when locked or while monitors settle. Counts are estimates. No paths, title hashes, window contents or monitor serials are returned. The optional stdio MCP tools use the same action names and take an id for preview and request.

Python example

```python
import json, subprocess
from pathlib import Path
tool = Path.home()/'.local/share/gnome-shell/extensions/session-restore@local/tools/session-profiles'
layouts = json.loads(subprocess.check_output(['/usr/bin/python3', tool, 'list']))
```
