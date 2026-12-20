import bpy
import bmesh
import json
import math
import os
import random
import re
import sys
import xml.etree.ElementTree as ET
from collections import defaultdict
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import generate_textures

# ==============================================================================
# CONFIGURATION
# ==============================================================================
OSM_PATH = r"C:\Users\plvc\Desktop\Claude Games\kamyonsim-anti\maps\amasya_map.osm"
OUT_DIR = r"C:\Users\plvc\Desktop\Claude Games\kamyonsim-anti\maps"
TEX_DIR = os.path.join(OUT_DIR, "textures")

CLIP_RADIUS_M = None
FILL_EMPTY_BLOCKS_PROCEDURAL = True

# Elevation layers (meters)
Z_RIVER = -0.25
Z_GROUND = -0.05
Z_GROUND_SKIRT = -8.00
Z_ZONING = -0.025
Z_SCRUB = -0.020
Z_PARK = -0.010
Z_ROAD = 0.000
Z_MARKINGS = 0.003
Z_RAIL_BALLAST = 0.006
Z_RAIL_STEEL = 0.012
Z_SIDEWALK = 0.010
Z_PROMENADE_GREEN = 0.016

DRIVEABLE_WIDTHS = {
    "trunk": 10.0,
    "trunk_link": 8.0,
    "primary": 10.0,
    "primary_link": 8.0,
    "secondary": 8.0,
    "secondary_link": 7.0,
    "tertiary": 7.0,
    "tertiary_link": 6.0,
    "residential": 6.0,
    "unclassified": 6.0,
    "service": 4.5,
    "track": 4.5,
}

MAJOR_ROAD_TYPES = {"trunk", "primary", "secondary", "tertiary"}
SIDEWALK_TYPES = {"footway", "pedestrian", "path", "steps"}
SIDEWALK_WIDTH = 2.0

GREEN_LANDUSE = {"grass", "recreation_ground", "meadow", "village_green", "forest", "orchard", "cemetery", "farmland"}
GREEN_NATURAL = {"wood", "scrub", "grassland", "heath"}

ZONING_SLOTS = {
    "residential": 0,
    "industrial": 1,
    "commercial": 2,
    "parking": 3,
    "pitch": 4,
}


# ==============================================================================
# 2D GEOMETRY, SPATIAL GRID & CLIPPING UTILITIES
# ==============================================================================
def clip_segment_liang_barsky(p0, p1, xmin, xmax, ymin, ymax):
    x0, y0 = p0
    x1, y1 = p1
    dx, dy = x1 - x0, y1 - y0
    t0, t1 = 0.0, 1.0
    for p, q in ((-dx, x0 - xmin), (dx, xmax - x0), (-dy, y0 - ymin), (dy, ymax - y0)):
        if abs(p) < 1e-12:
            if q < 0.0:
                return None
        else:
            r = q / p
            if p < 0.0:
                if r > t1:
                    return None
                if r > t0:
                    t0 = r
            else:
                if r < t0:
                    return None
                if r < t1:
                    t1 = r
    return (x0 + t0 * dx, y0 + t0 * dy), (x0 + t1 * dx, y0 + t1 * dy)


def clip_polyline(pts, xmin, xmax, ymin, ymax):
    if len(pts) < 2:
        return []
    chains, cur = [], []
    for i in range(len(pts) - 1):
        res = clip_segment_liang_barsky(pts[i], pts[i + 1], xmin, xmax, ymin, ymax)
        if res is None:
            if len(cur) >= 2:
                chains.append(cur)
            cur = []
        else:
            a, b = res
            if not cur:
                cur = [a, b]
            else:
                lx, ly = cur[-1]
                if (lx - a[0]) ** 2 + (ly - a[1]) ** 2 < 1e-6:
                    cur.append(b)
                else:
                    if len(cur) >= 2:
                        chains.append(cur)
                    cur = [a, b]
    if len(cur) >= 2:
        chains.append(cur)
    return chains


def clip_polygon_sutherland_hodgman(pts, xmin, xmax, ymin, ymax):
    if len(pts) < 3:
        return []

    def clip_edge(poly, inside_fn, intersect_fn):
        if not poly:
            return []
        out = []
        prev = poly[-1]
        prev_in = inside_fn(prev)
        for curr in poly:
            curr_in = inside_fn(curr)
            if curr_in:
                if not prev_in:
                    out.append(intersect_fn(prev, curr))
                out.append(curr)
            elif prev_in:
                out.append(intersect_fn(prev, curr))
            prev, prev_in = curr, curr_in
        return out

    def ix(p1, p2, x):
        dx = p2[0] - p1[0]
        t = 0.0 if abs(dx) < 1e-12 else (x - p1[0]) / dx
        return (x, p1[1] + t * (p2[1] - p1[1]))

    def iy(p1, p2, y):
        dy = p2[1] - p1[1]
        t = 0.0 if abs(dy) < 1e-12 else (y - p1[1]) / dy
        return (p1[0] + t * (p2[0] - p1[0]), y)

    poly = list(pts)
    poly = clip_edge(poly, lambda p: p[0] >= xmin, lambda a, b: ix(a, b, xmin))
    poly = clip_edge(poly, lambda p: p[0] <= xmax, lambda a, b: ix(a, b, xmax))
    poly = clip_edge(poly, lambda p: p[1] >= ymin, lambda a, b: iy(a, b, ymin))
    poly = clip_edge(poly, lambda p: p[1] <= ymax, lambda a, b: iy(a, b, ymax))

    cleaned = []
    for p in poly:
        if not cleaned or (p[0] - cleaned[-1][0]) ** 2 + (p[1] - cleaned[-1][1]) ** 2 > 1e-6:
            cleaned.append(p)
    if len(cleaned) >= 2 and (cleaned[0][0] - cleaned[-1][0]) ** 2 + (cleaned[0][1] - cleaned[-1][1]) ** 2 <= 1e-6:
        cleaned.pop()
    return cleaned if len(cleaned) >= 3 else []


def signed_area_2d(pts):
    area = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        area += x1 * y2 - x2 * y1
    return 0.5 * area


def is_convex_ccw(pts):
    n = len(pts)
    if n < 3:
        return False
    for i in range(n):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % n]
        x2, y2 = pts[(i + 2) % n]
        cross = (x1 - x0) * (y2 - y1) - (y1 - y0) * (x2 - x1)
        if cross < -1e-4:
            return False
    return True


def offset_convex_ccw(pts, dist):
    """Outward miter offset of a CCW convex polygon by `dist` meters."""
    n = len(pts)
    out = []
    for i in range(n):
        p_prev = pts[(i - 1) % n]
        p_cur = pts[i]
        p_next = pts[(i + 1) % n]
        e0x, e0y = p_cur[0] - p_prev[0], p_cur[1] - p_prev[1]
        e1x, e1y = p_next[0] - p_cur[0], p_next[1] - p_cur[1]
        l0, l1 = math.hypot(e0x, e0y) + 1e-8, math.hypot(e1x, e1y) + 1e-8
        # Outward normals for CCW polygon: (ey, -ex)
        n0x, n0y = e0y / l0, -e0x / l0
        n1x, n1y = e1y / l1, -e1x / l1
        mx, my = n0x + n1x, n0y + n1y
        ml = math.hypot(mx, my)
        if ml < 1e-5:
            out.append((p_cur[0] + n0x * dist, p_cur[1] + n0y * dist))
        else:
            mx, my = mx / ml, my / ml
            dot = max(0.45, mx * n0x + my * n0y)
            scale = min(dist * 1.6, dist / dot)
            out.append((p_cur[0] + mx * scale, p_cur[1] + my * scale))
    return out


def point_in_poly(x, y, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-15) + xi):
            inside = not inside
        j = i
    return inside


def point_to_segment_closest(px, py, x0, y0, x1, y1):
    dx, dy = x1 - x0, y1 - y0
    l2 = dx * dx + dy * dy
    if l2 < 1e-10:
        return math.hypot(px - x0, py - y0), x0, y0
    t = max(0.0, min(1.0, ((px - x0) * dx + (py - y0) * dy) / l2))
    cx, cy = x0 + t * dx, y0 + t * dy
    return math.hypot(px - cx, py - cy), cx, cy


class SegmentGrid:
    def __init__(self, cell_size=30.0):
        self.cell_size = cell_size
        self.cells = defaultdict(list)
        self.segments = []

    def add_polyline(self, pts, width):
        hw = width * 0.5
        cs = self.cell_size
        for i in range(len(pts) - 1):
            x0, y0 = pts[i]
            x1, y1 = pts[i + 1]
            if (x1 - x0) ** 2 + (y1 - y0) ** 2 < 1e-4:
                continue
            idx = len(self.segments)
            self.segments.append((x0, y0, x1, y1, hw))
            ix0 = int(math.floor((min(x0, x1) - hw - 5.0) / cs))
            ix1 = int(math.floor((max(x0, x1) + hw + 5.0) / cs))
            iy0 = int(math.floor((min(y0, y1) - hw - 5.0) / cs))
            iy1 = int(math.floor((max(y0, y1) + hw + 5.0) / cs))
            for ix in range(ix0, ix1 + 1):
                for iy in range(iy0, iy1 + 1):
                    self.cells[(ix, iy)].append(idx)

    def query_point(self, px, py, margin=0.0):
        cs = self.cell_size
        ix, iy = int(math.floor(px / cs)), int(math.floor(py / cs))
        best_clear, best_push, best_hw = 1e9, (0.0, 0.0), 0.0
        seen = set()
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for idx in self.cells.get((ix + dx, iy + dy), ()):
                    if idx in seen:
                        continue
                    seen.add(idx)
                    x0, y0, x1, y1, hw = self.segments[idx]
                    d, cx, cy = point_to_segment_closest(px, py, x0, y0, x1, y1)
                    clearance = d - (hw + margin)
                    if clearance < best_clear:
                        best_clear = clearance
                        best_hw = hw
                        if d > 1e-6:
                            best_push = ((px - cx) / d, (py - cy) / d)
                        else:
                            sx, sy = x1 - x0, y1 - y0
                            sl = math.hypot(sx, sy) + 1e-8
                            best_push = (-sy / sl, sx / sl)
        return best_clear, best_push[0], best_push[1], best_hw


def trim_sidewalk_polyline(pts, road_grid, half_sw_w=1.0, pad=0.20):
    sampled = [pts[0]]
    for i in range(len(pts) - 1):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        seg_l = math.hypot(x1 - x0, y1 - y0)
        if seg_l < 1e-4:
            continue
        steps = max(1, int(math.ceil(seg_l / 1.25)))
        for s in range(1, steps + 1):
            t = s / steps
            sampled.append((x0 + t * (x1 - x0), y0 + t * (y1 - y0)))
    chains, cur = [], []
    margin = half_sw_w + pad
    for p in sampled:
        if road_grid.query_point(p[0], p[1], margin=margin)[0] >= 0.0:
            cur.append(p)
        else:
            if len(cur) >= 2:
                chains.append(cur)
            cur = []
    if len(cur) >= 2:
        chains.append(cur)
    return chains


def close_open_chain_via_bbox(pts, xmin, xmax, ymin, ymax):
    if len(pts) < 3:
        return []
    pad = 40.0
    bx0, bx1, by0, by1 = xmin - pad, xmax + pad, ymin - pad, ymax + pad
    W, H = bx1 - bx0, by1 - by0
    P = 2.0 * (W + H)

    def proj_to_perim(px, py):
        cands = [
            (abs(py - by0), (max(bx0, min(bx1, px)), by0), max(bx0, min(bx1, px)) - bx0),
            (abs(px - bx1), (bx1, max(by0, min(by1, py))), W + (max(by0, min(by1, py)) - by0)),
            (abs(py - by1), (max(bx0, min(bx1, px)), by1), W + H + (bx1 - max(bx0, min(bx1, px)))),
            (abs(px - bx0), (bx0, max(by0, min(by1, py))), 2 * W + H + (by1 - max(by0, min(by1, py)))),
        ]
        _, pt, s = min(cands, key=lambda c: c[0])
        return pt, s

    corners = [(0.0, (bx0, by0)), (W, (bx1, by0)), (W + H, (bx1, by1)), (2 * W + H, (bx0, by1))]
    p_end_proj, s_end = proj_to_perim(pts[-1][0], pts[-1][1])
    p_start_proj, s_start = proj_to_perim(pts[0][0], pts[0][1])
    cw_dist, ccw_dist = (s_start - s_end) % P, (s_end - s_start) % P
    bridge = [p_end_proj]
    if cw_dist <= ccw_dist:
        s_cur, rem = s_end, cw_dist
        for _ in range(5):
            nc = [((cs - s_cur) % P, cpt, cs) for cs, cpt in corners if 1e-3 < ((cs - s_cur) % P) < rem - 1e-3]
            if not nc:
                break
            d, cpt, cs = min(nc, key=lambda c: c[0])
            bridge.append(cpt)
            rem -= d
            s_cur = cs
    else:
        s_cur, rem = s_end, ccw_dist
        for _ in range(5):
            nc = [((s_cur - cs) % P, cpt, cs) for cs, cpt in corners if 1e-3 < ((s_cur - cs) % P) < rem - 1e-3]
            if not nc:
                break
            d, cpt, cs = min(nc, key=lambda c: c[0])
            bridge.append(cpt)
            rem -= d
            s_cur = cs
    bridge.append(p_start_proj)
    return list(pts) + bridge


def stitch_way_rings(way_node_lists, allow_open_bbox_close=False, nodes=None, bbox=None):
    remaining = [list(w) for w in way_node_lists if len(w) >= 2]
    closed_node_rings, open_node_chains = [], []
    while remaining:
        chain = remaining.pop(0)
        changed = True
        while changed and chain[0] != chain[-1]:
            changed = False
            for idx, w in enumerate(remaining):
                if w[0] == chain[-1]:
                    chain.extend(w[1:])
                    remaining.pop(idx)
                    changed = True
                    break
                elif w[-1] == chain[-1]:
                    chain.extend(reversed(w[:-1]))
                    remaining.pop(idx)
                    changed = True
                    break
                elif w[-1] == chain[0]:
                    chain = w[:-1] + chain
                    remaining.pop(idx)
                    changed = True
                    break
                elif w[0] == chain[0]:
                    chain = list(reversed(w[1:])) + chain
                    remaining.pop(idx)
                    changed = True
                    break
        if len(chain) >= 4 and chain[0] == chain[-1]:
            closed_node_rings.append(chain[:-1])
        elif allow_open_bbox_close and len(chain) >= 3:
            open_node_chains.append(chain)

    if nodes is None:
        return closed_node_rings

    pt_rings = []
    for ring in closed_node_rings:
        pts = [nodes[r] for r in ring if r in nodes]
        if len(pts) >= 3:
            pt_rings.append(pts)
    if allow_open_bbox_close and bbox is not None:
        xmin, xmax, ymin, ymax = bbox
        for ch in open_node_chains:
            pts = [nodes[r] for r in ch if r in nodes]
            if len(pts) >= 3:
                rec = close_open_chain_via_bbox(pts, xmin, xmax, ymin, ymax)
                if len(rec) >= 3:
                    pt_rings.append(rec)
    return pt_rings


