"""Paso 3 (se ejecuta dentro de Blender): convierte cada relieve en un modelo 3D y lo exporta como .glb.
Uso:  blender -b --python 3_modelar.py -- [--vistas] [slug ...]
Lee trabajo/mapas/<slug>.png y .npz  →  escribe trabajo/glb/<slug>.glb  (y trabajo/vistas/<slug>.png con --vistas)
Todos los modelos salen centrados, mirando al frente y con el lado largo de tamaño 1.
"""
import sys, pathlib, math
import bpy, bmesh
import numpy as np

AQUI = pathlib.Path(__file__).resolve().parent
T = AQUI / "trabajo"
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
VISTAS = "--vistas" in args
slugs = [a for a in args if not a.startswith("--")] or sorted(p.stem for p in (T / "mapas").glob("*.npz"))
CARAS = 14000   # triángulos por modelo, aproximadamente

def limpiar():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def modelar(slug):
    limpiar()
    d = np.load(T / "mapas" / f"{slug}.npz")
    z, malla = d["z"], d["malla"]
    gh, gw = z.shape
    lado = max(gw, gh) - 1
    idx = -np.ones((gh, gw), int); idx[malla] = np.arange(malla.sum())
    ys, xs = np.nonzero(malla)
    zc = float((z[malla].max() + z[malla].min()) / 2)
    # Blender: X derecha, Z arriba, y el frente mira hacia -Y
    co = np.stack([(xs - (gw - 1) / 2) / lado, -(z[ys, xs] - zc), ((gh - 1) / 2 - ys) / lado], 1)
    q = malla[:-1, :-1] & malla[:-1, 1:] & malla[1:, :-1] & malla[1:, 1:]
    qy, qx = np.nonzero(q)
    caras = np.stack([idx[qy, qx], idx[qy + 1, qx], idx[qy + 1, qx + 1], idx[qy, qx + 1]], 1)

    me = bpy.data.meshes.new(slug)
    me.from_pydata(co.tolist(), [], caras.tolist())
    uv = me.uv_layers.new(name="UVMap")
    u = xs / (gw - 1); v = 1 - ys / (gh - 1)
    for l in me.loops:
        uv.data[l.index].uv = (u[l.vertex_index], v[l.vertex_index])
    ob = bpy.data.objects.new(slug, me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)

    # Quitar puntos sueltos, aligerar la malla y suavizar
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(me); bm.free()
    tris = len(me.polygons) * 2
    mod = ob.modifiers.new("aligerar", "DECIMATE"); mod.ratio = min(1, CARAS / tris)
    mod.delimit = {"UV"}
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.shade_smooth()

    # Material: la foto como color
    mat = bpy.data.materials.new(slug); mat.use_nodes = True
    nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]
    img = bpy.data.images.load(str(T / "mapas" / f"{slug}.png"))
    tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = .62
    bsdf.inputs["Metallic"].default_value = 0
    mat.use_backface_culling = False
    mat.surface_render_method = "DITHERED"
    me.materials.append(mat)

    (T / "glb").mkdir(exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(T / "glb" / f"{slug}.glb"), export_format="GLB",
                              export_yup=True, export_apply=True, export_image_format="AUTO",
                              export_animations=False, export_cameras=False, export_lights=False)
    print(f"MODELO {slug}: {len(me.polygons)} caras, {len(me.vertices)} puntos", flush=True)
    if VISTAS: vistas(slug, ob)

def vistas(slug, ob):
    """Tres vistas (izquierda, frente, desde arriba a la derecha) para revisar el volumen."""
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE_NEXT"
    sc.eevee.taa_render_samples = 16
    sc.render.resolution_x = sc.render.resolution_y = 420
    sc.render.film_transparent = False
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = .9
    sol = bpy.data.objects.new("sol", bpy.data.lights.new("sol", "SUN")); sol.data.energy = 2.2
    sol.rotation_euler = (math.radians(55), 0, math.radians(-35)); sc.collection.objects.link(sol)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 85
    piv = bpy.data.objects.new("piv", None); sc.collection.objects.link(piv); cam.parent = piv
    cam.location = (0, -3.6, 0); cam.rotation_euler = (math.radians(90), 0, 0)
    sc.view_settings.view_transform = "Standard"
    (T / "vistas").mkdir(exist_ok=True)
    for nombre, (rx, rz) in {"a": (0, -38), "b": (0, 0), "c": (-28, 30)}.items():
        piv.rotation_euler = (math.radians(rx), 0, math.radians(rz))
        sc.render.filepath = str(T / "vistas" / f"{slug}_{nombre}.png")
        bpy.ops.render.render(write_still=True)

for s in slugs:
    modelar(s)
