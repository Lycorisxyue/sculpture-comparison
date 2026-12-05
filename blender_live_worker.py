"""Private, file-based Blender worker. Only the web backend writes commands."""
import bpy, json, math, os, sys, time, traceback
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

folder=Path(sys.argv[sys.argv.index('--')+1]); root=folder.parents[2]
revision=None
def atomic(path,data):
    temp=path.with_suffix('.tmp');temp.write_text(json.dumps(data),encoding='utf-8')
    for attempt in range(60):
        try:os.replace(temp,path);return
        except PermissionError:
            if attempt==59:raise
            time.sleep(.025)
def setup(cmd):
    global revision
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(folder/('assembly-'+str(cmd['revision'])+'.glb' if cmd['revision'] else 'assembly.glb')))
    scene=bpy.context.scene
    scene.render.engine='CYCLES';scene.cycles.samples=4;scene.cycles.use_denoising=True
    scene.render.resolution_x=512;scene.render.resolution_y=320;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=82
    scene.world=bpy.data.worlds.new('White exhibition');scene.world.use_nodes=True
    scene.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.015,.008,.012,1)
    scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.8
    objects=[o for o in scene.objects if o.type=='MESH']
    bounds=[o.matrix_world@Vector(c) for o in objects for c in o.bound_box]
    if not bounds:raise ValueError('No visible sculpture meshes in the exported room.')
    lo=Vector([min(p[a] for p in bounds) for a in range(3)]);hi=Vector([max(p[a] for p in bounds) for a in range(3)])
    centre=(lo+hi)*.5;span=max(1,*(hi-lo));scene['orbit_centre']=list(centre);scene['orbit_span']=span
    bpy.ops.mesh.primitive_plane_add(size=span*40,location=(centre.x,centre.y,lo.z-.025))
    floor=bpy.context.object;floor.name='White gallery floor';mat=bpy.data.materials.new('White matte');mat.diffuse_color=(.025,.012,.018,1);floor.data.materials.append(mat)
    light=bpy.data.lights.new('Gallery soft light','AREA');light.energy=250*span*span;light.shape='DISK';light.size=span*3
    lamp=bpy.data.objects.new('Gallery soft light',light);scene.collection.objects.link(lamp);lamp.location=centre+Vector((span,-span,span*3))
    target=bpy.data.objects.new('Shared observation target',None);scene.collection.objects.link(target);target.location=centre
    for i,name in enumerate('ABCDEF'):
        curve=bpy.data.curves.new('Camera '+name+' motion track','CURVE');curve.dimensions='3D';curve.path_duration=240
        route=next((r['points'] for r in cmd.get('cameraPaths',[]) if r.get('camera')==name),None)
        spline=curve.splines.new('POLY');spline.points.add((len(route) if route else 64)-1)
        for n,p in enumerate(spline.points):
            angle=n/64*math.tau+i*math.pi
            position=centre+Vector((math.cos(angle)*span*.65,math.sin(angle)*span*.65,0));position.z=lo.z+max(1.4,span*.08)+.25*math.sin(angle*2+i)
            if route:
                x,y,z=route[n];position=Vector((x,-z,y))
            p.co=(*position,1)
        spline.use_cyclic_u=True
        track=bpy.data.objects.new('Track '+name,curve);scene.collection.objects.link(track)
        cam=bpy.data.objects.new('Camera '+name,bpy.data.cameras.new('Lens '+name));scene.collection.objects.link(cam);cam.data.lens=48
        aim_target=bpy.data.objects.new('Observation target '+name,None);scene.collection.objects.link(aim_target);aim_target.location=centre
        follow=cam.constraints.new('FOLLOW_PATH');follow.target=track;follow.use_fixed_location=True
        aim=cam.constraints.new('TRACK_TO');aim.target=aim_target;aim.track_axis='TRACK_NEGATIVE_Z';aim.up_axis='UP_Y'
    revision=cmd['revision'];bpy.ops.wm.save_as_mainfile(filepath=str(folder/('Live_Assembly_'+str(revision)+'.blend')))
def capture(cmd):
    if revision!=cmd['revision']:setup(cmd)
    scene=bpy.context.scene;result={'revision':revision,'phase':cmd['phase'],'views':[],'captured_at':time.time()}
    for pose in cmd.get('cameras',[]):
        cam=bpy.data.objects.get('Camera '+pose['camera'])
        if not cam:continue
        for constraint in cam.constraints:constraint.mute=True
        x,y,z=pose['position'];cam.location=(x,-z,y)
        x,y,z=pose['target'];cam.rotation_euler=(Vector((x,-z,y))-cam.location).to_track_quat('-Z','Y').to_euler()
    for name in ([cmd['camera']] if cmd.get('camera') in tuple('ABCDEF') else ('A','B')):
        cam=bpy.data.objects['Camera '+name];cam.constraints[0].offset_factor=cmd['phase']%1
        pose=next((p for p in cmd.get('cameras',[]) if p.get('camera')==name),None)
        if pose:
            for constraint in cam.constraints:constraint.mute=True
            x,y,z=pose['position'];cam.location=(x,-z,y)
            x,y,z=pose['target'];direction=Vector((x,-z,y))-cam.location;cam.rotation_euler=direction.to_track_quat('-Z','Y').to_euler()
        scene.camera=cam;bpy.context.view_layer.update()
        candidates=[o for o in scene.objects if o.type=='MESH' and o.name!='White gallery floor']
        centres=[sum((o.matrix_world@Vector(c) for c in o.bound_box),Vector())/8 for o in candidates]
        if centres:cam.constraints[1].target.location=min(centres,key=lambda p:(p-cam.matrix_world.translation).length)
        bpy.context.view_layer.update()
        visible=[]
        for o in scene.objects:
            ident=o.get('assembly_id')
            if ident:
                meshes=[c for c in [o,*o.children_recursive] if c.type=='MESH']
                coords=[world_to_camera_view(scene,cam,m.matrix_world@Vector(c)) for m in meshes for c in m.bound_box]
                if coords and any(p.z>0 and -.1<p.x<1.1 and -.1<p.y<1.1 for p in coords):visible.append(ident)
        scene.render.filepath=str(folder/(name+'-'+cmd['id']+'.jpg'));start=time.monotonic();bpy.ops.render.render(write_still=True)
        result['views'].append({'camera':name,'visible':visible,'seconds':round(time.monotonic()-start,2),'position':list(cam.matrix_world.translation)})
    result['camera_tracks']=[{'camera':name,'points':len(bpy.data.curves['Camera '+name+' motion track'].splines[0].points)} for name in 'ABCDEF']
    result['camera_positions']={name:list(bpy.data.objects['Camera '+name].location) for name in 'ABCDEF'}
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/('Live_Assembly_'+str(revision)+'.blend')))
    return result
atomic(folder/'ready.json',{'ready':True})
last=None;last_activity=time.monotonic()
while not (folder/'stop').exists():
    if time.monotonic()-last_activity>1800:break
    requests=list(folder.glob('command-*.json'));request=max(requests,key=lambda p:p.stat().st_mtime_ns) if requests else folder/'no-command'
    try:
        if request.exists():
            cmd=json.loads(request.read_text(encoding='utf-8'))
            if cmd['id']!=last:
                last=cmd['id'];last_activity=time.monotonic();data=capture(cmd);atomic(folder/('result-'+last+'.json'),{'id':last,**data})
    except Exception as e:
        atomic(folder/('result-'+last+'.json'),{'id':last,'error':str(e),'trace':traceback.format_exc()[-1200:]})
    time.sleep(.05)