def ribbon_to_polygon_2d(pts, width):
    clean = []
    for p in pts:
        if not clean or (p[0] - clean[-1][0]) ** 2 + (p[1] - clean[-1][1]) ** 2 > 1e-4:
            clean.append(p)
    if len(clean) < 2:
        return []
    half_w = width * 0.5
    n = len(clean)
    dirs = []
    for i in range(n - 1):
        dx, dy = clean[i + 1][0] - clean[i][0], clean[i + 1][1] - clean[i][1]
        L = math.hypot(dx, dy)
        dirs.append((dx / L, dy / L) if L > 1e-8 else (1.0, 0.0))
    lp, rp = [], []
    for i in range(n):
        x, y = clean[i]
        if i == 0:
            nx, ny, ms = -dirs[0][1], dirs[0][0], 1.0
        elif i == n - 1:
            nx, ny, ms = -dirs[-1][1], dirs[-1][0], 1.0
        else:
            n0x, n0y = -dirs[i - 1][1], dirs[i - 1][0]
            n1x, n1y = -dirs[i][1], dirs[i][0]
            mx, my = n0x + n1x, n0y + n1y
            ml = math.hypot(mx, my)
            if ml < 1e-5:
                nx, ny, ms = n0x, n0y, 1.0
            else:
                nx, ny = mx / ml, my / ml
                ms = min(1.5, 1.0 / max(nx * n0x + ny * n0y, 0.4))
        lp.append((x + nx * half_w * ms, y + ny * half_w * ms))
        rp.append((x - nx * half_w * ms, y - ny * half_w * ms))
    return rp + list(reversed(lp))


# ==============================================================================
# BLENDER SCENE, PBR MATERIALS, UVS & GEOMETRY HELPERS
# ==============================================================================
def get_fresh_amasya_scene():
    name = "Amasya_Slice"
    if name in bpy.data.scenes:
        old_scene = bpy.data.scenes[name]
        for obj in list(old_scene.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        for col in list(old_scene.collection.children):
            for sub in list(col.children):
                for sub2 in list(sub.children):
                    bpy.data.collections.remove(sub2, do_unlink=True)
                bpy.data.collections.remove(sub, do_unlink=True)
            bpy.data.collections.remove(col, do_unlink=True)
        if bpy.context.window.scene == old_scene:
            other = next((s for s in bpy.data.scenes if s != old_scene), None)
            if other is None:
                other = bpy.data.scenes.new("_TempScene")
            bpy.context.window.scene = other
        bpy.data.scenes.remove(old_scene, do_unlink=True)

    # Purge ALL unlinked orphan objects/collections/meshes so names never get .001/.002
    for obj in list(bpy.data.objects):
        if obj.users == 0:
            bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        if (col.name.startswith("Amasya_") or col.name == "Preview_Markers") and col.users == 0:
            bpy.data.collections.remove(col, do_unlink=True)
    for m in list(bpy.data.meshes):
        if m.users == 0:
            bpy.data.meshes.remove(m)
    for cam in list(bpy.data.cameras):
        if cam.users == 0:
            bpy.data.cameras.remove(cam)
    for lt in list(bpy.data.lights):
        if lt.users == 0:
            bpy.data.lights.remove(lt)
    for w in list(bpy.data.worlds):
        if w.users == 0:
            bpy.data.worlds.remove(w)

    scene = bpy.data.scenes.new(name)
    bpy.context.window.scene = scene
    return scene


def get_or_create_collection(name, parent=None):
    target_parent = bpy.context.scene.collection if parent is None else parent
    col = bpy.data.collections[name] if name in bpy.data.collections else bpy.data.collections.new(name)
    if col.name not in target_parent.children:
        target_parent.children.link(col)
    return col


def hex_to_linear_rgba(hex_str, alpha=1.0):
    hex_str = hex_str.lstrip("#")
    r, g, b = int(hex_str[0:2], 16) / 255.0, int(hex_str[2:4], 16) / 255.0, int(hex_str[4:6], 16) / 255.0
    s2l = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), alpha)


def make_pbr_material(
    name,
    hex_color="#CCCCCC",
    base_img=None,
    tint_strength=0.0,
    roughness=0.85,
    rough_img=None,
    normal_img=None,
    normal_strength=0.45,
    metallic=0.0,
    specular=0.5,
):
    if name in bpy.data.materials and bpy.data.materials[name].users == 0:
        bpy.data.materials.remove(bpy.data.materials[name])
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    rgba = hex_to_linear_rgba(hex_color)
    mat.diffuse_color = rgba
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = rgba
    if "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = roughness
    if "Metallic" in bsdf.inputs:
        bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular

    if base_img is not None:
        tex_col = nt.nodes.new("ShaderNodeTexImage")
        tex_col.image = base_img
        tex_col.location = (-520, 260)
        if tint_strength > 0.0:
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MIX"
            mix.inputs["Factor"].default_value = tint_strength
            mix.inputs["B"].default_value = rgba
            mix.location = (-240, 260)
            nt.links.new(tex_col.outputs["Color"], mix.inputs["A"])
            nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        else:
            nt.links.new(tex_col.outputs["Color"], bsdf.inputs["Base Color"])

    if rough_img is not None and "Roughness" in bsdf.inputs:
        tex_r = nt.nodes.new("ShaderNodeTexImage")
        tex_r.image = rough_img
        tex_r.location = (-520, -20)
        nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_img is not None and "Normal" in bsdf.inputs:
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = normal_img
        tex_n.location = (-520, -300)
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        nmap.location = (-220, -300)
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def apply_planar_uv(bm, scale_x, scale_y):
    uv_layer = bm.loops.layers.uv.verify()
    ix, iy = 1.0 / scale_x, 1.0 / scale_y
    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (co.x * ix, co.y * iy)


def apply_box_uv(bm, tile_m):
    uv_layer = bm.loops.layers.uv.verify()
    inv = 1.0 / tile_m
    bm.normal_update()
    for f in bm.faces:
        nx, ny, nz = abs(f.normal.x), abs(f.normal.y), abs(f.normal.z)
        for loop in f.loops:
            co = loop.vert.co
            if nz >= nx and nz >= ny:
                loop[uv_layer].uv = (co.x * inv, co.y * inv)
            elif nx >= ny:
                loop[uv_layer].uv = (co.y * inv, co.z * inv)
            else:
                loop[uv_layer].uv = (co.x * inv, co.z * inv)


def apply_planar_uv_to_object(obj, scale_x, scale_y):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    apply_planar_uv(bm, scale_x, scale_y)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def add_polygon_to_bm(bm, pts, z, mat_idx=0):
    if len(pts) < 3:
        return 0
    if signed_area_2d(pts) < 0:
        pts = list(reversed(pts))
    vecs = [Vector((x, y, z)) for x, y in pts]
    tris = tessellate_polygon([vecs])
    if not tris:
        return 0
    bm_verts = [bm.verts.new(v) for v in vecs]
    added = 0
    for i0, i1, i2 in tris:
        if i0 == i1 or i1 == i2 or i2 == i0:
            continue
        try:
            f = bm.faces.new((bm_verts[i0], bm_verts[i1], bm_verts[i2]))
            f.material_index = mat_idx
            added += 1
        except ValueError:
            pass
    return added


def add_ribbon_to_bm(bm, pts, width, z, mat_idx=0, offset=0.0):
    clean = []
    for p in pts:
        if not clean or (p[0] - clean[-1][0]) ** 2 + (p[1] - clean[-1][1]) ** 2 > 1e-4:
            clean.append(p)
    if len(clean) < 2:
        return 0
    half_w = width * 0.5
    n = len(clean)
    dirs = []
    for i in range(n - 1):
        dx, dy = clean[i + 1][0] - clean[i][0], clean[i + 1][1] - clean[i][1]
        L = math.hypot(dx, dy)
        dirs.append((dx / L, dy / L) if L > 1e-8 else (1.0, 0.0))
    lp, rp = [], []
    for i in range(n):
        x, y = clean[i]
        if i == 0:
            nx, ny, ms = -dirs[0][1], dirs[0][0], 1.0
        elif i == n - 1:
            nx, ny, ms = -dirs[-1][1], dirs[-1][0], 1.0
        else:
            n0x, n0y = -dirs[i - 1][1], dirs[i - 1][0]
            n1x, n1y = -dirs[i][1], dirs[i][0]
            mx, my = n0x + n1x, n0y + n1y
            ml = math.hypot(mx, my)
            if ml < 1e-5:
                nx, ny, ms = n0x, n0y, 1.0
            else:
                nx, ny = mx / ml, my / ml
                ms = min(1.5, 1.0 / max(nx * n0x + ny * n0y, 0.4))
        cx, cy = x + nx * offset * ms, y + ny * offset * ms
        lp.append((cx + nx * half_w * ms, cy + ny * half_w * ms))
        rp.append((cx - nx * half_w * ms, cy - ny * half_w * ms))
    l_v = [bm.verts.new((px, py, z)) for px, py in lp]
    r_v = [bm.verts.new((px, py, z)) for px, py in rp]
    added = 0
    for i in range(n - 1):
        try:
            f = bm.faces.new((r_v[i], r_v[i + 1], l_v[i + 1], l_v[i]))
            f.material_index = mat_idx
            added += 1
        except ValueError:
            pass
    return added


def add_extruded_wall_along_polyline(bm, pts, width, z_bot, z_top, mat_idx=0, offset=0.0):
    clean = []
    for p in pts:
        if not clean or (p[0] - clean[-1][0]) ** 2 + (p[1] - clean[-1][1]) ** 2 > 1e-4:
            clean.append(p)
    if len(clean) < 2:
        return 0
    half_w = width * 0.5
    n = len(clean)
    dirs = []
    for i in range(n - 1):
        dx, dy = clean[i + 1][0] - clean[i][0], clean[i + 1][1] - clean[i][1]
        L = math.hypot(dx, dy)
        dirs.append((dx / L, dy / L) if L > 1e-8 else (1.0, 0.0))
    lp, rp = [], []
    for i in range(n):
        x, y = clean[i]
        if i == 0:
            nx, ny, ms = -dirs[0][1], dirs[0][0], 1.0
        elif i == n - 1:
            nx, ny, ms = -dirs[-1][1], dirs[-1][0], 1.0
        else:
            n0x, n0y = -dirs[i - 1][1], dirs[i - 1][0]
            n1x, n1y = -dirs[i][1], dirs[i][0]
            mx, my = n0x + n1x, n0y + n1y
            ml = math.hypot(mx, my)
            if ml < 1e-5:
                nx, ny, ms = n0x, n0y, 1.0
            else:
                nx, ny = mx / ml, my / ml
                ms = min(1.4, 1.0 / max(nx * n0x + ny * n0y, 0.45))
        cx, cy = x + nx * offset * ms, y + ny * offset * ms
        lp.append((cx + nx * half_w * ms, cy + ny * half_w * ms))
        rp.append((cx - nx * half_w * ms, cy - ny * half_w * ms))
    lb = [bm.verts.new((px, py, z_bot)) for px, py in lp]
    rb = [bm.verts.new((px, py, z_bot)) for px, py in rp]
    lt = [bm.verts.new((px, py, z_top)) for px, py in lp]
    rt = [bm.verts.new((px, py, z_top)) for px, py in rp]

    def mk(verts):
        try:
            f = bm.faces.new(verts)
            f.material_index = mat_idx
            return 1
        except ValueError:
            return 0

    added = 0
    for i in range(n - 1):
        added += mk((rt[i], rt[i + 1], lt[i + 1], lt[i]))
        added += mk((rb[i], rb[i + 1], rt[i + 1], rt[i]))
        added += mk((lb[i + 1], lb[i], lt[i], lt[i + 1]))
    added += mk((lb[0], rb[0], rt[0], lt[0]))
    added += mk((rb[-1], lb[-1], lt[-1], rt[-1]))
    return added


def add_vertical_post(bm, cx, cy, half_w, z_bot, z_top, mat_idx=0):
    b0 = bm.verts.new((cx - half_w, cy - half_w, z_bot))
    b1 = bm.verts.new((cx + half_w, cy - half_w, z_bot))
    b2 = bm.verts.new((cx + half_w, cy + half_w, z_bot))
    b3 = bm.verts.new((cx - half_w, cy + half_w, z_bot))
    t0 = bm.verts.new((cx - half_w, cy - half_w, z_top))
    t1 = bm.verts.new((cx + half_w, cy - half_w, z_top))
    t2 = bm.verts.new((cx + half_w, cy + half_w, z_top))
    t3 = bm.verts.new((cx - half_w, cy + half_w, z_top))
    for verts in ((b0, b1, t1, t0), (b1, b2, t2, t1), (b2, b3, t3, t2), (b3, b0, t0, t3)):
        try:
            f = bm.faces.new(verts)
            f.material_index = mat_idx
        except ValueError:
            pass


def simplify_polyline_2d(pts, tol=0.18):
    if len(pts) <= 2:
        return pts
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = out[-1], pts[i], pts[i + 1]
        d, _, _ = point_to_segment_closest(b[0], b[1], a[0], a[1], c[0], c[1])
        if d > tol:
            out.append(b)
    out.append(pts[-1])
    return out


