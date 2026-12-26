"""Update only AFC's command registry; no shared bridge restart and no new bindings/events."""
import json
import sys
import sqlite3
from pathlib import Path

folder = Path(sys.argv[1]).resolve()
registry = json.loads((folder / 'AFC-registry.private.json').read_text())
assert registry['id'] == '860be7ea-fb53-4a22-9bf7-f3c3a2f5d4af'
database = Path('/var/www/acMagnet/runtime/tikkies.sqlite')
with sqlite3.connect(database, timeout=15) as db:
    backup = folder / 'relay-before-gacha.sqlite'
    if not backup.exists():
        with sqlite3.connect(backup) as target:
            db.backup(target)
        backup.chmod(0o600)
    db.execute('BEGIN IMMEDIATE')
    previous = db.execute('SELECT place_ids,universe_id,commands,credential_hash FROM tk_games WHERE id=?', (registry['id'],)).fetchone()
    assert previous, 'AFC must already be registered'
    assert json.loads(previous[0]) == registry['placeIds'] and previous[1] == registry['universeId']
    assert previous[3] == registry['credentialHash'], 'Credential differs; do not rotate it here'
    others = db.execute('SELECT * FROM tk_games WHERE id<>? ORDER BY id', (registry['id'],)).fetchall()
    old = json.loads(previous[2])
    old_commands = old if isinstance(old, list) else old['commands']
    assert set(old_commands).issubset(set(registry['commands'])), 'Never remove existing commands'
    commands = registry['commands'] if isinstance(old, list) else dict(old, commands=registry['commands'])
    db.execute('UPDATE tk_games SET commands=? WHERE id=?', (json.dumps(commands, separators=(',', ':')), registry['id']))
    assert db.execute('SELECT * FROM tk_games WHERE id<>? ORDER BY id', (registry['id'],)).fetchall() == others
    db.commit()
print(json.dumps({'afcCommands': registry['commands'], 'otherGameRegistriesUnchanged': True, 'bridgeRestarted': False}))
