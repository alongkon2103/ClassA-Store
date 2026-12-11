"""Run on the VPS after provisioning. Configure only AFC's registry and existing tester preview."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess

GAME = '860be7ea-fb53-4a22-9bf7-f3c3a2f5d4af'
PRIVATE = Path('/home/alongkon/afc-api-private-20261211')
registry = json.loads((PRIVATE / 'AFC-registry.private.json').read_text())
assert registry['id'] == GAME
rows = json.loads(subprocess.check_output(['pm2', 'jlist']))
store = next(p for p in rows if p['name'] == 'AClassStore')['pm2_env']
bridge = next(p for p in rows if p['name'] == 'ac-magnet-bridge')['pm2_env']
assert store['pm_cwd'] == '/var/www/ClassA-Store'
assert Path('/var/www/ClassA-Store/.next').resolve().parent.name == 'ClassA-Store-release-af9fef2da5ef-20261209T083122Z'

def env_value(text, key):
    match = re.search(r'^' + re.escape(key) + r'=(.*)$', text, re.M)
    return match.group(1).strip().strip('"\'') if match else ''

envpaths = [Path('/var/www/ClassA-Store/.env'), Path('/var/www/ClassA-Store-release-af9fef2da5ef-20261209T083122Z/.env')]
originals = {p.resolve(): p.read_text() for p in envpaths}
ids = {GAME}
for text in originals.values():
    ids.update(filter(None, env_value(text, 'TIKKIES_COMING_SOON_PRODUCT_IDS').split(',')))
ids.update(filter(None, store.get('TIKKIES_COMING_SOON_PRODUCT_IDS', '').split(',')))
assert all(re.fullmatch(r'[0-9a-fA-F-]{36}', value) for value in ids)
assert store.get('TIKKIES_TESTER_EMAILS') or any(env_value(t, 'TIKKIES_TESTER_EMAILS') for t in originals.values()), 'No testers configured; refusing to enable an untestable preview'
value = ','.join(sorted(ids))
for index, (path, text) in enumerate(originals.items()):
    backup = PRIVATE / ('store-env-' + str(index) + '.backup')
    if not backup.exists():
        shutil.copy2(path, backup)
        backup.chmod(0o600)
    key = 'TIKKIES_COMING_SOON_PRODUCT_IDS'
    updated = re.sub(r'^' + key + r'=.*$', key + '=' + value, text, flags=re.M) if re.search(r'^' + key + r'=', text, re.M) else text.rstrip() + '\n' + key + '=' + value + '\n'
    path.write_text(updated)

# The running relay keeps its connections. Only insert/update this game's metadata;
# never instantiate TikkiesBridge against the production database (its constructor resets rooms).
database = Path(bridge.get('TIKKIES_DATABASE') or '/var/www/acMagnet/runtime/tikkies.sqlite').resolve()
assert str(database).startswith('/var/www/acMagnet/') and database.is_file()
with sqlite3.connect(database, timeout=15) as db:
    backup = PRIVATE / 'relay-before-afc.sqlite'
    if not backup.exists():
        with sqlite3.connect(backup) as target:
            db.backup(target)
        backup.chmod(0o600)
    others = db.execute('SELECT * FROM tk_games WHERE id<>? ORDER BY id', (GAME,)).fetchall()
    old = db.execute('SELECT place_ids,universe_id,commands,credential_hash FROM tk_games WHERE id=?', (GAME,)).fetchone()
    wanted = (json.dumps(registry['placeIds'], separators=(',', ':')), registry['universeId'], json.dumps(registry['commands'], separators=(',', ':')), registry['credentialHash'])
    assert old is None or old == wanted, 'AFC registry already differs; refusing overwrite'
    db.execute('INSERT INTO tk_games(id,place_ids,universe_id,commands,credential_hash) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING', (GAME, *wanted))
    assert db.execute('SELECT * FROM tk_games WHERE id<>? ORDER BY id', (GAME,)).fetchall() == others

environment = dict(os.environ, TIKKIES_COMING_SOON_PRODUCT_IDS=value)
subprocess.run(['pm2', 'restart', 'AClassStore', '--update-env'], env=environment, check=True, stdout=subprocess.DEVNULL)
subprocess.run(['pm2', 'save'], check=True, stdout=subprocess.DEVNULL)
print(json.dumps({'afcPreviewEnabled': True, 'existingTesterListPreserved': True, 'otherGameRegistrationsUnchanged': True, 'bridgeRestarted': False, 'storeRestarted': True}))
