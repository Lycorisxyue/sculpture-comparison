import os,socket,threading,webbrowser
from pathlib import Path
root=Path(__file__).resolve().parent
required=[root/'archives/Buddhist_Sculpture_Archive/data/catalogue.json',root/'archives/Western_Deity_Archive/data/catalogue.json',root/'static/vendor/package/build/three.module.js']
missing=[str(p.relative_to(root)) for p in required if not p.exists()]
if missing:raise SystemExit('Restore the OneDrive dataset/asset ZIP into this directory first. Missing: '+', '.join(missing))
os.environ['SCULPTURE_PORT']='8859'
import server
server.PORT=8859
try:app=server.ThreadingHTTPServer(('127.0.0.1',8859),server.Handler)
except OSError:raise SystemExit('Port 8859 is already in use. Open http://127.0.0.1:8859/ or close the other project server. No alternate port is chosen.')
print('Sculpture Comparison: http://127.0.0.1:8859/',flush=True)
threading.Timer(.5,webbrowser.open,args=('http://127.0.0.1:8859/',)).start()
try:app.serve_forever()
except KeyboardInterrupt:pass
finally:app.server_close()