def add_building_to_bm(bm, pts, height, ground_mat=0, upper_mat=1, roof_mat=2, parapet_mat=3):
    """
    Two-tier facade building with pitched hip roof (for area<=650 & <=6 convex edges)
    or stone parapet roof (for larger/complex footprints):
    - Ground floor (z=0..min(3.6, h)): V = z / 3.6 (never repeats vertically)
    - Upper floors (z=3.6..h): U = edge_offset / 12.0, V = (z - 3.6) / 9.0
    - Pitched hip roof: +0.35m overhanging eaves, 1.4..2.2m ridge height, U=x/5, V=y/5
    Returns (ok, roof_type, total_height).
    """
    if len(pts) < 3:
        return False, "none", height
    if signed_area_2d(pts) < 0:
        pts = list(reversed(pts))

    area = abs(signed_area_2d(pts))
    uv_layer = bm.loops.layers.uv.verify()
    n = len(pts)
    z_split = min(3.6, height)

    base_v = [bm.verts.new((x, y, 0.0)) for x, y in pts]
    mid_v = [bm.verts.new((x, y, z_split)) for x, y in pts]
    has_upper = height > 3.7
    top_v = [bm.verts.new((x, y, height)) for x, y in pts] if has_upper else mid_v

    edge_offset = 0.0
    for i in range(n):
        j = (i + 1) % n
        edge_len = math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1])
        u0 = edge_offset / 12.0
        u1 = (edge_offset + edge_len) / 12.0
        edge_offset += edge_len

        # Ground floor quad (z=0..z_split, V: 0..z_split/3.6)
        try:
            fg = bm.faces.new((base_v[i], base_v[j], mid_v[j], mid_v[i]))
            fg.material_index = ground_mat
            v_g = z_split / 3.6
            for loop, uv in zip(fg.loops, ((u0, 0.0), (u1, 0.0), (u1, v_g), (u0, v_g))):
                loop[uv_layer].uv = uv
        except ValueError:
            pass

        # Upper residential floors quad (z=3.6..height, V: 0..(height-3.6)/9.0)
        if has_upper:
            try:
                fu = bm.faces.new((mid_v[i], mid_v[j], top_v[j], top_v[i]))
                fu.material_index = upper_mat
                v_u = (height - 3.6) / 9.0
                for loop, uv in zip(fu.loops, ((u0, 0.0), (u1, 0.0), (u1, v_u), (u0, v_u))):
                    loop[uv_layer].uv = uv
            except ValueError:
                pass

    # Decide roof style: pitched hip roof vs flat parapet
    use_pitched = (area <= 650.0) and (n <= 6) and is_convex_ccw(pts)
    if use_pitched:
        eave_pts = offset_convex_ccw(pts, 0.35)
        eave_v = [bm.verts.new((x, y, height)) for x, y in eave_pts]
        xs = [p[0] for p in eave_pts]
        ys = [p[1] for p in eave_pts]
        cx = sum(xs) / n
        cy = sum(ys) / n
        span = min(max(xs) - min(xs), max(ys) - min(ys))
        ridge_h = max(1.4, min(2.2, 1.2 + span * 0.09))
        z_peak = height + ridge_h

        # Underside soffit band connecting wall top to overhanging eave
        for i in range(n):
            j = (i + 1) % n
            try:
                fs = bm.faces.new((top_v[j], top_v[i], eave_v[i], eave_v[j]))
                fs.material_index = parapet_mat
                for loop in fs.loops:
                    co = loop.vert.co
                    loop[uv_layer].uv = (co.x / 3.0, co.y / 3.0)
            except ValueError:
                pass

        # If 4-sided, build proper 2-vertex hip ridge along longer axis!
        built_hip = False
        if n == 4:
            e0 = math.hypot(eave_pts[1][0] - eave_pts[0][0], eave_pts[1][1] - eave_pts[0][1])
            e1 = math.hypot(eave_pts[2][0] - eave_pts[1][0], eave_pts[2][1] - eave_pts[1][1])
            if e0 >= e1 * 1.15:
                # Ridge parallel to edge 0-1 (and 2-3)
                m_a = ((eave_pts[3][0] + eave_pts[0][0]) * 0.5, (eave_pts[3][1] + eave_pts[0][1]) * 0.5)
                m_b = ((eave_pts[1][0] + eave_pts[2][0]) * 0.5, (eave_pts[1][1] + eave_pts[2][1]) * 0.5)
                inset = min(0.38, (e1 * 0.48) / max(e0, 1e-4))
                ra = bm.verts.new((m_a[0] + (m_b[0] - m_a[0]) * inset, m_a[1] + (m_b[1] - m_a[1]) * inset, z_peak))
                rb = bm.verts.new((m_b[0] + (m_a[0] - m_b[0]) * inset, m_b[1] + (m_a[1] - m_b[1]) * inset, z_peak))
                roof_faces = [
                    (eave_v[0], eave_v[1], rb, ra),
                    (eave_v[1], eave_v[2], rb),
                    (eave_v[2], eave_v[3], ra, rb),
                    (eave_v[3], eave_v[0], ra),
                ]
                built_hip = True
            elif e1 >= e0 * 1.15:
                m_a = ((eave_pts[0][0] + eave_pts[1][0]) * 0.5, (eave_pts[0][1] + eave_pts[1][1]) * 0.5)
                m_b = ((eave_pts[2][0] + eave_pts[3][0]) * 0.5, (eave_pts[2][1] + eave_pts[3][1]) * 0.5)
                inset = min(0.38, (e0 * 0.48) / max(e1, 1e-4))
                ra = bm.verts.new((m_a[0] + (m_b[0] - m_a[0]) * inset, m_a[1] + (m_b[1] - m_a[1]) * inset, z_peak))
                rb = bm.verts.new((m_b[0] + (m_a[0] - m_b[0]) * inset, m_b[1] + (m_a[1] - m_b[1]) * inset, z_peak))
                roof_faces = [
                    (eave_v[0], eave_v[1], ra),
                    (eave_v[1], eave_v[2], rb, ra),
                    (eave_v[2], eave_v[3], rb),
                    (eave_v[3], eave_v[0], ra, rb),
                ]
                built_hip = True

        if not built_hip:
            apex = bm.verts.new((cx, cy, z_peak))
            roof_faces = [(eave_v[i], eave_v[(i + 1) % n], apex) for i in range(n)]

        for rverts in roof_faces:
            try:
                fr = bm.faces.new(rverts)
                fr.material_index = roof_mat
                for loop in fr.loops:
                    co = loop.vert.co
                    loop[uv_layer].uv = (co.x / 5.0, co.y / 5.0)
            except ValueError:
                pass
        return True, "pitched", z_peak

    # Large / complex building: 0.35m stone parapet + tiled roof cap
    parapet_h = 0.35
    z_roof = height + parapet_h
    para_v = [bm.verts.new((x, y, z_roof)) for x, y in pts]
    eo = 0.0
    for i in range(n):
        j = (i + 1) % n
        elen = math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1])
        try:
            fp = bm.faces.new((top_v[i], top_v[j], para_v[j], para_v[i]))
            fp.material_index = parapet_mat
            pu0, pu1 = eo / 3.0, (eo + elen) / 3.0
            for loop, uv in zip(fp.loops, ((pu0, 0.0), (pu1, 0.0), (pu1, parapet_h / 3.0), (pu0, parapet_h / 3.0))):
                loop[uv_layer].uv = uv
        except ValueError:
            pass
        eo += elen

    vecs = [Vector((x, y, z_roof)) for x, y in pts]
    for i0, i1, i2 in tessellate_polygon([vecs]):
        if i0 == i1 or i1 == i2 or i2 == i0:
            continue
        try:
            fr = bm.faces.new((para_v[i0], para_v[i1], para_v[i2]))
            fr.material_index = roof_mat
            for loop in fr.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (co.x / 5.0, co.y / 5.0)
        except ValueError:
            pass
    return True, "parapet", z_roof


def parse_building_height(tags, area):
    if "height" in tags:
        m = re.search(r"([0-9]+(?:\.[0-9]+)?)", tags["height"])
        if m:
            return max(3.6, min(54.0, float(m.group(1))))
    if "building:levels" in tags:
        m = re.search(r"([0-9]+(?:\.[0-9]+)?)", tags["building:levels"])
        if m:
            lvls = max(1.0, float(m.group(1)))
            return min(54.0, 3.6 + max(0.0, lvls - 1.0) * 3.0)
    # 3.6m ground + 2..4 upper residential floors (9.6m .. 15.6m)
    if area < 90.0:
        return 9.6
    elif area < 220.0:
        return 12.6
    elif area < 450.0:
        return 12.6
    else:
        return 15.6


def bm_to_object(name, bm, materials, collection, recalc_outside=False, uv_mode=None, uv_scale=(10.0, 10.0)):
    if name in bpy.data.objects and bpy.data.objects[name].users == 0:
        bpy.data.objects.remove(bpy.data.objects[name])
    if name in bpy.data.meshes and bpy.data.meshes[name].users == 0:
        bpy.data.meshes.remove(bpy.data.meshes[name])
    if recalc_outside and len(bm.faces) > 0:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    if uv_mode == "planar":
        apply_planar_uv(bm, uv_scale[0], uv_scale[1])
    elif uv_mode == "box":
        apply_box_uv(bm, uv_scale[0])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    for m in materials:
        obj.data.materials.append(m)
    collection.objects.link(obj)
    obj.location = (0.0, 0.0, 0.0)
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    return obj


def create_empty(name, loc, collection, display_size=2.5, display_type="PLAIN_AXES", rot_z=0.0):
    if name in bpy.data.objects and bpy.data.objects[name].users == 0:
        bpy.data.objects.remove(bpy.data.objects[name], do_unlink=True)
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = display_type
    emp.empty_display_size = display_size
    emp.location = loc
    emp.rotation_euler = (0.0, 0.0, rot_z)
    emp.scale = (1.0, 1.0, 1.0)
    collection.objects.link(emp)
    return emp


def resolve_building_vs_roads(poly, road_grid, clearance_pad=0.15):
    intruding = any(road_grid.query_point(px, py, margin=clearance_pad)[0] < 0.0 for px, py in poly)
    if not intruding:
        return "ok", poly
    new_poly = []
    for px, py in poly:
        clr, dx, dy, _ = road_grid.query_point(px, py, margin=clearance_pad)
        if clr < 0.0:
            push = min(-clr + 0.10, 1.5)
            new_poly.append((px + dx * push, py + dy * push))
        else:
            new_poly.append((px, py))
    if abs(signed_area_2d(new_poly)) < 2.5:
        return "removed", []
    worst_asphalt = min(road_grid.query_point(px, py, margin=0.0)[0] for px, py in new_poly)
    if worst_asphalt < -1.8:
        return "removed", []
    return "pulled_back", new_poly


def flatten_and_union_roads(road_obj, mat_asphalt):
    bm = bmesh.new()
    bm.from_mesh(road_obj.data)
    res = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
    verts_ext = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=verts_ext, vec=(0.0, 0.0, -0.05))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(road_obj.data)
    bm.free()

    bm_d = bmesh.new()
    bmesh.ops.create_cube(bm_d, size=0.1)
    bmesh.ops.translate(bm_d, verts=bm_d.verts, vec=(9999.0, 9999.0, -10.0))
    dm = bpy.data.meshes.new("_TmpRoadDummy")
    bm_d.to_mesh(dm)
    bm_d.free()
    do = bpy.data.objects.new("_TmpRoadDummy", dm)
    bpy.context.scene.collection.objects.link(do)

    mod = road_obj.modifiers.new("SelfUnion", "BOOLEAN")
    mod.operation = "UNION"
    mod.solver = "EXACT"
    mod.use_self = True
    mod.object = do

    bpy.context.view_layer.objects.active = road_obj
    bpy.ops.object.select_all(action="DESELECT")
    road_obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    road_obj.select_set(False)
    bpy.data.objects.remove(do, do_unlink=True)
    bpy.data.meshes.remove(dm)

    bm2 = bmesh.new()
    bm2.from_mesh(road_obj.data)
    del_faces = [f for f in bm2.faces if f.normal.z < 0.9 or any(abs(v.co.z - Z_ROAD) > 0.005 for v in f.verts)]
    bmesh.ops.delete(bm2, geom=del_faces, context="FACES")
    for v in bm2.verts:
        v.co.z = Z_ROAD
    bmesh.ops.remove_doubles(bm2, verts=bm2.verts, dist=0.002)
    bmesh.ops.dissolve_degenerate(bm2, dist=0.002, edges=bm2.edges)
    for f in bm2.faces:
        if f.normal.z < 0.0:
            f.normal_flip()
        f.material_index = 0
    bm2.normal_update()
    apply_planar_uv(bm2, 8.0, 8.0)
    bm2.to_mesh(road_obj.data)
    bm2.free()
    road_obj.data.update()
    if len(road_obj.data.materials) == 0:
        road_obj.data.materials.append(mat_asphalt)


def build_road_markings(major_road_chains, mat_marking, collection):
    bm = bmesh.new()
    for ch, width, hw in major_road_chains:
        hw_half = width * 0.5
        for i in range(len(ch) - 1):
            x0, y0 = ch[i]
            x1, y1 = ch[i + 1]
            dx, dy = x1 - x0, y1 - y0
            seg_len = math.hypot(dx, dy)
            if seg_len < 18.0:
                continue
            tx, ty = dx / seg_len, dy / seg_len
            start_d, end_d = 7.0, seg_len - 7.0
            d = start_d
            while d + 2.5 <= end_d:
                d1 = min(d + 3.0, end_d)
                add_ribbon_to_bm(bm, [(x0 + tx * d, y0 + ty * d), (x0 + tx * d1, y0 + ty * d1)], 0.14, Z_MARKINGS, 0, 0.0)
                d += 6.0
            if hw in ("trunk", "primary", "secondary"):
                ep0, ep1 = (x0 + tx * start_d, y0 + ty * start_d), (x0 + tx * end_d, y0 + ty * end_d)
                edge_off = hw_half - 0.35
                add_ribbon_to_bm(bm, [ep0, ep1], 0.10, Z_MARKINGS, 0, edge_off)
                add_ribbon_to_bm(bm, [ep0, ep1], 0.10, Z_MARKINGS, 0, -edge_off)
    return bm_to_object("Road_Markings", bm, [mat_marking], collection, uv_mode="planar", uv_scale=(4.0, 4.0))


