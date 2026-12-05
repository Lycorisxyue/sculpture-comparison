import json,os,threading,webbrowser,urllib.request,urllib.error,socket
from pathlib import Path
ROOT=Path(__file__).resolve().parent
os.chdir(ROOT)
os.environ.update(SCULPTURE_PORT='8859',PYTHONUTF8='1',HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',YOLO_CONFIG_DIR=str(ROOT/'runtime-settings'))
URL='http://127.0.0.1:8859/'
expected={r['id'] for r in json.loads((ROOT/'COLLECTION_INDEX_54.json').read_text(encoding='utf-8'))['works']}
actual={p.parent.name for p in (ROOT/'user-data/works').glob('*/record.json')}
missing=expected-actual
if missing:raise SystemExit('Missing saved works: '+str(len(missing))+'. Restore user-data from this backup before continuing.')
try:
 with urllib.request.urlopen(URL+'api/studio/works',timeout=5) as r:live=json.load(r)
 if not expected.issubset({r['id'] for r in live}):raise SystemExit('Port 8859 serves another project or an older snapshot. Close that server before starting this package. No data has been overwritten.')
 print('Current project already running; saved works: '+str(len(live)),flush=True);webbrowser.open(URL);raise SystemExit(0)
except (urllib.error.URLError,TimeoutError,ConnectionError):pass
import server
server.PORT=8859
try:app=server.ThreadingHTTPServer(('127.0.0.1',8859),server.Handler)
except OSError:raise SystemExit('Port 8859 is busy. Close the previous project server, then run again. This launcher will not switch to a different browser origin.')
print('Saved works verified: '+str(len(expected))+' / '+URL,flush=True)
print('Keep this window open. Ctrl+C stops the website.',flush=True)
threading.Timer(.7,webbrowser.open,args=(URL,)).start()
try:app.serve_forever()
except KeyboardInterrupt:pass
finally:app.server_close()
