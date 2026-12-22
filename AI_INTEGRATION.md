# Local AI integration

Enable **Preferences → Controls → Allow local agent requests**. Keep it disabled unless needed. Clients in your desktop session can read the current setup's layout names and IDs and request a preview. Each agent switch requires a click in the GNOME menu. No automatic app closure is attempted for agent requests. Confirming can start applications, open assigned documents and move extra windows to Review.

For DIOS or another local agent use the packaged helper with Python 3 and PyGObject.

```sh
tool="$HOME/.local/share/gnome-shell/extensions/session-restore@local/tools/session-profiles"
python3 "$tool" list
python3 "$tool" preview LAYOUT_ID
python3 "$tool" request LAYOUT_ID
```

For an MCP client, use `/usr/bin/python3` as the command with the absolute helper path and `mcp` as arguments. The helper speaks JSON-RPC over standard input and output. Keep it on the user's session bus. It does not expose a network endpoint. See [API](API.md).
