"""Local Blender frames and camera-bound Qwen vision negotiation."""
import atexit,base64,json,math,os,subprocess,threading,time,uuid
from pathlib import Path
from urllib.request import Request,build_opener,ProxyHandler
ROOT=Path(__file__).resolve().parent
HOME=ROOT/'runtime-settings'/'live-assembly'
LOCK=threading.Lock();JOBS={}
MAX_ROOM_BYTES=96*1024*1024

def room_bytes(encoded):
    raw=base64.b64decode(encoded,validate=True)
    if len(raw)>MAX_ROOM_BYTES or raw[:8]!=b'glTF\x02\x00\x00\x00' or int.from_bytes(raw[8:12],'little')!=len(raw):
        raise ValueError('Use a complete room GLB under 96 MiB. Saved source works remain unchanged.')
    return raw
def cleanup():
    for j in list(JOBS.values()):
        if j['process'].poll() is None:j['process'].terminate()
atexit.register(cleanup)
def atomic(path,data):
    temp=path.with_name(path.name+'.'+uuid.uuid4().hex+'.tmp');temp.write_text(json.dumps(data),encoding='utf-8')
    for attempt in range(60):
        try:os.replace(temp,path);return
        except PermissionError:
            if attempt==59:raise
            time.sleep(.025)
def job(key):
    if key not in JOBS:raise ValueError('Reconnect this room to Blender.')
    return JOBS[key]
def start(body):
    from blender_mcp import blender_executable
    raw=room_bytes(body['glb'])
    with LOCK:
        if len(JOBS)>=3:raise ValueError('Three Blender rooms are open. Stop a room before connecting another.')
        key=uuid.uuid4().hex;folder=HOME/key;folder.mkdir(parents=True);(folder/'assembly.glb').write_bytes(raw)
        atomic(folder/'room-parts.json',body['parts'])
        log=(folder/'blender.log').open('w',encoding='utf-8')
        process=subprocess.Popen([str(blender_executable()),'--background','--factory-startup','--threads','6','--python',str(ROOT/'blender_live_worker.py'),'--',str(folder)],stdout=log,stderr=subprocess.STDOUT,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0));log.close()
        JOBS[key]={'folder':folder,'process':process,'lock':threading.Lock(),'revision':0,'last':None,'parts':body['parts'],'history':[]}
    return {'job':key,'pid':process.pid}
def frame(body):
    j=job(body['job'])
    with j['lock']:
        if j['process'].poll() is not None:raise ValueError('Blender stopped. Reconnect; inspect runtime-settings/live-assembly for its log.')
        if body.get('glb'):
            raw=room_bytes(body['glb'])
            j['revision']+=1;(j['folder']/('assembly-'+str(j['revision'])+'.glb')).write_bytes(raw);j['parts']=body['parts'];atomic(j['folder']/'room-parts.json',body['parts'])
        phase=float(body.get('phase',0))
        if not math.isfinite(phase):raise ValueError('Invalid camera phase.')
        ident=uuid.uuid4().hex;atomic(j['folder']/('command-'+ident+'.json'),{'id':ident,'phase':phase%1,'revision':j['revision'],'camera':body.get('camera'),'cameras':body.get('cameras',[]),'cameraPaths':body.get('cameraPaths',[])})
        deadline=time.monotonic()+240
        while time.monotonic()<deadline:
            path=j['folder']/('result-'+ident+'.json')
            if path.exists():
                result=json.loads(path.read_text(encoding='utf-8'))
                if result.get('id')==ident:
                    if result.get('error'):raise ValueError(result['error'])
                    j['last']=result;return result
            if j['process'].poll() is not None:raise ValueError('Blender exited during rendering.')
            time.sleep(.1)
        raise ValueError('Blender took more than four minutes to render. Pause and reconnect.')
def image(key,camera):
    if camera not in ('A','B','C','D','E','F'):raise ValueError('Unknown camera.')
    j=job(key)
    if not j['last']:raise ValueError('No Blender frame has been rendered yet.')
    return (j['folder']/(camera+'-'+j['last']['id']+'.jpg')).read_bytes()
def stop(body):
    with LOCK:
        j=job(body['job']);(j['folder']/'stop').touch();j['process'].terminate();del JOBS[body['job']]
    return {'stopped':True}
def models():
    req=Request('http://127.0.0.1:11434/api/tags')
    with build_opener(ProxyHandler({})).open(req,timeout=5) as r:data=json.load(r)
    # Qwen3-VL on the installed Ollama build exhausts the output limit in its thinking channel.
    return [m['name'] for m in data.get('models',[]) if not m['name'].startswith('qwen3-vl')]
SCHEMA={'type':'object','properties':{'statement':{'type':'string'},'decision':{'type':'string','enum':['propose','accept','counter','reject']},'action':{'type':'string','enum':['add','remove','move','scale','rotate','borrow','replace','swap','none']},'source':{'type':'string'},'target':{'type':'string'},'axis':{'type':'string','enum':['x','y','z']},'amount':{'type':'number'}},'required':['statement','decision','action','source','target','axis','amount']}
def discuss(body):
    if body.get('mode')=='museum':
        from museum_council import discuss as museum_discuss
        return museum_discuss(body)
    from council import discuss as run
    return run(body)

def applied(body):
    j=job(body['job']);entries=j['history']
    row=next((r for r in entries if r['id']==body['id']),None)
    if not row:raise ValueError('Unknown dialogue round.')
    row['execution']={'status':str(body.get('status'))[:100],'at':time.time()};atomic(j['folder']/('execution-'+row['id']+'.json'),row);return {'saved':True}


def progress(body):
    j=job(body["job"])
    return j.get("progress",{"turns":[]})