def build_river_embankment_and_promenade(
    water_polys_2d,
    road_grid,
    sidewalk_grid,
    near_building_fn,
    xmin,
    xmax,
    ymin,
    ymax,
    mat_stone_wet,
    mat_stone_dry,
    mat_coping,
    mat_metal,
    mat_park,
    collection,
):
    """
    Build grounded Yesilirmak embankment:
    - Wet stone waterline (-0.35..-0.05) + dry stone wall (-0.05..+0.35)
    - Light stone coping cap seated flush (+0.35..+0.43)
    - Vertical metal posts seated into coping (+0.40..+1.25, 0.06x0.06m) every 2.5m
    - Two thin horizontal metal rails (+0.85m & +1.25m, thickness 0.05-0.06m)
    Also builds River_Promenade_Green strips where embankment-to-road width > 7m,
    and returns bench/lamp candidate points along the riverside promenade.
    """
    bm_emb = bmesh.new()
    bm_prom = bmesh.new()
    post_count = 0
    chains_built = 0
    bench_cands = []
    river_lamp_cands = []

    for poly in water_polys_2d:
        if abs(signed_area_2d(poly)) < 5000.0:
            continue
        if signed_area_2d(poly) < 0:
            poly = list(reversed(poly))

        sampled = []
        n = len(poly)
        for i in range(n):
            p0, p1 = poly[i], poly[(i + 1) % n]
            seg_l = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
            steps = max(1, int(math.ceil(seg_l / 6.0)))
            for s in range(steps):
                t = s / steps
                sampled.append((p0[0] + t * (p1[0] - p0[0]), p0[1] + t * (p1[1] - p0[1])))

        ns = len(sampled)
        cur_chain = []
        prom_chain = []

        def flush_emb(ch):
            nonlocal post_count, chains_built
            if len(ch) < 2:
                return
            ch_s = simplify_polyline_2d(ch, tol=0.18)
            # 1. Wet waterline stone (-0.35 .. -0.05)
            add_extruded_wall_along_polyline(bm_emb, ch_s, 0.48, -0.35, -0.05, mat_idx=0, offset=0.0)
            # 2. Dry cut-stone wall (-0.05 .. +0.35)
            add_extruded_wall_along_polyline(bm_emb, ch_s, 0.46, -0.05, 0.35, mat_idx=1, offset=0.0)
            # 3. Light stone coping seated flush (+0.35 .. +0.43)
            add_extruded_wall_along_polyline(bm_emb, ch_s, 0.54, 0.35, 0.43, mat_idx=2, offset=0.0)
            # 4. Two thin horizontal rails (+0.45m and +0.85m above coping -> Z=0.85..0.90 & 1.22..1.28)
            add_extruded_wall_along_polyline(bm_emb, ch_s, 0.05, 0.85, 0.90, mat_idx=3, offset=0.0)
            add_extruded_wall_along_polyline(bm_emb, ch_s, 0.06, 1.22, 1.28, mat_idx=3, offset=0.0)
            # 5. Vertical metal posts (0.06x0.06m, Z=0.40..1.25) every 2.5m seated into coping
            accum = 0.0
            add_vertical_post(bm_emb, ch_s[0][0], ch_s[0][1], 0.03, 0.40, 1.25, mat_idx=3)
            post_count += 1
            for k in range(len(ch_s) - 1):
                x0, y0 = ch_s[k]
                x1, y1 = ch_s[k + 1]
                dx, dy = x1 - x0, y1 - y0
                sl = math.hypot(dx, dy)
                if sl < 1e-4:
                    continue
                d = 0.0
                while d < sl:
                    if accum + (sl - d) < 2.5:
                        accum += (sl - d)
                        break
                    d += (2.5 - accum)
                    accum = 0.0
                    if d < sl:
                        px, py = x0 + (dx / sl) * d, y0 + (dy / sl) * d
                        add_vertical_post(bm_emb, px, py, 0.03, 0.40, 1.25, mat_idx=3)
                        post_count += 1
            add_vertical_post(bm_emb, ch_s[-1][0], ch_s[-1][1], 0.03, 0.40, 1.25, mat_idx=3)
            post_count += 1
            chains_built += 1

        for i in range(ns):
            p0, p1 = sampled[i], sampled[(i + 1) % ns]
            mx, my = (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5
            on_border = (
                (abs(p0[0] - xmin) < 1.0 and abs(p1[0] - xmin) < 1.0)
                or (abs(p0[0] - xmax) < 1.0 and abs(p1[0] - xmax) < 1.0)
                or (abs(p0[1] - ymin) < 1.0 and abs(p1[1] - ymin) < 1.0)
                or (abs(p0[1] - ymax) < 1.0 and abs(p1[1] - ymax) < 1.0)
            )
            blocked = on_border
            if not blocked:
                for cx, cy in (p0, (mx, my), p1):
                    if road_grid.query_point(cx, cy, margin=2.4)[0] < 0.0 or sidewalk_grid.query_point(cx, cy, margin=1.4)[0] < 0.0:
                        blocked = True
                        break
            if blocked:
                flush_emb(cur_chain)
                cur_chain = []
                if len(prom_chain) >= 2:
                    add_ribbon_to_bm(bm_prom, prom_chain, 2.6, Z_PROMENADE_GREEN, mat_idx=0, offset=0.0)
                prom_chain = []
            else:
                if not cur_chain:
                    cur_chain = [p0, p1]
                else:
                    cur_chain.append(p1)

                # Outward normal (inland) for CCW river polygon is (dy, -dx)
                dx, dy = p1[0] - p0[0], p1[1] - p0[1]
                sl = math.hypot(dx, dy) + 1e-8
                ox, oy = dy / sl, -dx / sl
                # Check if wide promenade gap (> 7m to Road_Driveable) exists for green strip
                inland_pt = (mx + ox * 3.4, my + oy * 3.4)
                r_clr = road_grid.query_point(mx, my, margin=0.0)[0]
                if (
                    r_clr > 7.2
                    and road_grid.query_point(inland_pt[0], inland_pt[1], margin=2.0)[0] > 0.0
                    and not near_building_fn(inland_pt[0], inland_pt[1], 2.0)
                ):
                    prom_chain.append(inland_pt)
                else:
                    if len(prom_chain) >= 2:
                        add_ribbon_to_bm(bm_prom, prom_chain, 2.6, Z_PROMENADE_GREEN, mat_idx=0, offset=0.0)
                    prom_chain = []

                # Bench & lamp candidates along embankment (facing river = -ox, -oy)
                facing_angle = math.atan2(-oy, -ox)
                b_pt = (mx + ox * 2.1, my + oy * 2.1)
                if (
                    road_grid.query_point(b_pt[0], b_pt[1], margin=1.2)[0] > 0.0
                    and not near_building_fn(b_pt[0], b_pt[1], 1.5)
                ):
                    bench_cands.append((b_pt[0], b_pt[1], facing_angle))
                    river_lamp_cands.append((mx + ox * 1.4, my + oy * 1.4, facing_angle))

        flush_emb(cur_chain)
        if len(prom_chain) >= 2:
            add_ribbon_to_bm(bm_prom, prom_chain, 2.6, Z_PROMENADE_GREEN, mat_idx=0, offset=0.0)

    emb_obj = bm_to_object(
        "River_Embankment",
        bm_emb,
        [mat_stone_wet, mat_stone_dry, mat_coping, mat_metal],
        collection,
        recalc_outside=True,
        uv_mode="box",
        uv_scale=(3.0, 3.0),
    )
    prom_obj = None
    if len(bm_prom.verts) > 0:
        prom_obj = bm_to_object("River_Promenade_Green", bm_prom, [mat_park], collection, uv_mode="planar", uv_scale=(12.0, 12.0))
    else:
        bm_prom.free()

    return emb_obj, prom_obj, post_count, chains_built, bench_cands, river_lamp_cands


def build_harsena_hills(xmin, xmax, ymax, mat_rock, collection):
    """Sharper craggy Harşena limestone mountain silhouette north of the driving area."""
    bm = bmesh.new()
    nx, ny = 40, 10
    x_start, x_end = xmin - 360.0, xmax + 360.0
    y_start, y_end = ymax + 35.0, ymax + 560.0

    grid = []
    for iy in range(ny):
        row = []
        ty = iy / (ny - 1)
        y_profile = math.sin(ty * math.pi) ** 0.78
        y = y_start + ty * (y_end - y_start)
        for ix in range(nx):
            tx = ix / (nx - 1)
            x = x_start + tx * (x_end - x_start)
            x_env = math.sin(tx * math.pi) ** 0.50
            # Sharper craggy rock peaks evocative of Harşena fortress cliffs
            crag = abs(math.sin(tx * 11.5 + 0.3)) ** 1.4 * 58.0
            ridge = (
                105.0
                + crag
                + 42.0 * math.sin(tx * 6.5 + 0.6)
                + 26.0 * math.cos(tx * 18.0 + ty * 3.1)
                + 18.0 * math.sin(tx * 31.0 - ty * 6.5)
            )
            if iy == 0 or iy == ny - 1 or ix == 0 or ix == nx - 1:
                z = Z_GROUND_SKIRT
            else:
                z = Z_GROUND + max(0.0, ridge * y_profile * x_env)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for iy in range(ny - 1):
        for ix in range(nx - 1):
            v00, v10, v11, v01 = grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]
            f1 = bm.faces.new((v00, v10, v11))
            f2 = bm.faces.new((v00, v11, v01))
            f1.smooth = False
            f2.smooth = False

    return bm_to_object("Bg_Harsena_Hills", bm, [mat_rock], collection, recalc_outside=True, uv_mode="box", uv_scale=(32.0, 32.0))


def get_zoning_slot(tags):
    lu = tags.get("landuse")
    if lu in ("residential", "industrial", "commercial"):
        return ZONING_SLOTS[lu]
    if tags.get("amenity") == "parking":
        return ZONING_SLOTS["parking"]
    if tags.get("leisure") == "pitch":
        return ZONING_SLOTS["pitch"]
    return None


def is_green_area(tags):
    return (
        tags.get("leisure") == "park"
        or tags.get("landuse") in GREEN_LANDUSE
        or tags.get("natural") in GREEN_NATURAL
    )


def dist_to_river_edges(px, py, river_edges):
    best = 1e9
    for x0, y0, x1, y1 in river_edges:
        d, _, _ = point_to_segment_closest(px, py, x0, y0, x1, y1)
        if d < best:
            best = d
    return best


def is_between_road_and_river(pts, river_edges, road_grid):
    """
    Returns True if a building footprint lies in the riverside strip between
    Yesilirmak and the riverside road (closer to river than the nearest road,
    within 32m of the riverbank, or any corner within 6m of the riverbank).
    """
    if not river_edges:
        return False
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    d_bld = dist_to_river_edges(cx, cy, river_edges)
    if d_bld > 34.0:
        return False
    # Direct bank intrusion check
    for px, py in pts:
        if dist_to_river_edges(px, py, river_edges) < 6.5:
            return True
    # Find nearest Road_Driveable point and compare its distance to the river
    clr, dx, dy, hw = road_grid.query_point(cx, cy, margin=0.0)
    dist_to_road_center = clr + hw
    if dist_to_road_center < 45.0:
        # Closest point on road centerline is (cx - dx * dist, cy - dy * dist)
        rx = cx - dx * dist_to_road_center
        ry = cy - dy * dist_to_road_center
        d_road = dist_to_river_edges(rx, ry, river_edges)
        if d_bld < d_road + 1.5:
            return True
    return False


def generate_procedural_filler_buildings(
    filler_road_chains,
    road_grid,
    sidewalk_grid,
    rail_grid,
    park_polys_2d,
    water_polys_2d,
    river_edges,
    existing_bld_bboxes,
    xmin,
    xmax,
    ymin,
    ymax,
):
    bm_filler = bmesh.new()
    b_cells = defaultdict(list)
    all_bboxes = list(existing_bld_bboxes)
    filler_colliders = []
    pitched_cnt, flat_cnt = 0, 0

    def add_bbox(bb):
        idx = len(all_bboxes)
        all_bboxes.append(bb)
        x0, x1, y0, y1 = bb
        for ix in range(int(math.floor(x0 / 40.0)), int(math.floor(x1 / 40.0)) + 1):
            for iy in range(int(math.floor(y0 / 40.0)), int(math.floor(y1 / 40.0)) + 1):
                b_cells[(ix, iy)].append(idx)

    for idx, (x0, x1, y0, y1) in enumerate(existing_bld_bboxes):
        for ix in range(int(math.floor(x0 / 40.0)), int(math.floor(x1 / 40.0)) + 1):
            for iy in range(int(math.floor(y0 / 40.0)), int(math.floor(y1 / 40.0)) + 1):
                b_cells[(ix, iy)].append(idx)

    def bbox_overlaps_any(x0, x1, y0, y1, pad=4.0):
        px0, px1, py0, py1 = x0 - pad, x1 + pad, y0 - pad, y1 + pad
        seen = set()
        for ix in range(int(math.floor(px0 / 40.0)), int(math.floor(px1 / 40.0)) + 1):
            for iy in range(int(math.floor(py0 / 40.0)), int(math.floor(py1 / 40.0)) + 1):
                for idx in b_cells.get((ix, iy), ()):
                    if idx in seen:
                        continue
                    seen.add(idx)
                    bx0, bx1, by0, by1 = all_bboxes[idx]
                    if px0 <= bx1 and px1 >= bx0 and py0 <= by1 and py1 >= by0:
                        return True
        return False

    park_entries = [
        (min(p[0] for p in poly), max(p[0] for p in poly), min(p[1] for p in poly), max(p[1] for p in poly), poly)
        for poly in park_polys_2d
    ]
    water_entries = [
        (min(p[0] for p in poly), max(p[0] for p in poly), min(p[1] for p in poly), max(p[1] for p in poly), poly)
        for poly in water_polys_2d
    ]

    def in_forbidden_poly(px, py):
        for x0, x1, y0, y1, poly in water_entries:
            if (x0 - 6.0) <= px <= (x1 + 6.0) and (y0 - 6.0) <= py <= (y1 + 6.0):
                if point_in_poly(px, py, poly):
                    return True
        for x0, x1, y0, y1, poly in park_entries:
            if x0 <= px <= x1 and y0 <= py <= y1:
                if point_in_poly(px, py, poly):
                    return True
        return False

    added_count = 0
    for ch, width in filler_road_chains:
        hw = width * 0.5
        for i in range(len(ch) - 1):
            x0, y0 = ch[i]
            x1, y1 = ch[i + 1]
            dx, dy = x1 - x0, y1 - y0
            seg_len = math.hypot(dx, dy)
            if seg_len < 12.0:
                continue
            tx, ty = dx / seg_len, dy / seg_len
            nx, ny = -ty, tx
            dist_along = 10.0
            while dist_along < seg_len - 10.0:
                cx = x0 + tx * dist_along
                cy = y0 + ty * dist_along
                is_sparse_zone = (cx < -550.0) or (cy > 220.0) or (cx > 500.0 and cy > 0.0)
                if not is_sparse_zone:
                    dist_along += 24.0
                    continue
                for side in (-1.0, 1.0):
                    h_val = abs(math.sin(cx * 0.137 + cy * 0.293 + side * 1.7))
                    b_len = 11.0 + (h_val * 5.0)
                    b_dep = 8.0 + ((h_val * 3.7) % 3.5)
                    setback = 3.8 + ((h_val * 5.3) % 2.5)
                    b_height = 6.6 + (int((h_val * 9.1) % 3) * 3.0)  # 6.6, 9.6, 12.6m (2-4 floors)

                    off = hw + setback + b_dep * 0.5
                    bx = cx + side * nx * off
                    by = cy + side * ny * off
                    hl, hd = b_len * 0.5, b_dep * 0.5
                    corners = [
                        (bx - tx * hl - nx * hd, by - ty * hl - ny * hd),
                        (bx + tx * hl - nx * hd, by + ty * hl - ny * hd),
                        (bx + tx * hl + nx * hd, by + ty * hl + ny * hd),
                        (bx - tx * hl + nx * hd, by - ty * hl + ny * hd),
                    ]
                    cxs, cys = [p[0] for p in corners], [p[1] for p in corners]
                    bb_x0, bb_x1, bb_y0, bb_y1 = min(cxs), max(cxs), min(cys), max(cys)

                    if bb_x0 < xmin + 8.0 or bb_x1 > xmax - 8.0 or bb_y0 < ymin + 8.0 or bb_y1 > ymax - 8.0:
                        continue
                    if bbox_overlaps_any(bb_x0, bb_x1, bb_y0, bb_y1, pad=4.5):
                        continue

                    ok = True
                    for px, py in corners + [(bx, by)]:
                        if road_grid.query_point(px, py, margin=2.2)[0] < 0.0:
                            ok = False
                            break
                        if sidewalk_grid.query_point(px, py, margin=0.8)[0] < 0.0:
                            ok = False
                            break
                        if rail_grid.query_point(px, py, margin=6.0)[0] < 0.0:
                            ok = False
                            break
                        if in_forbidden_poly(px, py):
                            ok = False
                            break
                    if not ok:
                        continue
                    if is_between_road_and_river(corners, river_edges, road_grid):
                        continue

                    # Alternate across 2 warm filler wall styles (slots 0/1 & 2/3)
                    ok_b, rtype, z_top = add_building_to_bm(bm_filler, corners, b_height, ground_mat=0, upper_mat=1, roof_mat=2, parapet_mat=3)
                    if ok_b:
                        add_bbox((bb_x0, bb_x1, bb_y0, bb_y1))
                        filler_colliders.append((bb_x0, bb_x1, bb_y0, bb_y1, z_top, corners))
                        added_count += 1
                        if rtype == "pitched":
                            pitched_cnt += 1
                        else:
                            flat_cnt += 1
                dist_along += 22.0
    return bm_filler, added_count, filler_colliders, pitched_cnt, flat_cnt


