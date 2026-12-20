"""
Turkish Municipal Sanitation Worker (Temizlik Görevlisi) — Articulated Mid-Poly Model
Blender 4.1+ / 5.x (bpy + bmesh) — Three.js & glTF 2.0 ready.

Coordinate System:
  Blender Z-up, Facing -> -Y (Three.js +Z on export_yup=True)
  Ground plane: Z = 0.000 (boots rest cleanly on Z = 0.0)
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

OUTPUT_DIR = r"c:\Users\plvc\Desktop\Claude Games\kamyonsim-anti"
ASSET_DIR = os.path.join(OUTPUT_DIR, "assets", "worker")
os.makedirs(ASSET_DIR, exist_ok=True)


def clear_scene():
    scene = bpy.context.scene
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0


def ensure_collection(name):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def link_obj(obj, col):
    if obj.name not in col.objects:
        col.objects.link(obj)
    return obj


def _merge(dst, src):
    vm = {v: dst.verts.new(v.co) for v in src.verts}
    for f in src.faces:
        try:
            nf = dst.faces.new([vm[v] for v in f.verts])
            nf.material_index = f.material_index
            nf.smooth = f.smooth
        except ValueError:
            pass


def add_box(bm, center, size, mat_idx=0, rot=None, bevel=0.0, segs=1):
    tmp = bmesh.new()
    bmesh.ops.create_cube(tmp, size=1.0, matrix=Matrix.Diagonal((*size, 1.0)))
    if bevel > 0.0:
        bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=bevel, offset_type='OFFSET',
                        segments=segs, profile=0.5, affect='EDGES', clamp_overlap=True)
    xf = Matrix.Translation(Vector(center))
    if rot is not None:
        xf = xf @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.transform(tmp, matrix=xf, verts=tmp.verts)
    for f in tmp.faces:
        f.material_index = mat_idx
    _merge(bm, tmp)
    tmp.free()


def add_cyl(bm, center, r1, r2, depth, segs=16, axis='Z', mat_idx=0, scale=(1, 1, 1), bevel=0.0):
    tmp = bmesh.new()
    bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    if bevel > 0.0:
        cap_edges = [e for e in tmp.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        bmesh.ops.bevel(tmp, geom=cap_edges, offset=bevel, offset_type='OFFSET',
                        segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)
    bmesh.ops.scale(tmp, vec=Vector(scale), verts=tmp.verts)
    if axis == 'X':
        bmesh.ops.rotate(tmp, verts=tmp.verts, cent=(0, 0, 0), matrix=Euler((0, math.pi / 2, 0), 'XYZ').to_matrix())
    elif axis == 'Y':
        bmesh.ops.rotate(tmp, verts=tmp.verts, cent=(0, 0, 0), matrix=Euler((math.pi / 2, 0, 0), 'XYZ').to_matrix())
    bmesh.ops.translate(tmp, verts=tmp.verts, vec=Vector(center))
    for f in tmp.faces:
        f.material_index = mat_idx
    _merge(bm, tmp)
    tmp.free()


def add_sphere(bm, center, radius, u_segs=14, v_segs=10, mat_idx=0, scale=(1, 1, 1)):
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=u_segs, v_segments=v_segs, radius=radius)
    bmesh.ops.scale(tmp, vec=Vector(scale), verts=tmp.verts)
    bmesh.ops.translate(tmp, verts=tmp.verts, vec=Vector(center))
    for f in tmp.faces:
        f.material_index = mat_idx
    _merge(bm, tmp)
    tmp.free()


def make_mesh(name, bm, mats, origin, col, smooth_angle=45.0):
    ox, oy, oz = origin
    bmesh.ops.translate(bm, verts=bm.verts, vec=(-ox, -oy, -oz))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    for m in mats:
        me.materials.append(m)
    bm.to_mesh(me)
    bm.free()

    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    bm2 = bmesh.new()
    bm2.from_mesh(me)
    ang_rad = math.radians(smooth_angle)
    for e in bm2.edges:
        e.smooth = (len(e.link_faces) == 2 and e.calc_face_angle(0.0) <= ang_rad)
    bm2.to_mesh(me)
    bm2.free()

    obj = bpy.data.objects.new(name, me)
    obj.location = Vector(origin)
    link_obj(obj, col)
    mod = obj.modifiers.new("SharpNormals", type='EDGE_SPLIT')
    mod.use_edge_angle = False
    mod.use_edge_sharp = True
    return obj


def _hex(h):
    h = h.lstrip('#')
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
    s2l = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), 1.0)


def make_mat(name, color_hex, metallic=0.0, roughness=0.6, coat=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgba = _hex(color_hex)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    mat.diffuse_color = rgba
    return mat


def parent_clean(child, parent):
    bpy.context.view_layer.update()
    cw = child.matrix_world.translation.copy()
    pw = parent.matrix_world.translation.copy()
    child.parent = parent
    child.matrix_parent_inverse = Matrix.Identity(4)
    child.location = cw - pw
    bpy.context.view_layer.update()


def build_worker():
    clear_scene()
    col = ensure_collection("SanitationWorker")

    # PBR Material Palette
    m_skin = make_mat("Mat_Worker_Skin", "#DBA37C", roughness=0.65)
    m_hair = make_mat("Mat_Worker_Hair", "#261E19", roughness=0.88)
    m_vest = make_mat("Mat_Worker_Vest", "#D4E81E", roughness=0.48)       # High-vis municipal neon yellow-green
    m_refl = make_mat("Mat_Worker_Reflective", "#E5ECF2", metallic=0.80, roughness=0.22)
    m_jacket = make_mat("Mat_Worker_Jacket", "#223040", roughness=0.78)   # Dark navy municipal workwear
    m_pants = make_mat("Mat_Worker_Trousers", "#1D2632", roughness=0.84)
    m_boot = make_mat("Mat_Worker_Boot", "#18191C", roughness=0.85)
    m_glove = make_mat("Mat_Worker_Glove", "#1E2226", roughness=0.88)
    m_cap = make_mat("Mat_Worker_Cap", "#1C3D63", roughness=0.52)         # Navy cap (recolorable in Three.js!)
    m_belt = make_mat("Mat_Worker_Belt", "#16171A", roughness=0.72)
    m_eye = make_mat("Mat_Worker_Eye", "#1B222C", roughness=0.25)

    root = bpy.data.objects.new("Worker_Root", None)
    root.empty_display_type = 'PLAIN_AXES'
    root.empty_display_size = 0.35
    link_obj(root, col)

    # 1. Pelvis (origin at Z = 0.90)
    bm = bmesh.new()
    add_cyl(bm, (0, 0, 0.90), 0.165, 0.155, 0.18, segs=14, mat_idx=0, scale=(1.08, 0.78, 1.0), bevel=0.02)
    add_cyl(bm, (0, 0, 0.975), 0.162, 0.162, 0.045, segs=14, mat_idx=1, scale=(1.10, 0.80, 1.0))
    add_box(bm, (0, -0.132, 0.975), (0.06, 0.018, 0.042), mat_idx=2, bevel=0.004)  # belt buckle
    add_box(bm, (-0.175, 0.02, 0.96), (0.05, 0.08, 0.11), mat_idx=1, bevel=0.008)  # radio pouch
    pelvis = make_mesh("Pelvis", bm, [m_pants, m_belt, m_refl], (0.0, 0.0, 0.90), col)

    # 2. Torso (origin at Z = 0.98) — High-Vis Vest + Reflective Strips + Collar
    bm = bmesh.new()
    # Lower waist to broad athletic shoulders
    add_cyl(bm, (0, 0, 1.22), 0.165, 0.215, 0.48, segs=16, mat_idx=0, scale=(1.06, 0.72, 1.0), bevel=0.025)
    # Dark navy collar
    add_cyl(bm, (0, 0, 1.465), 0.092, 0.085, 0.065, segs=14, mat_idx=2, bevel=0.01)
    # Twin horizontal silver reflective bands wrapping vest
    for sz in (1.10, 1.24):
        add_cyl(bm, (0, 0, sz), 0.192, 0.198, 0.042, segs=16, mat_idx=1, scale=(1.08, 0.75, 1.0))
    # Twin vertical shoulder reflective suspenders (front & back)
    for sx in (-0.105, 0.105):
        add_box(bm, (sx, 0.0, 1.27), (0.042, 0.305, 0.40), mat_idx=1, bevel=0.006)
    # Front zipper seam
    add_box(bm, (0.0, -0.152, 1.22), (0.018, 0.014, 0.44), mat_idx=2)
    torso = make_mesh("Torso", bm, [m_vest, m_refl, m_jacket], (0.0, 0.0, 0.98), col)

    # 3. Head (origin at Z = 1.48) — Sculpted Head + Ears + Nose + Eyes + Municipal Cap
    bm = bmesh.new()
    add_cyl(bm, (0, 0, 1.515), 0.064, 0.058, 0.095, segs=12, mat_idx=0)  # neck
    add_sphere(bm, (0, -0.005, 1.635), 0.112, u_segs=16, v_segs=12, mat_idx=0, scale=(0.90, 0.98, 1.12))  # cranium/jaw
    # Nose & ears
    add_box(bm, (0, -0.112, 1.63), (0.022, 0.028, 0.036), mat_idx=0, bevel=0.006)
    for sx in (-0.10, 0.10):
        add_sphere(bm, (sx, 0.005, 1.635), 0.022, u_segs=8, v_segs=6, mat_idx=0, scale=(0.6, 0.9, 1.3))
    # Eyes & eyebrows (facing -Y)
    for sx in (-0.036, 0.036):
        add_sphere(bm, (sx, -0.102, 1.655), 0.012, u_segs=8, v_segs=6, mat_idx=3)
        add_box(bm, (sx, -0.104, 1.676), (0.032, 0.010, 0.009), mat_idx=1, bevel=0.002)
    # Back/side hair rim
    add_sphere(bm, (0, 0.022, 1.665), 0.106, u_segs=14, v_segs=10, mat_idx=1, scale=(0.92, 0.92, 0.96))
    # Municipal cap dome + front curved visor (facing -Y!)
    add_sphere(bm, (0, 0.0, 1.695), 0.116, u_segs=16, v_segs=10, mat_idx=2, scale=(0.96, 1.02, 0.72))
    add_box(bm, (0, -0.125, 1.692), (0.148, 0.105, 0.018), mat_idx=2, rot=(0.14, 0, 0), bevel=0.006)
    head = make_mesh("Head", bm, [m_skin, m_hair, m_cap, m_eye], (0.0, 0.0, 1.48), col)

    # 4. Articulated Arms (`Shoulder_L/R` -> `Elbow_L/R`)
    arms = {}
    for side, sx in (("L", 1), ("R", -1)):
        # Shoulder origin at (sx*0.235, 0, 1.40)
        sbm = bmesh.new()
        add_sphere(sbm, (sx * 0.235, 0, 1.40), 0.064, u_segs=12, v_segs=8, mat_idx=0)
        add_cyl(sbm, (sx * 0.235, 0, 1.265), 0.048, 0.058, 0.27, segs=12, mat_idx=0, bevel=0.008)
        # Reflective cuff band on upper sleeve
        add_cyl(sbm, (sx * 0.235, 0, 1.22), 0.052, 0.054, 0.035, segs=12, mat_idx=1)
        sh = make_mesh(f"Shoulder_{side}", sbm, [m_jacket, m_refl], (sx * 0.235, 0.0, 1.40), col)

        # Elbow origin at (sx*0.235, 0, 1.13)
        ebm = bmesh.new()
        add_sphere(ebm, (sx * 0.235, 0, 1.13), 0.047, u_segs=10, v_segs=8, mat_idx=0)
        add_cyl(ebm, (sx * 0.235, 0, 1.005), 0.038, 0.046, 0.24, segs=12, mat_idx=0, bevel=0.006)
        # Protective work glove hand + thumb
        add_box(ebm, (sx * 0.235, -0.008, 0.855), (0.052, 0.082, 0.105), mat_idx=1, bevel=0.012, segs=2)
        add_box(ebm, (sx * 0.205, -0.035, 0.865), (0.026, 0.036, 0.052), mat_idx=1, bevel=0.006)
        el = make_mesh(f"Elbow_{side}", ebm, [m_jacket, m_glove], (sx * 0.235, 0.0, 1.13), col)
        arms[side] = (sh, el)

    # 5. Articulated Legs (`Hip_L/R` -> `Knee_L/R`, boot sole sits at EXACT Z = 0.000!)
    legs = {}
    for side, sx in (("L", 1), ("R", -1)):
        # Hip origin at (sx*0.095, 0, 0.86)
        hbm = bmesh.new()
        add_sphere(hbm, (sx * 0.095, 0, 0.86), 0.078, u_segs=12, v_segs=8, mat_idx=0)
        add_cyl(hbm, (sx * 0.095, 0, 0.655), 0.062, 0.078, 0.41, segs=14, mat_idx=0, bevel=0.01)
        hip = make_mesh(f"Hip_{side}", hbm, [m_pants], (sx * 0.095, 0.0, 0.86), col)

        # Knee origin at (sx*0.095, 0, 0.45)
        kbm = bmesh.new()
        add_sphere(kbm, (sx * 0.095, 0, 0.45), 0.062, u_segs=10, v_segs=8, mat_idx=0)
        # Reinforced knee pad
        add_box(kbm, (sx * 0.095, -0.052, 0.445), (0.085, 0.026, 0.105), mat_idx=2, bevel=0.008)
        # Lower trouser shin + reflective ankle stripe
        add_cyl(kbm, (sx * 0.095, 0, 0.275), 0.050, 0.060, 0.35, segs=12, mat_idx=0, bevel=0.008)
        add_cyl(kbm, (sx * 0.095, 0, 0.20), 0.055, 0.056, 0.036, segs=12, mat_idx=1)
        # Heavy steel-toe work boot (sole bottom at EXACT Z = 0.000!)
        add_box(kbm, (sx * 0.095, -0.042, 0.055), (0.098, 0.225, 0.110), mat_idx=2, bevel=0.018, segs=2)
        knee = make_mesh(f"Knee_{side}", kbm, [m_pants, m_refl, m_boot], (sx * 0.095, 0.0, 0.45), col)
        legs[side] = (hip, knee)

    # Assemble clean hierarchy
    parent_clean(pelvis, root)
    parent_clean(torso, pelvis)
    parent_clean(head, torso)
    for side in ("L", "R"):
        sh, el = arms[side]
        parent_clean(sh, torso)
        parent_clean(el, sh)
        hip, kn = legs[side]
        parent_clean(hip, pelvis)
        parent_clean(kn, hip)

    # Verify bounds & tris
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    tot_t = 0
    zmin = 1e9
    zmax = -1e9
    for o in col.objects:
        if o.type == 'MESH':
            eo = o.evaluated_get(dg)
            me = eo.to_mesh()
            me.calc_loop_triangles()
            tot_t += len(me.loop_triangles)
            pts = [o.matrix_world @ Vector(b) for b in o.bound_box]
            zmin = min(zmin, min(p.z for p in pts))
            zmax = max(zmax, max(p.z for p in pts))
            eo.to_mesh_clear()
    print(f"Sanitation Worker built! Total tris: {tot_t} | Z_min={zmin:.4f} | Z_max={zmax:.4f}")

    # Save .blend and export .glb (export_yup=True -> faces +Z!)
    blend_path = os.path.join(ASSET_DIR, "sanitation_worker.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.object.select_all(action='DESELECT')
    for o in col.objects:
        o.select_set(True)
    glb_path = os.path.join(ASSET_DIR, "sanitation_worker.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_normals=True,
        export_texcoords=True,
        export_animations=False,
        export_extras=False,
    )
    print("Exported:", glb_path)


if __name__ == "__main__":
    build_worker()
