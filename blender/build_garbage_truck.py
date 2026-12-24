"""
Turkish Municipal 4x2 Rear-Loading Hydraulic Garbage Truck Generator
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

# Output directory (workspace root)
OUTPUT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSET_DIR = os.path.join(OUTPUT_DIR, "assets")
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


def set_material_slots(obj, mat_list):
    obj.data.materials.clear()
    for m in mat_list:
        obj.data.materials.append(m)


def finalize_mesh(obj, smooth_angle_deg=35.0, recalc_normals=True):
    """Apply scale, recalculate normals outward, and apply Blender 4.1+/5.x angle-based smooth shading."""
    me = obj.data
    if recalc_normals:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()

    # Smooth polygons and mark sharp edges by angle (100% Blender 5.x + glTF compatible)
    angle_rad = math.radians(smooth_angle_deg)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.edges.ensure_lookup_table()
    for e in bm.edges:
        if len(e.link_faces) == 2:
            ang = e.calc_face_angle(0.0)
            e.smooth = (ang <= angle_rad)
        else:
            e.smooth = False
    bm.to_mesh(me)
    bm.free()

    # Add WeightedNormal or EdgeSplit? No — in glTF export, sharp edges on smooth faces
    # are automatically exported as split normals! Adding an EdgeSplit with use_edge_angle=False,
    # use_edge_sharp=True guarantees crisp hard-surface shading in both Blender and Three.js.
    mod = obj.modifiers.new(name="SharpNormals", type='EDGE_SPLIT')
    mod.use_edge_angle = False
    mod.use_edge_sharp = True

    obj.scale = (1.0, 1.0, 1.0)
    me.update()
    return obj


def create_mesh_object(name, bm, mat_list, origin=(0.0, 0.0, 0.0), smooth_angle=35.0, col=None, recalc_normals=True):
    """Create a mesh object from bmesh whose vertices are given in world coords, shifted to `origin`."""
    ox, oy, oz = origin
    if ox != 0.0 or oy != 0.0 or oz != 0.0:
        bmesh.ops.translate(bm, verts=bm.verts, vec=(-ox, -oy, -oz))

    me = bpy.data.meshes.new(name)
    # CRITICAL: append material slots BEFORE bm.to_mesh(me) so face material_index is NOT clamped to 0!
    for m in mat_list:
        me.materials.append(m)
    bm.to_mesh(me)
    bm.free()

    obj = bpy.data.objects.new(name, me)
    obj.location = Vector((ox, oy, oz))
    link_obj(obj, col)
    finalize_mesh(obj, smooth_angle_deg=smooth_angle, recalc_normals=recalc_normals)
    return obj


def bm_add_box(bm, center, size, mat_idx=0, rot_euler=None, bevel=0.0, bevel_segs=1):
    """Add a box in bmesh at `center` with dimensions `size=(sx, sy, sz)` and optional bevel."""
    sx, sy, sz = size
    mat = Matrix.Translation(Vector(center))
    if rot_euler is not None:
        mat = mat @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    mat = mat @ Matrix.Diagonal((sx, sy, sz, 1.0))

    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts = ret["verts"]
    faces = list({f for v in verts for f in v.link_faces})
    for f in faces:
        f.material_index = mat_idx

    if bevel > 0.0:
        edges = list({e for f in faces for e in f.edges})
        bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bevel,
            offset_type='OFFSET',
            segments=bevel_segs,
            profile=0.5,
            affect='EDGES',
            clamp_overlap=True,
        )
        # Re-assign material index to newly created bevel faces
        bm.faces.ensure_lookup_table()
        for f in bm.faces:
            if f.material_index == 0 and mat_idx != 0:
                # Only update faces touching our verts if needed; safer to pass geom
                pass
    return verts


def bm_add_box_clean(bm, center, size, mat_idx=0, rot_euler=None, bevel=0.0, bevel_segs=1):
    """Add a beveled box with guaranteed clean material assignment on all faces including bevels."""
    tmp = bmesh.new()
    sx, sy, sz = size
    bmesh.ops.create_cube(tmp, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if bevel > 0.0:
        bmesh.ops.bevel(
            tmp,
            geom=list(tmp.edges),
            offset=bevel,
            offset_type='OFFSET',
            segments=bevel_segs,
            profile=0.5,
            affect='EDGES',
            clamp_overlap=True,
        )
    xform = Matrix.Translation(Vector(center))
    if rot_euler is not None:
        xform = xform @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.transform(tmp, matrix=xform, verts=tmp.verts)
    for f in tmp.faces:
        f.material_index = mat_idx
    _merge_bmesh(bm, tmp)
    tmp.free()


def bm_add_cyl(bm, center, radius, depth, segments=20, axis='Z', mat_idx=0, rot_euler=None, bevel=0.0, cap_ends=True):
    """Add a cylinder aligned to X, Y, or Z axis with clean material assignment."""
    tmp = bmesh.new()
    bmesh.ops.create_cone(
        tmp,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=radius,
        depth=depth,
    )
    if bevel > 0.0 and cap_ends:
        cap_edges = [e for e in tmp.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        bmesh.ops.bevel(
            tmp,
            geom=cap_edges,
            offset=bevel,
            offset_type='OFFSET',
            segments=1,
            profile=0.5,
            affect='EDGES',
            clamp_overlap=True,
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


def bm_add_tube_between(bm, p1, p2, radius, segments=12, mat_idx=0, cap_ends=True):
    """Add a cylinder connecting point p1 to p2."""
    v1 = Vector(p1)
    v2 = Vector(p2)
    diff = v2 - v1
    length = diff.length
    if length < 1e-5:
        return
    mid = (v1 + v2) * 0.5
    quat = Vector((0, 0, 1)).rotation_difference(diff.normalized())
    tmp = bmesh.new()
    bmesh.ops.create_cone(
        tmp,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=radius,
        depth=length,
    )
    xform = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
    bmesh.ops.transform(tmp, matrix=xform, verts=tmp.verts)
    for f in tmp.faces:
        f.material_index = mat_idx
    _merge_bmesh(bm, tmp)
    tmp.free()


def bm_add_polyline_tube(bm, points, radius, segments=10, mat_idx=0):
    """Add a smooth segmented tube along a 3D polyline (for grab rails, hoses, mirror arms)."""
    if len(points) < 2:
        return
    for i in range(len(points) - 1):
        bm_add_tube_between(bm, points[i], points[i + 1], radius, segments=segments, mat_idx=mat_idx, cap_ends=True)
    # Add small spheres at joints for clean bends
    for i in range(1, len(points) - 1):
        tmp = bmesh.new()
        bmesh.ops.create_uvsphere(tmp, u_segments=segments, v_segments=max(6, segments // 2), radius=radius * 1.02)
        bmesh.ops.translate(tmp, verts=tmp.verts, vec=Vector(points[i]))
        for f in tmp.faces:
            f.material_index = mat_idx
        _merge_bmesh(bm, tmp)
        tmp.free()


def bm_add_extruded_profile_x(bm, yz_points, x_min, x_max, mat_idx=0, bevel=0.0, bevel_segs=1):
    """Extrude a 2D polygon in the (Y, Z) plane along X from x_min to x_max."""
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
            tmp,
            geom=list(tmp.edges),
            offset=bevel,
            offset_type='OFFSET',
            segments=bevel_segs,
            profile=0.5,
            affect='EDGES',
            clamp_overlap=True,
        )
    for f in tmp.faces:
        f.material_index = mat_idx
    _merge_bmesh(bm, tmp)
    tmp.free()


def _merge_bmesh(dst, src):
    """Copy geometry (verts, faces, material_index) from src bmesh into dst bmesh."""
    vert_map = {}
    for v in src.verts:
        vert_map[v] = dst.verts.new(v.co)
    for f in src.faces:
        try:
            nf = dst.faces.new([vert_map[v] for v in f.verts])
            nf.material_index = f.material_index
            nf.smooth = f.smooth
        except ValueError:
            pass


# ==============================================================================
# 1. PBR MATERIALS (Principled BSDF — glTF 2.0 compatible)
# ==============================================================================

def _hex_to_rgba(hex_str, alpha=1.0):
    h = hex_str.lstrip('#')
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    # Convert sRGB to linear for Blender shader input
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), alpha)


def _make_pbr_mat(name, color_hex, metallic=0.0, roughness=0.5, coat=0.0,
                  emission_hex=None, emission_strength=0.0, alpha=1.0, ior=1.45):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    rgba = _hex_to_rgba(color_hex, alpha)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = ior
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = 'BLEND'
    if emission_hex and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = _hex_to_rgba(emission_hex, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength

    # Also set viewport diffuse color
    mat.diffuse_color = rgba
    return mat


def _make_vertex_color_mat(name, roughness=0.8):
    """Single material whose colours come from the mesh colour attribute `Col` (glTF COLOR_0)."""
    mat = _make_pbr_mat(name, "#FFFFFF", metallic=0.0, roughness=roughness)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def _make_chevron_image(name, color1_hex, color2_hex, stripes=6, width=256, height=256):
    """Generate a crisp packed diagonal chevron texture image (glTF-embedded)."""
    img = bpy.data.images.new(name=name, width=width, height=height, alpha=False)
    def hex_srgb(h):
        h = h.lstrip('#')
        return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0)
    c1 = hex_srgb(color1_hex)
    c2 = hex_srgb(color2_hex)
    pixels = [0.0] * (width * height * 4)
    for y in range(height):
        for x in range(width):
            u = x / width
            v = y / height
            band = int(((u + v) * stripes)) % 2
            c = c1 if band == 0 else c2
            idx = (y * width + x) * 4
            pixels[idx] = c[0]
            pixels[idx + 1] = c[1]
            pixels[idx + 2] = c[2]
            pixels[idx + 3] = 1.0
    img.pixels.foreach_set(pixels)
    img.pack()
    return img


def _make_striped_mat(name, color1_hex, color2_hex, stripes=6, roughness=0.35):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.08
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.25

    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = _make_chevron_image(name + "_Tex", color1_hex, color2_hex, stripes=stripes)
    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    mat.diffuse_color = _hex_to_rgba(color1_hex)
    return mat


def setup_materials():
    mats = {}
    mats["green"] = _make_pbr_mat("Mat_Body_Green", "#2CA83A", metallic=0.05, roughness=0.34, coat=0.30)
    mats["green_dark"] = _make_pbr_mat("Mat_Body_Green_Dark", "#238B30", metallic=0.06, roughness=0.38, coat=0.25)
    mats["cab_white"] = _make_pbr_mat("Mat_Cab_White", "#EEF0F2", metallic=0.05, roughness=0.30, coat=0.35)
    mats["chassis"] = _make_pbr_mat("Mat_Chassis_Dark", "#202327", metallic=0.35, roughness=0.65)
    mats["tire"] = _make_pbr_mat("Mat_Tire_Rubber", "#1B1D20", metallic=0.0, roughness=0.86)
    mats["alu"] = _make_pbr_mat("Mat_Metal_Alu", "#C2C6CB", metallic=0.85, roughness=0.36)
    mats["chrome"] = _make_pbr_mat("Mat_Chrome_Piston", "#E5E8EC", metallic=1.0, roughness=0.08)
    mats["glass"] = _make_pbr_mat("Mat_Glass_Tint", "#18222B", metallic=0.08, roughness=0.08, coat=0.40, alpha=0.88)
    # Kabin camlari: yari saydam koyu fume (parlama & yansima js/blender-vehicles.js icinde guclendirilir)
    mats["cab_glass"] = _make_pbr_mat("Mat_Cab_Glass", "#0D1418", metallic=0.0, roughness=0.08, alpha=0.40)
    mats["badge"] = _make_pbr_mat("Mat_Chrome_Badge", "#D9DDE2", metallic=0.45, roughness=0.20, coat=0.4)
    mats["gloss"] = _make_pbr_mat("Mat_Trim_Mirror_Black", "#0B0D10", metallic=0.0, roughness=0.14, coat=0.5)
    mats["cab_inner"] = _make_vertex_color_mat("Mat_Inner_View", roughness=0.82)
    mats["safety_tape"] = _make_pbr_mat("Mat_Safety_Tape", "#F5A623", metallic=0.05, roughness=0.28, coat=0.30)
    mats["chevron"] = _make_striped_mat("Mat_Chevron", "#E53935", "#FBC02D", stripes=6, roughness=0.32)
    mats["red_white"] = _make_striped_mat("Mat_Safety_RedWhite", "#E53935", "#F5F7FA", stripes=10, roughness=0.32)
    mats["light_amber"] = _make_pbr_mat("Mat_Light_Amber", "#FF8F00", metallic=0.05, roughness=0.18,
                                        emission_hex="#FF8F00", emission_strength=2.2)
    mats["light_red"] = _make_pbr_mat("Mat_Light_Red", "#D91E18", metallic=0.05, roughness=0.20,
                                      emission_hex="#D91E18", emission_strength=1.8)
    mats["light_white"] = _make_pbr_mat("Mat_Light_White", "#FFF4D6", metallic=0.05, roughness=0.15,
                                        emission_hex="#FFF4D6", emission_strength=1.6)
    mats["decal_blank"] = _make_pbr_mat("Mat_Decal_Blank", "#DCE6DD", metallic=0.02, roughness=0.40, coat=0.0)
    # Recycling logo on the side panels (assets/decal_recycle.png)
    decal_png = os.path.join(ASSET_DIR, "decal_recycle.png")
    if os.path.exists(decal_png):
        nt = mats["decal_blank"].node_tree
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(decal_png)
        tex.image.name = "decal_recycle"
        bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    mats["interior"] = _make_pbr_mat("Mat_Interior_Dark", "#1E2228", metallic=0.05, roughness=0.78)
    mats["btn_green"] = _make_pbr_mat("Mat_Btn_Green", "#22C55E", metallic=0.05, roughness=0.35)
    mats["btn_red"] = _make_pbr_mat("Mat_Btn_Red", "#EF4444", metallic=0.05, roughness=0.35)
    mats["plate_blank"] = _make_pbr_mat("Mat_Plate_Blank", "#ECEFF2", metallic=0.05, roughness=0.38)
    return mats


# ==============================================================================
# 2. CHASSIS, AXLES, TANKS, SIDE BARS & REAR FENDERS (`Chassis_Body`)
# ==============================================================================

def build_chassis(mats, col):
    bm = bmesh.new()
    # Material slots: 0=chassis, 1=alu, 2=light_amber, 3=chrome
    mlist = [mats["chassis"], mats["alu"], mats["light_amber"], mats["chrome"]]

    # Twin main longitudinal steel frame rails (X = +-0.43, Y = -3.45..+2.28, Z = 0.74..0.98)
    for sx in (-1, 1):
        bm_add_box_clean(bm, (sx * 0.43, -0.58, 0.86), (0.09, 5.73, 0.24), mat_idx=0, bevel=0.01)
        # Upper subframe rail supporting compactor body
        bm_add_box_clean(bm, (sx * 0.43, 0.42, 1.00), (0.09, 3.55, 0.08), mat_idx=0, bevel=0.008)

    # Crossmembers
    for cy in (-3.25, -2.25, -1.25, -0.20, 0.70, 1.45, 2.15):
        bm_add_box_clean(bm, (0.0, cy, 0.86), (0.82, 0.10, 0.18), mat_idx=0, bevel=0.008)

    # Front axle I-beam & leaf springs (Y = -2.25, Z = 0.50)
    bm_add_box_clean(bm, (0.0, -2.25, 0.49), (1.78, 0.11, 0.11), mat_idx=0, bevel=0.012)
    bm_add_cyl(bm, (0.0, -2.14, 0.47), 0.025, 1.72, segments=10, axis='X', mat_idx=0)  # steering tie rod
    for sx in (-1, 1):
        bm_add_box_clean(bm, (sx * 0.43, -2.25, 0.63), (0.08, 1.10, 0.09), mat_idx=0, bevel=0.008)

    # Rear heavy drive axle + differential pumpkin (Y = +1.45, Z = 0.50)
    bm_add_cyl(bm, (0.0, 1.45, 0.50), 0.085, 1.50, segments=16, axis='X', mat_idx=0)
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=16, v_segments=12, radius=0.22)
    bmesh.ops.translate(tmp, verts=tmp.verts, vec=(0.0, 1.45, 0.50))
    for f in tmp.faces:
        f.material_index = 0
    _merge_bmesh(bm, tmp)
    tmp.free()

    # Drive shaft from cab gearbox to rear diff
    bm_add_tube_between(bm, (0.0, -1.35, 0.68), (0.0, 1.25, 0.52), 0.055, segments=12, mat_idx=0)

    # Rear leaf spring packs
    for sx in (-1, 1):
        bm_add_box_clean(bm, (sx * 0.43, 1.45, 0.65), (0.10, 1.25, 0.12), mat_idx=0, bevel=0.01)

    # Right side (-X): Fuel tank, AdBlue tank, Exhaust DPF box
    bm_add_box_clean(bm, (-0.82, -0.58, 0.62), (0.56, 0.96, 0.48), mat_idx=1, bevel=0.035, bevel_segs=2)
    # Fuel tank straps
    for sy in (-0.84, -0.32):
        bm_add_box_clean(bm, (-0.82, sy, 0.62), (0.58, 0.05, 0.50), mat_idx=0, bevel=0.005)
    # AdBlue tank
    bm_add_box_clean(bm, (-0.82, 0.12, 0.62), (0.46, 0.34, 0.42), mat_idx=0, bevel=0.025)
    # Exhaust muffler/DPF box + tailpipe
    bm_add_box_clean(bm, (-0.72, 0.52, 0.64), (0.38, 0.34, 0.34), mat_idx=0, bevel=0.02)
    bm_add_polyline_tube(bm, [(-0.72, 0.52, 0.48), (-0.86, 0.56, 0.42), (-0.98, 0.64, 0.40)], 0.042, segments=10, mat_idx=1)

    # Left side (+X): Battery box, twin air brake cylinders, hydraulic oil tank
    bm_add_box_clean(bm, (0.80, -0.72, 0.64), (0.48, 0.56, 0.38), mat_idx=0, bevel=0.02)
    # Twin air tanks
    bm_add_cyl(bm, (0.76, -0.05, 0.56), 0.115, 0.66, segments=16, axis='Y', mat_idx=0, bevel=0.015)
    bm_add_cyl(bm, (0.76, -0.05, 0.78), 0.115, 0.66, segments=16, axis='Y', mat_idx=0, bevel=0.015)
    # Hydraulic oil tank
    bm_add_box_clean(bm, (0.82, 0.52, 0.66), (0.50, 0.36, 0.44), mat_idx=0, bevel=0.025)

    # Side underrun protection bars (both sides, cab-to-rear-wheel, brushed aluminum + amber reflectors)
    for sx in (-1, 1):
        bar_x = sx * 1.15
        bm_add_box_clean(bm, (bar_x, -0.25, 0.45), (0.045, 1.72, 0.10), mat_idx=1, bevel=0.008)
        bm_add_box_clean(bm, (bar_x, -0.25, 0.64), (0.045, 1.72, 0.10), mat_idx=1, bevel=0.008)
        # Vertical mounting struts to chassis rail
        for py in (-0.88, 0.38):
            bm_add_box_clean(bm, (bar_x - sx * 0.04, py, 0.64), (0.04, 0.05, 0.46), mat_idx=0, bevel=0.004)
            bm_add_box_clean(bm, (sx * 0.80, py, 0.84), (0.68, 0.05, 0.05), mat_idx=0, bevel=0.004)
        # Amber side reflectors on the upper underrun rail
        for ry in (-0.75, -0.25, 0.25):
            bm_add_box_clean(bm, (bar_x + sx * 0.025, ry, 0.64), (0.014, 0.11, 0.042), mat_idx=2, bevel=0.003)

    # Curved black rear wheel mudguards / fenders (both sides over dual rear wheels at Y = +1.45)
    for sx in (-1, 1):
        x_in = sx * 0.58 if sx > 0 else sx * 1.23
        x_out = sx * 1.23 if sx > 0 else sx * 0.58
        # Build arch profile in YZ plane (12 segments from -15° to 195°)
        r_in = 0.57
        r_out = 0.61
        steps = 14
        arch_pts = []
        for i in range(steps + 1):
            a = math.radians(-12.0 + 204.0 * (i / steps))
            y = 1.45 - math.cos(a) * r_out
            z = 0.50 + math.sin(a) * r_out
            arch_pts.append((y, z))
        for i in range(steps, -1, -1):
            a = math.radians(-12.0 + 204.0 * (i / steps))
            y = 1.45 - math.cos(a) * r_in
            z = 0.50 + math.sin(a) * r_in
            arch_pts.append((y, z))
        bm_add_extruded_profile_x(bm, arch_pts, x_in, x_out, mat_idx=0, bevel=0.006)

        # Flat logo-free black rubber mudflap behind rear wheels
        flap_x = sx * 0.905
        bm_add_box_clean(bm, (flap_x, 2.04, 0.34), (0.62, 0.022, 0.44), mat_idx=0, bevel=0.004)
        # Small mudflap front-of-rear-wheel spray guard
        bm_add_box_clean(bm, (flap_x, 0.86, 0.36), (0.62, 0.022, 0.30), mat_idx=0, bevel=0.004)

    return create_mesh_object("Chassis_Body", bm, mlist, origin=(0.0, 0.0, 0.0), smooth_angle=35.0, col=col)


# ==============================================================================
# 3. WHEELS — SINGLE FRONT, DUAL REAR (`Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`)
# ==============================================================================

def _build_single_tire_bmesh(bm, x_offset, radius=0.50, width=0.29, tire_idx=0, rim_idx=1, hub_idx=2, is_outer_right=False, add_hub=True):
    """Build a detailed commercial truck tire + deep steel wheel rim + 10 lug nuts around local (x_offset, 0, 0)."""
    segs = 28
    # Tire torus-like profile revolved around X axis
    r_rim = radius * 0.54
    r_mid = radius * 0.95
    hw = width * 0.5
    # Profile points (x_local, r_local)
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
        ring = []
        for (px, pr) in profile:
            v = tmp.verts.new((x_offset + px, ca * pr, sa * pr))
            ring.append(v)
        rings.append(ring)

    n_p = len(profile)
    for i in range(segs):
        r0 = rings[i]
        r1 = rings[(i + 1) % segs]
        for j in range(n_p):
            jn = (j + 1) % n_p
            f = tmp.faces.new([r0[j], r1[j], r1[jn], r0[jn]])
            f.material_index = tire_idx
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    _merge_bmesh(bm, tmp)
    tmp.free()

    # Subtle circumferential tread ribs (3 shallow grooves look via raised tread bands — keeps exact outer radius = 0.50)
    # Already exact outer radius = radius (0.500 m) -> lowest Z = 0.000!

    # Steel wheel rim drum + dish
    bm_add_cyl(bm, (x_offset, 0.0, 0.0), r_rim * 1.02, width * 0.72, segments=24, axis='X', mat_idx=rim_idx, bevel=0.01)

    if add_hub:
        out_dir = -1.0 if is_outer_right else 1.0
        # Recessed / protruding hub cap
        bm_add_cyl(bm, (x_offset + out_dir * (hw * 0.42), 0.0, 0.0), r_rim * 0.42, 0.10, segments=16, axis='X', mat_idx=hub_idx, bevel=0.012)
        # 10 lug nuts around bolt circle
        bolt_r = r_rim * 0.64
        for k in range(10):
            a = 2.0 * math.pi * k / 10.0
            ly = math.cos(a) * bolt_r
            lz = math.sin(a) * bolt_r
            bm_add_cyl(bm, (x_offset + out_dir * (hw * 0.52), ly, lz), 0.018, 0.04, segments=6, axis='X', mat_idx=hub_idx)
        # Ventilation hand-holes ring accent (6 dark studs/recess indicators)
        vent_r = r_rim * 0.82
        for k in range(6):
            a = 2.0 * math.pi * k / 6.0 + 0.2
            vy = math.cos(a) * vent_r
            vz = math.sin(a) * vent_r
            bm_add_cyl(bm, (x_offset + out_dir * (hw * 0.37), vy, vz), 0.026, 0.015, segments=8, axis='X', mat_idx=hub_idx)


def build_wheels(mats, col):
    mlist = [mats["tire"], mats["alu"], mats["chassis"]]
    R = 0.50
    Y_FRONT = -2.25
    Y_REAR = 1.45

    wheels = {}
    # Front wheels (single)
    for side, sx in (("FL", 1), ("FR", -1)):
        bm = bmesh.new()
        _build_single_tire_bmesh(bm, 0.0, radius=R, width=0.30, tire_idx=0, rim_idx=1, hub_idx=2,
                                 is_outer_right=(sx < 0), add_hub=True)
        # Origin at exact wheel center (sx * 1.02, Y_FRONT, R)
        obj = create_mesh_object(f"Wheel_{side}", bm, mlist, origin=(0.0, 0.0, 0.0), smooth_angle=38.0, col=col)
        obj.location = Vector((sx * 1.02, Y_FRONT, R))
        wheels[side] = obj

    # Rear wheels (dual / twin tires per side)
    for side, sx in (("RL", 1), ("RR", -1)):
        bm = bmesh.new()
        # Inner tire offset toward chassis, outer tire offset outward
        _build_single_tire_bmesh(bm, -sx * 0.155, radius=R, width=0.28, tire_idx=0, rim_idx=1, hub_idx=2,
                                 is_outer_right=(sx < 0), add_hub=False)
        _build_single_tire_bmesh(bm, sx * 0.155, radius=R, width=0.28, tire_idx=0, rim_idx=1, hub_idx=2,
                                 is_outer_right=(sx < 0), add_hub=True)
        # Spacer drum connecting twin rims
        bm_add_cyl(bm, (0.0, 0.0, 0.0), R * 0.50, 0.24, segments=20, axis='X', mat_idx=2)
        obj = create_mesh_object(f"Wheel_{side}", bm, mlist, origin=(0.0, 0.0, 0.0), smooth_angle=38.0, col=col)
        obj.location = Vector((sx * 0.915, Y_REAR, R))
        wheels[side] = obj

    return wheels


# ==============================================================================
# 4. CAB-OVER WHITE TRUCK CAB (`Cab_Body`)
# ==============================================================================

# Cam acikliklari (Blender: Y ileri = eksi, Z yukari)
WS_ANGLE = -math.atan2(3.60 - 3.45, 2.66 - 1.56)   # on cam egimi ~ -7.77 deg
WS_Y, WS_Z = -3.525, 2.11                           # on cam merkezi (kabin on yuzeyi uzerinde)
SIDE_Y, SIDE_Z = -2.56, 2.12                        # yan cam merkezi

# Ic mekan renkleri (tek materyal, renkler mesh uzerinde)
INNER_COLORS = [
    "#34393F",  # 0 tavan / duvar / taban
    "#23272C",  # 1 on gogus
    "#101214",  # 2 direksiyon, gosterge
    "#3B4550",  # 3 koltuk
    "#56626E",  # 4 koltuk orta serit / baslik
    "#C68A64",  # 5 surucu ten
    "#1F3350",  # 6 surucu mont
    "#E9781C",  # 7 surucu yelek
    "#15181C",  # 8 surucu sac / kep
]


def _paint_inner(obj):
    """Bake per-face palette index (stored as material_index) into colour attribute, then use 1 material."""
    me = obj.data
    attr = me.color_attributes.new(name="Col", type='BYTE_COLOR', domain='CORNER')
    pal = [_hex_to_rgba(h) for h in INNER_COLORS]
    for poly in me.polygons:
        for li in poly.loop_indices:
            attr.data[li].color = pal[poly.material_index]
    mat = me.materials[0]
    idx = [0] * len(me.polygons)
    me.polygons.foreach_set("material_index", idx)
    me.materials.clear()
    me.materials.append(mat)
    me.update()


def _carve_cab_shell(cab_yz, mats):
    """Hollow the solid cab and cut real window openings. Returns (outer_bm, inner_bm)."""
    def temp_obj(name, bm):
        me = bpy.data.meshes.new(name)
        me.materials.append(mats["cab_white"])
        me.materials.append(mats["cab_inner"])
        me.materials.append(mats["chassis"])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        open_edges = sum(1 for e in bm.edges if len(e.link_faces) != 2)
        assert open_edges == 0, f"{name}: {open_edges} open edges"
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob

    shell = bmesh.new()
    bm_add_extruded_profile_x(shell, cab_yz, -1.16, 1.16, mat_idx=0, bevel=0.045, bevel_segs=2)
    cutters = []
    cavity = bmesh.new()
    bm_add_extruded_profile_x(cavity, [
        (-3.535, 1.30), (-3.535, 1.56), (-3.395, 2.62), (-3.22, 2.875), (-1.57, 2.895), (-1.54, 2.84), (-1.54, 1.30),
    ], -1.105, 1.105, mat_idx=1)
    cutters.append(cavity)
    ws = bmesh.new()
    bm_add_box_clean(ws, (0.0, WS_Y, WS_Z), (1.98, 0.30, 0.81), mat_idx=1, rot_euler=(WS_ANGLE, 0, 0))
    cutters.append(ws)
    for sx in (-1, 1):
        sw = bmesh.new()
        bm_add_box_clean(sw, (sx * 1.13, SIDE_Y, SIDE_Z), (0.20, 1.34, 0.70), mat_idx=1)
        cutters.append(sw)

    outer_pts, inner_pts = _outline_band(_door_outline(), 0.011)
    for sx in (-1, 1):
        g = bmesh.new()
        rings = [[g.verts.new((sx * x, p.x, p.y)) for p in pts] for x, pts in ((1.146, outer_pts), (1.20, outer_pts), (1.20, inner_pts), (1.146, inner_pts))]
        n = len(outer_pts)
        for i in range(n):
            j = (i + 1) % n
            for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
                g.faces.new((rings[a][i], rings[a][j], rings[b][j], rings[b][i]))
        for f in g.faces:
            f.material_index = 2
        cutters.append(g)

    ob = temp_obj("_tmp_cab_shell", shell)
    tmp_objs = [ob]
    for i, c in enumerate(cutters):
        co = temp_obj(f"_tmp_cab_cut{i}", c)
        tmp_objs.append(co)
        mod = ob.modifiers.new(f"cut{i}", 'BOOLEAN')
        mod.operation = 'DIFFERENCE'
        mod.solver = 'EXACT'
        mod.material_mode = 'INDEX'
        mod.object = co
    bpy.context.view_layer.update()
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    res = bmesh.new()
    res.from_mesh(ev.to_mesh())
    ev.to_mesh_clear()
    bad = sum(1 for e in res.edges if len(e.link_faces) != 2)
    assert bad == 0, f"cab shell not watertight after cut: {bad}"
    bmesh.ops.recalc_face_normals(res, faces=res.faces)
    outer, inner = bmesh.new(), res.copy()
    bmesh.ops.delete(inner, geom=[f for f in inner.faces if f.material_index != 1], context='FACES')
    bmesh.ops.delete(res, geom=[f for f in res.faces if f.material_index == 1], context='FACES')
    for f in res.faces:
        f.material_index = 1 if f.material_index == 2 else 0
    _merge_bmesh(outer, res)
    res.free()
    for f in inner.faces:
        f.material_index = 0
    for o in tmp_objs:
        me = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.meshes.remove(me)
    assert len(inner.faces) > 0
    return outer, inner


def _bm_add_frame(bm, center, w, h, bar_w, bar_h, depth, mat_idx, axis, angle=0.0, bevel=0.0):
    """Rectangular gasket frame. axis='Y': front window (width along X); axis='X': side window (width along Y)."""
    rot = Euler((angle, 0, 0), 'XYZ').to_matrix()
    for (u, v, su, sv) in (
        (0.0, (h - bar_h) / 2, w, bar_h), (0.0, -(h - bar_h) / 2, w, bar_h),
        ((w - bar_w) / 2, 0.0, bar_w, h - 2 * bar_h + 0.014), (-(w - bar_w) / 2, 0.0, bar_w, h - 2 * bar_h + 0.014),
    ):
        off = Vector((u, 0.0, v)) if axis == 'Y' else Vector((0.0, u, v))
        size = (su, depth, sv) if axis == 'Y' else (depth, su, sv)
        bm_add_box_clean(bm, Vector(center) + rot @ off, size, mat_idx=mat_idx, rot_euler=(angle, 0, 0), bevel=bevel)


def _bm_add_pane(bm, center, w, h, mat_idx, axis, angle=0.0, sx=1):
    """Single-layer glass quad facing outward (one alpha layer instead of a double-walled box)."""
    rot = Euler((angle, 0, 0), 'XYZ').to_matrix()
    pts = []
    for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        off = Vector((u * w / 2, 0.0, v * h / 2)) if axis == 'Y' else Vector((0.0, sx * u * w / 2, v * h / 2))
        pts.append(bm.verts.new(Vector(center) + rot @ off))
    f = bm.faces.new(pts)
    f.material_index = mat_idx


def _bm_add_torus(bm, center, R, r, tilt, seg=20, ring=6, mat_idx=0):
    rot = Euler((tilt, 0, 0), 'XYZ').to_matrix()
    grid = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        grid.append([bm.verts.new(Vector(center) + rot @ Vector((
            math.cos(a) * (R + r * math.cos(2 * math.pi * j / ring)),
            r * math.sin(2 * math.pi * j / ring),
            math.sin(a) * (R + r * math.cos(2 * math.pi * j / ring))))) for j in range(ring)])
    for i in range(seg):
        for j in range(ring):
            f = bm.faces.new((grid[i][j], grid[(i + 1) % seg][j], grid[(i + 1) % seg][(j + 1) % ring], grid[i][(j + 1) % ring]))
            f.material_index = mat_idx


def _bm_add_ball(bm, center, scale, mat_idx, u=12, v=8):
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=u, v_segments=v, radius=1.0)
    for vv in tmp.verts:
        vv.co = Vector((vv.co.x * scale[0], vv.co.y * scale[1], vv.co.z * scale[2])) + Vector(center)
    for f in tmp.faces:
        f.material_index = mat_idx
    _merge_bmesh(bm, tmp)
    tmp.free()


DRIVER_X = 0.56
WHEEL_C, WHEEL_TILT = (DRIVER_X, -2.85, 1.83), 0.55   # blender/build_driver.py ile ayni olmali


def build_cab_interior(mats, col, cavity_bm):
    """Disaridan camdan gorunen hafif ic mekan (tek materyal) + ayri surucu silueti."""
    im = bmesh.new()
    # On gogus: govde + ust dudak + surucu gosterge kaputu + orta konsol
    bm_add_extruded_profile_x(im, [
        (-3.50, 1.32), (-3.50, 1.70), (-3.34, 1.735), (-3.10, 1.71), (-3.02, 1.62), (-3.10, 1.32),
    ], -1.08, 1.08, mat_idx=1)
    bm_add_extruded_profile_x(im, [
        (-3.32, 1.70), (-3.26, 1.83), (-3.10, 1.84), (-3.06, 1.70),
    ], DRIVER_X - 0.27, DRIVER_X + 0.27, mat_idx=1)
    bm_add_box_clean(im, (DRIVER_X, -3.068, 1.765), (0.44, 0.012, 0.10), mat_idx=2, rot_euler=(-0.25, 0, 0))
    bm_add_box_clean(im, (0.02, -3.03, 1.60), (0.40, 0.05, 0.22), mat_idx=2)
    bm_add_box_clean(im, (0.0, -2.30, 1.42), (0.42, 1.10, 0.22), mat_idx=1, bevel=0.03)
    # Direksiyon simidi, gobek, kollar, kolon
    rot = Euler((WHEEL_TILT, 0, 0), 'XYZ').to_matrix()
    _bm_add_torus(im, WHEEL_C, 0.215, 0.018, WHEEL_TILT, mat_idx=2)
    bm_add_box_clean(im, WHEEL_C, (0.13, 0.045, 0.10), mat_idx=2, rot_euler=(WHEEL_TILT, 0, 0), bevel=0.012)
    for ang in (0.0, math.pi, -math.pi / 2):
        tip = Vector(WHEEL_C) + rot @ Vector((math.cos(ang) * 0.21, 0.0, math.sin(ang) * 0.21))
        bm_add_tube_between(im, WHEEL_C, tip, 0.014, segments=6, mat_idx=2)
    bm_add_tube_between(im, WHEEL_C, (DRIVER_X, -3.12, 1.55), 0.035, segments=8, mat_idx=2)
    # Iki koltuk: ayak, minder + yan destekler, sirt + yan destekler, orta serit, bas dayama
    for sx in (-1, 1):
        x = sx * DRIVER_X
        bm_add_box_clean(im, (x, -2.38, 1.36), (0.38, 0.40, 0.10), mat_idx=2)
        bm_add_box_clean(im, (x, -2.42, 1.465), (0.44, 0.52, 0.13), mat_idx=3, bevel=0.03)
        bm_add_box_clean(im, (x, -2.085, 1.80), (0.40, 0.13, 0.62), mat_idx=3, rot_euler=(-0.12, 0, 0), bevel=0.035)
        bm_add_box_clean(im, (x, -2.155, 1.82), (0.22, 0.02, 0.50), mat_idx=4, rot_euler=(-0.12, 0, 0))
        for sd in (-1, 1):
            bm_add_box_clean(im, (x + sd * 0.235, -2.44, 1.485), (0.075, 0.50, 0.15), mat_idx=3, bevel=0.025)
            bm_add_box_clean(im, (x + sd * 0.215, -2.120, 1.80), (0.075, 0.17, 0.54), mat_idx=3, rot_euler=(-0.12, 0, 0), bevel=0.03)
            bm_add_tube_between(im, (x + sd * 0.05, -2.045, 2.06), (x + sd * 0.05, -2.035, 2.17), 0.007, segments=6, mat_idx=2)
        bm_add_box_clean(im, (x, -2.055, 2.235), (0.27, 0.10, 0.17), mat_idx=4, rot_euler=(-0.08, 0, 0), bevel=0.035)
    # Kapi ic panelleri, kol dayama
    for sx in (-1, 1):
        bm_add_box_clean(im, (sx * 1.085, -2.56, 1.60), (0.04, 1.30, 0.16), mat_idx=1, bevel=0.012)
        bm_add_box_clean(im, (sx * 1.045, -2.42, 1.665), (0.07, 0.42, 0.045), mat_idx=2, bevel=0.012)
    bmesh.ops.recalc_face_normals(im, faces=im.faces)
    _merge_bmesh(im, cavity_bm)      # kabin ic duvarlari: normaller zaten iceri bakiyor
    cavity_bm.free()
    interior = create_mesh_object("Cab_Interior_View", im, [mats["cab_inner"]] * len(INNER_COLORS),
                                  smooth_angle=40.0, col=col, recalc_normals=False)
    _paint_inner(interior)

    # Surucu (blender/build_driver.py uretir; ayri obje: arac park halindeyken oyunda gizlenir)
    with bpy.data.libraries.load(os.path.join(ASSET_DIR, "driver", "cab_driver.blend"), link=False) as (src, dst):
        dst.objects = ["Cab_Driver"]
    driver = dst.objects[0]
    link_obj(driver, col)
    driver.location = (DRIVER_X, 0.0, 0.0)
    return interior, driver


# Kokpitteki (build_cockpit.py WIPERS) cift kollu pantograf sileceklerin aynisi: ad, x, kol, lastik, ic/dis yaricap
WIPER_SCALE = 0.88
WIPERS = [("Wiper_Ext_R", -0.80, 0.52, 0.70, 0.17, 0.87), ("Wiper_Ext_L", 0.13, 0.53, 0.70, 0.19, 0.89)]


def build_exterior_wipers(mats, col):
    """Alt kenarda yatik park eder; oyunda yerel normal ekseni etrafinda doner (updateExteriorWipers)."""
    out = []
    k = WIPER_SCALE
    for name, px, arm, blade, r0, r1 in WIPERS:
        w = bmesh.new()
        c = (r0 + r1) / 2 * k
        arm, blade = arm * k, blade * k
        # yerel eksen: x boyunca kol, z yukari, -y disari
        bm_add_cyl(w, (0, -0.014, 0), 0.023, 0.034, segments=12, axis='Y', mat_idx=0, bevel=0.004)
        bm_add_cyl(w, (0, -0.034, 0), 0.012, 0.010, segments=8, axis='Y', mat_idx=1)
        # iki paralel kol
        bm_add_tube_between(w, (0.0, -0.026, 0.004), (arm, -0.023, 0.015), 0.0062, segments=6, mat_idx=0)
        bm_add_tube_between(w, (0.015, -0.026, 0.026), (arm - 0.02, -0.023, 0.032), 0.0045, segments=6, mat_idx=0)
        bm_add_box_clean(w, (0.012, -0.026, 0.014), (0.022, 0.010, 0.036), mat_idx=0)
        bm_add_box_clean(w, (arm - 0.008, -0.023, 0.022), (0.034, 0.012, 0.030), mat_idx=0, bevel=0.003)
        # ana cerceve, iki alt cerceve, tirnaklar, lastik
        bm_add_box_clean(w, (c, -0.018, 0.026), (blade * 0.58, 0.007, 0.011), mat_idx=0, bevel=0.002)
        for s in (-1, 1):
            bm_add_box_clean(w, (c + s * blade * 0.27, -0.012, 0.022), (blade * 0.38, 0.006, 0.009), mat_idx=0)
            for t in (-0.17, 0.17):
                bm_add_box_clean(w, (c + blade * (s * 0.27 + t), -0.009, 0.019), (0.012, 0.012, 0.016), mat_idx=0)
        bm_add_box_clean(w, (c, -0.004, 0.016), (blade, 0.009, 0.007), mat_idx=0)
        z = 1.722
        y = WS_Y + 0.15 * (z - WS_Z) / 1.10 - 0.036
        ob = create_mesh_object(name, w, [mats["chassis"], mats["alu"]], smooth_angle=40.0, col=col)
        ob.location = (px, y, z)
        ob.rotation_euler = (WS_ANGLE, 0, 0)
        out.append(ob)
    return tuple(out)


def _door_outline():
    """Kapi derz cizgisi (y, z) - on camurlugu izler, arka alt kose tekerlek ustunde."""
    pts = [(-1.80, 2.635), (-1.80, 1.30), (-1.835, 1.262)]
    for i in range(9):
        a = math.radians(66 + 84 * i / 8)
        pts.append((-2.25 + math.cos(a) * 0.80, 0.50 + math.sin(a) * 0.80))
    pts += [(-2.965, 0.885), (-3.345, 0.885), (-3.365, 1.56), (-3.335, 1.75), (-3.335, 2.635)]
    return pts


def _outline_band(pts, w):
    """Kapali cizgiyi iki yana w/2 kaydirip bant (dis, ic) noktalarini verir."""
    n = len(pts)
    outer, inner = [], []
    for i in range(n):
        p0, p1, p2 = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % n])
        d1, d2 = (p1 - p0).normalized(), (p2 - p1).normalized()
        n1, n2 = Vector((-d1.y, d1.x)), Vector((-d2.y, d2.x))
        m = (n1 + n2).normalized()
        k = (w / 2) / max(0.35, m.dot(n1))
        outer.append(p1 + m * k)
        inner.append(p1 - m * k)
    return outer, inner


def _bm_add_text(bm, text, height, mat_idx, place, depth=0.0, bold=True, spacing=1.0, resolution=2):
    """Yaziyi mesh olarak ekler. place(u, v, d) -> dunya konumu (u: saga, v: yukari, d: disari)."""
    cu = bpy.data.curves.new("_txt", 'FONT')
    path = os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts", "arialbd.ttf" if bold else "arial.ttf")
    if os.path.exists(path):
        cu.font = bpy.data.fonts.load(path, check_existing=True)
    cu.body, cu.align_x, cu.align_y = text, 'CENTER', 'CENTER'
    cu.space_character, cu.resolution_u, cu.extrude = spacing, resolution, depth / 2 / height
    ob = bpy.data.objects.new("_txt", cu)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    tmp = bmesh.new()
    tmp.from_mesh(me)
    ys = [v.co.y for v in tmp.verts]
    k = height / (max(ys) - min(ys))
    mid = (max(ys) + min(ys)) / 2
    for v in tmp.verts:
        v.co = Vector(place(v.co.x * k, (v.co.y - mid) * k, v.co.z * height + depth / 2))
    bmesh.ops.remove_doubles(tmp, verts=tmp.verts, dist=1e-5)
    for f in tmp.faces:
        f.material_index = mat_idx
    _merge_bmesh(bm, tmp)
    tmp.free()
    bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.curves.remove(cu)
    bpy.data.meshes.remove(me)


def build_door_and_brand(bm):
    """Kapi: gomme kol, kilit, mentese, alt citali, esik, tutamak, belediye yazisi. On: BORVAN amblemi (uydurma marka)."""
    GLOSS, CHROME, GREEN, RUBBER, AMBER = 8, 9, 10, 1, 4
    for sx in (-1, 1):
        X = 1.160
        # gomme kapi kolu: yuva + kol + kilit
        bm_add_box_clean(bm, (sx * (X + 0.0015), -1.925, 1.50), (0.006, 0.200, 0.092), mat_idx=GLOSS, bevel=0.002)
        bm_add_box_clean(bm, (sx * (X + 0.017), -1.930, 1.512), (0.016, 0.168, 0.030), mat_idx=RUBBER, bevel=0.005, bevel_segs=2)
        for dy in (-0.070, 0.070):
            bm_add_box_clean(bm, (sx * (X + 0.008), -1.930 + dy, 1.512), (0.016, 0.018, 0.024), mat_idx=RUBBER)
        bm_add_cyl(bm, (sx * (X + 0.006), -1.862, 1.478), 0.010, 0.008, segments=10, axis='X', mat_idx=CHROME)
        # on kenarda iki mentese
        for hz in (1.10, 1.50):
            bm_add_box_clean(bm, (sx * (X + 0.007), -3.352, hz), (0.018, 0.050, 0.070), mat_idx=RUBBER, bevel=0.005)
            bm_add_cyl(bm, (sx * (X + 0.017), -3.368, hz), 0.008, 0.082, segments=8, axis='Z', mat_idx=RUBBER)
        # cam alti esik fitili + govde boyunca karakter cizgisi
        bm_add_box_clean(bm, (sx * (X + 0.012), -2.56, 1.682), (0.022, 1.50, 0.018), mat_idx=RUBBER, bevel=0.004)
        # darbe citasi
        bm_add_box_clean(bm, (sx * (X + 0.007), -2.10, 1.355), (0.016, 0.52, 0.036), mat_idx=RUBBER, bevel=0.005)
        # B direginde dikey tutamak
        bm_add_polyline_tube(bm, [(sx * 1.155, -1.690, 1.42), (sx * 1.205, -1.690, 1.45), (sx * 1.205, -1.690, 2.16), (sx * 1.155, -1.690, 2.19)],
                             0.0125, segments=8, mat_idx=RUBBER)
        for hz in (1.42, 2.19):
            bm_add_box_clean(bm, (sx * (X + 0.003), -1.690, hz), (0.010, 0.045, 0.055), mat_idx=RUBBER, bevel=0.003)
        # belediye yazisi (kapi paneli, camin alti)
        side = lambda u, v, d, yc, zc, s=sx: (s * (X + 0.0012 + d), yc + s * u, zc + v)
        _bm_add_text(bm, "BELED\u0130YE", 0.074, GREEN, lambda u, v, d: side(u, v, d, -2.60, 1.585), spacing=1.08)
        _bm_add_text(bm, "TEM\u0130ZL\u0130K \u0130\u015eLER\u0130", 0.034, GREEN, lambda u, v, d: side(u, v, d, -2.60, 1.505), spacing=1.10)

    # On: parlak siyah marka bandi + krom cizgi + harfler + amblem
    slope = -math.atan2(0.02, 0.72)
    fy = lambda z: -3.58 - 0.02 * (z - 0.84) / 0.72
    bm_add_box_clean(bm, (0.0, fy(1.50) - 0.022, 1.500), (1.86, 0.050, 0.150), mat_idx=GLOSS, rot_euler=(slope, 0, 0), bevel=0.012, bevel_segs=2)
    bm_add_box_clean(bm, (0.0, fy(1.42) - 0.040, 1.421), (1.80, 0.022, 0.012), mat_idx=CHROME, rot_euler=(slope, 0, 0), bevel=0.003)
    _bm_add_text(bm, "BORVAN", 0.076, CHROME, lambda u, v, d: (u, fy(1.503) - 0.0465 - d, 1.503 + v), depth=0.012, spacing=1.75, resolution=4)
    # Amblem: krom altigen halka, siyah zemin, uc ruzgar kanadi (bora)
    ez, ey = 1.205, fy(1.205) - 0.052
    def ngon_ring(r0, r1, y0, y1, mat, n=6, rot=math.pi / 6):
        tmp = bmesh.new()
        ring = lambda r, y: [tmp.verts.new((math.cos(rot + 2 * math.pi * i / n) * r, y, ez + math.sin(rot + 2 * math.pi * i / n) * r)) for i in range(n)]
        a, b, c, d = ring(r1, y0), ring(r1 * 0.965, y1), ring(r0, y1), ring(r0, y0)
        for i in range(n):
            j = (i + 1) % n
            for p, q in ((a, b), (b, c), (c, d)):
                tmp.faces.new((p[i], p[j], q[j], q[i]))
        for f in tmp.faces:
            f.material_index = mat
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        _merge_bmesh(bm, tmp)
        tmp.free()
    ngon_ring(0.110, 0.132, ey + 0.03, ey - 0.016, CHROME)
    tmp = bmesh.new()
    tmp.faces.new([tmp.verts.new((math.cos(math.pi / 6 + math.pi / 3 * i) * 0.112, ey - 0.004, ez + math.sin(math.pi / 6 + math.pi / 3 * i) * 0.112)) for i in range(6)])
    for f in tmp.faces:
        f.material_index = GLOSS
    _merge_bmesh(bm, tmp)
    tmp.free()
    for i, (x0, x1) in enumerate(((-0.074, 0.040), (-0.060, 0.066), (-0.036, 0.078))):
        z0 = ez - 0.052 + i * 0.038
        prof = [(x0, z0), (x1 - 0.022, z0 + 0.012), (x1, z0 + 0.040), (x0 + 0.024, z0 + 0.024)]
        w = bmesh.new()
        lo = [w.verts.new((x, ey - 0.004, z)) for x, z in prof]
        hi = [w.verts.new((x * 0.97, ey - 0.015, z)) for x, z in prof]
        w.faces.new(hi)
        for k in range(4):
            w.faces.new((lo[k], lo[(k + 1) % 4], hi[(k + 1) % 4], hi[k]))
        bmesh.ops.recalc_face_normals(w, faces=w.faces)
        for f in w.faces:
            f.material_index = CHROME
        _merge_bmesh(bm, w)
        w.free()


def build_cab(mats, col):
    bm = bmesh.new()
    # Slots: 0=cab_white, 1=chassis(rubber/trim), 2=glass, 3=light_white, 4=light_amber, 5=alu, 6=interior, 7=plate_blank
    mlist = [
        mats["cab_white"], mats["chassis"], mats["cab_glass"],
        mats["light_white"], mats["light_amber"], mats["alu"],
        mats["interior"], mats["plate_blank"],
        mats["gloss"], mats["badge"], mats["green_dark"],   # 8 parlak siyah, 9 krom, 10 yazi yesili
    ]

    # --- Main Cab Shell with TRUE Arched Front Wheel Well Cutout ---
    # Front wheel center: Y = -2.25, Z = 0.50, tire radius = 0.50 -> cutout arch radius = 0.58
    wy, wz, r_cut = -2.25, 0.50, 0.58
    arch_cut_pts = []
    # Trace from rear of wheel well (angle ~15 deg) over the top to front of wheel well (angle ~165 deg)
    # Wait: in (Y, Z), rear is +Y (-2.25 + cos(a)*r), front is -Y (-2.25 - cos(a)*r).
    # We go counterclockwise in YZ: start at front bumper skirt, go UP front face, roof, DOWN rear wall,
    # then along bottom-rear, UP and OVER the wheel arch to bottom-front!
    cab_yz = [
        (-3.58, 0.84),  # lower front above bumper
        (-3.60, 1.56),  # front beltline
        (-3.45, 2.66),  # top of raked windshield
        (-3.26, 2.94),  # front roof corner
        (-1.54, 2.96),  # rear roof corner
        (-1.48, 2.86),  # rear upper bevel
        (-1.48, 0.62),  # rear lower corner behind wheel
        (-1.68, 0.62),  # start of rear wheel arch lip
    ]
    # Add wheel arch curve from rear (a=12 deg) over top (90 deg) to front (168 deg)
    for i in range(13):
        a = math.radians(12.0 + 156.0 * (i / 12.0))
        ay = wy + math.cos(a) * r_cut
        az = wz + math.sin(a) * r_cut
        cab_yz.append((ay, az))
    cab_yz.append((-2.88, 0.62))  # front skirt behind bumper
    cab_yz.append((-3.42, 0.62))  # meets front bumper cleanly

    # Ici bos kabuk + gercek cam acikliklari; ic yuzeyler Cab_Interior_View objesine gider
    shell_bm, cavity_bm = _carve_cab_shell(cab_yz, mats)
    _merge_bmesh(bm, shell_bm)
    shell_bm.free()

    # One-piece dark wheel-well liner across the full cab width + inner closing walls + dark underfloor
    liner_pts = []
    for i in range(13):
        a = math.radians(8.0 + 164.0 * (i / 12.0))
        liner_pts.append((wy + math.cos(a) * 0.615, wz + math.sin(a) * 0.615))
    for i in range(12, -1, -1):
        a = math.radians(8.0 + 164.0 * (i / 12.0))
        liner_pts.append((wy + math.cos(a) * 0.565, wz + math.sin(a) * 0.565))
    bm_add_extruded_profile_x(bm, liner_pts, -1.15, 1.15, mat_idx=1, bevel=0.004)
    wall_pts = [(wy + math.cos(math.radians(8.0 + 164.0 * (i / 12.0))) * 0.585,
                 wz + math.sin(math.radians(8.0 + 164.0 * (i / 12.0))) * 0.585) for i in range(13)]
    for sx in (-1, 1):
        bm_add_extruded_profile_x(bm, wall_pts, sx * 0.555 - 0.01, sx * 0.555 + 0.01, mat_idx=1)
    bm_add_box_clean(bm, (0.0, -3.13, 0.612), (2.24, 0.58, 0.02), mat_idx=1)
    bm_add_box_clean(bm, (0.0, -1.585, 0.612), (2.24, 0.19, 0.02), mat_idx=1)

    # Flush black rubber arch trim (both sides)
    for sx in (-1, 1):
        # Outer black rubber fender flare lip hugging the exact cutout
        x0 = sx * 1.14 if sx > 0 else sx * 1.205
        x1 = sx * 1.205 if sx > 0 else sx * 1.14
        flare_pts = []
        r_fi, r_fo = 0.575, 0.635
        for i in range(13):
            a = math.radians(8.0 + 164.0 * (i / 12.0))
            flare_pts.append((wy + math.cos(a) * r_fo, wz + math.sin(a) * r_fo))
        for i in range(12, -1, -1):
            a = math.radians(8.0 + 164.0 * (i / 12.0))
            flare_pts.append((wy + math.cos(a) * r_fi, wz + math.sin(a) * r_fi))
        bm_add_extruded_profile_x(bm, flare_pts, x0, x1, mat_idx=1, bevel=0.008)

        # Small front mudflap behind front tire
        bm_add_box_clean(bm, (sx * 1.00, -1.66, 0.42), (0.34, 0.022, 0.36), mat_idx=1, bevel=0.003)

    # --- Front Bumper Assembly (Y = -3.68..-3.38, Z = 0.46..0.88) ---
    bm_add_box_clean(bm, (0.0, -3.55, 0.67), (2.36, 0.30, 0.40), mat_idx=0, bevel=0.035, bevel_segs=2)
    # Dark lower bumper spoiler / step lip
    bm_add_box_clean(bm, (0.0, -3.62, 0.48), (2.30, 0.22, 0.10), mat_idx=1, bevel=0.015)
    # Central bumper air intake recess + step bar
    bm_add_box_clean(bm, (0.0, -3.69, 0.64), (1.06, 0.05, 0.20), mat_idx=1, bevel=0.01)
    # Blank front license plate holder (no text/numbers)
    bm_add_box_clean(bm, (0.0, -3.715, 0.64), (0.52, 0.016, 0.115), mat_idx=7, bevel=0.003)

    # Headlights (rectangular modern commercial clusters) + amber corner indicators + lower fog lights
    for sx in (-1, 1):
        # Black headlight housing
        bm_add_box_clean(bm, (sx * 0.88, -3.68, 0.70), (0.44, 0.06, 0.19), mat_idx=1, bevel=0.01)
        # Main white headlight lens
        bm_add_box_clean(bm, (sx * 0.83, -3.705, 0.70), (0.29, 0.03, 0.14), mat_idx=3, bevel=0.006)
        # Amber corner turn signal
        bm_add_box_clean(bm, (sx * 1.04, -3.695, 0.70), (0.11, 0.04, 0.14), mat_idx=4, bevel=0.006)
        # Lower fog lamp
        bm_add_box_clean(bm, (sx * 0.86, -3.70, 0.53), (0.16, 0.025, 0.075), mat_idx=3, bevel=0.004)
        # Small amber side turn signal behind front wheel arch
        bm_add_box_clean(bm, (sx * 1.172, -1.68, 1.18), (0.024, 0.11, 0.048), mat_idx=4, bevel=0.004)

    # --- Front Radiator Grille (clean dark louvers, NO brand logo) ---
    bm_add_box_clean(bm, (0.0, -3.600, 1.20), (1.82, 0.045, 0.48), mat_idx=1, bevel=0.018)
    for k in range(5):
        gz = 1.01 + k * 0.088
        bm_add_box_clean(bm, (0.0, -3.628, gz), (1.72, 0.026, 0.038), mat_idx=1, bevel=0.004)
    # Corner air deflectors (vertical aerodynamic channels on front cab corners)
    for sx in (-1, 1):
        bm_add_box_clean(bm, (sx * 1.08, -3.59, 1.28), (0.12, 0.055, 0.54), mat_idx=1, bevel=0.01)

    # --- Windshield, Rubber Gasket, Wipers & Sun Visor (FLUSH with raked cab face!) ---
    # Front cab face runs from (-3.60, 1.56) at bottom to (-3.45, 2.66) at top.
    # Negative X rotation tilts +Z backward toward +Y, matching the cab's exact slope!
    ws_angle, ws_y, ws_z = WS_ANGLE, WS_Y, WS_Z
    # Black rubber gasket frame around the real opening (slightly proud of the white front plane)
    _bm_add_frame(bm, (0.0, ws_y - 0.012, ws_z), 2.14, 0.96, 0.085, 0.080, 0.045, 1, 'Y', angle=ws_angle, bevel=0.006)
    # Single-layer smoked glass pane seated inside the gasket
    _bm_add_pane(bm, (0.0, ws_y - 0.020, ws_z), 2.02, 0.85, 2, 'Y', angle=ws_angle)

    # Exterior roof sun visor (sloped cleanly above windshield top)
    bm_add_box_clean(bm, (0.0, -3.54, 2.74), (2.22, 0.24, 0.09), mat_idx=1, rot_euler=(0.30, 0, 0), bevel=0.015)
    # Roof clearance amber marker lights
    for sx in (-1, 1):
        bm_add_box_clean(bm, (sx * 0.92, -3.40, 2.94), (0.10, 0.06, 0.045), mat_idx=4, bevel=0.006)

    # --- Side Windows, Door Handles & Clean Non-Overlapping Entry Steps ---
    for sx in (-1, 1):
        wx = sx * 1.158
        # Side window rubber seal
        _bm_add_frame(bm, (wx, SIDE_Y, SIDE_Z), 1.48, 0.84, 0.075, 0.075, 0.035, 1, 'X', bevel=0.006)
        # Side tinted glass
        _bm_add_pane(bm, (wx + sx * 0.008, SIDE_Y, SIDE_Z), 1.38, 0.74, 2, 'X', sx=sx)
        # Vertical window divider mullion
        bm_add_box_clean(bm, (wx + sx * 0.018, -2.96, 2.12), (0.020, 0.035, 0.78), mat_idx=1)
        # Recessed 2-step entry stairs positioned cleanly AHEAD of wheel arch (Y = -3.34..-2.96, zero overlap!)
        bm_add_box_clean(bm, (sx * 1.11, -3.14, 0.70), (0.14, 0.36, 0.30), mat_idx=1, bevel=0.008)
        bm_add_box_clean(bm, (sx * 1.13, -3.14, 0.58), (0.13, 0.32, 0.024), mat_idx=5, bevel=0.003)
        bm_add_box_clean(bm, (sx * 1.13, -3.14, 0.80), (0.13, 0.32, 0.024), mat_idx=5, bevel=0.003)

    # --- Dual-Piece Side Mirrors + Kerb Blind-Spot Mirror (extends to X = +-1.37 -> total ~2.74 m) ---
    for sx in (-1, 1):
        # Upper & lower tubular mirror arms
        bm_add_polyline_tube(bm, [
            (sx * 1.15, -3.22, 2.48),
            (sx * 1.35, -3.26, 2.48),
            (sx * 1.35, -3.26, 1.88),
            (sx * 1.15, -3.22, 1.88),
        ], 0.014, segments=8, mat_idx=1)
        # Main tall vertical mirror housing
        bm_add_box_clean(bm, (sx * 1.36, -3.27, 2.28), (0.055, 0.17, 0.36), mat_idx=1, bevel=0.012)
        bm_add_box_clean(bm, (sx * 1.36, -3.182, 2.28), (0.042, 0.012, 0.32), mat_idx=5)  # mirror glass face
        # Wide-angle lower mirror housing
        bm_add_box_clean(bm, (sx * 1.36, -3.27, 1.98), (0.055, 0.16, 0.17), mat_idx=1, bevel=0.01)
        bm_add_box_clean(bm, (sx * 1.36, -3.185, 1.98), (0.042, 0.012, 0.14), mat_idx=5)

    # Kerbside (-X) blind-spot mirror above right passenger window + front-view mirror on right roof corner
    bm_add_polyline_tube(bm, [(-1.14, -2.60, 2.66), (-1.30, -2.60, 2.62)], 0.011, segments=8, mat_idx=1)
    bm_add_box_clean(bm, (-1.31, -2.60, 2.58), (0.08, 0.24, 0.12), mat_idx=1, rot_euler=(0, 0.45, 0), bevel=0.012)
    bm_add_polyline_tube(bm, [(-1.08, -3.44, 2.74), (-1.24, -3.66, 2.72)], 0.011, segments=8, mat_idx=1)
    bm_add_box_clean(bm, (-1.24, -3.68, 2.68), (0.20, 0.10, 0.14), mat_idx=1, rot_euler=(0.45, 0, -0.3), bevel=0.012)

    # Rear cab air intake snorkel behind left (+X) cab corner
    bm_add_box_clean(bm, (0.86, -1.42, 2.10), (0.22, 0.14, 1.55), mat_idx=1, bevel=0.02)

    build_door_and_brand(bm)
    cab = create_mesh_object("Cab_Body", bm, mlist, origin=(0.0, 0.0, 0.0), smooth_angle=35.0, col=col)
    # Kabin gizlenince (kokpit kamerasi) ic mekan & surucu de onunla gizlenir
    for part in build_cab_interior(mats, col, cavity_bm) + build_exterior_wipers(mats, col):
        _parent_keep_world(part, cab)
    return cab


# ==============================================================================
# 5. COMPACTOR BODY, DECAL PANELS & TRASH VOLUME
# ==============================================================================

def build_compactor_body(mats, col):
    bm = bmesh.new()
    # Slots: 0=green, 1=green_dark, 2=safety_tape, 3=chassis, 4=tire, 5=alu
    mlist = [mats["green"], mats["green_dark"], mats["safety_tape"], mats["chassis"], mats["tire"], mats["alu"]]

    # True thick-walled hollow green box:
    # Outer: X = -1.21..+1.21 (2.42m), Y = -1.32..+2.15 (3.47m), Z = 1.02..3.08 (2.06m)
    # Wall thickness: 0.10m (open at rear Y = +2.15 so tailgate opens into deep real cavity!)
    y_front, y_rear = -1.32, 2.15
    y_mid = (y_front + y_rear) * 0.5
    length = y_rear - y_front
    z_bot, z_top = 1.02, 3.08
    z_mid = (z_bot + z_top) * 0.5
    height = z_top - z_bot
    half_w = 1.21
    wall_t = 0.10

    # Floor slab
    bm_add_box_clean(bm, (0.0, y_mid, z_bot + 0.06), (half_w * 2, length, 0.12), mat_idx=0, bevel=0.015)
    # Roof slab
    bm_add_box_clean(bm, (0.0, y_mid, z_top - 0.05), (half_w * 2, length, 0.10), mat_idx=0, bevel=0.02)
    # Front bulkhead wall
    bm_add_box_clean(bm, (0.0, y_front + 0.06, z_mid), (half_w * 2, 0.12, height), mat_idx=0, bevel=0.02)
    # Left & Right thick side walls
    for sx in (-1, 1):
        bm_add_box_clean(bm, (sx * (half_w - wall_t * 0.5), y_mid, z_mid), (wall_t, length, height - 0.16), mat_idx=0, bevel=0.012)

    # Interior dark steel wear floor & guide rail strips (visible when tailgate opens)
    bm_add_box_clean(bm, (0.0, y_mid + 0.05, z_bot + 0.125), (2.18, length - 0.14, 0.02), mat_idx=3)
    # Interior ejector plate resting near the front bulkhead
    bm_add_box_clean(bm, (0.0, y_front + 0.24, z_mid), (2.12, 0.10, 1.76), mat_idx=1, bevel=0.015)

    # Prominent exterior vertical structural box ribs (front, mid-front, rear flange)
    for ry, rw in ((-1.26, 0.12), (2.09, 0.13)):
        for sx in (-1, 1):
            bm_add_box_clean(bm, (sx * 1.225, ry, z_mid), (0.055, rw, height + 0.02), mat_idx=1, bevel=0.008)
        # Top cross-rib
        bm_add_box_clean(bm, (0.0, ry, z_top + 0.015), (2.46, rw, 0.05), mat_idx=1, bevel=0.008)

    # Longitudinal top & bottom cornice beams on both sides
    for sx in (-1, 1):
        bm_add_box_clean(bm, (sx * 1.22, y_mid, z_top - 0.06), (0.045, length, 0.11), mat_idx=0, bevel=0.01)
        bm_add_box_clean(bm, (sx * 1.22, y_mid, z_bot + 0.07), (0.045, length, 0.14), mat_idx=0, bevel=0.01)
        # Full-length amber/yellow reflective safety strip along lower side skirt
        bm_add_box_clean(bm, (sx * 1.246, y_mid, z_bot + 0.07), (0.012, length - 0.16, 0.055), mat_idx=2, bevel=0.002)

    # Roof reinforcement ribs
    for ry in (-0.65, 0.05, 0.75, 1.45):
        bm_add_box_clean(bm, (0.0, ry, z_top + 0.015), (2.36, 0.07, 0.045), mat_idx=1, bevel=0.006)

    # Upper rear hinge brackets (where Tailgate_Hinge mounts at Y = 2.15, Z = 3.04)
    for sx in (-1, 1):
        bm_add_box_clean(bm, (sx * 0.92, 2.15, 3.05), (0.14, 0.22, 0.14), mat_idx=1, bevel=0.01)
        bm_add_cyl(bm, (sx * 0.92, 2.15, 3.04), 0.036, 0.20, segments=12, axis='X', mat_idx=3)

    compactor = create_mesh_object("Compactor_Body", bm, mlist, origin=(0.0, 0.0, 0.0), smooth_angle=35.0, col=col)

    # --- Clean 0-1 UV Decal Panels (`Decal_Panel_L`, `Decal_Panel_R`) ---
    decal_panels = {}
    for side, sx in (("L", 1), ("R", -1)):
        dbm = bmesh.new()
        uv_layer = dbm.loops.layers.uv.new("UVMap")
        # Thin framed flat panel sitting cleanly outside the side wall (no Z-fighting)
        px = sx * 1.224
        y0, y1 = -1.04, 1.84
        z0, z1 = 1.38, 2.74
        # Outer thin frame
        bm_add_box_clean(dbm, (px - sx * 0.008, (y0 + y1) * 0.5, (z0 + z1) * 0.5),
                         (0.016, (y1 - y0) + 0.06, (z1 - z0) + 0.06), mat_idx=1, bevel=0.004)
        # Flat quad with exact 0-1 planar UV
        if sx > 0:  # Left (+X), normal pointing +X
            v0 = dbm.verts.new((px + 0.004, y0, z0))
            v1 = dbm.verts.new((px + 0.004, y1, z0))
            v2 = dbm.verts.new((px + 0.004, y1, z1))
            v3 = dbm.verts.new((px + 0.004, y0, z1))
            uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
        else:       # Right (-X), normal pointing -X
            v0 = dbm.verts.new((px - 0.004, y1, z0))
            v1 = dbm.verts.new((px - 0.004, y0, z0))
            v2 = dbm.verts.new((px - 0.004, y0, z1))
            v3 = dbm.verts.new((px - 0.004, y1, z1))
            uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
        f = dbm.faces.new([v0, v1, v2, v3])
        f.material_index = 0
        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv

        d_obj = create_mesh_object(f"Decal_Panel_{side}", dbm, [mats["decal_blank"], mats["green_dark"]],
                                   origin=(px, (y0 + y1) * 0.5, (z0 + z1) * 0.5), smooth_angle=35.0, col=col)
        decal_panels[side] = d_obj

    # --- Trash Inside Volume Reference (`Trash_Inside_Volume`) ---
    tbm = bmesh.new()
    bm_add_box_clean(tbm, (0.0, 0.46, 2.04), (2.10, 3.24, 1.76), mat_idx=0)
    trash_vol = create_mesh_object("Trash_Inside_Volume", tbm, [mats["interior"]],
                                   origin=(0.0, 0.46, 2.04), smooth_angle=35.0, col=col)
    trash_vol.display_type = 'WIRE'
    trash_vol.hide_render = True

    return compactor, decal_panels, trash_vol


# ==============================================================================
# 6. TAILGATE, COMPACTOR MECHANISM, LIFTER, FOOTBOARDS, CONTROL BOX & LIGHTS
# ==============================================================================

def build_tailgate_and_lifter(mats, col):
    parts = {}

    # Tailgate hinge world position (exact top-rear hinge line of Compactor_Body)
    HINGE_POS = Vector((0.0, 2.15, 3.04))
    hinge_empty = bpy.data.objects.new("Tailgate_Hinge", None)
    hinge_empty.empty_display_type = 'ARROWS'
    hinge_empty.empty_display_size = 0.45
    hinge_empty.location = HINGE_POS
    link_obj(hinge_empty, col)
    parts["Tailgate_Hinge"] = hinge_empty

    # --- A. Tailgate_Body (Thick-walled sloped trapezoidal green tailgate + deep hopper) ---
    bm = bmesh.new()
    # Slots: 0=green, 1=green_dark, 2=chassis (hoses/interior wear plate)
    mlist = [mats["green"], mats["green_dark"], mats["chassis"], mats["interior"]]

    # Left & Right thick trapezoidal side walls (X = +-1.10..+-1.21)
    # Profile in (Y, Z): mates cleanly at Y = 2.15, slopes down toward rear hopper lip at Y = 3.46
    side_wall_yz = [
        (2.15, 1.00),
        (2.76, 0.90),  # deep hopper belly
        (3.46, 1.02),  # rear lower hopper corner
        (3.46, 1.50),  # rear loading sill height
        (3.26, 1.88),  # sloped opening cutout
        (2.96, 2.86),  # upper sloped rear face
        (2.72, 3.06),  # top rear roof corner
        (2.15, 3.06),  # top hinge line
    ]
    for sx in (-1, 1):
        x0 = sx * 1.09 if sx > 0 else sx * 1.21
        x1 = sx * 1.21 if sx > 0 else sx * 1.09
        bm_add_extruded_profile_x(bm, side_wall_yz, x0, x1, mat_idx=0, bevel=0.014)

        # Slightly darker green diagonal structural side ribs & protective frame
        rib_yz = [
            (2.22, 2.94),
            (2.38, 2.94),
            (3.22, 1.12),
            (3.04, 1.12),
        ]
        rx0 = sx * 1.20 if sx > 0 else sx * 1.255
        rx1 = sx * 1.255 if sx > 0 else sx * 1.20
        bm_add_extruded_profile_x(bm, rib_yz, rx0, rx1, mat_idx=1, bevel=0.008)

        # Lower side protective skirt rail
        bm_add_box_clean(bm, (sx * 1.23, 2.82, 1.04), (0.055, 1.24, 0.14), mat_idx=1, bevel=0.008)
        # Upper side hinge reinforcement flange
        bm_add_box_clean(bm, (sx * 1.22, 2.22, 2.96), (0.05, 0.24, 0.22), mat_idx=1, bevel=0.008)

    # Thick Roof Deck of Tailgate (Y = 2.15..2.75, Z = 2.96..3.07)
    bm_add_box_clean(bm, (0.0, 2.45, 3.015), (2.40, 0.62, 0.11), mat_idx=0, bevel=0.015)

    # Upper Sloped Rear Backplate (above hopper opening: from (2.74, 3.04) down to (3.08, 2.10))
    back_yz = [
        (2.68, 3.04),
        (2.76, 3.04),
        (3.16, 2.02),
        (3.06, 2.00),
    ]
    bm_add_extruded_profile_x(bm, back_yz, -1.11, 1.11, mat_idx=0, bevel=0.012)

    # Deep Hopper Trough Floor & Curved Rear Sill (thick multi-segment tub!)
    hopper_yz = [
        (2.15, 1.00),
        (2.76, 0.90),
        (3.46, 1.02),
        (3.46, 1.48),  # rear lip outer
        (3.34, 1.48),  # rear lip top
        (3.30, 1.12),  # inner rear slope
        (2.76, 1.01),  # inner trough bottom
        (2.15, 1.12),  # inner front ramp toward compactor
    ]
    bm_add_extruded_profile_x(bm, hopper_yz, -1.10, 1.10, mat_idx=1, bevel=0.01)

    # Closed dark throat panel: hopper no longer looks straight into the empty body
    bm_add_box_clean(bm, (0.0, 2.185, 2.015), (2.20, 0.03, 1.93), mat_idx=3)
    # Fixed barrels of the packer slide cylinders (rods travel with the slide plate, never through the roof)
    for sx in (-1, 1):
        bm_add_tube_between(bm, (sx * 0.90, 2.350, 2.96), (sx * 0.90, 2.558, 2.42), 0.045, segments=12, mat_idx=2)

    # Dark wear plate lining inside the hopper bottom
    bm_add_box_clean(bm, (0.0, 2.86, 1.035), (2.14, 0.78, 0.03), mat_idx=2)

    # Flexible black hydraulic hoses looping over top hinge line
    for hx in (-0.36, -0.24, 0.24, 0.36):
        bm_add_polyline_tube(bm, [
            (hx, 2.02, 3.10),
            (hx, 2.15, 3.22),
            (hx, 2.34, 3.18),
            (hx, 2.48, 3.06),
        ], 0.018, segments=8, mat_idx=2)

    parts["Tailgate_Body"] = create_mesh_object("Tailgate_Body", bm, mlist, origin=tuple(HINGE_POS), smooth_angle=35.0, col=col)

    # --- B. Tailgate Lift Hydraulic Cylinders (`Hydraulic_Tailgate_L`, `Hydraulic_Tailgate_R`) ---
    for side, sx in (("L", 1), ("R", -1)):
        hbm = bmesh.new()
        hmlist = [mats["green_dark"], mats["chrome"], mats["chassis"]]
        # Outside the side walls: barrel pinned to the body, chrome rod pinned to the tailgate.
        # (js/blender-vehicles.js aims both parts at each other while the tailgate opens)
        p_bot = Vector((sx * 1.300, 1.95, 1.90))
        p_top = Vector((sx * 1.300, 2.58, 2.74))
        axis = (p_top - p_bot).normalized()
        # Rod (chrome, 1.00 m, slides inside the barrel) + clevis on tailgate
        bm_add_tube_between(hbm, p_top - axis * 1.00, p_top, 0.026, segments=12, mat_idx=1)
        bm_add_cyl(hbm, p_top, 0.046, 0.075, segments=12, axis='X', mat_idx=2)
        bm_add_cyl(hbm, (sx * 1.245, p_top.y, p_top.z), 0.030, 0.10, segments=10, axis='X', mat_idx=2)
        parts[f"Hydraulic_Tailgate_{side}"] = create_mesh_object(
            f"Hydraulic_Tailgate_{side}", hbm, hmlist, origin=tuple(p_top), smooth_angle=35.0, col=col
        )
        # Barrel + gland cap + body pin
        bbm2 = bmesh.new()
        bm_add_tube_between(bbm2, p_bot, p_bot + axis * 0.60, 0.043, segments=14, mat_idx=0)
        bm_add_tube_between(bbm2, p_bot + axis * 0.56, p_bot + axis * 0.61, 0.049, segments=14, mat_idx=2)
        bm_add_cyl(bbm2, p_bot, 0.050, 0.08, segments=12, axis='X', mat_idx=2)
        bm_add_cyl(bbm2, (sx * 1.245, p_bot.y, p_bot.z), 0.030, 0.10, segments=10, axis='X', mat_idx=2)
        parts[f"Hydraulic_Barrel_{side}"] = create_mesh_object(
            f"Hydraulic_Barrel_{side}", bbm2, hmlist, origin=tuple(p_bot), smooth_angle=35.0, col=col
        )

    # --- C. Compactor Slide Plate (`Compactor_SlidePlate`) & Sweep Blade (`Compactor_SweepBlade`) ---
    # Slide plate rides inside the tailgate sloped upper track (origin at center of slide carriage)
    SLIDE_ORIGIN = Vector((0.0, 2.78, 2.18))
    sbm = bmesh.new()
    smlist = [mats["green"], mats["green_dark"], mats["chrome"], mats["chassis"]]
    # Sloped track parallel to the tailgate backplate (top leans toward the cab)
    slide_ang = math.radians(21.0)
    bm_add_box_clean(sbm, (0.0, 2.822, 2.07), (2.15, 0.12, 0.64), mat_idx=0, rot_euler=(slide_ang, 0, 0), bevel=0.012)
    # Reinforcement ribs on slide plate
    for rx in (-0.70, 0.0, 0.70):
        bm_add_box_clean(sbm, (rx, 2.738, 2.038), (0.08, 0.08, 0.58), mat_idx=1, rot_euler=(slide_ang, 0, 0), bevel=0.006)
    # Chrome rods of the slide cylinders (barrels are fixed on Tailgate_Body)
    for sx in (-1, 1):
        bm_add_tube_between(sbm, (sx * 0.90, 2.681, 2.10), (sx * 0.90, 2.535, 2.48), 0.026, segments=12, mat_idx=2)
        bm_add_box_clean(sbm, (sx * 0.90, 2.735, 2.10), (0.07, 0.15, 0.07), mat_idx=3, rot_euler=(slide_ang, 0, 0), bevel=0.006)
    parts["Compactor_SlidePlate"] = create_mesh_object(
        "Compactor_SlidePlate", sbm, smlist, origin=tuple(SLIDE_ORIGIN), smooth_angle=35.0, col=col
    )

    # Sweep/packer blade hinged at the bottom edge of SlidePlate
    SWEEP_ORIGIN = Vector((0.0, 2.94, 1.76))
    wbm = bmesh.new()
    wmlist = [mats["green_dark"], mats["chassis"], mats["chrome"]]
    # Pivot hinge shaft
    bm_add_cyl(wbm, SWEEP_ORIGIN, 0.045, 2.15, segments=12, axis='X', mat_idx=1)
    # Curved/angled steel scoop blade extending down into hopper
    blade_yz = [
        (2.90, 1.76),
        (2.98, 1.76),
        (3.14, 1.24),
        (2.88, 1.18),
        (2.86, 1.26),
        (3.02, 1.31),
    ]
    bm_add_extruded_profile_x(wbm, blade_yz, -1.075, 1.075, mat_idx=0, bevel=0.008)
    # Blade actuation linkage arms
    for sx in (-1, 1):
        bm_add_tube_between(wbm, (sx * 0.62, 2.86, 1.76), (sx * 0.62, 3.02, 1.38), 0.026, segments=10, mat_idx=2)
    parts["Compactor_SweepBlade"] = create_mesh_object(
        "Compactor_SweepBlade", wbm, wmlist, origin=tuple(SWEEP_ORIGIN), smooth_angle=35.0, col=col
    )

    # --- D. Container Lifter Pivot & Arms (`Lifter_Pivot` -> `Container_Lifter_Arms`) ---
    LIFTER_ORIGIN = Vector((0.0, 3.46, 1.06))
    lifter_empty = bpy.data.objects.new("Lifter_Pivot", None)
    lifter_empty.empty_display_type = 'ARROWS'
    lifter_empty.empty_display_size = 0.35
    lifter_empty.location = LIFTER_ORIGIN
    link_obj(lifter_empty, col)
    parts["Lifter_Pivot"] = lifter_empty

    lbm = bmesh.new()
    # Slots: 0=green, 1=green_dark, 2=chassis, 3=chrome, 4=red_white
    lmlist = [mats["green"], mats["green_dark"], mats["chassis"], mats["chrome"], mats["red_white"]]

    # Main horizontal hinged lifting bar & comb plate
    bm_add_cyl(lbm, (0.0, 3.46, 1.06), 0.042, 1.92, segments=14, axis='X', mat_idx=2)
    bm_add_box_clean(lbm, (0.0, 3.52, 1.24), (1.76, 0.08, 0.36), mat_idx=0, bevel=0.01)
    # Comb teeth bar for standard EN-840 wheelie bins
    bm_add_box_clean(lbm, (0.0, 3.57, 1.38), (1.68, 0.06, 0.06), mat_idx=1, bevel=0.006)
    for k in range(11):
        tx = -0.75 + k * 0.15
        bm_add_box_clean(lbm, (tx, 3.60, 1.42), (0.045, 0.04, 0.055), mat_idx=2, bevel=0.004)

    # Two robust container-gripping arms / forks / claws
    for sx in (-1, 1):
        ax = sx * 0.58
        # Vertical arm plate
        bm_add_box_clean(lbm, (ax, 3.58, 1.18), (0.09, 0.14, 0.42), mat_idx=1, bevel=0.008)
        # Forward-extending fork/claw
        bm_add_box_clean(lbm, (ax, 3.69, 1.04), (0.08, 0.24, 0.08), mat_idx=2, bevel=0.008)
        # Upper clamp hook
        bm_add_box_clean(lbm, (ax, 3.66, 1.34), (0.08, 0.14, 0.07), mat_idx=2, bevel=0.006)
        # Small side-lower hydraulic actuator cylinder pushing lifter
        p1 = (sx * 0.86, 3.22, 0.96)
        p2 = (sx * 0.86, 3.54, 1.24)
        pm = Vector(p1).lerp(Vector(p2), 0.55)
        bm_add_tube_between(lbm, p1, pm, 0.036, segments=10, mat_idx=1)
        bm_add_tube_between(lbm, pm, p2, 0.020, segments=10, mat_idx=3)

    # Bottom rear underrun bumper beam with red-white reflective warning strip
    bm_add_box_clean(lbm, (0.0, 3.53, 0.94), (1.88, 0.09, 0.12), mat_idx=2, bevel=0.008)
    # Red-white striped quad with clean 0-1 UV
    uv_layer = lbm.loops.layers.uv.new("UVMap")
    v0 = lbm.verts.new((-0.88, 3.582, 0.895))
    v1 = lbm.verts.new((0.88, 3.582, 0.895))
    v2 = lbm.verts.new((0.88, 3.582, 0.985))
    v3 = lbm.verts.new((-0.88, 3.582, 0.985))
    rf = lbm.faces.new([v0, v1, v2, v3])
    rf.material_index = 4
    for loop, uv in zip(rf.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop[uv_layer].uv = uv

    parts["Container_Lifter_Arms"] = create_mesh_object(
        "Container_Lifter_Arms", lbm, lmlist, origin=tuple(LIFTER_ORIGIN), smooth_angle=35.0, col=col
    )

    # --- E. Folding Worker Footboards (`Footboard_L`, `Footboard_R`) + Support Hanger Brackets ---
    for side, sx in (("L", 1), ("R", -1)):
        fb_origin = Vector((sx * 1.06, 3.22, 0.66))
        fbm = bmesh.new()
        fbmlist = [mats["green"], mats["alu"], mats["chassis"]]
        # Sturdy vertical hanger struts connecting tailgate bottom (Z=1.02) down to footboard hinge (Z=0.66)
        for hy in (3.04, 3.40):
            bm_add_box_clean(fbm, (sx * 1.06, hy, 0.84), (0.055, 0.055, 0.38), mat_idx=2, bevel=0.005)
        # Hinge barrel
        bm_add_cyl(fbm, (sx * 1.06, 3.22, 0.66), 0.026, 0.46, segments=10, axis='Y', mat_idx=2)
        # Green outer frame
        bm_add_box_clean(fbm, (sx * 1.31, 3.22, 0.66), (0.52, 0.48, 0.055), mat_idx=0, bevel=0.006)
        # Grated brushed-aluminum standing surface (slats)
        for k in range(6):
            sy = 3.03 + k * 0.076
            bm_add_box_clean(fbm, (sx * 1.31, sy, 0.688), (0.46, 0.042, 0.018), mat_idx=1, bevel=0.002)
        # Outer kick-stop rim
        bm_add_box_clean(fbm, (sx * 1.56, 3.22, 0.70), (0.025, 0.48, 0.06), mat_idx=0, bevel=0.004)
        parts[f"Footboard_{side}"] = create_mesh_object(
            f"Footboard_{side}", fbm, fbmlist, origin=tuple(fb_origin), smooth_angle=35.0, col=col
        )

    # --- F. Tubular Green Grab Rails (`GrabRail_L`, `GrabRail_R`) ---
    for side, sx in (("L", 1), ("R", -1)):
        gbm = bmesh.new()
        gmlist = [mats["green"], mats["chassis"]]
        # Outer vertical + angled grab rail next to footboard
        bm_add_polyline_tube(gbm, [
            (sx * 1.20, 3.00, 1.14),
            (sx * 1.33, 3.00, 1.18),
            (sx * 1.33, 3.00, 1.98),
            (sx * 1.20, 3.00, 2.02),
        ], 0.018, segments=8, mat_idx=0)   # gorevlinin onunde tek demir: el (IK) buradan tutar
        # Mounting flanges
        for pz in (1.14, 2.02):
            bm_add_box_clean(gbm, (sx * 1.21, 3.00, pz), (0.03, 0.10, 0.10), mat_idx=1, bevel=0.004)
        parts[f"GrabRail_{side}"] = create_mesh_object(
            f"GrabRail_{side}", gbm, gmlist, origin=(sx * 1.22, 3.22, 1.58), smooth_angle=35.0, col=col
        )

    # --- G. Right-Side External Hydraulic Control Box (`Control_Box_R`) ---
    cb_origin = Vector((-1.25, 2.86, 1.62))
    cbm = bmesh.new()
    cbmlist = [mats["chassis"], mats["alu"], mats["btn_green"], mats["btn_red"], mats["light_amber"]]
    # Main sealed steel control enclosure on right (-X) side
    bm_add_box_clean(cbm, (-1.27, 2.86, 1.62), (0.14, 0.34, 0.42), mat_idx=0, bevel=0.012)
    # Brushed metal face plate
    bm_add_box_clean(cbm, (-1.342, 2.86, 1.64), (0.014, 0.28, 0.34), mat_idx=1, bevel=0.003)
    # Green / Red / Amber push buttons
    bm_add_cyl(cbm, (-1.355, 2.78, 1.72), 0.022, 0.025, segments=12, axis='X', mat_idx=2)
    bm_add_cyl(cbm, (-1.355, 2.86, 1.72), 0.022, 0.025, segments=12, axis='X', mat_idx=2)
    bm_add_cyl(cbm, (-1.355, 2.94, 1.72), 0.026, 0.034, segments=12, axis='X', mat_idx=3)  # E-stop mushroom
    bm_add_cyl(cbm, (-1.355, 2.82, 1.62), 0.016, 0.020, segments=10, axis='X', mat_idx=4)
    bm_add_cyl(cbm, (-1.355, 2.90, 1.62), 0.016, 0.020, segments=10, axis='X', mat_idx=0)
    # Twin hydraulic control levers protruding below/side
    for ly in (2.78, 2.92):
        bm_add_tube_between(cbm, (-1.30, ly, 1.48), (-1.40, ly, 1.54), 0.010, segments=8, mat_idx=1)
        tmp = bmesh.new()
        bmesh.ops.create_uvsphere(tmp, u_segments=10, v_segments=8, radius=0.022)
        bmesh.ops.translate(tmp, verts=tmp.verts, vec=(-1.405, ly, 1.545))
        for f in tmp.faces:
            f.material_index = 0
        _merge_bmesh(cbm, tmp)
        tmp.free()
    parts["Control_Box_R"] = create_mesh_object(
        "Control_Box_R", cbm, cbmlist, origin=tuple(cb_origin), smooth_angle=35.0, col=col
    )

    # --- H. Rotating Amber Beacon Light & Rear Camera (`Beacon_Light`) ---
    bc_origin = Vector((0.0, 2.66, 3.12))
    bbm = bmesh.new()
    bbmlist = [mats["light_amber"], mats["chassis"], mats["glass"]]
    # Mounting stalk & dark base
    bm_add_cyl(bbm, (0.0, 2.66, 3.10), 0.085, 0.08, segments=16, axis='Z', mat_idx=1, bevel=0.008)
    # Emissive amber dome
    bm_add_cyl(bbm, (0.0, 2.66, 3.21), 0.072, 0.14, segments=18, axis='Z', mat_idx=0, bevel=0.022)
    # Small black backup camera housing beside beacon (at X = -0.22)
    bm_add_box_clean(bbm, (-0.22, 2.74, 3.09), (0.09, 0.11, 0.07), mat_idx=1, rot_euler=(0.35, 0, 0), bevel=0.008)
    bm_add_cyl(bbm, (-0.22, 2.795, 3.07), 0.022, 0.02, segments=12, axis='Y', mat_idx=2)
    parts["Beacon_Light"] = create_mesh_object(
        "Beacon_Light", bbm, bbmlist, origin=tuple(bc_origin), smooth_angle=35.0, col=col
    )

    # --- I. Upper Rear Corner Taillights (`Taillight_L`, `Taillight_R`) ---
    for side, sx in (("L", 1), ("R", -1)):
        tl_origin = Vector((sx * 1.02, 2.86, 2.84))
        tbm = bmesh.new()
        tmlist = [mats["chassis"], mats["light_red"], mats["light_amber"], mats["light_white"]]
        # Tilted to follow upper rear tailgate slope
        tilt = math.radians(21.0)
        # Main vertical housing
        bm_add_box_clean(tbm, (sx * 1.02, 2.86, 2.84), (0.14, 0.08, 0.36), mat_idx=0, rot_euler=(tilt, 0, 0), bevel=0.008)
        # Three stacked lenses: Red Stop/Tail (top), Amber Turn (mid), White Reverse (bottom)
        bm_add_box_clean(tbm, (sx * 1.02, 2.895, 2.94), (0.105, 0.025, 0.10), mat_idx=1, rot_euler=(tilt, 0, 0), bevel=0.003)
        bm_add_box_clean(tbm, (sx * 1.02, 2.915, 2.84), (0.105, 0.025, 0.09), mat_idx=2, rot_euler=(tilt, 0, 0), bevel=0.003)
        bm_add_box_clean(tbm, (sx * 1.02, 2.935, 2.74), (0.105, 0.025, 0.09), mat_idx=3, rot_euler=(tilt, 0, 0), bevel=0.003)
        # Thin protective dark steel wire guard cage bars
        for dz in (-0.17, -0.05, 0.05, 0.17):
            bm_add_box_clean(tbm, (sx * 1.02, 2.91 - dz * 0.36, 2.84 + dz), (0.16, 0.015, 0.012), mat_idx=0, rot_euler=(tilt, 0, 0))
        parts[f"Taillight_{side}"] = create_mesh_object(
            f"Taillight_{side}", tbm, tmlist, origin=tuple(tl_origin), smooth_angle=35.0, col=col
        )

    # --- J. Rear Warnings: Chevron Plates, Blank Plate Holder & Vertical Red Reflectors (`Rear_Warnings`) ---
    rw_origin = Vector((0.0, 2.96, 2.52))
    rbm = bmesh.new()
    rmlist = [mats["chevron"], mats["plate_blank"], mats["chassis"], mats["light_red"]]
    uv_layer = rbm.loops.layers.uv.new("UVMap")
    tilt = math.radians(21.0)

    # Two upper red-yellow chevron warning plates (X = +-0.58)
    for sx in (-1, 1):
        cx = sx * 0.58
        cy = 2.92
        cz = 2.66
        # Backing plate
        bm_add_box_clean(rbm, (cx, cy, cz), (0.46, 0.02, 0.16), mat_idx=2, rot_euler=(tilt, 0, 0), bevel=0.003)
        # Front UV-mapped chevron face
        rot_m = Euler((tilt, 0, 0), 'XYZ').to_matrix()
        corners = [
            Vector((-0.22, 0.013, -0.072)),
            Vector((0.22, 0.013, -0.072)),
            Vector((0.22, 0.013, 0.072)),
            Vector((-0.22, 0.013, 0.072)),
        ]
        verts = [rbm.verts.new(Vector((cx, cy, cz)) + rot_m @ c) for c in corners]
        cf = rbm.faces.new(verts)
        cf.material_index = 0
        for loop, uv in zip(cf.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
            loop[uv_layer].uv = uv

    # Central blank rectangular license plate holder (no text/numbers)
    bm_add_box_clean(rbm, (0.0, 2.98, 2.48), (0.54, 0.025, 0.13), mat_idx=2, rot_euler=(tilt, 0, 0), bevel=0.004)
    bm_add_box_clean(rbm, (0.0, 2.995, 2.48), (0.50, 0.014, 0.105), mat_idx=1, rot_euler=(tilt, 0, 0), bevel=0.002)

    # Vertical red reflective strips on rear outer corners
    for sx in (-1, 1):
        bm_add_box_clean(rbm, (sx * 1.15, 3.116, 2.38), (0.055, 0.022, 0.42), mat_idx=3, rot_euler=(tilt, 0, 0), bevel=0.003)

    parts["Rear_Warnings"] = create_mesh_object(
        "Rear_Warnings", rbm, rmlist, origin=tuple(rw_origin), smooth_angle=35.0, col=col
    )

    return parts


# ==============================================================================
# 7. MODULAR HIERARCHY ASSEMBLY
# ==============================================================================

def _parent_keep_world(child, parent):
    """Parent `child` to `parent` with Identity matrix_parent_inverse and clean local translation (glTF/Three.js ideal)."""
    bpy.context.view_layer.update()
    child_world_pos = child.matrix_world.translation.copy()
    parent_world_pos = parent.matrix_world.translation.copy()
    child.parent = parent
    child.matrix_parent_inverse = Matrix.Identity(4)
    child.location = child_world_pos - parent_world_pos
    bpy.context.view_layer.update()


def build_hierarchy(chassis, wheels, cab, compactor, decal_panels, trash_vol, tail_parts, col):
    # Root Empty at (0, 0, 0)
    root = bpy.data.objects.new("Truck_Root", None)
    root.empty_display_type = 'PLAIN_AXES'
    root.empty_display_size = 0.8
    root.location = Vector((0.0, 0.0, 0.0))
    link_obj(root, col)

    # Top-level children of Truck_Root
    _parent_keep_world(chassis, root)
    _parent_keep_world(cab, root)
    _parent_keep_world(compactor, root)

    # Compactor children
    _parent_keep_world(decal_panels["L"], compactor)
    _parent_keep_world(decal_panels["R"], compactor)
    _parent_keep_world(trash_vol, compactor)

    # Front Steer Pivots -> Front Wheels
    for side in ("FL", "FR"):
        w = wheels[side]
        pivot = bpy.data.objects.new(f"SteerPivot_{side}", None)
        pivot.empty_display_type = 'ARROWS'
        pivot.empty_display_size = 0.35
        pivot.location = w.location.copy()
        link_obj(pivot, col)
        _parent_keep_world(pivot, root)
        _parent_keep_world(w, pivot)

    # Rear Wheels directly under Truck_Root
    _parent_keep_world(wheels["RL"], root)
    _parent_keep_world(wheels["RR"], root)

    # Tailgate Hinge -> all tailgate sub-components
    hinge = tail_parts["Tailgate_Hinge"]
    _parent_keep_world(hinge, root)

    for key in (
        "Tailgate_Body",
        "Hydraulic_Tailgate_L",
        "Hydraulic_Tailgate_R",
        "Compactor_SlidePlate",
        "Lifter_Pivot",
        "Footboard_L",
        "Footboard_R",
        "GrabRail_L",
        "GrabRail_R",
        "Control_Box_R",
        "Beacon_Light",
        "Taillight_L",
        "Taillight_R",
        "Rear_Warnings",
    ):
        _parent_keep_world(tail_parts[key], hinge)

    # Cylinder barrels stay pinned to the body, rods travel with the tailgate
    _parent_keep_world(tail_parts["Hydraulic_Barrel_L"], root)
    _parent_keep_world(tail_parts["Hydraulic_Barrel_R"], root)

    # Sweep blade parented to Compactor_SlidePlate so it travels with the slide carriage!
    _parent_keep_world(tail_parts["Compactor_SweepBlade"], tail_parts["Compactor_SlidePlate"])

    # Container Lifter Arms parented to Lifter_Pivot
    _parent_keep_world(tail_parts["Container_Lifter_Arms"], tail_parts["Lifter_Pivot"])

    return root


# ==============================================================================
# 8. STUDIO LIGHTING, GROUND CATCHER & PREVIEW RENDERS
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

    # Bright neutral outdoor daylight world
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.72, 0.80, 0.88, 1.0)
    bg.inputs["Strength"].default_value = 0.9

    studio_col = ensure_collection("Studio")

    # Sun key light
    sun_data = bpy.data.lights.new("Sun_Key", type='SUN')
    sun_data.energy = 3.2
    sun_data.angle = math.radians(2.0)
    sun_obj = bpy.data.objects.new("Sun_Key", sun_data)
    sun_obj.rotation_euler = Euler((math.radians(52), math.radians(15), math.radians(-38)), 'XYZ')
    link_obj(sun_obj, studio_col)

    # Soft fill light from rear-right so tailgate & control box read crisply
    fill_data = bpy.data.lights.new("Area_Fill", type='AREA')
    fill_data.energy = 420.0
    fill_data.size = 6.0
    fill_obj = bpy.data.objects.new("Area_Fill", fill_data)
    fill_obj.location = Vector((-6.5, 6.5, 4.5))
    fill_obj.rotation_euler = (Vector((0, 0.5, 1.6)) - fill_obj.location).to_track_quat('-Z', 'Y').to_euler()
    link_obj(fill_obj, studio_col)

    # Subtle matte asphalt/concrete ground plane at Z = 0.0 (only in Studio collection, excluded from glTF export)
    gbm = bmesh.new()
    bmesh.ops.create_grid(gbm, x_segments=1, y_segments=1, size=24.0)
    gmat = _make_pbr_mat("Mat_Studio_Ground", "#8E949B", metallic=0.0, roughness=0.88)
    ground = create_mesh_object("Studio_Ground", gbm, [gmat], origin=(0.0, 0.0, -0.002), col=studio_col)

    # Camera
    cam_data = bpy.data.cameras.new("Studio_Camera")
    cam_data.lens = 45.0
    cam_obj = bpy.data.objects.new("Studio_Camera", cam_data)
    link_obj(cam_obj, studio_col)
    scene.camera = cam_obj

    return studio_col, cam_obj


def _aim_camera(cam_obj, loc, target, lens=45.0):
    cam_obj.data.lens = lens
    cam_obj.location = Vector(loc)
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.view_layer.update()


def render_previews(cam_obj, tail_parts):
    scene = bpy.context.scene
    center = Vector((0.0, 0.0, 1.55))

    shots = [
        ("preview_front_34.png", (-7.6, -9.0, 3.3), center, 44.0),
        ("preview_rear_34.png", (-6.8, 8.6, 3.1), Vector((0.0, 0.6, 1.55)), 44.0),
        ("preview_side.png", (-14.2, 0.0, 1.75), Vector((0.0, 0.0, 1.62)), 52.0),
    ]
    for fname, loc, tgt, lens in shots:
        _aim_camera(cam_obj, loc, tgt, lens=lens)
        scene.render.filepath = os.path.join(ASSET_DIR, fname)
        bpy.ops.render.render(write_still=True)

    # 4th shot: Open / Animated Test Pose
    hinge = tail_parts["Tailgate_Hinge"]
    lifter = tail_parts["Lifter_Pivot"]
    slide = tail_parts["Compactor_SlidePlate"]
    sweep = tail_parts["Compactor_SweepBlade"]

    orig_hinge_rot = hinge.rotation_euler.copy()
    orig_lifter_rot = lifter.rotation_euler.copy()
    orig_slide_loc = slide.location.copy()
    orig_sweep_rot = sweep.rotation_euler.copy()

    # Open tailgate +45 deg around X, tilt lifter +35 deg, slide compactor plate up along track, tilt sweep blade
    hinge.rotation_euler.x = math.radians(45.0)
    lifter.rotation_euler.x = math.radians(35.0)
    slide.location = orig_slide_loc + Vector((0.0, -0.14, 0.36))
    sweep.rotation_euler.x = math.radians(-28.0)
    bpy.context.view_layer.update()

    _aim_camera(cam_obj, (-8.2, 9.2, 3.5), Vector((0.0, 1.1, 2.0)), lens=42.0)
    scene.render.filepath = os.path.join(ASSET_DIR, "preview_open_test.png")
    bpy.ops.render.render(write_still=True)

    # Reset all animated parts back to 0° / neutral rest pose
    hinge.rotation_euler = orig_hinge_rot
    lifter.rotation_euler = orig_lifter_rot
    slide.location = orig_slide_loc
    sweep.rotation_euler = orig_sweep_rot
    bpy.context.view_layer.update()


# ==============================================================================
# 9. TECHNICAL VERIFICATION & EXPORT (.blend + .glb)
# ==============================================================================

def verify_and_report(truck_col):
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()

    total_verts = 0
    total_tris = 0
    all_min = Vector((1e9, 1e9, 1e9))
    all_max = Vector((-1e9, -1e9, -1e9))

    print("\n================ TECHNICAL REPORT ================")
    for obj in sorted(truck_col.objects, key=lambda o: o.name):
        if obj.type == 'MESH':
            eval_obj = obj.evaluated_get(depsgraph)
            me = eval_obj.to_mesh()
            me.calc_loop_triangles()
            v_cnt = len(me.vertices)
            t_cnt = len(me.loop_triangles)
            total_verts += v_cnt
            total_tris += t_cnt

            # World bounding box
            pts = [obj.matrix_world @ Vector(b) for b in obj.bound_box]
            z_min = min(p.z for p in pts)
            z_max = max(p.z for p in pts)
            if not obj.hide_render:
                for p in pts:
                    all_min.x = min(all_min.x, p.x)
                    all_min.y = min(all_min.y, p.y)
                    all_min.z = min(all_min.z, p.z)
                    all_max.x = max(all_max.x, p.x)
                    all_max.y = max(all_max.y, p.y)
                    all_max.z = max(all_max.z, p.z)
            print(f"  [MESH ] {obj.name:24s} | verts: {v_cnt:5d} | tris: {t_cnt:5d} | Z_min={z_min:.4f} Z_max={z_max:.4f} | parent={obj.parent.name if obj.parent else 'None'}")
            eval_obj.to_mesh_clear()
        else:
            loc = obj.matrix_world.translation
            print(f"  [EMPTY] {obj.name:24s} | world=({loc.x:.3f}, {loc.y:.3f}, {loc.z:.3f}) | parent={obj.parent.name if obj.parent else 'None'}")

    dims = all_max - all_min
    print("--------------------------------------------------")
    print(f"TOTAL VERTS: {total_verts} | TOTAL TRIS: {total_tris}")
    print(f"OVERALL SIZE (X width x Y length x Z height): {dims.x:.3f} m x {dims.y:.3f} m x {dims.z:.3f} m")
    print(f"BOUNDS: X[{all_min.x:.3f}, {all_max.x:.3f}] Y[{all_min.y:.3f}, {all_max.y:.3f}] Z[{all_min.z:.4f}, {all_max.z:.3f}]")
    print("==================================================\n")


def setup_demo_animation(wheels, tail_parts):
    """Add a 220-frame demo timeline in Blender so the user can press Spacebar to preview all animations."""
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = 220
    scene.frame_set(1)

    steer_fl = bpy.data.objects["SteerPivot_FL"]
    steer_fr = bpy.data.objects["SteerPivot_FR"]
    hinge = tail_parts["Tailgate_Hinge"]
    lifter = tail_parts["Lifter_Pivot"]
    slide = tail_parts["Compactor_SlidePlate"]
    sweep = tail_parts["Compactor_SweepBlade"]
    fb_l = tail_parts["Footboard_L"]
    fb_r = tail_parts["Footboard_R"]
    slide_base = slide.location.copy()

    def key_rot(obj, frame, rx=0.0, ry=0.0, rz=0.0):
        obj.rotation_euler = Euler((math.radians(rx), math.radians(ry), math.radians(rz)), 'XYZ')
        obj.keyframe_insert(data_path="rotation_euler", frame=frame)

    def key_loc(obj, frame, loc):
        obj.location = loc
        obj.keyframe_insert(data_path="location", frame=frame)

    # 1. Steer + Wheel Roll (Frames 1..60)
    for sp in (steer_fl, steer_fr):
        key_rot(sp, 1, 0, 0, 0)
        key_rot(sp, 15, 0, 0, 0)
        key_rot(sp, 30, 0, 0, 28)
        key_rot(sp, 45, 0, 0, -28)
        key_rot(sp, 60, 0, 0, 0)
    for w in wheels.values():
        key_rot(w, 1, 0, 0, 0)
        key_rot(w, 15, 0, 0, 0)
        key_rot(w, 60, -360, 0, 0)

    # 2. Container Lifter + Compactor Slide & Sweep Cycle (Frames 65..120)
    key_rot(lifter, 1, 0, 0, 0)
    key_rot(lifter, 65, 0, 0, 0)
    key_rot(lifter, 85, 105, 0, 0)
    key_rot(lifter, 95, 105, 0, 0)
    key_rot(lifter, 115, 0, 0, 0)

    key_loc(slide, 1, slide_base)
    key_loc(slide, 75, slide_base)
    key_loc(slide, 92, slide_base + Vector((0.0, -0.14, 0.36)))
    key_loc(slide, 108, slide_base)

    key_rot(sweep, 1, 0, 0, 0)
    key_rot(sweep, 75, 0, 0, 0)
    key_rot(sweep, 92, -38, 0, 0)
    key_rot(sweep, 108, 0, 0, 0)

    # 3. Footboards Fold + Rear Tailgate Open/Close (Frames 125..210)
    key_rot(fb_l, 1, 0, 0, 0)
    key_rot(fb_l, 125, 0, 0, 0)
    key_rot(fb_l, 140, 0, -85, 0)
    key_rot(fb_l, 195, 0, -85, 0)
    key_rot(fb_l, 210, 0, 0, 0)

    key_rot(fb_r, 1, 0, 0, 0)
    key_rot(fb_r, 125, 0, 0, 0)
    key_rot(fb_r, 140, 0, 85, 0)
    key_rot(fb_r, 195, 0, 85, 0)
    key_rot(fb_r, 210, 0, 0, 0)

    key_rot(hinge, 1, 0, 0, 0)
    key_rot(hinge, 130, 0, 0, 0)
    key_rot(hinge, 160, 50, 0, 0)
    key_rot(hinge, 178, 50, 0, 0)
    key_rot(hinge, 208, 0, 0, 0)

    # Return to clean Frame 1 rest pose
    scene.frame_set(1)
    bpy.context.view_layer.update()


def export_files(truck_col):
    # Save .blend file (includes Studio + Truck + Demo Timeline Animation)
    blend_path = os.path.join(ASSET_DIR, "garbage_truck.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print("Saved:", blend_path)

    # Select ONLY Truck collection objects for clean glTF/GLB export (rest pose at Frame 1)
    bpy.context.scene.frame_set(1)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in truck_col.objects:
        was_hidden = obj.hide_viewport
        obj.hide_viewport = False
        obj.select_set(True)
        if was_hidden:
            obj["_restore_hide"] = True

    glb_path = os.path.join(ASSET_DIR, "garbage_truck.glb")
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

    for obj in truck_col.objects:
        if obj.get("_restore_hide"):
            obj.hide_viewport = True
            del obj["_restore_hide"]


def main():
    clear_scene()
    truck_col = ensure_collection("Truck")
    mats = setup_materials()

    chassis = build_chassis(mats, truck_col)
    wheels = build_wheels(mats, truck_col)
    cab = build_cab(mats, truck_col)
    compactor, decal_panels, trash_vol = build_compactor_body(mats, truck_col)
    tail_parts = build_tailgate_and_lifter(mats, truck_col)

    build_hierarchy(chassis, wheels, cab, compactor, decal_panels, trash_vol, tail_parts, truck_col)
    _, cam_obj = setup_studio_scene()

    verify_and_report(truck_col)
    render_previews(cam_obj, tail_parts)
    setup_demo_animation(wheels, tail_parts)
    export_files(truck_col)


if __name__ == "__main__":
    main()