# ==============================================================================
# TEMPORARY STAND-IN PREVIEW MARKERS (DELETED BEFORE .BLEND/.GLB EXPORT!)
# ==============================================================================
def create_preview_markers(tree_coords, lamp_coords):
    """Build lightweight low-poly tree & lamp stand-in meshes ONLY for preview renders."""
    col = get_or_create_collection("Preview_Markers")
    mat_trunk = make_pbr_material("_Prev_Tree_Trunk", "#5B422E", roughness=0.92)
    mat_leaf_a = make_pbr_material("_Prev_Tree_LeafA", "#3D6B35", roughness=0.88)
    mat_leaf_b = make_pbr_material("_Prev_Tree_LeafB", "#558241", roughness=0.86)
    mat_lamp = make_pbr_material("_Prev_Lamp_Pole", "#3B4047", roughness=0.45, metallic=0.7)

    bm_t = bmesh.new()
    bm_l = bmesh.new()
    rng = random.Random(99)

    for idx, (tx, ty) in enumerate(tree_coords):
        h = rng.uniform(7.2, 10.8)
        trunk_h = h * 0.36
        crown_r = rng.uniform(3.0, 3.6)  # ~6-7m diameter clearly visible from top view
        # Simple 6-sided cylinder trunk
        r_tr = 0.28
        bv = [bm_t.verts.new((tx + r_tr * math.cos(a), ty + r_tr * math.sin(a), 0.0)) for a in [k * math.pi / 3.0 for k in range(6)]]
        tv = [bm_t.verts.new((tx + r_tr * 0.8 * math.cos(a), ty + r_tr * 0.8 * math.sin(a), trunk_h)) for a in [k * math.pi / 3.0 for k in range(6)]]
        for k in range(6):
            k2 = (k + 1) % 6
            f = bm_t.faces.new((bv[k], bv[k2], tv[k2], tv[k]))
            f.material_index = 0
        # 2-tone low-poly icosphere/diamond crown (12 faces)
        c_mat = 1 if (idx % 2 == 0) else 2
        z_bot = trunk_h - 0.4
        z_mid = trunk_h + (h - trunk_h) * 0.48
        z_top = h
        v_bot = bm_t.verts.new((tx, ty, z_bot))
        v_top = bm_t.verts.new((tx, ty, z_top))
        ring = [bm_t.verts.new((tx + crown_r * math.cos(a), ty + crown_r * math.sin(a), z_mid)) for a in [k * math.pi / 3.0 for k in range(6)]]
        for k in range(6):
            k2 = (k + 1) % 6
            f1 = bm_t.faces.new((ring[k2], ring[k], v_bot))
            f2 = bm_t.faces.new((ring[k], ring[k2], v_top))
            f1.material_index = c_mat
            f2.material_index = c_mat

    for lx, ly in lamp_coords:
        add_vertical_post(bm_l, lx, ly, 0.09, 0.0, 6.5, mat_idx=0)
        add_vertical_post(bm_l, lx, ly, 0.28, 6.45, 6.75, mat_idx=0)

    if len(bm_t.verts) > 0:
        bm_to_object("_Preview_Trees", bm_t, [mat_trunk, mat_leaf_a, mat_leaf_b], col, recalc_outside=True)
    else:
        bm_t.free()
    if len(bm_l.verts) > 0:
        bm_to_object("_Preview_Lamps", bm_l, [mat_lamp], col, recalc_outside=True)
    else:
        bm_l.free()


def remove_preview_markers():
    """Completely delete Preview_Markers collection, objects, meshes & temp materials before export."""
    col = bpy.data.collections.get("Preview_Markers")
    if col is not None:
        for obj in list(col.objects):
            mesh = obj.data if obj.type == "MESH" else None
            bpy.data.objects.remove(obj, do_unlink=True)
            if mesh is not None and mesh.users == 0:
                bpy.data.meshes.remove(mesh)
        bpy.data.collections.remove(col, do_unlink=True)
    for m in list(bpy.data.materials):
        if m.name.startswith("_Prev_") and m.users == 0:
            bpy.data.materials.remove(m)


