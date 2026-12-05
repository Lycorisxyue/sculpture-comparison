import os, threading, webbrowser
import server as appserver
from server import Handler, ThreadingHTTPServer
base=int(os.environ.get('SCULPTURE_PORT','8845'))
server=None
for port in range(base,base+20):
    try:
        server=ThreadingHTTPServer(('127.0.0.1',port),Handler)
        break
    except OSError:
        continue
if server is None:
    raise RuntimeError('No free local port. Close an older website server and try again.')
appserver.PORT=port
url=f'http://127.0.0.1:{port}/'
print('Sculpture Comparison: '+url,flush=True)
print('Keep this window open. Press Ctrl+C to stop.',flush=True)
threading.Timer(.5,webbrowser.open,args=(url,)).start()
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
finally:
    server.server_close()
