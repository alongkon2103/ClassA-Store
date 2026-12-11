"""Probe real HTTPS receiver credentials without sending gameplay or registering any players."""
import json
import sys
import urllib.request
import uuid
from pathlib import Path

config = json.loads(Path(sys.argv[1]).read_text())
receiver = config['receiverConfig']
headers = {'Content-Type': 'application/json', 'User-Agent': 'Tikkies-AFC-API-Check/1.0', 'X-Tikkies-Game': config['gameId'], 'X-Magnet-Key': receiver['BridgeKey'], 'X-Magnet-Session': str(uuid.uuid4())}

def post(path, body):
    request = urllib.request.Request(receiver['BridgeUrl'] + path, json.dumps(body).encode(), headers, method='POST')
    with urllib.request.urlopen(request, timeout=15) as response:
        assert response.status == 200
        return json.load(response)

registered = False
try:
    room = post('/tikkies/room', {'placeId': '102286931543447', 'universeId': '10782028015', 'players': [], 'nativeBusy': False})
    registered = True
    assert room['binding'] is None
    page = post('/tikkies/events', {'acks': [], 'waitMs': 0, 'limit': 100})
    assert page['events'] == [] and page['binding'] is None
    print('PASS public HTTPS: AFC credentials, empty room registration, waiting/poll; no gameplay emitted')
finally:
    if registered:
        post('/tikkies/room/leave', {})