# ==============================================================================
# MAIN BUILD PIPELINE
# ==============================================================================
def build_geometry():
    scene = get_fresh_amasya_scene()
    tex = generate_textures.generate_all_textures(TEX_DIR)

    # Collections
    col_env = get_or_create_collection("Amasya_01_Environment")
    col_roads = get_or_create_collection("Amasya_02_Roads_And_Rail")
    col_bld = get_or_create_collection("Amasya_03_Buildings")
    col_emp = get_or_create_collection("Amasya_04_Game_Empties")
    col_sig = get_or_create_collection("Amasya_Signals", col_emp)
    col_lc = get_or_create_collection("Amasya_LevelCrossings", col_emp)
    col_trees_root = get_or_create_collection("Amasya_Trees", col_emp)
    col_trees_osm = get_or_create_collection("Amasya_Trees_OSM", col_trees_root)
    col_trees_parks = get_or_create_collection("Amasya_Trees_Parks", col_trees_root)
    col_trees_river = get_or_create_collection("Amasya_Trees_Riverside", col_trees_root)
    col_trees_streets = get_or_create_collection("Amasya_Trees_Streets", col_trees_root)
    col_bins = get_or_create_collection("Amasya_Bins", col_emp)
    col_benches = get_or_create_collection("Amasya_Benches", col_emp)
    col_lamps = get_or_create_collection("Amasya_Lamps", col_emp)
    col_studio = get_or_create_collection("Amasya_99_Preview_Studio")

    # PBR Materials
    mat_ground = make_pbr_material("Mat_Ground", "#96988D", base_img=tex["ground"], roughness=0.95)
    mat_scrub = make_pbr_material("Mat_Hillside_Scrub", "#737F56", base_img=tex["scrub"], roughness=0.93)
    mat_park = make_pbr_material("Mat_Park", "#4B7540", base_img=tex["grass"], roughness=0.90)
    mat_water = make_pbr_material("Mat_Water", "#235B57", roughness=0.08, normal_img=tex["water_normal"], normal_strength=0.45, specular=0.85)
    mat_asphalt = make_pbr_material("Mat_Asphalt", "#45494F", base_img=tex["asphalt"], rough_img=tex["asphalt_rough"], normal_img=tex["asphalt_normal"], normal_strength=0.35)
    mat_marking = make_pbr_material("Mat_Road_Marking", "#EAECE8", roughness=0.78)
    mat_sidewalk = make_pbr_material("Mat_Sidewalk", "#C0B9AC", base_img=tex["sidewalk"], roughness=0.84, normal_img=tex["sidewalk_normal"], normal_strength=0.45)
    mat_ballast = make_pbr_material("Mat_Rail_Ballast", "#4F4B47", base_img=tex["asphalt"], tint_strength=0.45, roughness=0.95)
    mat_steel = make_pbr_material("Mat_Rail_Steel", "#858B91", roughness=0.35, metallic=0.85)
    mat_stone_wet = make_pbr_material("Mat_Stone_Wet", "#535852", base_img=tex["bridge_stone"], tint_strength=0.45, roughness=0.36, normal_img=tex["bridge_stone_normal"], normal_strength=0.50)
    mat_bridge_stone = make_pbr_material("Mat_Bridge_Stone", "#9E9A90", base_img=tex["bridge_stone"], roughness=0.88, normal_img=tex["bridge_stone_normal"], normal_strength=0.50)
    mat_coping = make_pbr_material("Mat_Coping_Stone", "#CCC6B9", base_img=tex["sidewalk"], tint_strength=0.35, roughness=0.84)
    mat_bridge_metal = make_pbr_material("Mat_Bridge_Metal", "#474C52", roughness=0.38, metallic=0.75)
    mat_border = make_pbr_material("Mat_Border_Curb", "#8B8F93", base_img=tex["bridge_stone"], tint_strength=0.35, roughness=0.88)
    mat_harsena = make_pbr_material("Mat_Harsena_Rock", "#928E80", base_img=tex["harsena"], roughness=0.93)

    zoning_mats = [
        make_pbr_material("Mat_Zone_Residential", "#B8B3A6", base_img=tex["ground"], tint_strength=0.55, roughness=0.94),
        make_pbr_material("Mat_Zone_Industrial", "#9FA4A8", base_img=tex["ground"], tint_strength=0.60, roughness=0.92),
        make_pbr_material("Mat_Zone_Commercial", "#C2B9AD", base_img=tex["sidewalk"], tint_strength=0.50, roughness=0.90),
        make_pbr_material("Mat_Zone_Parking", "#7A7E84", base_img=tex["asphalt"], tint_strength=0.45, roughness=0.88),
        make_pbr_material("Mat_Zone_Pitch", "#5E944F", base_img=tex["grass"], tint_strength=0.35, roughness=0.90),
    ]

    bld_palettes = [
        ("Cream", "#EFE3CE", "cream"),
        ("Stone", "#C8CCD0", "stone"),
        ("Terracotta", "#D38F72", "terracotta"),
        ("Sand", "#DFC08E", "sand"),
    ]
    bld_mat_groups = []
    for label, hx_col, key in bld_palettes:
        mg = make_pbr_material(f"Mat_Bld_{label}_Ground", hx_col, base_img=tex[f"fg_{key}"], rough_img=tex[f"fg_{key}_rough"])
        mu = make_pbr_material(f"Mat_Bld_{label}_Upper", hx_col, base_img=tex[f"fu_{key}"], rough_img=tex[f"fu_{key}_rough"])
        bld_mat_groups.append((label, mg, mu))

    mat_roof = make_pbr_material("Mat_Bld_Roof", "#B55A3E", base_img=tex["roof_tile"], roughness=0.82, normal_img=tex["roof_tile_normal"], normal_strength=0.55)
    mat_filler_g = make_pbr_material("Mat_Bld_Filler_Ground", "#E4D2B4", base_img=tex["fg_filler"], rough_img=tex["fg_filler_rough"])
    mat_filler_u = make_pbr_material("Mat_Bld_Filler_Upper", "#E4D2B4", base_img=tex["fu_filler"], rough_img=tex["fu_filler_rough"])

    # Parse OSM
    tree = ET.parse(OSM_PATH)
    root = tree.getroot()
    b_el = root.find("bounds")
    minlat, minlon = float(b_el.attrib["minlat"]), float(b_el.attrib["minlon"])
    maxlat, maxlon = float(b_el.attrib["maxlat"]), float(b_el.attrib["maxlon"])
    lat0, lon0 = (minlat + maxlat) * 0.5, (minlon + maxlon) * 0.5
    cos_lat = math.cos(math.radians(lat0))

    def proj(lat, lon):
        return ((lon - lon0) * 111320.0 * cos_lat, (lat - lat0) * 111132.0)

    hx = ((maxlon - minlon) * 111320.0 * cos_lat * 0.5) if CLIP_RADIUS_M is None else float(CLIP_RADIUS_M)
    hy = ((maxlat - minlat) * 111132.0 * 0.5) if CLIP_RADIUS_M is None else float(CLIP_RADIUS_M)
    xmin, xmax, ymin, ymax = -hx, hx, -hy, hy
    bbox = (xmin, xmax, ymin, ymax)

    nodes, node_tags = {}, {}
    for n in root.findall("node"):
        nid = n.attrib["id"]
        nodes[nid] = proj(float(n.attrib["lat"]), float(n.attrib["lon"]))
        td = {t.attrib["k"]: t.attrib["v"] for t in n.findall("tag")}
        if td:
            node_tags[nid] = td

    ways = {}
    for w in root.findall("way"):
        ways[w.attrib["id"]] = ([nd.attrib["ref"] for nd in w.findall("nd")], {t.attrib["k"]: t.attrib["v"] for t in w.findall("tag")})

    relations = [
        (r.attrib["id"], [(m.attrib["type"], m.attrib["ref"], m.attrib.get("role", "")) for m in r.findall("member")], {t.attrib["k"]: t.attrib["v"] for t in r.findall("tag")})
        for r in root.findall("relation")
    ]

    # --- Pass 1: Water & Driveable Roads ---
    bm_water = bmesh.new()
    bm_roads = bmesh.new()
    road_grid = SegmentGrid(cell_size=30.0)
    sidewalk_grid = SegmentGrid(cell_size=30.0)
    rail_grid = SegmentGrid(cell_size=30.0)

    water_polys_2d, bin_candidates, filler_road_chains, major_road_chains, bridge_spans = [], [], [], [], []
    stats = defaultdict(int)

    for wid, (nds, tags) in ways.items():
        if tags.get("natural") == "water" and len(nds) >= 4 and nds[0] == nds[-1]:
            pts = [nodes[r] for r in nds if r in nodes]
            clipped = clip_polygon_sutherland_hodgman(pts[:-1], xmin, xmax, ymin, ymax)
            if len(clipped) >= 3 and abs(signed_area_2d(clipped)) >= 10.0:
                if add_polygon_to_bm(bm_water, clipped, Z_RIVER, 0) > 0:
                    stats["water_polys"] += 1
                    water_polys_2d.append(clipped)

    has_river_poly = False
    for rid, mems, tags in relations:
        if tags.get("type") != "multipolygon":
            continue
        if tags.get("natural") == "water" or tags.get("waterway") == "river":
            ow = [ways[ref][0] for mt, ref, role in mems if mt == "way" and ref in ways and role in ("outer", "")]
            for pts in stitch_way_rings(ow, allow_open_bbox_close=False, nodes=nodes):
                clipped = clip_polygon_sutherland_hodgman(pts, xmin, xmax, ymin, ymax)
                if len(clipped) >= 3 and abs(signed_area_2d(clipped)) >= 10.0:
                    if add_polygon_to_bm(bm_water, clipped, Z_RIVER, 0) > 0:
                        stats["water_polys"] += 1
                        water_polys_2d.append(clipped)
                        has_river_poly = True

    if not has_river_poly:
        for wid, (nds, tags) in ways.items():
            if tags.get("waterway") == "river":
                pts = [nodes[r] for r in nds if r in nodes]
                for ch in clip_polyline(pts, xmin, xmax, ymin, ymax):
                    poly = ribbon_to_polygon_2d(ch, 54.0)
                    cp = clip_polygon_sutherland_hodgman(poly, xmin, xmax, ymin, ymax)
                    if len(cp) >= 3 and add_polygon_to_bm(bm_water, cp, Z_RIVER, 0) > 0:
                        stats["water_polys"] += 1
                        water_polys_2d.append(cp)

    def point_over_river(x, y):
        return any(point_in_poly(x, y, wp) for wp in water_polys_2d)

    river_edges = []
    for wp in water_polys_2d:
        if abs(signed_area_2d(wp)) >= 5000.0:
            nw = len(wp)
            for k in range(nw):
                p0, p1 = wp[k], wp[(k + 1) % nw]
                # Skip outer map clip boundary edges
                on_b = (
                    (abs(p0[0] - xmin) < 0.8 and abs(p1[0] - xmin) < 0.8)
                    or (abs(p0[0] - xmax) < 0.8 and abs(p1[0] - xmax) < 0.8)
                    or (abs(p0[1] - ymin) < 0.8 and abs(p1[1] - ymin) < 0.8)
                    or (abs(p0[1] - ymax) < 0.8 and abs(p1[1] - ymax) < 0.8)
                )
                if not on_b:
                    river_edges.append((p0[0], p0[1], p1[0], p1[1]))

    for wid, (nds, tags) in ways.items():
        hw = tags.get("highway")
        if hw not in DRIVEABLE_WIDTHS:
            continue
        pts = [nodes[r] for r in nds if r in nodes]
        if len(pts) < 2:
            continue
        width = DRIVEABLE_WIDTHS[hw]
        is_bridge_tag = tags.get("bridge") in ("yes", "viaduct", "boardwalk")
        for ch in clip_polyline(pts, xmin, xmax, ymin, ymax):
            if add_ribbon_to_bm(bm_roads, ch, width, Z_ROAD, 0) > 0:
                stats["roads_driveable"] += 1
                road_grid.add_polyline(ch, width)
                if hw in ("residential", "tertiary", "secondary", "unclassified"):
                    bin_candidates.append((ch, width))
                if hw in ("residential", "tertiary", "secondary", "unclassified", "service"):
                    filler_road_chains.append((ch, width))
                if hw in MAJOR_ROAD_TYPES:
                    major_road_chains.append((ch, width, hw))
                over_river = any(
                    point_over_river((ch[i][0] + ch[i + 1][0]) * 0.5, (ch[i][1] + ch[i + 1][1]) * 0.5)
                    for i in range(len(ch) - 1)
                )
                if is_bridge_tag or over_river:
                    if is_bridge_tag:
                        bridge_spans.append((ch, width, tags.get("name", "")))
                    else:
                        sub = []
                        for i in range(len(ch) - 1):
                            mx, my = (ch[i][0] + ch[i + 1][0]) * 0.5, (ch[i][1] + ch[i + 1][1]) * 0.5
                            if point_over_river(mx, my):
                                sub = [ch[i], ch[i + 1]] if not sub else sub + [ch[i + 1]]
                            else:
                                if len(sub) >= 2:
                                    bridge_spans.append((sub, width, tags.get("name", "")))
                                sub = []
                        if len(sub) >= 2:
                            bridge_spans.append((sub, width, tags.get("name", "")))

    # --- Pass 2: Sidewalks, Rail, Parks, Zoning, Buildings ---
    bm_sidewalks = bmesh.new()
    bm_rail = bmesh.new()
    bm_parks = bmesh.new()
    bm_zoning = bmesh.new()
    bm_blds = [bmesh.new() for _ in bld_mat_groups]
    bm_guardrails = bmesh.new()

    park_polys_2d, building_bboxes, all_building_colliders = [], [], []
    riverside_small_blds_audit = []

    def process_building_poly(clipped, tags, id_num):
        area = abs(signed_area_2d(clipped))
        if area < 2.5:
            stats["thin_artifacts_removed"] += 1
            return
        if is_between_road_and_river(clipped, river_edges, road_grid):
            stats["buildings_removed_riverside"] += 1
            return
        h = parse_building_height(tags, area)
        status, resolved = resolve_building_vs_roads(clipped, road_grid, clearance_pad=0.15)
        if status == "removed":
            stats["buildings_removed_collision"] += 1
            return
        if status == "pulled_back":
            stats["buildings_pulled_back"] += 1
        grp = id_num % len(bm_blds)
        ok_b, rtype, z_top = add_building_to_bm(bm_blds[grp], resolved, h, ground_mat=0, upper_mat=1, roof_mat=2, parapet_mat=3)
        if ok_b:
            stats["buildings_osm"] += 1
            if rtype == "pitched":
                stats["pitched_roofs_added"] += 1
            else:
                stats["flat_parapet_roofs"] += 1
            rxs, rys = [p[0] for p in resolved], [p[1] for p in resolved]
            bb = (min(rxs), max(rxs), min(rys), max(rys))
            building_bboxes.append(bb)
            all_building_colliders.append((bb[0], bb[1], bb[2], bb[3], z_top, resolved))
            # Audit small riverside buildings near Yesilirmak
            if area < 120.0:
                cx, cy = sum(rxs) / len(rxs), sum(rys) / len(rys)
                # Check distance to river polygon edges
                min_rd = 999.0
                for wp in water_polys_2d:
                    if abs(signed_area_2d(wp)) < 5000.0:
                        continue
                    for k in range(len(wp)):
                        d_seg, _, _ = point_to_segment_closest(cx, cy, wp[k][0], wp[k][1], wp[(k + 1) % len(wp)][0], wp[(k + 1) % len(wp)][1])
                        if d_seg < min_rd:
                            min_rd = d_seg
                if min_rd < 20.0:
                    road_clr = min(road_grid.query_point(px, py, margin=0.0)[0] for px, py in resolved)
                    riverside_small_blds_audit.append((id_num, round(area, 1), round(min_rd, 1), round(road_clr, 2)))

    for wid, (nds, tags) in ways.items():
        pts = [nodes[r] for r in nds if r in nodes]
        if len(pts) < 2:
            continue
        hw = tags.get("highway")
        if hw in SIDEWALK_TYPES:
            is_bridge_tag = tags.get("bridge") in ("yes", "viaduct", "boardwalk")
            for ch in clip_polyline(pts, xmin, xmax, ymin, ymax):
                for tch in trim_sidewalk_polyline(ch, road_grid, half_sw_w=SIDEWALK_WIDTH * 0.5, pad=0.25):
                    if add_ribbon_to_bm(bm_sidewalks, tch, SIDEWALK_WIDTH, Z_SIDEWALK, 0) > 0:
                        stats["sidewalks"] += 1
                        sidewalk_grid.add_polyline(tch, SIDEWALK_WIDTH)
                if is_bridge_tag and any(point_over_river((ch[i][0] + ch[i + 1][0]) * 0.5, (ch[i][1] + ch[i + 1][1]) * 0.5) for i in range(len(ch) - 1)):
                    bridge_spans.append((ch, SIDEWALK_WIDTH, tags.get("name", "")))

        if tags.get("railway") == "rail":
            for ch in clip_polyline(pts, xmin, xmax, ymin, ymax):
                if add_ribbon_to_bm(bm_rail, ch, 3.2, Z_RAIL_BALLAST, 0, 0.0) > 0:
                    add_ribbon_to_bm(bm_rail, ch, 0.16, Z_RAIL_STEEL, 1, 0.72)
                    add_ribbon_to_bm(bm_rail, ch, 0.16, Z_RAIL_STEEL, 1, -0.72)
                    stats["rail_ways"] += 1
                    rail_grid.add_polyline(ch, 3.4)

        if len(pts) >= 4 and nds[0] == nds[-1]:
            if "building" in tags or "building:part" in tags:
                clipped = clip_polygon_sutherland_hodgman(pts[:-1], xmin, xmax, ymin, ymax)
                if len(clipped) >= 3:
                    process_building_poly(clipped, tags, int(wid))
            if is_green_area(tags):
                clipped = clip_polygon_sutherland_hodgman(pts[:-1], xmin, xmax, ymin, ymax)
                if len(clipped) >= 3 and abs(signed_area_2d(clipped)) >= 12.0:
                    if add_polygon_to_bm(bm_parks, clipped, Z_PARK, 0) > 0:
                        stats["parks_and_forests"] += 1
                        park_polys_2d.append(clipped)
            zslot = get_zoning_slot(tags)
            if zslot is not None:
                clipped = clip_polygon_sutherland_hodgman(pts[:-1], xmin, xmax, ymin, ymax)
                if len(clipped) >= 3 and abs(signed_area_2d(clipped)) >= 15.0:
                    if add_polygon_to_bm(bm_zoning, clipped, Z_ZONING, zslot) > 0:
                        stats["ground_zoning_polys"] += 1

    se_forest_inner_count = 0
    for rid, mems, tags in relations:
        if tags.get("type") != "multipolygon":
            continue
        if rid == "13407042":
            se_forest_inner_count = sum(1 for _, _, role in mems if role == "inner")
        is_bld = "building" in tags or "building:part" in tags
        is_grn = is_green_area(tags)
        zslot = get_zoning_slot(tags)
        if not (is_bld or is_grn or zslot is not None):
            continue
        ow = [ways[ref][0] for mt, ref, role in mems if mt == "way" and ref in ways and role in ("outer", "")]
        for pts in stitch_way_rings(ow, allow_open_bbox_close=True, nodes=nodes, bbox=bbox):
            clipped = clip_polygon_sutherland_hodgman(pts, xmin, xmax, ymin, ymax)
            if len(clipped) < 3:
                continue
            area = abs(signed_area_2d(clipped))
            if is_bld:
                process_building_poly(clipped, tags, int(rid))
            elif is_grn and area >= 12.0:
                if add_polygon_to_bm(bm_parks, clipped, Z_PARK, 0) > 0:
                    stats["parks_and_forests"] += 1
                    park_polys_2d.append(clipped)
            elif zslot is not None and area >= 15.0:
                if add_polygon_to_bm(bm_zoning, clipped, Z_ZONING, zslot) > 0:
                    stats["ground_zoning_polys"] += 1

    # --- Procedural Filler Buildings ---
    if FILL_EMPTY_BLOCKS_PROCEDURAL:
        bm_filler, filler_cnt, filler_colliders, f_pitch, f_flat = generate_procedural_filler_buildings(
            filler_road_chains, road_grid, sidewalk_grid, rail_grid, park_polys_2d, water_polys_2d, river_edges, building_bboxes, xmin, xmax, ymin, ymax
        )
        stats["buildings_filler_added"] = filler_cnt
        stats["pitched_roofs_added"] += f_pitch
        stats["flat_parapet_roofs"] += f_flat
        for fc in filler_colliders:
            building_bboxes.append((fc[0], fc[1], fc[2], fc[3]))
            all_building_colliders.append(fc)
        if filler_cnt > 0:
            bm_to_object("Buildings_Procedural_Filler", bm_filler, [mat_filler_g, mat_filler_u, mat_roof, mat_coping], col_bld, recalc_outside=True)
        else:
            bm_filler.free()

    # Spatial hash for fast building proximity checks (all OSM + filler buildings)
    b_hash = defaultdict(list)
    for idx, (bx0, bx1, by0, by1) in enumerate(building_bboxes):
        for ix in range(int(math.floor((bx0 - 3.0) / 40.0)), int(math.floor((bx1 + 3.0) / 40.0)) + 1):
            for iy in range(int(math.floor((by0 - 3.0) / 40.0)), int(math.floor((by1 + 3.0) / 40.0)) + 1):
                b_hash[(ix, iy)].append(idx)

    def near_any_building(x, y, pad=1.5):
        ix, iy = int(math.floor(x / 40.0)), int(math.floor(y / 40.0))
        for idx in b_hash.get((ix, iy), ()):
            bx0, bx1, by0, by1 = building_bboxes[idx]
            if (bx0 - pad) <= x <= (bx1 + pad) and (by0 - pad) <= y <= (by1 + pad):
                return True
        return False

    # --- Bridge Guardrails (stone wall + coping + top rail) ---
    for ch, width, bname in bridge_spans:
        off = width * 0.5 + 0.22
        for side in (-1.0, 1.0):
            add_extruded_wall_along_polyline(bm_guardrails, ch, 0.28, -0.05, 0.65, mat_idx=0, offset=side * off)
            add_extruded_wall_along_polyline(bm_guardrails, ch, 0.34, 0.65, 0.72, mat_idx=1, offset=side * off)
            add_extruded_wall_along_polyline(bm_guardrails, ch, 0.08, 0.72, 0.92, mat_idx=2, offset=side * off)
        stats["bridge_guardrail_spans"] += 1

    # --- Ground_Base (deep skirt + exact river cut + 18m planar UV) ---
    bm_ground = bmesh.new()
    g_bot = [bm_ground.verts.new((xmin, ymin, Z_GROUND_SKIRT)), bm_ground.verts.new((xmax, ymin, Z_GROUND_SKIRT)), bm_ground.verts.new((xmax, ymax, Z_GROUND_SKIRT)), bm_ground.verts.new((xmin, ymax, Z_GROUND_SKIRT))]
    g_top = [bm_ground.verts.new((xmin, ymin, Z_GROUND)), bm_ground.verts.new((xmax, ymin, Z_GROUND)), bm_ground.verts.new((xmax, ymax, Z_GROUND)), bm_ground.verts.new((xmin, ymax, Z_GROUND))]
    bm_ground.faces.new((g_top[0], g_top[1], g_top[2], g_top[3]))
    bm_ground.faces.new((g_bot[3], g_bot[2], g_bot[1], g_bot[0]))
    for i in range(4):
        j = (i + 1) % 4
        bm_ground.faces.new((g_bot[i], g_bot[j], g_top[j], g_top[i]))
    ground_obj = bm_to_object("Ground_Base", bm_ground, [mat_ground], col_env, recalc_outside=True)

    if water_polys_2d:
        bm_cut = bmesh.new()
        for poly in water_polys_2d:
            if signed_area_2d(poly) < 0:
                poly = list(reversed(poly))
            cut_poly = [
                (
                    x - 2.0 if abs(x - xmin) < 0.2 else (x + 2.0 if abs(x - xmax) < 0.2 else x),
                    y - 2.0 if abs(y - ymin) < 0.2 else (y + 2.0 if abs(y - ymax) < 0.2 else y),
                )
                for x, y in poly
            ]
            bv = [bm_cut.verts.new((x, y, -0.45)) for x, y in cut_poly]
            tv = [bm_cut.verts.new((x, y, 0.50)) for x, y in cut_poly]
            n = len(cut_poly)
            for i in range(n):
                j = (i + 1) % n
                try:
                    bm_cut.faces.new((bv[i], bv[j], tv[j], tv[i]))
                except ValueError:
                    pass
            for i0, i1, i2 in tessellate_polygon([[Vector((x, y, 0.50)) for x, y in cut_poly]]):
                try:
                    bm_cut.faces.new((tv[i0], tv[i1], tv[i2]))
                except ValueError:
                    pass
            for i0, i1, i2 in tessellate_polygon([[Vector((x, y, -0.45)) for x, y in cut_poly]]):
                try:
                    bm_cut.faces.new((bv[i2], bv[i1], bv[i0]))
                except ValueError:
                    pass
        cutter_obj = bm_to_object("_River_Cutter", bm_cut, [], col_env, recalc_outside=True)
        mod = ground_obj.modifiers.new(name="CutRiver", type="BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.solver = "EXACT"
        mod.object = cutter_obj
        bpy.context.view_layer.objects.active = ground_obj
        bpy.ops.object.select_all(action="DESELECT")
        ground_obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier=mod.name)
        ground_obj.select_set(False)
        bpy.data.objects.remove(cutter_obj, do_unlink=True)
    apply_planar_uv_to_object(ground_obj, 18.0, 18.0)

    # --- SE Hillside_Scrub layer (fills untagged concave forest cove at Z=-0.02, below Parks_Green=-0.01) ---
    bm_scrub = bmesh.new()
    se_cove_poly = clip_polygon_sutherland_hodgman(
        [(120.0, ymin), (xmax, ymin), (xmax, -220.0), (540.0, -180.0), (120.0, -480.0)],
        xmin, xmax, ymin, ymax
    )
    if len(se_cove_poly) >= 3:
        add_polygon_to_bm(bm_scrub, se_cove_poly, Z_SCRUB, 0)
        bm_to_object("Hillside_Scrub", bm_scrub, [mat_scrub], col_env, uv_mode="planar", uv_scale=(16.0, 16.0))
    else:
        bm_scrub.free()

    # --- Perimeter Curb Frame, Harşena Hills & Grounded River Embankment + Promenade ---
    bm_border = bmesh.new()
    add_extruded_wall_along_polyline(bm_border, [(xmin, ymin), (xmax, ymin), (xmax, ymax), (xmin, ymax), (xmin, ymin)], 1.4, Z_GROUND, Z_GROUND + 0.60, 0, 0.0)
    bm_to_object("Map_Border_Frame", bm_border, [mat_border], col_env, recalc_outside=True, uv_mode="box", uv_scale=(4.0, 4.0))
    build_harsena_hills(xmin, xmax, ymax, mat_harsena, col_env)

    _, _, post_cnt, emb_chains, bench_cands, river_lamp_cands = build_river_embankment_and_promenade(
        water_polys_2d, road_grid, sidewalk_grid, near_any_building, xmin, xmax, ymin, ymax,
        mat_stone_wet, mat_bridge_stone, mat_coping, mat_bridge_metal, mat_park, col_env
    )
    stats["river_embankment_posts"] = post_cnt
    stats["embankment_chains"] = emb_chains

    # --- Final Mesh Objects ---
    if len(bm_zoning.verts) > 0:
        bm_to_object("Ground_Zoning", bm_zoning, zoning_mats, col_env, uv_mode="planar", uv_scale=(14.0, 14.0))
    else:
        bm_zoning.free()
    bm_to_object("Parks_Green", bm_parks, [mat_park], col_env, uv_mode="planar", uv_scale=(12.0, 12.0))
    bm_to_object("River_Yesilirmak", bm_water, [mat_water], col_env, uv_mode="planar", uv_scale=(14.0, 14.0))
    roads_obj = bm_to_object("Road_Driveable", bm_roads, [mat_asphalt], col_roads)
    flatten_and_union_roads(roads_obj, mat_asphalt)

    build_road_markings(major_road_chains, mat_marking, col_roads)
    bm_to_object("Sidewalks", bm_sidewalks, [mat_sidewalk], col_roads, uv_mode="planar", uv_scale=(3.0, 3.0))
    bm_to_object("Rail_Track", bm_rail, [mat_ballast, mat_steel], col_roads, uv_mode="planar", uv_scale=(4.0, 4.0))
    bm_to_object("Bridge_Guardrails", bm_guardrails, [mat_bridge_stone, mat_coping, mat_bridge_metal], col_roads, recalc_outside=True, uv_mode="box", uv_scale=(3.0, 3.0))

    for (label, mg, mu), bm_b in zip(bld_mat_groups, bm_blds):
        if len(bm_b.verts) > 0:
            bm_to_object(f"Buildings_Generic_{label}", bm_b, [mg, mu, mat_roof, mat_coping], col_bld, recalc_outside=True)
        else:
            bm_b.free()

    # --- Create Game Empties (Signals, LevelCrossings, Bins, Benches, Lamps, Trees) ---
    def in_clip(x, y, margin=2.0):
        return (xmin + margin) <= x <= (xmax - margin) and (ymin + margin) <= y <= (ymax - margin)

    signal_positions, crossing_positions, osm_tree_positions, sample_empties = [], [], [], []
    for nid, tags in node_tags.items():
        x, y = nodes[nid]
        if not in_clip(x, y, margin=0.0):
            continue
        if tags.get("highway") == "traffic_signals":
            stats["signals"] += 1
            signal_positions.append((x, y))
            e = create_empty(f"Signal_{stats['signals']:02d}", (x, y, 0.0), col_sig, 4.0, "ARROWS")
            if stats["signals"] <= 2:
                sample_empties.append(e.name)
        if tags.get("railway") == "level_crossing":
            stats["level_crossings"] += 1
            crossing_positions.append((x, y))
            e = create_empty(f"LevelCrossing_{stats['level_crossings']:02d}", (x, y, 0.0), col_lc, 5.0, "CUBE")
            if stats["level_crossings"] <= 2:
                sample_empties.append(e.name)
        if tags.get("natural") == "tree":
            osm_tree_positions.append((x, y))

    # Bins (Bin_01..90)
    bin_positions = []
    for ch, width in bin_candidates:
        if len(bin_positions) >= 90:
            break
        accum = 25.0
        for i in range(len(ch) - 1):
            x0, y0 = ch[i]
            x1, y1 = ch[i + 1]
            dx, dy = x1 - x0, y1 - y0
            sl = math.hypot(dx, dy)
            if sl < 1e-4:
                continue
            accum += sl
            if accum >= 75.0:
                accum = 0.0
                mx, my = (x0 + x1) * 0.5, (y0 + y1) * 0.5
                nx, ny = dy / sl, -dx / sl
                bx, by = mx + nx * (width * 0.5 + 1.3), my + ny * (width * 0.5 + 1.3)
                if in_clip(bx, by) and not near_any_building(bx, by, 1.0) and not point_over_river(bx, by):
                    if all((bx - ox) ** 2 + (by - oy) ** 2 > 55.0 ** 2 for ox, oy in bin_positions):
                        bin_positions.append((bx, by))
                        if len(bin_positions) >= 90:
                            break
    for idx, (bx, by) in enumerate(bin_positions, 1):
        e = create_empty(f"Bin_{idx:02d}", (bx, by, 0.0), col_bins, 2.0, "CONE")
        if idx <= 2:
            sample_empties.append(e.name)
    stats["bins"] = len(bin_positions)

    # Riverside Benches (Bench_001..NNN, ~28m spacing, facing river!)
    bench_positions = []
    for bx, by, rot_z in bench_cands:
        if not in_clip(bx, by, 4.0) or point_over_river(bx, by):
            continue
        if all((bx - ox) ** 2 + (by - oy) ** 2 >= 28.0 ** 2 for ox, oy, _ in bench_positions):
            bench_positions.append((bx, by, rot_z))
    for idx, (bx, by, rot_z) in enumerate(bench_positions, 1):
        e = create_empty(f"Bench_{idx:03d}", (bx, by, 0.0), col_benches, 1.8, "SINGLE_ARROW", rot_z=rot_z)
        if idx <= 2:
            sample_empties.append(e.name)
    stats["benches"] = len(bench_positions)

    # Street & Riverside Lamps (Lamp_001..NNN, ~32m spacing)
    lamp_positions = []
    for lx, ly, rot_z in river_lamp_cands:
        if not in_clip(lx, ly, 4.0) or point_over_river(lx, ly):
            continue
        if all((lx - ox) ** 2 + (ly - oy) ** 2 >= 32.0 ** 2 for ox, oy in lamp_positions):
            lamp_positions.append((lx, ly))
    for ch, width, hw in major_road_chains:
        if len(lamp_positions) >= 220:
            break
        off = width * 0.5 + 1.4
        accum = 14.0
        for i in range(len(ch) - 1):
            x0, y0 = ch[i]
            x1, y1 = ch[i + 1]
            dx, dy = x1 - x0, y1 - y0
            sl = math.hypot(dx, dy)
            if sl < 1e-4:
                continue
            tx_v, ty_v = dx / sl, dy / sl
            nx, ny = -ty_v, tx_v
            d = 0.0
            while d < sl and len(lamp_positions) < 220:
                if accum + (sl - d) < 32.0:
                    accum += (sl - d)
                    break
                d += (32.0 - accum)
                accum = 0.0
                if d >= sl:
                    break
                px, py = x0 + tx_v * d, y0 + ty_v * d
                side = 1.0 if (len(lamp_positions) % 2 == 0) else -1.0
                lx, ly = px + side * nx * off, py + side * ny * off
                if (
                    in_clip(lx, ly, 4.0)
                    and not point_over_river(lx, ly)
                    and road_grid.query_point(lx, ly, margin=0.6)[0] >= 0.0
                    and not near_any_building(lx, ly, 1.0)
                    and rail_grid.query_point(lx, ly, margin=3.5)[0] >= 0.0
                    and all((lx - ox) ** 2 + (ly - oy) ** 2 >= 26.0 ** 2 for ox, oy in lamp_positions)
                ):
                    lamp_positions.append((lx, ly))
    for idx, (lx, ly) in enumerate(lamp_positions, 1):
        e = create_empty(f"Lamp_{idx:03d}", (lx, ly, 0.0), col_lamps, 2.0, "PLAIN_AXES")
        if idx <= 2:
            sample_empties.append(e.name)
    stats["lamps"] = len(lamp_positions)

    # Balanced Trees (4 sub-collections, Tree_001..Tree_NNN)
    rng = random.Random(42)
    all_trees = []

    def far_from_trees(x, y, min_d):
        d2 = min_d * min_d
        return all((x - tx) ** 2 + (y - ty) ** 2 >= d2 for tx, ty, _ in all_trees)

    for tx, ty in osm_tree_positions:
        all_trees.append((tx, ty, col_trees_osm))
        stats["trees_osm"] += 1

    max_park_trees = 175
    parks_with_area = sorted([(abs(signed_area_2d(p)), p) for p in park_polys_2d], key=lambda item: item[0])
    for area, poly in parks_with_area:
        if stats["trees_parks"] >= max_park_trees or area < 150.0:
            continue
        xs, ys = [p[0] for p in poly], [p[1] for p in poly]
        if area < 15000.0:
            quota, step, min_d = max(3, min(14, int(area / 450.0))), max(9.5, math.sqrt(area / max(3, min(14, int(area / 450.0))))), 8.0
        else:
            quota, step, min_d = 45, 28.0, 24.0
        placed, cands = 0, []
        gx = min(xs) + step * 0.5
        while gx < max(xs):
            gy = min(ys) + step * 0.5
            while gy < max(ys):
                cands.append((gx + rng.uniform(-3.0, 3.0), gy + rng.uniform(-3.0, 3.0)))
                gy += step
            gx += step
        rng.shuffle(cands)
        for jx, jy in cands:
            if placed >= quota or stats["trees_parks"] >= max_park_trees:
                break
            if (
                in_clip(jx, jy, 4.0)
                and point_in_poly(jx, jy, poly)
                and not near_any_building(jx, jy, 1.8)
                and not point_over_river(jx, jy)
                and road_grid.query_point(jx, jy, margin=1.5)[0] >= 0.0
                and rail_grid.query_point(jx, jy, margin=4.0)[0] >= 0.0
                and far_from_trees(jx, jy, min_d)
            ):
                all_trees.append((jx, jy, col_trees_parks))
                stats["trees_parks"] += 1
                placed += 1

    max_river_trees = 80
    for poly in water_polys_2d:
        if stats["trees_riverside"] >= max_river_trees or abs(signed_area_2d(poly)) < 5000.0:
            continue
        if signed_area_2d(poly) < 0:
            poly = list(reversed(poly))
        n = len(poly)
        accum = 8.0
        for i in range(n):
            if stats["trees_riverside"] >= max_river_trees:
                break
            p0, p1 = poly[i], poly[(i + 1) % n]
            dx, dy = p1[0] - p0[0], p1[1] - p0[1]
            sl = math.hypot(dx, dy)
            if sl < 1.0:
                continue
            ox, oy = dy / sl, -dx / sl
            d = 0.0
            while d < sl and stats["trees_riverside"] < max_river_trees:
                step_d = rng.uniform(22.0, 30.0)
                if accum + (sl - d) < step_d:
                    accum += (sl - d)
                    break
                d += (step_d - accum)
                accum = 0.0
                if d >= sl:
                    break
                inland = rng.uniform(3.5, 7.0)
                tx, ty = p0[0] + (dx / sl) * d + ox * inland, p0[1] + (dy / sl) * d + oy * inland
                if (
                    in_clip(tx, ty, 4.0)
                    and not point_over_river(tx, ty)
                    and not near_any_building(tx, ty, 1.8)
                    and road_grid.query_point(tx, ty, margin=1.5)[0] >= 0.0
                    and rail_grid.query_point(tx, ty, margin=4.5)[0] >= 0.0
                    and far_from_trees(tx, ty, 16.0)
                ):
                    all_trees.append((tx, ty, col_trees_river))
                    stats["trees_riverside"] += 1

    max_street_trees = 100
    for ch, width, hw in major_road_chains:
        if stats["trees_streets"] >= max_street_trees:
            break
        off = width * 0.5 + 2.4
        accum = rng.uniform(10.0, 20.0)
        for i in range(len(ch) - 1):
            if stats["trees_streets"] >= max_street_trees:
                break
            x0, y0 = ch[i]
            x1, y1 = ch[i + 1]
            dx, dy = x1 - x0, y1 - y0
            sl = math.hypot(dx, dy)
            if sl < 1.0:
                continue
            tx_v, ty_v = dx / sl, dy / sl
            nx, ny = -ty_v, tx_v
            d = 0.0
            while d < sl and stats["trees_streets"] < max_street_trees:
                spacing = rng.uniform(26.0, 34.0)
                if accum + (sl - d) < spacing:
                    accum += (sl - d)
                    break
                d += (spacing - accum)
                accum = 0.0
                if d >= sl:
                    break
                px, py = x0 + tx_v * d, y0 + ty_v * d
                for side in (-1.0, 1.0):
                    if stats["trees_streets"] >= max_street_trees:
                        break
                    tx, ty = px + side * nx * off, py + side * ny * off
                    if (
                        in_clip(tx, ty, 4.0)
                        and not point_over_river(tx, ty)
                        and road_grid.query_point(tx, ty, margin=1.0)[0] >= 0.0
                        and not near_any_building(tx, ty, 1.5)
                        and rail_grid.query_point(tx, ty, margin=4.0)[0] >= 0.0
                        and all((tx - sx) ** 2 + (ty - sy) ** 2 >= 144.0 for sx, sy in signal_positions)
                        and all((tx - lx) ** 2 + (ty - ly) ** 2 >= 144.0 for lx, ly in crossing_positions)
                        and all((tx - bx) ** 2 + (ty - by) ** 2 >= 25.0 for bx, by in bin_positions)
                        and far_from_trees(tx, ty, 12.0)
                    ):
                        all_trees.append((tx, ty, col_trees_streets))
                        stats["trees_streets"] += 1

    for idx, (tx, ty, tcol) in enumerate(all_trees, 1):
        e = create_empty(f"Tree_{idx:03d}", (tx, ty, 0.0), tcol, 2.5, "SPHERE")
        if idx <= 2 or idx == len(all_trees):
            sample_empties.append(e.name)

    suffixed_empties = [o.name for o in scene.objects if o.type == "EMPTY" and "." in o.name]

    # --- Write colliders.json (Three.js Y-up with exact 2D footprint polygons!) ---
    colliders_path = os.path.join(OUT_DIR, "colliders.json")
    colliders_data = {
        "bounds": {"minX": round(xmin, 2), "maxX": round(xmax, 2), "minZ": round(-ymax, 2), "maxZ": round(-ymin, 2)},
        "buildings": [
            {
                "minX": round(bx0, 2),
                "maxX": round(bx1, 2),
                "minZ": round(-by1, 2),
                "maxZ": round(-by0, 2),
                "h": round(bh, 2),
                "poly": [[round(px, 2), round(-py, 2)] for px, py in bpoly],
            }
            for bx0, bx1, by0, by1, bh, bpoly in all_building_colliders
        ],
    }
    with open(colliders_path, "w", encoding="utf-8") as f:
        json.dump(colliders_data, f, separators=(",", ":"))

    # --- Afternoon Blue Sky Gradient & Warm Sun (Preview Studio) ---
    world = bpy.data.worlds.new("AmasyaWorld")
    scene.world = world
    world.use_nodes = True
    wnt = world.node_tree
    bg = next(n for n in wnt.nodes if n.type == "BACKGROUND")
    bg.inputs["Strength"].default_value = 0.90
    tc = wnt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-720, 200)
    sep = wnt.nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-500, 200)
    ramp = wnt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-280, 200)
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = hex_to_linear_rgba("#DCE8F2")
    e_mid = ramp.color_ramp.elements.new(0.35)
    e_mid.color = hex_to_linear_rgba("#90BCE2")
    ramp.color_ramp.elements[-1].position = 0.85
    ramp.color_ramp.elements[-1].color = hex_to_linear_rgba("#5E9AD4")
    wnt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    wnt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    wnt.links.new(ramp.outputs["Color"], bg.inputs["Color"])

    sun_data = bpy.data.lights.new("Sun_Daylight", type="SUN")
    sun_data.energy = 4.0
    sun_data.color = (1.0, 0.945, 0.84)  # #FFF1D6 warm afternoon sun
    sun_data.angle = math.radians(2.2)
    sun_obj = bpy.data.objects.new("Sun_Daylight", sun_data)
    # 34 deg elevation -> 56 deg tilt from zenith
    sun_obj.rotation_euler = (math.radians(56.0), math.radians(10.0), math.radians(-42.0))
    col_studio.objects.link(sun_obj)

    # Cameras: Cam_Top, Cam_Street, Cam_River
    cam_top_data = bpy.data.cameras.new("Cam_Top")
    cam_top_data.type = "ORTHO"
    cam_top_data.ortho_scale = max(xmax - xmin, ymax - ymin) * 1.08
    cam_top_data.clip_start, cam_top_data.clip_end = 1.0, 6000.0
    cam_top = bpy.data.objects.new("Cam_Top", cam_top_data)
    cam_top.location = (0.0, 60.0, 1400.0)
    col_studio.objects.link(cam_top)

    chosen_bridge = next((b for b in bridge_spans if "Kurtboğan" in b[2] or "Akbilek" in b[2]), bridge_spans[0] if bridge_spans else None)
    cam_loc, cam_target = Vector((0.0, 0.0, 2.2)), Vector((0.0, 50.0, 2.2))
    if chosen_bridge:
        ch, width, bname = chosen_bridge
        p0, p1 = Vector((ch[0][0], ch[0][1], 0.0)), Vector((ch[-1][0], ch[-1][1], 0.0))
        bdir = (p1 - p0).normalized()
        cam_loc = p0 - bdir * 18.0 + Vector((0.0, 0.0, 2.2))
        cam_target = p1 + bdir * 35.0 + Vector((0.0, 0.0, 4.5))
    cam_st_data = bpy.data.cameras.new("Cam_Street")
    cam_st_data.type, cam_st_data.lens, cam_st_data.clip_start, cam_st_data.clip_end = "PERSP", 28.0, 0.2, 6000.0
    cam_st = bpy.data.objects.new("Cam_Street", cam_st_data)
    cam_st.location = cam_loc
    cam_st.rotation_euler = (cam_target - cam_loc).to_track_quat("-Z", "Y").to_euler()
    col_studio.objects.link(cam_st)

    # Cam_River over Yesilirmak bend
    river_obj = bpy.data.objects["River_Yesilirmak"]
    r_verts = [v.co for v in river_obj.data.vertices]
    def r_center(tx):
        pts = [v for v in r_verts if abs(v.x - tx) < 40.0]
        return Vector((sum(v.x for v in pts) / len(pts), sum(v.y for v in pts) / len(pts), 0.0)) if pts else Vector((tx, 300.0, 0.0))
    rc_loc = r_center(-220.0) + Vector((0.0, 0.0, 12.0))
    rc_tgt = r_center(200.0) + Vector((0.0, 0.0, 6.0))
    cam_rv_data = bpy.data.cameras.new("Cam_River")
    cam_rv_data.type, cam_rv_data.lens, cam_rv_data.clip_start, cam_rv_data.clip_end = "PERSP", 28.0, 0.2, 6000.0
    cam_rv = bpy.data.objects.new("Cam_River", cam_rv_data)
    cam_rv.location = rc_loc
    cam_rv.rotation_euler = (rc_tgt - rc_loc).to_track_quat("-Z", "Y").to_euler()
    col_studio.objects.link(cam_rv)

    scene.camera = cam_st
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.image_settings.file_format = "PNG"

    # --- Verify Tris & UVs (before adding temporary Preview_Markers!) ---
    total_tris = 0
    obj_tris = {}
    uv_status = {}
    for obj in scene.objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            t_cnt = len(obj.data.loop_triangles)
            obj_tris[obj.name] = t_cnt
            total_tris += t_cnt
            uv_status[obj.name] = "var" if len(obj.data.uv_layers) > 0 else "YOK"

    # Audit small riverside buildings
    blocking_small = [b for b in riverside_small_blds_audit if b[2] < 4.5 or b[3] < 0.2]

    print("=== AMASYA MAP V5 (2-TIER FACADES + PITCHED ROOFS + RAILINGS + PROMENADE) REPORT ===")
    print(f"pitched_roofs_added={stats['pitched_roofs_added']}, flat_parapet_roofs={stats['flat_parapet_roofs']}, river_embankment_posts={stats['river_embankment_posts']}")
    print(f"buildings_osm={stats['buildings_osm']}, buildings_pulled_back={stats['buildings_pulled_back']}, buildings_removed_collision={stats['buildings_removed_collision']}, buildings_removed_riverside={stats['buildings_removed_riverside']}, buildings_filler_added={stats['buildings_filler_added']}, thin_artifacts_removed={stats['thin_artifacts_removed']}")
    print(f"trees_osm={stats['trees_osm']}, trees_parks={stats['trees_parks']}, trees_riverside={stats['trees_riverside']}, trees_streets={stats['trees_streets']}, trees_total={len(all_trees)}")
    print(f"lamps_total={stats['lamps']}, benches_total={stats['benches']}, bins_total={stats['bins']}, signals={stats['signals']}, level_crossings={stats['level_crossings']}")
    print(f"SE park void OSM diagnosis: Rel 13407042 (landuse=forest) has {se_forest_inner_count} inner rings -> untagged concave hillside cove; filled with Hillside_Scrub (Z=-0.02, tex_scrub.png)")
    print(f"Small riverside buildings (<120m2 within 20m of river): {len(riverside_small_blds_audit)} found, blocking promenade/road (<4.5m bank or <0.2m road): {len(blocking_small)}")
    print(f"Sample Empty names: {sample_empties} | Suffixed empties: {suffixed_empties}")
    print(f"colliders.json: {len(all_building_colliders)} building AABBs ({os.path.getsize(colliders_path)/1024:.1f} KB)")
    print(f"Total triangles (exportable): {total_tris:,}")
    for k, v in obj_tris.items():
        print(f"  - {k}: {v:,} tris | TEXCOORD_0: {uv_status[k]}")

    return scene, [(tx, ty) for tx, ty, _ in all_trees], lamp_positions


