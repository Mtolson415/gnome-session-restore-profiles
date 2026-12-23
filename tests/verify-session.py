"""Verify the logs from the isolated GNOME round-trip test."""
import json
import sys
from pathlib import Path

log = Path(sys.argv[1]).read_text()
for event in ['ORDER 0 1','ORDER BACK 3 0','DESK 3 true','DOCK Development 2','SINGLE 0 false','MOBILE Development 60',
              'PREVIEW true','UNDO true','CANCEL true','REVIEW 1','RETURN 0','PREF READY','DONE']:
    assert event in log, event
counts = []
for line in log.splitlines():
    if 'TEST screens ' in line:
        number, raw = line.split('TEST screens ')[1].split(' ',1)
        counts.append((int(number),json.loads(raw)['count']))
assert counts[-2:] == [(3,4),(1,6)],counts
print('GNOME session checks passed')
