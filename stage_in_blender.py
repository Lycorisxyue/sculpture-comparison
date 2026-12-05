import sys

import bpy
from mathutils import Vector

source, hdr, target = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
scene = bpy.context.scene
meshes = [item for item in scene.objects if item.type == "MESH"]
if not meshes:
    raise ValueError("The assembly has no mesh objects.")

world = bpy.data.worlds.new("Museum HDR")
scene.world = world
world.use_nodes = True
nodes = world.node_tree.nodes
env = nodes.new("ShaderNodeTexEnvironment")
env.image = bpy.data.images.load(hdr, check_existing=True)
world.node_tree.links.new(env.outputs["Color"], nodes.get("Background").inputs["Color"])

bounds = [obj.matrix_world @ Vector(corner) for obj in meshes for corner in obj.bound_box]
lo = Vector(tuple(min(point[axis] for point in bounds) for axis in range(3)))
hi = Vector(tuple(max(point[axis] for point in bounds) for axis in range(3)))
centre = (lo + hi) * .5
span = max(.2, *(hi - lo))
camera_data = bpy.data.cameras.new("Assembly camera")
camera = bpy.data.objects.new("Assembly camera", camera_data)
scene.collection.objects.link(camera)
camera.location = centre + Vector((.23, -2.35, .22)) * span
camera.rotation_euler = (centre - camera.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = camera
scene.render.resolution_x = 1440
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=target, compress=False)

