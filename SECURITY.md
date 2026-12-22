# Security

The extension runs in GNOME Shell as the logged-in user. No root privileges are required. Report vulnerabilities privately through GitHub security reporting if available. Avoid attaching personal state or document paths to public issues.

Imported files are size limited and validated. Only recognized layout fields are copied. Document paths are discarded on import. An imported layout can name installed desktop apps. Check those before switching. Never import untrusted files. Trusted app close requests can still lose work if the app does not prompt. Leave automatic closure off unless you have verified the app's behavior.

Treat agent access as permission for the local session bus, not as authentication of a particular agent. Any client with appropriate session bus access can call the interface while enabled. No command execution, direct mutation or silent switching is exposed. Requests require manual approval. A user-approved layout can start apps and open previously assigned files.
