"""
Turkish Municipal 4x2 Vacuum Road Sweeper Truck Generator (Kademe / Erdemli / Albayrak style)
Blender 4.1+ / 5.x (bpy + bmesh) — Three.js & glTF 2.0 ready.

Coordinate System:
  Blender Z-up, Truck Nose -> -Y, Rear -> +Y
  Truck Right (curbside / passenger) -> -X, Truck Left (driver) -> +X
  On glTF export (export_yup=True): Nose -> +Z, Up -> +Y, Right -> -X, Left -> +X
  Ground plane: Z = 0.0 (all tires sit cleanly on Z = 0.0)
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

OUTPUT_DIR = r"c:\Users\plvc\Desktop\Claude Games\kamyonsim-anti"
ASSET_DIR = os.path.join(OUTPUT_DIR, "assets", "sweeper")
os.makedirs(ASSET_DIR, exist_ok=True)


# ==============================================================================
# 0. SCENE RESET & GEOMETRY HELPERS
# ==============================================================================

def clear_scene():
    """Clear all objects and unused data-blocks WITHOUT resetting factory settings/addons."""
    scene = bpy.context.scene
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0


def ensure_collection(name, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj, col=None):
    target = col if col is not None else bpy.context.scene.collection
    if obj.name not in target.objects:
        target.objects.link(obj)
    return obj


def finalize_mesh(obj, smooth_angle_deg=35.0):
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()

    angle_rad = math.radians(smooth_angle_deg)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.edges.ensure_lookup_table()
    for e in bm.edges:
        if len(e.link_faces) == 2:
            e.smooth = (e.calc_face_angle(0.0) <= angle_rad)
        else:
            e.smooth = False
    bm.to_mesh(me)
    bm.free()

    mod = obj.modifiers.new(name="SharpNormals", type='EDGE_SPLIT')
    mod.use_edge_angle = False
    mod.use_edge_sharp = True

    obj.scale = (1.0, 1.0, 1.0)
    me.update()
    return obj


def create_mesh_object(name, bm, mat_list, origin=(0.0, 0.0, 0.0), smooth_angle=35.0, col=None):
    ox, oy, oz = origin
    if ox != 0.0 or oy != 0.0 or oz != 0.0:
        bmesh.ops.translate(bm, verts=bm.verts, vec=(-ox, -oy, -oz))

    me = bpy.data.meshes.new(name)
    for m in mat_list:
        me.materials.append(m)
    bm.to_mesh(me)
    bm.free()

    obj = bpy.data.objects.new(name, me)
    obj.location = Vector((ox, oy, oz))
    link_obj(obj, col)
    finalize_mesh(obj, smooth_angle_deg=smooth_angle)
    return obj


def _merge_bmesh(dst, src):
    vert_map = {v: dst.verts.new(v.co) for v in src.verts}
    for f in src.faces:
        try:
            nf = dst.faces.new([vert_map[v] for v in f.verts])
            nf.material_index = f.material_index
            nf.smooth = f.smooth
        except ValueError:
            pass


def bm_add_box(bm, center, size, mat_idx=0, rot_euler=None, bevel=0.0, bevel_segs=1):
    tmp = bmesh.new()
    sx, sy, sz = size
    bmesh.ops.create_cube(tmp, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if bevel > 0.0:
        bmesh.ops.bevel(
            tmp, geom=list(tmp.edges), offset=bevel, offset_type='OFFSET',
            segments=bevel_segs, profile=0.5, affect='EDGES', clamp_overlap=True,
        )
    xform = Matrix.Translation(Vector(center))
    if rot_euler is not None:
        xform = xform @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.transform(tmp, matrix=xform, verts=tmp.verts)
    for f in tmp.faces:
        f.material_index = mat_idx
    _merge_bmesh(bm, tmp)
    tmp.free()


def bm_add_cyl(bm, center, radius, depth, segments=20, axis='Z', mat_idx=0, rot_euler=None, bevel=0.0, radius2=None):
    tmp = bmesh.new()
    r2 = radius if radius2 is None else radius2
    bmesh.ops.create_cone(
        tmp, cap_ends=True, cap_tris=False, segments=segments,
        radius1=radius, radius2=r2, depth=depth,
    )
    if bevel > 0.0:
        cap_edges = [e for e in tmp.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        bmesh.ops.bevel(
            tmp, geom=cap_edges, offset=bevel, offset_type='OFFSET',
            segments=1, profile=0.5, affect='EDGES', clamp_overlap=True,
        )
    if axis == 'X':
        bmesh.ops.rotate(tmp, verts=tmp.verts, cent=(0, 0, 0), matrix=Euler((0, math.pi / 2, 0), 'XYZ').to_matrix())
    elif axis == 'Y':
        bmesh.ops.rotate(tmp, verts=tmp.verts, cent=(0, 0, 0), matrix=Euler((math.pi / 2, 0, 0), 'XYZ').to_matrix())

    xform = Matrix.Translation(Vector(center))
    if rot_euler is not None:
        xform = xform @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.transform(tmp, matrix=xform, verts=tmp.verts)
    for f in tmp.faces:
        f.material_index = mat_idx
    _merge_bmesh(bm, tmp)
    tmp.free()


def bm_add_tube_between(bm, p1, p2, radius, segments=12, mat_idx=0, radius2=None):
    v1, v2 = Vector(p1), Vector(p2)
    diff = v2 - v1
    length = diff.length
    if length < 1e-5:
        return
    mid = (v1 + v2) * 0.5
    quat = Vector((0, 0, 1)).rotation_difference(diff.normalized())
    tmp = bmesh.new()
    bmesh.ops.create_cone(
        tmp, cap_ends=True, cap_tris=False, segments=segments,
        radius1=radius, radius2=(radius if radius2 is None else radius2), depth=length,
    )
    bmesh.ops.transform(tmp, matrix=Matrix.Translation(mid) @ quat.to_matrix().to_4x4(), verts=tmp.verts)
    for f in tmp.faces:
        f.material_index = mat_idx
    _merge_bmesh(bm, tmp)
    tmp.free()


def bm_add_polyline_tube(bm, points, radius, segments=10, mat_idx=0, ribbed=False, rib_spacing=0.07):
    """Build a smooth or corrugated/ribbed hose along a 3D polyline."""
    if len(points) < 2:
        return
    for i in range(len(points) - 1):
        p1, p2 = Vector(points[i]), Vector(points[i + 1])
        bm_add_tube_between(bm, p1, p2, radius, segments=segments, mat_idx=mat_idx)
        if ribbed:
            diff = p2 - p1
            seg_len = diff.length
            steps = max(1, int(seg_len / rib_spacing))
            quat = Vector((0, 0, 1)).rotation_difference(diff.normalized())
            for s in range(steps):
                t = (s + 0.5) / steps
                pos = p1.lerp(p2, t)
                tmp = bmesh.new()
                bmesh.ops.create_cone(
                    tmp, cap_ends=True, cap_tris=False, segments=segments,
                    radius1=radius * 1.15, radius2=radius * 1.15, depth=rib_spacing * 0.45,
                )
                bmesh.ops.transform(tmp, matrix=Matrix.Translation(pos) @ quat.to_matrix().to_4x4(), verts=tmp.verts)
                for f in tmp.faces:
                    f.material_index = mat_idx
                _merge_bmesh(bm, tmp)
                tmp.free()
    for i in range(1, len(points) - 1):
        tmp = bmesh.new()
        bmesh.ops.create_uvsphere(tmp, u_segments=segments, v_segments=max(6, segments // 2), radius=radius * 1.05)
        bmesh.ops.translate(tmp, verts=tmp.verts, vec=Vector(points[i]))
        for f in tmp.faces:
            f.material_index = mat_idx
        _merge_bmesh(bm, tmp)
        tmp.free()


def bm_add_extruded_profile_x(bm, yz_points, x_min, x_max, mat_idx=0, bevel=0.0, bevel_segs=1):
    tmp = bmesh.new()
    verts = [tmp.verts.new((x_min, y, z)) for (y, z) in yz_points]
    face = tmp.faces.new(verts)
    tmp.normal_update()
    res = bmesh.ops.extrude_face_region(tmp, geom=[face])
    extruded_verts = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(tmp, verts=extruded_verts, vec=(x_max - x_min, 0.0, 0.0))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    if bevel > 0.0:
        bmesh.ops.bevel(
            tmp, geom=list(tmp.edges), offset=bevel, offset_type='OFFSET',
            segments=bevel_segs, profile=0.5, affect='EDGES', clamp_overlap=True,
        )
    for f in tmp.faces:
        f.material_index = mat_idx
    _merge_bmesh(bm, tmp)
    tmp.free()


# ==============================================================================
# 1. PBR MATERIALS (Principled BSDF — glTF 2.0 compatible)
# ==============================================================================

def _hex_to_rgba(hex_str, alpha=1.0):
    h = hex_str.lstrip('#')
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), alpha)


def _make_pbr_mat(name, color_hex, metallic=0.0, roughness=0.5, coat=0.0,
                  specular=0.5, emission_hex=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    rgba = _hex_to_rgba(color_hex, alpha)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = 'BLEND'
    if emission_hex and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = _hex_to_rgba(emission_hex, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    mat.diffuse_color = rgba
    return mat


def _make_chevron_mat(name, c1_hex, c2_hex, stripes=7, roughness=0.32):
    W, H = 256, 256
    img = bpy.data.images.new(name=name + "_Tex", width=W, height=H, alpha=False)
    def h2srgb(h):
        h = h.lstrip('#')
        return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0)
    c1, c2 = h2srgb(c1_hex), h2srgb(c2_hex)
    px = [0.0] * (W * H * 4)
    for y in range(H):
        for x in range(W):
            band = int(((x / W) + (y / H)) * stripes) % 2
            c = c1 if band == 0 else c2
            i = (y * W + x) * 4
            px[i], px[i + 1], px[i + 2], px[i + 3] = c[0], c[1], c[2], 1.0
    img.pixels.foreach_set(px)
    img.pack()

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.06
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    mat.diffuse_color = _hex_to_rgba(c1_hex)
    return mat


def setup_materials():
    m = {}
    m["cab_white"] = _make_pbr_mat("Mat_Cab_White", "#F0F2F5", metallic=0.04, roughness=0.28, coat=0.35, specular=0.5)
    m["hopper_accent"] = _make_pbr_mat("Mat_Hopper_Accent", "#D9DFE6", metallic=0.06, roughness=0.36, coat=0.20)
    m["chassis"] = _make_pbr_mat("Mat_Chassis_Dark", "#1E2124", metallic=0.30, roughness=0.65)
    m["tire"] = _make_pbr_mat("Mat_Tire_Rubber", "#191B1D", metallic=0.0, roughness=0.85)
    m["steel"] = _make_pbr_mat("Mat_Metal_Steel", "#B5BAC0", metallic=0.85, roughness=0.35)
    m["chrome"] = _make_pbr_mat("Mat_Chrome_Piston", "#E2E6EA", metallic=1.0, roughness=0.08)
    m["bristles"] = _make_pbr_mat("Mat_Brush_Bristles", "#222426", metallic=0.0, roughness=0.95)
    m["hose"] = _make_pbr_mat("Mat_Hose_Ribbed", "#1C1E20", metallic=0.05, roughness=0.75)
    m["glass"] = _make_pbr_mat("Mat_Glass_Dark", "#141B21", metallic=0.08, roughness=0.10, specular=0.9, coat=0.40, alpha=0.88)
    m["beacon"] = _make_pbr_mat("Mat_Amber_Beacon", "#FF8C00", metallic=0.05, roughness=0.18, emission_hex="#FF8C00", emission_strength=1.4)
    m["taillight"] = _make_pbr_mat("Mat_Taillight", "#D32F2F", metallic=0.05, roughness=0.20, emission_hex="#D32F2F", emission_strength=0.8)
    m["headlight"] = _make_pbr_mat("Mat_Headlight", "#FFF5DC", metallic=0.05, roughness=0.14, emission_hex="#FFF5DC", emission_strength=1.4)
    m["reflector_yellow"] = _make_pbr_mat("Mat_Reflector_Tape", "#FFB300", metallic=0.05, roughness=0.28, coat=0.30)
    m["chevron"] = _make_chevron_mat("Mat_Chevron_Rear", "#D32F2F", "#FFB300", stripes=7)
    m["municipal_blue"] = _make_pbr_mat("Mat_Accent_Stripe", "#1E88E5", metallic=0.06, roughness=0.32, coat=0.25)
    m["water_blue"] = _make_pbr_mat("Mat_Water_Pipe", "#2196F3", metallic=0.10, roughness=0.45)
    return m


# ==============================================================================
# 2. CHASSIS, AUXILIARY ENGINE HOUSING & WATER TANK
# ==============================================================================

def build_chassis_and_aux(mats, col):
    # --- A. Chassis_Main ---
    bm = bmesh.new()
    # 0=chassis, 1=steel, 2=beacon(amber reflectors), 3=reflector_yellow
    mlist = [mats["chassis"], mats["steel"], mats["beacon"], mats["reflector_yellow"]]

    # Twin longitudinal C-channel steel frame rails (Y = -3.40..+2.60)
    for sx in (-1, 1):
        bm_add_box(bm, (sx * 0.42, -0.40, 0.84), (0.09, 6.00, 0.22), mat_idx=0, bevel=0.01)
        # Upper subframe supporting aux engine & hopper
        bm_add_box(bm, (sx * 0.42, 0.62, 0.99), (0.09, 3.92, 0.08), mat_idx=0, bevel=0.008)

    # Crossmembers
    for cy in (-3.20, -2.20, -1.35, -0.45, 0.55, 1.65, 2.50):
        bm_add_box(bm, (0.0, cy, 0.84), (0.80, 0.10, 0.17), mat_idx=0, bevel=0.008)

    # Front axle beam & leaf springs (Y = -2.20, Z = 0.48)
    bm_add_box(bm, (0.0, -2.20, 0.48), (1.76, 0.10, 0.10), mat_idx=0, bevel=0.01)
    bm_add_cyl(bm, (0.0, -2.08, 0.46), 0.024, 1.68, segments=10, axis='X', mat_idx=0)
    for sx in (-1, 1):
        bm_add_box(bm, (sx * 0.42, -2.20, 0.62), (0.08, 1.05, 0.08), mat_idx=0, bevel=0.006)

    # Rear drive axle + differential pumpkin (Y = +1.65, Z = 0.48)
    bm_add_cyl(bm, (0.0, 1.65, 0.48), 0.085, 1.48, segments=16, axis='X', mat_idx=0)
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=16, v_segments=12, radius=0.21)
    bmesh.ops.translate(tmp, verts=tmp.verts, vec=(0.0, 1.65, 0.48))
    for f in tmp.faces:
        f.material_index = 0
    _merge_bmesh(bm, tmp)
    tmp.free()

    # Drive shaft
    bm_add_tube_between(bm, (0.0, -1.35, 0.66), (0.0, 1.45, 0.50), 0.052, segments=12, mat_idx=0)
    for sx in (-1, 1):
        bm_add_box(bm, (sx * 0.42, 1.65, 0.63), (0.10, 1.22, 0.11), mat_idx=0, bevel=0.008)

    # Fuel tank (left side +X ahead of rear wheel, tucked high enough for brush clearance)
    bm_add_box(bm, (0.82, -0.95, 0.64), (0.50, 0.68, 0.42), mat_idx=1, bevel=0.03, bevel_segs=2)
    for sy in (-1.12, -0.78):
        bm_add_box(bm, (0.82, sy, 0.64), (0.52, 0.045, 0.44), mat_idx=0, bevel=0.004)
    # Battery box + twin air tanks (right side -X behind cab)
    bm_add_box(bm, (-0.82, -1.02, 0.66), (0.46, 0.52, 0.36), mat_idx=0, bevel=0.02)
    bm_add_cyl(bm, (-0.74, -0.58, 0.58), 0.105, 0.48, segments=14, axis='Y', mat_idx=0, bevel=0.012)
    bm_add_cyl(bm, (-0.74, -0.58, 0.78), 0.105, 0.48, segments=14, axis='Y', mat_idx=0, bevel=0.012)

    # Rear curved black mudguards over dual rear wheels (Y = +1.65) + mudflaps
    for sx in (-1, 1):
        x0 = sx * 0.56 if sx > 0 else sx * 1.22
        x1 = sx * 1.22 if sx > 0 else sx * 0.56
        r_in, r_out = 0.55, 0.59
        pts = []
        for i in range(15):
            a = math.radians(-10.0 + 200.0 * (i / 14.0))
            pts.append((1.65 - math.cos(a) * r_out, 0.48 + math.sin(a) * r_out))
        for i in range(14, -1, -1):
            a = math.radians(-10.0 + 200.0 * (i / 14.0))
            pts.append((1.65 - math.cos(a) * r_in, 0.48 + math.sin(a) * r_in))
        bm_add_extruded_profile_x(bm, pts, x0, x1, mat_idx=0, bevel=0.006)
        # Rear mudflap (logo-free)
        bm_add_box(bm, (sx * 0.89, 2.22, 0.33), (0.62, 0.022, 0.42), mat_idx=0, bevel=0.004)

    # Rear steel underrun bumper beam & hopper rear hinge saddles (at Y = 2.52, Z = 1.12)
    bm_add_box(bm, (0.0, 2.66, 0.54), (2.28, 0.11, 0.13), mat_idx=0, bevel=0.01)
    for sx in (-1, 1):
        bm_add_box(bm, (sx * 0.46, 2.60, 0.72), (0.08, 0.12, 0.34), mat_idx=0, bevel=0.006)
        # Hopper pivot saddle bracket
        bm_add_box(bm, (sx * 0.62, 2.52, 1.08), (0.14, 0.20, 0.16), mat_idx=0, bevel=0.008)
        bm_add_cyl(bm, (sx * 0.62, 2.52, 1.12), 0.036, 0.22, segments=12, axis='X', mat_idx=1)

    chassis = create_mesh_object("Chassis_Main", bm, mlist, origin=(0.0, 0.0, 0.0), smooth_angle=35.0, col=col)

    # --- B. Aux_Engine_Housing (Between Cab and Hopper: Y = -1.36..-0.40, Z = 1.02..2.62) ---
    abm = bmesh.new()
    # 0=chassis, 1=steel, 2=cab_white, 3=hose, 4=reflector_yellow
    amlist = [mats["chassis"], mats["steel"], mats["cab_white"], mats["hose"], mats["reflector_yellow"]]
    aux_origin = Vector((0.0, -0.88, 1.72))

    # Main auxiliary diesel engine & vacuum blower shroud box
    bm_add_box(abm, (0.0, -0.88, 1.72), (2.18, 0.92, 1.38), mat_idx=0, bevel=0.03, bevel_segs=2)
    # Upper white/metallic service access cowling hood
    bm_add_box(abm, (0.0, -0.88, 2.46), (2.10, 0.86, 0.24), mat_idx=2, bevel=0.025)
    # Side cooling radiator louver grilles on both sides
    for sx in (-1, 1):
        bm_add_box(abm, (sx * 1.10, -0.88, 1.78), (0.03, 0.68, 0.82), mat_idx=1, bevel=0.006)
        for k in range(7):
            lz = 1.46 + k * 0.105
            bm_add_box(abm, (sx * 1.115, -0.88, lz), (0.025, 0.62, 0.032), mat_idx=0, bevel=0.003)
        # Yellow safety strip along lower aux skirt
        bm_add_box(abm, (sx * 1.105, -0.88, 1.12), (0.015, 0.84, 0.05), mat_idx=4)

    # Centrifugal vacuum blower scroll housing on top-center feeding into hopper
    bm_add_cyl(abm, (0.0, -0.68, 2.66), 0.34, 0.36, segments=20, axis='Y', mat_idx=0, bevel=0.02)
    # Vertical air intake cyclonic filter canister (right side -X)
    bm_add_cyl(abm, (-0.78, -0.88, 2.68), 0.16, 0.44, segments=16, axis='Z', mat_idx=0, bevel=0.015)
    bm_add_cyl(abm, (-0.78, -0.88, 2.94), 0.18, 0.10, segments=16, axis='Z', mat_idx=0, bevel=0.01)
    # Vertical stainless exhaust silencer & curved stack pipe (left side +X)
    bm_add_cyl(abm, (0.86, -1.06, 2.24), 0.11, 0.92, segments=16, axis='Z', mat_idx=1, bevel=0.012)
    bm_add_polyline_tube(abm, [
        (0.86, -1.06, 2.70),
        (0.86, -1.06, 3.04),
        (0.86, -0.94, 3.12),
    ], 0.045, segments=10, mat_idx=1)
    # Flexible blower-to-hopper transfer duct
    bm_add_cyl(abm, (0.0, -0.44, 2.64), 0.22, 0.24, segments=16, axis='Y', mat_idx=3)

    aux_housing = create_mesh_object("Aux_Engine_Housing", abm, amlist, origin=tuple(aux_origin), smooth_angle=35.0, col=col)

    # --- C. Water_Tank_Under (Chassis water tank + plumbing manifolds & valves) ---
    wbm = bmesh.new()
    wmlist = [mats["chassis"], mats["steel"], mats["water_blue"]]
    wt_origin = Vector((0.0, 0.82, 0.92))
    # Main saddle water tank under front/mid hopper
    bm_add_box(wbm, (0.0, 0.82, 0.92), (1.76, 0.64, 0.28), mat_idx=0, bevel=0.025)
    # Side fill cap & manifold valves (right curbside -X)
    bm_add_box(wbm, (-0.96, 0.82, 0.90), (0.16, 0.34, 0.22), mat_idx=1, bevel=0.008)
    for vy in (0.72, 0.82, 0.92):
        bm_add_cyl(wbm, (-1.06, vy, 0.92), 0.028, 0.08, segments=10, axis='X', mat_idx=2)
    # Water feed pipe running forward to spray bar
    bm_add_polyline_tube(wbm, [(-0.82, 0.64, 0.86), (-0.82, -0.35, 0.72), (-0.68, -0.58, 0.42)], 0.022, segments=8, mat_idx=2)

    water_tank = create_mesh_object("Water_Tank_Under", wbm, wmlist, origin=tuple(wt_origin), smooth_angle=35.0, col=col)

    return chassis, aux_housing, water_tank


# ==============================================================================
# 3. WHEELS — SINGLE FRONT, DUAL REAR (`Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`)
# ==============================================================================

def _build_single_tire_bmesh(bm, x_offset, radius=0.48, width=0.28, tire_idx=0, rim_idx=1, hub_idx=2, is_outer_right=False, add_hub=True):
    segs = 28
    r_rim = radius * 0.54
    r_mid = radius * 0.95
    hw = width * 0.5
    profile = [
        (-hw * 0.86, r_rim),
        (-hw * 1.00, r_rim + (radius - r_rim) * 0.38),
        (-hw * 0.98, r_mid),
        (-hw * 0.82, radius),
        (hw * 0.82, radius),
        (hw * 0.98, r_mid),
        (hw * 1.00, r_rim + (radius - r_rim) * 0.38),
        (hw * 0.86, r_rim),
    ]
    tmp = bmesh.new()
    rings = []
    for i in range(segs):
        ang = 2.0 * math.pi * i / segs
        ca, sa = math.cos(ang), math.sin(ang)
        rings.append([tmp.verts.new((x_offset + px, ca * pr, sa * pr)) for (px, pr) in profile])
    n_p = len(profile)
    for i in range(segs):
        r0, r1 = rings[i], rings[(i + 1) % segs]
        for j in range(n_p):
            jn = (j + 1) % n_p
            f = tmp.faces.new([r0[j], r1[j], r1[jn], r0[jn]])
            f.material_index = tire_idx
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    _merge_bmesh(bm, tmp)
    tmp.free()

    bm_add_cyl(bm, (x_offset, 0.0, 0.0), r_rim * 1.02, width * 0.72, segments=24, axis='X', mat_idx=rim_idx, bevel=0.01)
    if add_hub:
        out_dir = -1.0 if is_outer_right else 1.0
        bm_add_cyl(bm, (x_offset + out_dir * (hw * 0.42), 0.0, 0.0), r_rim * 0.42, 0.10, segments=16, axis='X', mat_idx=hub_idx, bevel=0.012)
        bolt_r = r_rim * 0.64
        for k in range(10):
            a = 2.0 * math.pi * k / 10.0
            bm_add_cyl(bm, (x_offset + out_dir * (hw * 0.52), math.cos(a) * bolt_r, math.sin(a) * bolt_r), 0.017, 0.04, segments=6, axis='X', mat_idx=hub_idx)
        vent_r = r_rim * 0.82
        for k in range(6):
            a = 2.0 * math.pi * k / 6.0 + 0.2
            bm_add_cyl(bm, (x_offset + out_dir * (hw * 0.37), math.cos(a) * vent_r, math.sin(a) * vent_r), 0.024, 0.015, segments=8, axis='X', mat_idx=hub_idx)


def build_wheels(mats, col):
    mlist = [mats["tire"], mats["steel"], mats["chassis"]]
    R = 0.48
    Y_FRONT, Y_REAR = -2.20, 1.65
    wheels = {}

    for side, sx in (("FL", 1), ("FR", -1)):
        bm = bmesh.new()
        _build_single_tire_bmesh(bm, 0.0, radius=R, width=0.29, tire_idx=0, rim_idx=1, hub_idx=2,
                                 is_outer_right=(sx < 0), add_hub=True)
        obj = create_mesh_object(f"Wheel_{side}", bm, mlist, origin=(0.0, 0.0, 0.0), smooth_angle=38.0, col=col)
        obj.location = Vector((sx * 1.00, Y_FRONT, R))
        wheels[side] = obj

    for side, sx in (("RL", 1), ("RR", -1)):
        bm = bmesh.new()
        _build_single_tire_bmesh(bm, -sx * 0.15, radius=R, width=0.27, tire_idx=0, rim_idx=1, hub_idx=2,
                                 is_outer_right=(sx < 0), add_hub=False)
        _build_single_tire_bmesh(bm, sx * 0.15, radius=R, width=0.27, tire_idx=0, rim_idx=1, hub_idx=2,
                                 is_outer_right=(sx < 0), add_hub=True)
        bm_add_cyl(bm, (0.0, 0.0, 0.0), R * 0.50, 0.24, segments=20, axis='X', mat_idx=2)
        obj = create_mesh_object(f"Wheel_{side}", bm, mlist, origin=(0.0, 0.0, 0.0), smooth_angle=38.0, col=col)
        obj.location = Vector((sx * 0.90, Y_REAR, R))
        wheels[side] = obj

    return wheels


# ==============================================================================
# 4. CAB-OVER WHITE TRUCK CAB (`Cab_Body`)
# ==============================================================================

def build_cab(mats, col):
    bm = bmesh.new()
    # 0=cab_white, 1=chassis, 2=glass, 3=headlight, 4=beacon(amber), 5=steel, 6=municipal_blue
    mlist = [
        mats["cab_white"], mats["chassis"], mats["glass"],
        mats["headlight"], mats["beacon"], mats["steel"], mats["municipal_blue"],
    ]

    # True arched front wheel well cutout around (Y=-2.20, Z=0.48, r_cut=0.56)
    wy, wz, r_cut = -2.20, 0.48, 0.56
    cab_yz = [
        (-3.54, 0.82),
        (-3.56, 1.54),
        (-3.41, 2.62),
        (-3.22, 2.90),
        (-1.54, 2.92),
        (-1.48, 2.82),
        (-1.48, 0.60),
        (-1.66, 0.60),
    ]
    for i in range(13):
        a = math.radians(12.0 + 156.0 * (i / 12.0))
        cab_yz.append((wy + math.cos(a) * r_cut, wz + math.sin(a) * r_cut))
    cab_yz.append((-2.82, 0.60))
    cab_yz.append((-3.38, 0.60))
    bm_add_extruded_profile_x(bm, cab_yz, -1.16, 1.16, mat_idx=0, bevel=0.045, bevel_segs=2)

    # Inner dark wheel well housing & flush rubber arch trim + front mudflap
    for sx in (-1, 1):
        in_x0 = sx * 0.72 if sx > 0 else sx * 1.15
        in_x1 = sx * 1.15 if sx > 0 else sx * 0.72
        liner_pts = []
        for i in range(13):
            a = math.radians(8.0 + 164.0 * (i / 12.0))
            liner_pts.append((wy + math.cos(a) * 0.595, wz + math.sin(a) * 0.595))
        for i in range(12, -1, -1):
            a = math.radians(8.0 + 164.0 * (i / 12.0))
            liner_pts.append((wy + math.cos(a) * 0.545, wz + math.sin(a) * 0.545))
        bm_add_extruded_profile_x(bm, liner_pts, in_x0, in_x1, mat_idx=1, bevel=0.004)

        x0 = sx * 1.14 if sx > 0 else sx * 1.205
        x1 = sx * 1.205 if sx > 0 else sx * 1.14
        flare_pts = []
        for i in range(13):
            a = math.radians(8.0 + 164.0 * (i / 12.0))
            flare_pts.append((wy + math.cos(a) * 0.615, wz + math.sin(a) * 0.615))
        for i in range(12, -1, -1):
            a = math.radians(8.0 + 164.0 * (i / 12.0))
            flare_pts.append((wy + math.cos(a) * 0.555, wz + math.sin(a) * 0.555))
        bm_add_extruded_profile_x(bm, flare_pts, x0, x1, mat_idx=1, bevel=0.008)
        bm_add_box(bm, (sx * 0.98, -1.62, 0.40), (0.33, 0.022, 0.34), mat_idx=1, bevel=0.003)

    # Front bumper (Y = -3.64..-3.36)
    bm_add_box(bm, (0.0, -3.51, 0.65), (2.36, 0.28, 0.38), mat_idx=0, bevel=0.032, bevel_segs=2)
    bm_add_box(bm, (0.0, -3.58, 0.47), (2.30, 0.20, 0.09), mat_idx=1, bevel=0.014)
    bm_add_box(bm, (0.0, -3.645, 0.62), (1.04, 0.045, 0.19), mat_idx=1, bevel=0.01)
    bm_add_box(bm, (0.0, -3.668, 0.62), (0.50, 0.015, 0.11), mat_idx=0, bevel=0.003)  # blank plate

    # Headlights + amber signals + fog lights
    for sx in (-1, 1):
        bm_add_box(bm, (sx * 0.88, -3.64, 0.68), (0.44, 0.055, 0.18), mat_idx=1, bevel=0.01)
        bm_add_box(bm, (sx * 0.83, -3.662, 0.68), (0.29, 0.028, 0.135), mat_idx=3, bevel=0.005)
        bm_add_box(bm, (sx * 1.04, -3.654, 0.68), (0.11, 0.036, 0.135), mat_idx=4, bevel=0.005)
        bm_add_box(bm, (sx * 0.86, -3.658, 0.52), (0.16, 0.024, 0.07), mat_idx=3, bevel=0.004)
        bm_add_box(bm, (sx * 1.172, -1.65, 1.15), (0.024, 0.11, 0.046), mat_idx=4, bevel=0.004)

    # Front radiator grille (clean, NO brand logo)
    bm_add_box(bm, (0.0, -3.562, 1.22), (1.82, 0.045, 0.54), mat_idx=1, bevel=0.016)
    for k in range(5):
        bm_add_box(bm, (0.0, -3.588, 1.02 + k * 0.10), (1.72, 0.025, 0.036), mat_idx=1, bevel=0.004)
    for sx in (-1, 1):
        bm_add_box(bm, (sx * 1.08, -3.55, 1.26), (0.12, 0.055, 0.52), mat_idx=1, bevel=0.01)

    # Flush raked windshield (negative X rotation matches exact cab slope!)
    ws_angle = -math.atan2(3.56 - 3.41, 2.62 - 1.54)
    ws_y, ws_z = -3.485, 2.08
    bm_add_box(bm, (0.0, ws_y - 0.012, ws_z), (2.14, 0.044, 0.94), mat_idx=1, rot_euler=(ws_angle, 0, 0), bevel=0.012)
    bm_add_box(bm, (0.0, ws_y - 0.028, ws_z), (2.02, 0.028, 0.83), mat_idx=2, rot_euler=(ws_angle, 0, 0), bevel=0.006)
    # Wipers resting flush on glass
    for wx in (-0.48, 0.36):
        bm_add_tube_between(bm, (wx, -3.575, 1.63), (wx + 0.25, -3.528, 1.95), 0.011, segments=6, mat_idx=1)
        bm_add_box(bm, (wx + 0.26, -3.532, 1.96), (0.50, 0.016, 0.022), mat_idx=1, rot_euler=(ws_angle, 0.12, 0))
    # Sun visor & clearance markers
    bm_add_box(bm, (0.0, -3.50, 2.70), (2.22, 0.23, 0.085), mat_idx=1, rot_euler=(0.30, 0, 0), bevel=0.014)
    for sx in (-1, 1):
        bm_add_box(bm, (sx * 0.92, -3.36, 2.90), (0.10, 0.06, 0.042), mat_idx=4, bevel=0.005)

    # Side windows, door handles & clean non-overlapping entry steps
    for sx in (-1, 1):
        wx = sx * 1.158
        bm_add_box(bm, (wx, -2.54, 2.08), (0.035, 1.46, 0.82), mat_idx=1, bevel=0.01)
        bm_add_box(bm, (wx + sx * 0.012, -2.54, 2.08), (0.022, 1.36, 0.72), mat_idx=2, bevel=0.005)
        bm_add_box(bm, (wx + sx * 0.018, -2.93, 2.08), (0.020, 0.035, 0.76), mat_idx=1)
        bm_add_box(bm, (sx * 1.175, -1.84, 1.44), (0.04, 0.18, 0.052), mat_idx=1, bevel=0.008)
        # Entry steps ahead of front wheel arch (Y = -3.30..-2.94)
        bm_add_box(bm, (sx * 1.11, -3.10, 0.68), (0.14, 0.34, 0.28), mat_idx=1, bevel=0.008)
        bm_add_box(bm, (sx * 1.13, -3.10, 0.56), (0.13, 0.30, 0.022), mat_idx=5, bevel=0.003)
        bm_add_box(bm, (sx * 1.13, -3.10, 0.78), (0.13, 0.30, 0.022), mat_idx=5, bevel=0.003)
        # Side mirrors
        bm_add_polyline_tube(bm, [
            (sx * 1.15, -3.18, 2.44), (sx * 1.34, -3.22, 2.44),
            (sx * 1.34, -3.22, 1.84), (sx * 1.15, -3.18, 1.84),
        ], 0.014, segments=8, mat_idx=1)
        bm_add_box(bm, (sx * 1.35, -3.23, 2.24), (0.055, 0.16, 0.35), mat_idx=1, bevel=0.012)
        bm_add_box(bm, (sx * 1.35, -3.145, 2.24), (0.042, 0.012, 0.31), mat_idx=5)
        bm_add_box(bm, (sx * 1.35, -3.23, 1.94), (0.055, 0.15, 0.16), mat_idx=1, bevel=0.01)
        bm_add_box(bm, (sx * 1.35, -3.148, 1.94), (0.042, 0.012, 0.13), mat_idx=5)

    # Kerbside (-X) blind-spot mirror + front-view mirror
    bm_add_polyline_tube(bm, [(-1.14, -2.58, 2.62), (-1.29, -2.58, 2.58)], 0.011, segments=8, mat_idx=1)
    bm_add_box(bm, (-1.30, -2.58, 2.54), (0.08, 0.23, 0.11), mat_idx=1, rot_euler=(0, 0.45, 0), bevel=0.01)
    bm_add_polyline_tube(bm, [(-1.08, -3.40, 2.70), (-1.23, -3.62, 2.68)], 0.011, segments=8, mat_idx=1)
    bm_add_box(bm, (-1.23, -3.64, 2.64), (0.19, 0.10, 0.13), mat_idx=1, rot_euler=(0.45, 0, -0.3), bevel=0.01)

    return create_mesh_object("Cab_Body", bm, mlist, origin=(0.0, 0.0, 0.0), smooth_angle=35.0, col=col)


# ==============================================================================
# 5. UNDER-CHASSIS SWEEPER MECHANISM (`Sweeper_Assembly`)
# ==============================================================================

def build_sweeper_assembly(mats, col):
    parts = {}
    ASM_ORIGIN = Vector((0.0, 0.18, 0.56))
    asm_empty = bpy.data.objects.new("Sweeper_Assembly", None)
    asm_empty.empty_display_type = 'ARROWS'
    asm_empty.empty_display_size = 0.40
    asm_empty.location = ASM_ORIGIN
    link_obj(asm_empty, col)
    parts["Sweeper_Assembly"] = asm_empty

    # --- A. Side Gutter Brush Arms & Rotary Gutter Brushes (`Brush_Arm_L/R`, `Gutter_Brush_L/R`) ---
    for side, sx in (("L", 1), ("R", -1)):
        arm_origin = Vector((sx * 0.72, 0.02, 0.54))
        abm = bmesh.new()
        amlist = [mats["chassis"], mats["steel"], mats["chrome"], mats["reflector_yellow"]]
        # Chassis hinge bracket & pivot pin
        bm_add_cyl(abm, arm_origin, 0.042, 0.24, segments=12, axis='Z', mat_idx=0)
        # Parallel linkage arms extending forward-outward to gutter brush center
        b_center = Vector((sx * 1.06, -0.34, 0.34))
        bm_add_tube_between(abm, arm_origin + Vector((0, 0, 0.06)), b_center + Vector((0, 0, 0.12)), 0.032, segments=10, mat_idx=0)
        bm_add_tube_between(abm, arm_origin + Vector((0, 0, -0.06)), b_center + Vector((0, 0, 0.02)), 0.032, segments=10, mat_idx=0)
        # Hydraulic swing/lift actuator cylinder + chrome rod
        p1 = arm_origin + Vector((-sx * 0.12, -0.14, 0.14))
        p2 = arm_origin.lerp(b_center, 0.65) + Vector((0, 0, 0.08))
        pm = p1.lerp(p2, 0.55)
        bm_add_tube_between(abm, p1, pm, 0.032, segments=10, mat_idx=0)
        bm_add_tube_between(abm, pm, p2, 0.018, segments=10, mat_idx=2)
        # Yellow safety bumper guard on outer brush head
        bm_add_box(abm, b_center + Vector((sx * 0.08, -0.10, 0.16)), (0.34, 0.06, 0.08), mat_idx=3, bevel=0.008)
        parts[f"Brush_Arm_{side}"] = create_mesh_object(
            f"Brush_Arm_{side}", abm, amlist, origin=tuple(arm_origin), smooth_angle=35.0, col=col
        )

        # Rotary Gutter Brush (origin at exact brush spin center -> rotates around Z!)
        brush_origin = Vector((sx * 1.06, -0.34, 0.24))
        bbm = bmesh.new()
        bmlist = [mats["bristles"], mats["steel"], mats["chassis"]]
        # Hydraulic spin motor hub on top
        bm_add_cyl(bbm, (brush_origin.x, brush_origin.y, brush_origin.z + 0.14), 0.085, 0.16, segments=14, axis='Z', mat_idx=2, bevel=0.01)
        # Circular steel bristle dish plate
        bm_add_cyl(bbm, (brush_origin.x, brush_origin.y, brush_origin.z + 0.04), 0.30, 0.045, segments=22, axis='Z', mat_idx=1, bevel=0.008)
        # Splayed 3D bristle skirt (conical core + 24 discrete angled bristle tufts for crisp texture!)
        bm_add_cyl(bbm, (brush_origin.x, brush_origin.y, brush_origin.z - 0.08), 0.39, 0.20, segments=24, axis='Z', mat_idx=0, radius2=0.29)
        for k in range(24):
            ang = 2.0 * math.pi * k / 24.0
            p_top = Vector((brush_origin.x + math.cos(ang) * 0.28, brush_origin.y + math.sin(ang) * 0.28, brush_origin.z + 0.02))
            p_bot = Vector((brush_origin.x + math.cos(ang) * 0.41, brush_origin.y + math.sin(ang) * 0.41, brush_origin.z - 0.18))
            bm_add_tube_between(bbm, p_top, p_bot, 0.022, segments=5, mat_idx=0)
        parts[f"Gutter_Brush_{side}"] = create_mesh_object(
            f"Gutter_Brush_{side}", bbm, bmlist, origin=tuple(brush_origin), smooth_angle=35.0, col=col
        )

    # --- B. Center_Roller_Brush (Wide cylindrical broom under chassis, spins around X!) ---
    roller_origin = Vector((0.0, 0.28, 0.24))
    rbm = bmesh.new()
    rmlist = [mats["bristles"], mats["steel"], mats["chassis"]]
    # Central steel drive shaft & end bearing plates
    bm_add_cyl(rbm, roller_origin, 0.065, 1.62, segments=16, axis='X', mat_idx=1)
    for sx in (-1, 1):
        bm_add_cyl(rbm, (sx * 0.78, roller_origin.y, roller_origin.z), 0.16, 0.04, segments=18, axis='X', mat_idx=2)
    # Bristle core cylinder + 12 longitudinal bristle ridges so spin is unmistakably visible!
    bm_add_cyl(rbm, roller_origin, 0.175, 1.48, segments=20, axis='X', mat_idx=0)
    for k in range(12):
        ang = 2.0 * math.pi * k / 12.0
        ry = roller_origin.y + math.cos(ang) * 0.185
        rz = roller_origin.z + math.sin(ang) * 0.185
        bm_add_box(rbm, (0.0, ry, rz), (1.46, 0.042, 0.042), mat_idx=0, rot_euler=(ang, 0, 0), bevel=0.005)
    parts["Center_Roller_Brush"] = create_mesh_object(
        "Center_Roller_Brush", rbm, rmlist, origin=tuple(roller_origin), smooth_angle=35.0, col=col
    )

    # --- C. Suction_Nozzle (Wide vacuum pickup hood + rubber skirts + caster wheels + ribbed flex hose) ---
    noz_origin = Vector((0.0, 0.74, 0.26))
    nbm = bmesh.new()
    nmlist = [mats["chassis"], mats["hose"], mats["steel"], mats["tire"]]
    # Twin curbside/wide vacuum pickup hoods (right -X primary + left +X secondary)
    for sx in (-1, 1):
        nx = sx * 0.68
        # Heavy steel vacuum intake hood
        bm_add_box(nbm, (nx, 0.74, 0.26), (0.64, 0.36, 0.22), mat_idx=0, bevel=0.018)
        # Bottom thick rubber drag flaps / skirts
        bm_add_box(nbm, (nx, 0.74, 0.11), (0.68, 0.40, 0.10), mat_idx=1, bevel=0.006)
        # Two small support caster wheels behind nozzle
        for cx in (-0.22, 0.22):
            bm_add_cyl(nbm, (nx + cx, 0.96, 0.12), 0.085, 0.06, segments=14, axis='X', mat_idx=3)
            bm_add_box(nbm, (nx + cx, 0.92, 0.22), (0.07, 0.12, 0.14), mat_idx=2, bevel=0.004)
        # Thick ribbed flexible vacuum hose curving up from nozzle into hopper underside
        bm_add_polyline_tube(nbm, [
            (nx, 0.74, 0.36),
            (nx * 0.88, 0.82, 0.62),
            (nx * 0.74, 0.90, 0.88),
            (nx * 0.68, 0.92, 1.06),
        ], 0.105, segments=12, mat_idx=1, ribbed=True, rib_spacing=0.065)
    # Cross tie bar linking the suction nozzles
    bm_add_box(nbm, (0.0, 0.74, 0.34), (1.36, 0.08, 0.07), mat_idx=0, bevel=0.008)
    parts["Suction_Nozzle"] = create_mesh_object(
        "Suction_Nozzle", nbm, nmlist, origin=tuple(noz_origin), smooth_angle=35.0, col=col
    )

    # --- D. Water_Spray_Bar (Front dust-suppression manifold bar + nozzles) ---
    sb_origin = Vector((0.0, -0.68, 0.36))
    sbm = bmesh.new()
    smlist = [mats["steel"], mats["water_blue"], mats["chassis"]]
    bm_add_cyl(sbm, sb_origin, 0.022, 2.08, segments=12, axis='X', mat_idx=0)
    for k in range(8):
        nx = -0.92 + k * (1.84 / 7.0)
        bm_add_cyl(sbm, (nx, -0.71, 0.34), 0.014, 0.06, segments=8, axis='Y', mat_idx=1, rot_euler=(-0.35, 0, 0))
    for sx in (-1, 1):
        bm_add_box(sbm, (sx * 0.64, -0.62, 0.44), (0.04, 0.14, 0.18), mat_idx=2, bevel=0.004)
    parts["Water_Spray_Bar"] = create_mesh_object(
        "Water_Spray_Bar", sbm, smlist, origin=tuple(sb_origin), smooth_angle=35.0, col=col
    )

    return parts


# ==============================================================================
# 6. TIPPING VACUUM HOPPER, TAILGATE, REAR SUCTION HOSE, REEL & BEACONS
# ==============================================================================

def build_hopper_and_rear(mats, col):
    parts = {}

    # Hopper Rear Hinge Pivot at (0.0, 2.52, 1.12) -> Negative X rotation tips front of hopper UP!
    HINGE_POS = Vector((0.0, 2.52, 1.12))
    hinge_empty = bpy.data.objects.new("Hopper_Hinge_Pivot", None)
    hinge_empty.empty_display_type = 'ARROWS'
    hinge_empty.empty_display_size = 0.45
    hinge_empty.location = HINGE_POS
    link_obj(hinge_empty, col)
    parts["Hopper_Hinge_Pivot"] = hinge_empty

    # --- A. Hopper_Body (Thick-walled hollow tipping debris hopper with clean UV decal panels) ---
    hbm = bmesh.new()
    # 0=cab_white, 1=hopper_accent, 2=chassis, 3=steel, 4=reflector_yellow, 5=municipal_blue
    hmlist = [mats["cab_white"], mats["hopper_accent"], mats["chassis"], mats["steel"], mats["reflector_yellow"], mats["municipal_blue"]]

    y0, y1 = -0.34, 2.52
    y_mid = (y0 + y1) * 0.5
    h_len = y1 - y0
    z_bot, z_top = 1.06, 2.94
    z_mid = (z_bot + z_top) * 0.5
    h_ht = z_top - z_bot
    hw = 1.20
    wt = 0.09

    # Thick hollow shell (open at rear Y = +2.52 so opening tailgate reveals real interior!)
    bm_add_box(hbm, (0.0, y_mid, z_bot + 0.055), (hw * 2, h_len, 0.11), mat_idx=0, bevel=0.015)  # floor
    bm_add_box(hbm, (0.0, y_mid, z_top - 0.05), (hw * 2 - 0.08, h_len, 0.10), mat_idx=0, bevel=0.025)  # roof crown
    bm_add_box(hbm, (0.0, y0 + 0.055, z_mid), (hw * 2, 0.11, h_ht), mat_idx=0, bevel=0.02)  # front bulkhead
    for sx in (-1, 1):
        bm_add_box(hbm, (sx * (hw - wt * 0.5), y_mid, z_mid), (wt, h_len, h_ht - 0.12), mat_idx=0, bevel=0.015)

    # Interior dark steel wear floor
    bm_add_box(hbm, (0.0, y_mid + 0.04, z_bot + 0.118), (2.16, h_len - 0.14, 0.02), mat_idx=2)

    # Characteristic structural vertical stiffeners & horizontal pressed-steel side creases
    for ry in (-0.28, 2.46):
        for sx in (-1, 1):
            bm_add_box(hbm, (sx * 1.215, ry, z_mid), (0.05, 0.11, h_ht), mat_idx=1, bevel=0.008)
        bm_add_box(hbm, (0.0, ry, z_top + 0.01), (2.42, 0.11, 0.05), mat_idx=1, bevel=0.008)

    # Clean 0-1 UV side decal panels on both sides (NO logos/text) + upper/lower crease bars + yellow safety tape
    uv_layer = hbm.loops.layers.uv.new("UVMap")
    for sx in (-1, 1):
        # Upper & lower pressed-steel horizontal side crease bars
        bm_add_box(hbm, (sx * 1.212, y_mid, z_top - 0.14), (0.038, h_len - 0.06, 0.09), mat_idx=1, bevel=0.008)
        bm_add_box(hbm, (sx * 1.212, y_mid, z_bot + 0.10), (0.038, h_len - 0.06, 0.12), mat_idx=1, bevel=0.008)
        # Clean municipal blue subtle lower accent pinstripe + yellow safety reflector tape
        bm_add_box(hbm, (sx * 1.232, y_mid, z_bot + 0.22), (0.012, h_len - 0.14, 0.06), mat_idx=5, bevel=0.002)
        bm_add_box(hbm, (sx * 1.235, y_mid, z_bot + 0.09), (0.012, h_len - 0.14, 0.055), mat_idx=4, bevel=0.002)

        # Clean flat 0-1 UV panel quad on side wall (ready for custom decals)
        px = sx * 1.206
        py0, py1, pz0, pz1 = -0.14, 2.28, 1.42, 2.66
        if sx > 0:
            verts = [hbm.verts.new((px, py0, pz0)), hbm.verts.new((px, py1, pz0)),
                     hbm.verts.new((px, py1, pz1)), hbm.verts.new((px, py0, pz1))]
        else:
            verts = [hbm.verts.new((px, py1, pz0)), hbm.verts.new((px, py0, pz0)),
                     hbm.verts.new((px, py0, pz1)), hbm.verts.new((px, py1, pz1))]
        pf = hbm.faces.new(verts)
        pf.material_index = 0
        for lp, uv in zip(pf.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
            lp[uv_layer].uv = uv

    # Front-top exhaust air mesh grille / louver vent box
    bm_add_box(hbm, (0.0, -0.02, z_top + 0.06), (1.72, 0.54, 0.12), mat_idx=2, bevel=0.012)
    for k in range(6):
        bm_add_box(hbm, (0.0, -0.20 + k * 0.072, z_top + 0.125), (1.60, 0.028, 0.018), mat_idx=3)

    # Rear tailgate top hinge lugs (at Y = 2.52, Z = 2.86)
    for sx in (-1, 1):
        bm_add_box(hbm, (sx * 0.88, 2.52, 2.86), (0.12, 0.18, 0.12), mat_idx=1, bevel=0.008)
        bm_add_cyl(hbm, (sx * 0.88, 2.52, 2.86), 0.032, 0.18, segments=12, axis='X', mat_idx=3)

    parts["Hopper_Body"] = create_mesh_object("Hopper_Body", hbm, hmlist, origin=tuple(HINGE_POS), smooth_angle=35.0, col=col)

    # --- B. Hopper_Hydraulic_Cylinder (Telescopic dump lift cylinder under front-mid hopper) ---
    cyl_origin = Vector((0.0, 0.35, 0.90))
    cbm = bmesh.new()
    cmlist = [mats["chassis"], mats["chrome"], mats["steel"]]
    # Twin telescopic hydraulic dump cylinders at X = +-0.24
    for sx in (-1, 1):
        cx = sx * 0.24
        # Outer dark barrel
        bm_add_cyl(cbm, (cx, 0.35, 0.96), 0.062, 0.42, segments=16, axis='Z', mat_idx=0, bevel=0.008)
        # Stage 1 chrome piston
        bm_add_cyl(cbm, (cx, 0.35, 1.12), 0.044, 0.34, segments=16, axis='Z', mat_idx=1)
        # Stage 2 chrome piston connecting to hopper floor
        bm_add_cyl(cbm, (cx, 0.35, 1.24), 0.030, 0.22, segments=16, axis='Z', mat_idx=1)
        bm_add_cyl(cbm, (cx, 0.35, 0.78), 0.04, 0.12, segments=10, axis='X', mat_idx=2)
    parts["Hopper_Hydraulic_Cylinder"] = create_mesh_object(
        "Hopper_Hydraulic_Cylinder", cbm, cmlist, origin=tuple(cyl_origin), smooth_angle=35.0, col=col
    )

    # --- C. Tailgate_Hinge (Empty at top-rear of hopper: Y = 2.52, Z = 2.86) ---
    TG_POS = Vector((0.0, 2.52, 2.86))
    tg_empty = bpy.data.objects.new("Tailgate_Hinge", None)
    tg_empty.empty_display_type = 'ARROWS'
    tg_empty.empty_display_size = 0.38
    tg_empty.location = TG_POS
    link_obj(tg_empty, col)
    parts["Tailgate_Hinge"] = tg_empty

    # --- D. Hopper_Tailgate (Rear sealing door, locking clamps, taillights, blank plate) ---
    tbm = bmesh.new()
    # 0=cab_white, 1=chassis, 2=steel, 3=taillight, 4=beacon(amber), 5=headlight(reverse)
    tmlist = [mats["cab_white"], mats["chassis"], mats["steel"], mats["taillight"], mats["beacon"], mats["headlight"]]
    # Main thick rear door panel (Y = 2.52..2.68, Z = 1.06..2.90)
    bm_add_box(tbm, (0.0, 2.60, 1.98), (2.38, 0.16, 1.84), mat_idx=0, bevel=0.025, bevel_segs=2)
    # Dark rubber perimeter sealing gasket where door meets hopper
    bm_add_box(tbm, (0.0, 2.52, 1.98), (2.34, 0.04, 1.80), mat_idx=1)
    # Recessed center panel contour
    bm_add_box(tbm, (0.0, 2.685, 2.16), (1.96, 0.03, 1.12), mat_idx=0, bevel=0.01)
    # Side hydraulic locking latches & clamps
    for sx in (-1, 1):
        bm_add_box(tbm, (sx * 1.18, 2.56, 1.38), (0.09, 0.18, 0.24), mat_idx=1, bevel=0.008)
        bm_add_cyl(tbm, (sx * 1.22, 2.56, 1.38), 0.028, 0.12, segments=10, axis='X', mat_idx=2)
        # Rear multi-chamber taillight clusters (lower rear panel)
        bm_add_box(tbm, (sx * 0.90, 2.70, 1.24), (0.44, 0.06, 0.14), mat_idx=1, bevel=0.008)
        bm_add_box(tbm, (sx * 1.01, 2.725, 1.24), (0.14, 0.024, 0.095), mat_idx=3, bevel=0.003)  # red stop
        bm_add_box(tbm, (sx * 0.87, 2.725, 1.24), (0.11, 0.024, 0.095), mat_idx=4, bevel=0.003)  # amber turn
        bm_add_box(tbm, (sx * 0.75, 2.725, 1.24), (0.09, 0.024, 0.095), mat_idx=5, bevel=0.003)  # white reverse
        # Upper rear marker lights
        bm_add_box(tbm, (sx * 1.04, 2.69, 2.76), (0.14, 0.04, 0.07), mat_idx=3, bevel=0.004)
    # Blank rear license plate holder (no text/numbers)
    bm_add_box(tbm, (0.0, 2.695, 1.24), (0.54, 0.028, 0.135), mat_idx=1, bevel=0.004)
    bm_add_box(tbm, (0.0, 2.710, 1.24), (0.50, 0.014, 0.11), mat_idx=0, bevel=0.002)
    parts["Hopper_Tailgate"] = create_mesh_object("Hopper_Tailgate", tbm, tmlist, origin=tuple(TG_POS), smooth_angle=35.0, col=col)

    # --- E. Rear_Suction_Hose (Overhead pivoting boom gantry + ribbed black wander-hose + hand wand) ---
    rh_origin = Vector((0.0, 2.66, 2.94))
    rbm = bmesh.new()
    rmlist = [mats["hose"], mats["steel"], mats["chassis"]]
    # Overhead pivoting boom/gantry turret on top of tailgate
    bm_add_cyl(rbm, (0.0, 2.64, 2.96), 0.18, 0.14, segments=16, axis='Z', mat_idx=2, bevel=0.01)
    bm_add_polyline_tube(rbm, [
        (0.0, 2.64, 3.04),
        (0.0, 2.92, 3.12),
        (0.32, 3.04, 3.02),
    ], 0.036, segments=10, mat_idx=1)
    # Thick corrugated/ribbed black wander-hose sweeping down rear door in a classic S-loop
    hose_pts = [
        (0.0, 2.64, 2.92),
        (0.0, 2.96, 2.98),
        (0.46, 3.02, 2.78),
        (0.68, 2.86, 2.30),
        (0.42, 2.82, 1.72),
        (0.18, 2.84, 1.48),
        (-0.34, 2.84, 1.56),
        (-0.56, 2.84, 1.98),
    ]
    bm_add_polyline_tube(rbm, hose_pts, 0.095, segments=12, mat_idx=0, ribbed=True, rib_spacing=0.075)
    # Aluminum hand-suction wand / nozzle docked vertically on left-center rear clamp
    bm_add_tube_between(rbm, (-0.56, 2.84, 1.98), (-0.56, 2.84, 1.18), 0.082, segments=14, mat_idx=1)
    # Ergonomic handle on the hand wand
    bm_add_polyline_tube(rbm, [(-0.56, 2.92, 1.74), (-0.56, 3.04, 1.70), (-0.56, 3.04, 1.46), (-0.56, 2.92, 1.42)], 0.016, segments=8, mat_idx=2)
    # Support cradle clamps bolted to tailgate
    for cx, cz in ((0.66, 2.30), (-0.56, 1.62)):
        bm_add_box(rbm, (cx, 2.76, cz), (0.24, 0.14, 0.09), mat_idx=2, bevel=0.005)
    parts["Rear_Suction_Hose"] = create_mesh_object("Rear_Suction_Hose", rbm, rmlist, origin=tuple(rh_origin), smooth_angle=35.0, col=col)

    # --- F. Hose_Reel (High-pressure wash-down reel & spray gun at lower-right -X corner) ---
    hr_origin = Vector((-0.94, 2.78, 1.68))
    hrm = bmesh.new()
    hrmlist = [mats["chassis"], mats["steel"], mats["water_blue"]]
    # Mounting bracket
    bm_add_box(hrm, (-0.94, 2.72, 1.68), (0.34, 0.12, 0.34), mat_idx=0, bevel=0.006)
    # Reel side flanges
    for dx in (-0.11, 0.11):
        bm_add_cyl(hrm, (-0.94 + dx, 2.82, 1.68), 0.18, 0.02, segments=18, axis='X', mat_idx=1)
    # Coiled high-pressure blue hose drum
    bm_add_cyl(hrm, (-0.94, 2.82, 1.68), 0.145, 0.20, segments=18, axis='X', mat_idx=2)
    # Spray lance gun holstered beside reel
    bm_add_tube_between(hrm, (-1.14, 2.78, 1.98), (-1.14, 2.78, 1.42), 0.015, segments=8, mat_idx=1)
    bm_add_box(hrm, (-1.14, 2.82, 1.92), (0.04, 0.12, 0.08), mat_idx=0, bevel=0.004)
    parts["Hose_Reel"] = create_mesh_object("Hose_Reel", hrm, hrmlist, origin=tuple(hr_origin), smooth_angle=35.0, col=col)

    # --- G. Beacon_Light_Front & Beacon_Light_Rear ---
    for name, pos in (("Beacon_Light_Front", Vector((0.0, -0.14, 3.08))), ("Beacon_Light_Rear", Vector((0.0, 2.40, 3.06)))):
        bbm = bmesh.new()
        bm_add_cyl(bbm, (pos.x, pos.y, pos.z - 0.04), 0.085, 0.08, segments=16, axis='Z', mat_idx=1, bevel=0.008)
        bm_add_cyl(bbm, (pos.x, pos.y, pos.z + 0.07), 0.072, 0.14, segments=18, axis='Z', mat_idx=0, bevel=0.022)
        parts[name] = create_mesh_object(name, bbm, [mats["beacon"], mats["chassis"]], origin=tuple(pos), smooth_angle=35.0, col=col)

    # --- H. Rear_Warning_Chevrons (Diagonal red-yellow chevron warning plates on tailgate) ---
    rw_origin = Vector((0.0, 2.70, 2.54))
    wbm = bmesh.new()
    wuv = wbm.loops.layers.uv.new("UVMap")
    for sx in (-1, 1):
        cx, cy, cz = sx * 0.62, 2.69, 2.54
        bm_add_box(wbm, (cx, cy, cz), (0.58, 0.02, 0.22), mat_idx=1, bevel=0.003)
        v0 = wbm.verts.new((cx - 0.275, cy + 0.013, cz - 0.095))
        v1 = wbm.verts.new((cx + 0.275, cy + 0.013, cz - 0.095))
        v2 = wbm.verts.new((cx + 0.275, cy + 0.013, cz + 0.095))
        v3 = wbm.verts.new((cx - 0.275, cy + 0.013, cz + 0.095))
        cf = wbm.faces.new([v0, v1, v2, v3])
        cf.material_index = 0
        for lp, uv in zip(cf.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
            lp[wuv].uv = uv
    parts["Rear_Warning_Chevrons"] = create_mesh_object(
        "Rear_Warning_Chevrons", wbm, [mats["chevron"], mats["chassis"]], origin=tuple(rw_origin), smooth_angle=35.0, col=col
    )

    return parts


# ==============================================================================
# 7. MODULAR HIERARCHY ASSEMBLY
# ==============================================================================

def _parent_clean(child, parent):
    bpy.context.view_layer.update()
    cw = child.matrix_world.translation.copy()
    pw = parent.matrix_world.translation.copy()
    child.parent = parent
    child.matrix_parent_inverse = Matrix.Identity(4)
    child.location = cw - pw
    bpy.context.view_layer.update()


def build_hierarchy(chassis, aux_housing, water_tank, wheels, cab, sweeper_parts, hopper_parts, col):
    root = bpy.data.objects.new("Sweeper_Root", None)
    root.empty_display_type = 'PLAIN_AXES'
    root.empty_display_size = 0.8
    root.location = Vector((0.0, 0.0, 0.0))
    link_obj(root, col)

    _parent_clean(cab, root)
    _parent_clean(chassis, root)
    _parent_clean(aux_housing, chassis)
    _parent_clean(water_tank, chassis)

    # Steer pivots & wheels
    for side in ("FL", "FR"):
        w = wheels[side]
        sp = bpy.data.objects.new(f"SteerPivot_{side}", None)
        sp.empty_display_type = 'ARROWS'
        sp.empty_display_size = 0.35
        sp.location = w.location.copy()
        link_obj(sp, col)
        _parent_clean(sp, root)
        _parent_clean(w, sp)
    _parent_clean(wheels["RL"], root)
    _parent_clean(wheels["RR"], root)

    # Sweeper Assembly
    asm = sweeper_parts["Sweeper_Assembly"]
    _parent_clean(asm, root)
    for side in ("L", "R"):
        _parent_clean(sweeper_parts[f"Brush_Arm_{side}"], asm)
        _parent_clean(sweeper_parts[f"Gutter_Brush_{side}"], sweeper_parts[f"Brush_Arm_{side}"])
    _parent_clean(sweeper_parts["Center_Roller_Brush"], asm)
    _parent_clean(sweeper_parts["Suction_Nozzle"], asm)
    _parent_clean(sweeper_parts["Water_Spray_Bar"], asm)

    # Hopper Hinge Pivot -> Hopper, Hydraulic Cylinder, Tailgate, Beacons, Chevrons
    hh = hopper_parts["Hopper_Hinge_Pivot"]
    _parent_clean(hh, root)
    _parent_clean(hopper_parts["Hopper_Body"], hh)
    _parent_clean(hopper_parts["Hopper_Hydraulic_Cylinder"], hh)
    _parent_clean(hopper_parts["Beacon_Light_Front"], hh)
    _parent_clean(hopper_parts["Beacon_Light_Rear"], hh)

    th = hopper_parts["Tailgate_Hinge"]
    _parent_clean(th, hh)
    _parent_clean(hopper_parts["Hopper_Tailgate"], th)
    _parent_clean(hopper_parts["Rear_Suction_Hose"], th)
    _parent_clean(hopper_parts["Hose_Reel"], th)
    _parent_clean(hopper_parts["Rear_Warning_Chevrons"], th)

    return root


# ==============================================================================
# 8. STUDIO SCENE, PREVIEWS, DEMO TIMELINE & EXPORT
# ==============================================================================

def setup_studio_scene():
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = 32

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.74, 0.81, 0.89, 1.0)
    bg.inputs["Strength"].default_value = 0.9

    studio_col = ensure_collection("Studio")
    sun_d = bpy.data.lights.new("Sun_Key", type='SUN')
    sun_d.energy = 3.2
    sun_d.angle = math.radians(2.0)
    sun = bpy.data.objects.new("Sun_Key", sun_d)
    sun.rotation_euler = Euler((math.radians(52), math.radians(16), math.radians(-38)), 'XYZ')
    link_obj(sun, studio_col)

    fill_d = bpy.data.lights.new("Area_Fill", type='AREA')
    fill_d.energy = 420.0
    fill_d.size = 6.0
    fill = bpy.data.objects.new("Area_Fill", fill_d)
    fill.location = Vector((6.8, 6.2, 4.2))
    fill.rotation_euler = (Vector((0, 0.4, 1.5)) - fill.location).to_track_quat('-Z', 'Y').to_euler()
    link_obj(fill, studio_col)

    gbm = bmesh.new()
    bmesh.ops.create_grid(gbm, x_segments=1, y_segments=1, size=24.0)
    gmat = _make_pbr_mat("Mat_Studio_Ground", "#8E949B", metallic=0.0, roughness=0.88)
    create_mesh_object("Studio_Ground", gbm, [gmat], origin=(0.0, 0.0, -0.002), col=studio_col)

    cam_d = bpy.data.cameras.new("Studio_Camera")
    cam_d.lens = 45.0
    cam = bpy.data.objects.new("Studio_Camera", cam_d)
    link_obj(cam, studio_col)
    scene.camera = cam
    return studio_col, cam


def _aim(cam, loc, tgt, lens=45.0):
    cam.data.lens = lens
    cam.location = Vector(loc)
    cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.view_layer.update()


def render_previews(cam, sweeper_parts, hopper_parts):
    scene = bpy.context.scene
    shots = [
        ("preview_front_34.png", (-7.2, -8.6, 2.9), (0.0, -0.1, 1.45), 44.0),
        ("preview_rear_34.png", (6.8, 8.4, 3.0), (0.0, 0.5, 1.50), 44.0),
        ("preview_side.png", (-13.6, -0.1, 1.68), (0.0, -0.1, 1.55), 52.0),
    ]
    for fname, loc, tgt, lens in shots:
        _aim(cam, loc, tgt, lens=lens)
        scene.render.filepath = os.path.join(ASSET_DIR, fname)
        bpy.ops.render.render(write_still=True)

    # 4th shot: Mechanism Test Pose (Hopper tipped up -35 deg, Tailgate open +22 deg, Brushes deployed out & lowered)
    hh = hopper_parts["Hopper_Hinge_Pivot"]
    th = hopper_parts["Tailgate_Hinge"]
    hcyl = hopper_parts["Hopper_Hydraulic_Cylinder"]
    asm = sweeper_parts["Sweeper_Assembly"]
    arm_l = sweeper_parts["Brush_Arm_L"]
    arm_r = sweeper_parts["Brush_Arm_R"]

    o_hh = hh.rotation_euler.copy()
    o_th = th.rotation_euler.copy()
    o_hcyl_s = hcyl.scale.copy()
    o_asm_l = asm.location.copy()
    o_al = arm_l.rotation_euler.copy()
    o_ar = arm_r.rotation_euler.copy()

    hh.rotation_euler.x = math.radians(-35.0)
    th.rotation_euler.x = math.radians(22.0)
    hcyl.scale.z = 2.15
    asm.location.z = o_asm_l.z - 0.04
    arm_l.rotation_euler.z = math.radians(-22.0)
    arm_r.rotation_euler.z = math.radians(22.0)
    bpy.context.view_layer.update()

    _aim(cam, (-8.4, 7.6, 3.4), (0.0, 0.4, 1.95), lens=42.0)
    scene.render.filepath = os.path.join(ASSET_DIR, "preview_mechanism_test.png")
    bpy.ops.render.render(write_still=True)

    # Reset all animated parts to default 0 pose
    hh.rotation_euler = o_hh
    th.rotation_euler = o_th
    hcyl.scale = o_hcyl_s
    asm.location = o_asm_l
    arm_l.rotation_euler = o_al
    arm_r.rotation_euler = o_ar
    bpy.context.view_layer.update()


def setup_demo_animation(wheels, sweeper_parts, hopper_parts):
    """240-frame interactive demo timeline in Blender (press Spacebar to preview all mechanisms!)."""
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = 240
    scene.frame_set(1)

    sp_fl = bpy.data.objects["SteerPivot_FL"]
    sp_fr = bpy.data.objects["SteerPivot_FR"]
    asm = sweeper_parts["Sweeper_Assembly"]
    arm_l, arm_r = sweeper_parts["Brush_Arm_L"], sweeper_parts["Brush_Arm_R"]
    gb_l, gb_r = sweeper_parts["Gutter_Brush_L"], sweeper_parts["Gutter_Brush_R"]
    roller = sweeper_parts["Center_Roller_Brush"]
    hh = hopper_parts["Hopper_Hinge_Pivot"]
    th = hopper_parts["Tailgate_Hinge"]

    def kr(o, f, rx=0, ry=0, rz=0):
        o.rotation_euler = Euler((math.radians(rx), math.radians(ry), math.radians(rz)), 'XYZ')
        o.keyframe_insert("rotation_euler", frame=f)

    # 1. Steer + Roll (Frames 1..55)
    for sp in (sp_fl, sp_fr):
        kr(sp, 1); kr(sp, 12); kr(sp, 26, rz=26); kr(sp, 40, rz=-26); kr(sp, 55)
    for w in wheels.values():
        kr(w, 1); kr(w, 12); kr(w, 55, rx=-360)

    # 2. Brushes Deploy & Spin + Center Roller Spin (Frames 60..135)
    kr(arm_l, 1); kr(arm_l, 60); kr(arm_l, 75, rz=-24); kr(arm_l, 120, rz=-24); kr(arm_l, 135)
    kr(arm_r, 1); kr(arm_r, 60); kr(arm_r, 75, rz=24); kr(arm_r, 120, rz=24); kr(arm_r, 135)
    kr(gb_l, 1); kr(gb_l, 65); kr(gb_l, 130, rz=720)
    kr(gb_r, 1); kr(gb_r, 65); kr(gb_r, 130, rz=-720)
    kr(roller, 1); kr(roller, 65); kr(roller, 130, rx=720)

    # 3. Hopper Dump Tip -35 deg + Tailgate Open +25 deg (Frames 140..230)
    kr(hh, 1); kr(hh, 140); kr(hh, 175, rx=-35); kr(hh, 195, rx=-35); kr(hh, 228)
    kr(th, 1); kr(th, 155); kr(th, 178, rx=25); kr(th, 195, rx=25); kr(th, 222)

    scene.frame_set(1)
    bpy.context.view_layer.update()


def verify_and_report(sweeper_col):
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    tot_v, tot_t = 0, 0
    bmin, bmax = Vector((1e9, 1e9, 1e9)), Vector((-1e9, -1e9, -1e9))

    print("\n================ SWEEPER TECHNICAL REPORT ================")
    for obj in sorted(sweeper_col.objects, key=lambda o: o.name):
        if obj.type == 'MESH':
            eo = obj.evaluated_get(dg)
            me = eo.to_mesh()
            me.calc_loop_triangles()
            vc, tc = len(me.vertices), len(me.loop_triangles)
            tot_v += vc; tot_t += tc
            pts = [obj.matrix_world @ Vector(b) for b in obj.bound_box]
            zmin, zmax = min(p.z for p in pts), max(p.z for p in pts)
            for p in pts:
                bmin.x = min(bmin.x, p.x); bmin.y = min(bmin.y, p.y); bmin.z = min(bmin.z, p.z)
                bmax.x = max(bmax.x, p.x); bmax.y = max(bmax.y, p.y); bmax.z = max(bmax.z, p.z)
            print(f"  [MESH ] {obj.name:26s} | verts: {vc:5d} | tris: {tc:5d} | Z_min={zmin:.4f} Z_max={zmax:.4f} | parent={obj.parent.name if obj.parent else 'None'}")
            eo.to_mesh_clear()
        else:
            loc = obj.matrix_world.translation
            print(f"  [EMPTY] {obj.name:26s} | world=({loc.x:.3f}, {loc.y:.3f}, {loc.z:.3f}) | parent={obj.parent.name if obj.parent else 'None'}")

    dims = bmax - bmin
    print("----------------------------------------------------------")
    print(f"TOTAL VERTS: {tot_v} | TOTAL TRIS: {tot_t}")
    print(f"OVERALL SIZE (W x L x H): {dims.x:.3f} m x {dims.y:.3f} m x {dims.z:.3f} m")
    print(f"BOUNDS: X[{bmin.x:.3f}, {bmax.x:.3f}] Y[{bmin.y:.3f}, {bmax.y:.3f}] Z[{bmin.z:.4f}, {bmax.z:.3f}]")
    print("==========================================================\n")


def export_files(sweeper_col):
    blend_path = os.path.join(ASSET_DIR, "road_sweeper.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print("Saved:", blend_path)

    bpy.context.scene.frame_set(1)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in sweeper_col.objects:
        obj.select_set(True)

    glb_path = os.path.join(ASSET_DIR, "road_sweeper.glb")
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


def main():
    clear_scene()
    sweeper_col = ensure_collection("RoadSweeper")
    mats = setup_materials()

    chassis, aux_housing, water_tank = build_chassis_and_aux(mats, sweeper_col)
    wheels = build_wheels(mats, sweeper_col)
    cab = build_cab(mats, sweeper_col)
    sweeper_parts = build_sweeper_assembly(mats, sweeper_col)
    hopper_parts = build_hopper_and_rear(mats, sweeper_col)

    build_hierarchy(chassis, aux_housing, water_tank, wheels, cab, sweeper_parts, hopper_parts, sweeper_col)
    _, cam = setup_studio_scene()

    verify_and_report(sweeper_col)
    render_previews(cam, sweeper_parts, hopper_parts)
    setup_demo_animation(wheels, sweeper_parts, hopper_parts)
    export_files(sweeper_col)


if __name__ == "__main__":
    main()