def render_preview(cam_name, filename, res_x, res_y):
    scene = bpy.data.scenes["Amasya_Slice"]
    bpy.context.window.scene = scene
    scene.camera = bpy.data.objects[cam_name]
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.image_settings.file_format = "PNG"
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    out_path = os.path.join(OUT_DIR, filename)
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"Rendered: {out_path} ({os.path.getsize(out_path) / 1024:.1f} KB)")


def export_outputs(blend_name="amasya_slice_realistic.blend", glb_name="amasya_slice.glb"):
    # Always guarantee Preview_Markers is purged before saving/exporting!
    remove_preview_markers()
    scene = bpy.data.scenes["Amasya_Slice"]
    bpy.context.window.scene = scene

    blend_path = os.path.join(OUT_DIR, blend_name)
    bpy.data.libraries.write(blend_path, {scene}, fake_user=False)
    print(f"Saved: {blend_path} ({os.path.getsize(blend_path) / (1024*1024):.2f} MB)")

    bpy.ops.object.select_all(action="DESELECT")
    col_studio = bpy.data.collections.get("Amasya_99_Preview_Studio")
    studio_objs = set(col_studio.objects) if col_studio else set()
    export_count = 0
    for obj in scene.objects:
        if obj not in studio_objs:
            obj.select_set(True)
            export_count += 1

    glb_path = os.path.join(OUT_DIR, glb_name)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_apply=True,
    )
    print(f"Exported: {glb_path} ({os.path.getsize(glb_path) / (1024*1024):.2f} MB, {export_count} objects)")


if __name__ == "__main__":
    _, tree_coords, lamp_coords = build_geometry()
    create_preview_markers(tree_coords, lamp_coords)
    render_preview("Cam_Top", "preview_realistic_top.png", 1600, 1400)
    render_preview("Cam_Street", "preview_realistic_street.png", 1600, 1000)
    render_preview("Cam_River", "preview_realistic_river.png", 1600, 1000)
    remove_preview_markers()
    export_outputs()
