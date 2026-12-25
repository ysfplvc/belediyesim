"""
Belediye karla mucadele araci (6x4): on kar bicagi + tuz/solusyon kasasi + arka serpme diski
Blender 5.x (bpy + bmesh) - Three.js / glTF 2.0 icin.

Eksenler build_garbage_truck.py ile ayni: burun -Y, yukari +Z, surucu (sol) +X, zemin Z=0.
Kabin kabugu, camlar, ic mekan, direksiyon ve silecekler oradan gelir; assets/driver/cab_driver.glb bu kabine de oturur.

  blender -b --factory-startup -P blender/build_snow_plow.py [-- --resimsiz] [--hizli]

Hareketli dugumler (oyunda kullanilacak):
  SteerPivot_FL/FR > Wheel_FL/FR      on tekerlekler
  Bogie_L/R > Wheel_RL, Wheel_RL2 ..  cift arka aks (bogie merkezi = arka aks konumu)
  Plow_Lift    rotation.x = -PLOW_UP  bicagi kaldirir (0 = yerde)
  Plow_Blade   rotation.y (Blender z) +-PLOW_YAW; eksi: sag uc geride, kar saga (kaldirima); arti: kar sola
  Plow_LiftBarrel/Rod, Plow_AngleBarrel/Rod_L/R  pistonlar (aci hesabi: pose_plow)
  Spreader_Disc rotation.y            tuz serpme diski
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_garbage_truck as GT
import wheels as W

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSET_DIR = os.path.join(ROOT_DIR, "assets", "snowplow")
os.makedirs(ASSET_DIR, exist_ok=True)
FAST = "--hizli" in sys.argv

box, cyl, tube, pipe, profile_x = (GT.bm_add_box_clean, GT.bm_add_cyl, GT.bm_add_tube_between,
                                   GT.bm_add_polyline_tube, GT.bm_add_extruded_profile_x)

# Malzeme yuvalari (butun objeler ayni sirayi kullanir; kullanilmayanlar disari aktarilmaz)
SLOTS = ["orange", "dark", "glass", "white_l", "amber", "alu", "trim", "decal", "red_l", "tank", "tarp", "chrome", "beacon", "tire"]
ORANGE, DARK, GLASS, WHITE_L, AMBER, ALU, TRIM, DECAL, RED_L, TANK, TARP, CHROME, BEACON, TIRE = range(len(SLOTS))

# ------------------------------------------------------------------------------------------
# 1. YAZI / SERIT DOKUSU (tek 1024x1024 atlas; piksel koordinati sol ustten)
# ------------------------------------------------------------------------------------------
ATLAS = 1024
REG = {
    "visor": (0, 0, 1024, 120),
    "hood": (0, 120, 1024, 344),
    "board": (0, 344, 1024, 464),
    "door": (0, 464, 640, 642),
    "rear": (0, 650, 512, 864),
    "plate": (640, 464, 1024, 544),
    "chev_rw": (640, 550, 1024, 646),
    "chev_ok": (640, 650, 1024, 746),
    "brand": (512, 750, 1024, 846),
}


def build_atlas():
    path = os.path.join(ASSET_DIR, "snowplow_decals.png")
    scene = bpy.context.scene
    mats = {}

    def mat(hexc):
        if hexc not in mats:
            m = bpy.data.materials.new("_a" + hexc)
            m.use_nodes = True
            nt = m.node_tree
            nt.nodes.clear()
            e, o = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeOutputMaterial")
            e.inputs[0].default_value = GT._hex_to_rgba(hexc)
            nt.links.new(e.outputs[0], o.inputs[0])
            mats[hexc] = m
        return mats[hexc]

    layer = [0.0]

    def poly(pts, hexc):
        layer[0] += 0.01
        me = bpy.data.meshes.new("_a")
        me.from_pydata([(x, -y, layer[0]) for x, y in pts], [], [list(range(len(pts)))])
        me.materials.append(mat(hexc))
        scene.collection.objects.link(bpy.data.objects.new("_a", me))

    def rect(x0, y0, x1, y1, hexc):
        poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], hexc)

    def text(s, cx, cy, h, hexc, max_w=None, spacing=1.0, font="arialbd.ttf"):
        layer[0] += 0.01
        cu = bpy.data.curves.new("_t", 'FONT')
        fp = os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts", font)
        if os.path.exists(fp):
            cu.font = bpy.data.fonts.load(fp, check_existing=True)
        cu.body, cu.align_x, cu.space_character, cu.resolution_u = s, 'CENTER', spacing, 6
        cu.materials.append(mat(hexc))
        ob = bpy.data.objects.new("_t", cu)
        scene.collection.objects.link(ob)
        ref = cu.body
        cu.body = "H"
        bpy.context.view_layer.update()
        cap = max(v[1] for v in ob.bound_box)
        cu.body = ref
        bpy.context.view_layer.update()
        w = max(v[0] for v in ob.bound_box) - min(v[0] for v in ob.bound_box)
        k = h / cap
        kx = min(k, max_w / w) if max_w else k
        ob.scale = (kx, k, 1)
        ob.location = (cx, -(cy + h / 2), layer[0])

    def stripes(reg, c1, c2, n, lean=1):
        """Capraz seritler: bolge disina tasmaz (kenarda kirpilir)."""
        x0, y0, x1, y1 = reg
        rect(x0, y0, x1, y1, c1)
        h, step = y1 - y0, (x1 - x0) / n
        for i in range(-3, n + 3):
            a, b = x0 + i * step, x0 + (i + 0.5) * step
            q = [(a, y1), (b, y1), (b + h * lean, y0), (a + h * lean, y0)] if lean > 0 else [(a, y0), (b, y0), (b + h, y1), (a + h, y1)]
            out = []                                     # x sinirlarina gore kirp
            for side, lim in ((1, x0), (-1, x1)):
                src, out = (q if side == 1 else out), []
                for j in range(len(src)):
                    p, r = src[j - 1], src[j]
                    ip, ir = (p[0] - lim) * side >= 0, (r[0] - lim) * side >= 0
                    if ip != ir:
                        t = (lim - p[0]) / (r[0] - p[0])
                        out.append((lim, p[1] + (r[1] - p[1]) * t))
                    if ir:
                        out.append(r)
                if len(out) < 3:
                    break
            if len(out) >= 3:
                poly(out, c2)

    RED, WHITE, BLACK, NAVY, ORG = "#D3222A", "#F4F6F8", "#14171A", "#16337A", "#F26A12"
    # On alinlik
    rect(*REG["visor"], BLACK)
    text("KARLA MÜCADELE", 512, 60, 66, WHITE, 900, 1.06)
    # Kaput levhasi: beyaz zemin, iki uc kirmizi seritli
    x0, y0, x1, y1 = REG["hood"]
    rect(x0, y0, x1, y1, WHITE)
    for a, lean in ((0, 1), (1024 - 190, -1)):
        stripes((a, y0, a + 190, y1), WHITE, RED, 2, lean)
    rect(190, y0, 834, y1, WHITE)
    text("TRAFİK", 512, y0 + 62, 58, NAVY, 560, 1.05)
    text("KARLA MÜCADELE", 512, y0 + 156, 62, NAVY, 610, 1.0)
    # Kasa yan levhasi
    x0, y0, x1, y1 = REG["board"]
    rect(x0, y0, x1, y1, WHITE)
    stripes((0, y0, 170, y1), WHITE, RED, 2, 1)
    stripes((854, y0, 1024, y1), WHITE, RED, 2, -1)
    text("BELEDİYE", 512, y0 + 60, 72, NAVY, 600, 1.12)
    # Kapi levhasi: amblem (kar tanesi) + yazi + alo 153
    x0, y0, x1, y1 = REG["door"]
    rect(x0, y0, x1, y1, WHITE)
    rect(x0, y1 - 20, x1, y1, ORG)
    rect(x0, y1 - 28, x1, y1 - 23, NAVY)
    cx, cy = 88, y0 + 78
    ring = lambda r: [(cx + math.cos(i * math.pi / 20) * r, cy + math.sin(i * math.pi / 20) * r) for i in range(40)]
    poly(ring(64), NAVY)
    poly(ring(56), WHITE)
    poly(ring(52), NAVY)
    for i in range(6):
        a = i * math.pi / 3 + math.pi / 6
        ca, sa = math.cos(a), math.sin(a)

        def bar(p, q, w):
            d = Vector((q[0] - p[0], q[1] - p[1])).normalized() * w / 2
            poly([(cx + p[0] - d.y, cy + p[1] + d.x), (cx + q[0] - d.y, cy + q[1] + d.x), (cx + q[0] + d.y, cy + q[1] - d.x), (cx + p[0] + d.y, cy + p[1] - d.x)], WHITE)
        bar((0, 0), (ca * 43, sa * 43), 6)
        for s in (-1, 1):
            b = a + s * 0.85
            bar((ca * 22, sa * 22), (ca * 22 + math.cos(b) * 15, sa * 22 + math.sin(b) * 15), 5)
    text("BELEDİYE", 330, y0 + 50, 48, NAVY, 320, 1.05)
    text("KARLA MÜCADELE", 330, y0 + 111, 30, RED, 330, 1.0)
    text("ALO", 572, y0 + 40, 26, NAVY, 90)
    text("153", 572, y0 + 96, 58, RED, 104)
    # Arka uyari levhasi
    x0, y0, x1, y1 = REG["rear"]
    rect(x0, y0, x1, y1, BLACK)
    rect(x0 + 8, y0 + 8, x1 - 8, y1 - 8, "#F7B500")
    text("DİKKAT!", 256, y0 + 58, 50, BLACK, 420, 1.05)
    text("TUZ SERPME ARACI", 256, y0 + 121, 34, BLACK, 450)
    text("YAKLAŞMAYIN", 256, y0 + 173, 34, RED, 450)
    # Plaka (00 il kodu yok: uydurma)
    x0, y0, x1, y1 = REG["plate"]
    rect(x0, y0, x1, y1, BLACK)
    rect(x0 + 4, y0 + 4, x1 - 4, y1 - 4, WHITE)
    rect(x0 + 4, y0 + 4, x0 + 40, y1 - 4, "#1B4FA8")
    text("TR", x0 + 22, y0 + 60, 14, WHITE, 28)
    text("00 KAR 026", (x0 + x1) / 2 + 18, (y0 + y1) / 2, 46, BLACK, 310)
    stripes(REG["chev_rw"], WHITE, RED, 6)
    stripes(REG["chev_ok"], BLACK, ORG, 5)
    rect(*REG["brand"], "#0C0E11")
    text("BORVAN", 768, 798, 56, "#D5DAE0", 440, 1.35)

    cam = bpy.data.objects.new("_cam", bpy.data.cameras.new("_cam"))
    cam.data.type, cam.data.ortho_scale = 'ORTHO', ATLAS
    cam.data.clip_end = 100
    cam.location = (ATLAS / 2, -ATLAS / 2, 50)
    scene.collection.objects.link(cam)
    scene.camera = cam
    r = scene.render
    r.engine = 'BLENDER_EEVEE'
    r.resolution_x = r.resolution_y = ATLAS
    r.resolution_percentage = 100
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGB'
    r.dither_intensity = 0
    scene.view_settings.view_transform = 'Standard'
    r.filepath = path
    bpy.ops.render.render(write_still=True)
    GT.clear_scene()
    return path


def uv_of(region, u, v, inset=3):
    x0, y0, x1, y1 = REG[region]
    x0, y0, x1, y1 = x0 + inset, y0 + inset, x1 - inset, y1 - inset
    return ((x0 + (x1 - x0) * u) / ATLAS, 1.0 - (y1 - (y1 - y0) * v) / ATLAS)


def decal(bm, corners, region, t=0.005, along=False):
    """Ince levha. corners: sol alt, sag alt, sag ust, sol ust (disaridan bakan icin). Yuzeyin t kadar onunde durur.
    along=True: doku dikey uzanir (direk/ayak seritleri)."""
    uv = bm.loops.layers.uv.verify()
    c = [Vector(p) for p in corners]
    n = (c[1] - c[0]).cross(c[3] - c[0]).normalized()
    back = [bm.verts.new(p - n * 0.004) for p in c]
    front = [bm.verts.new(p + n * t) for p in c]
    uvs = [uv_of(region, *q) for q in (((0, 0), (0, 1), (1, 1), (1, 0)) if along else ((0, 0), (1, 0), (1, 1), (0, 1)))]
    f = bm.faces.new(front)
    faces = [f, bm.faces.new(list(reversed(back)))]
    for lp, q in zip(f.loops, uvs):
        lp[uv].uv = q
    for i in range(4):
        faces.append(bm.faces.new((back[i], back[(i + 1) % 4], front[(i + 1) % 4], front[i])))
    for g in faces[1:]:
        for lp in g.loops:
            lp[uv].uv = uvs[0]
    for g in faces:
        g.material_index = DECAL


def decal_front(bm, x, y, z, w, h, region, slope=0.0, t=0.005):
    d = Vector((0, -math.sin(slope), math.cos(slope))) * h / 2       # slope>0: ust kenar one egik
    c = Vector((x, y, z))
    r = Vector((w / 2, 0, 0))
    decal(bm, (c - r - d, c + r - d, c + r + d, c - r + d), region, t)


def decal_side(bm, sx, x, y, z, w, h, region, t=0.005):
    c, r, d = Vector((sx * x, y, z)), Vector((0, sx * w / 2, 0)), Vector((0, 0, h / 2))
    decal(bm, (c - r - d, c + r - d, c + r + d, c - r + d), region, t)


def decal_back(bm, x, y, z, w, h, region, t=0.005):
    c, r, d = Vector((x, y, z)), Vector((-w / 2, 0, 0)), Vector((0, 0, h / 2))
    decal(bm, (c - r - d, c + r - d, c + r + d, c - r + d), region, t)


# ------------------------------------------------------------------------------------------
# 2. MALZEMELER ve YARDIMCILAR
# ------------------------------------------------------------------------------------------
def setup_materials(atlas_path):
    P = GT._make_pbr_mat
    m = {
        "orange": P("Mat_Body_Orange", "#EF6A1C", metallic=0.05, roughness=0.36, coat=0.30),
        "dark": P("Mat_Chassis_Dark", "#202327", metallic=0.35, roughness=0.65),
        "glass": P("Mat_Cab_Glass", "#0D1418", roughness=0.08, alpha=0.40),
        "white_l": P("Mat_Light_White", "#FFF4D6", metallic=0.05, roughness=0.15, emission_hex="#FFF4D6", emission_strength=1.6),
        "amber": P("Mat_Light_Amber", "#FF8F00", metallic=0.05, roughness=0.18, emission_hex="#FF8F00", emission_strength=2.2),
        "alu": P("Mat_Metal_Alu", "#C2C6CB", metallic=0.85, roughness=0.36),
        "trim": P("Mat_Cab_Trim", "#1D2024", metallic=0.10, roughness=0.62),
        "decal": P("Mat_Decal_Plow", "#FFFFFF", metallic=0.02, roughness=0.42),
        "red_l": P("Mat_Light_Red", "#D91E18", metallic=0.05, roughness=0.20, emission_hex="#D91E18", emission_strength=1.8),
        "tank": P("Mat_Body_Tank_White", "#D9D8CC", metallic=0.0, roughness=0.55),
        "tarp": P("Mat_Hopper_Tarp", "#1E3A66", metallic=0.0, roughness=0.80),
        "chrome": P("Mat_Chrome_Piston", "#E5E8EC", metallic=1.0, roughness=0.12),
        "beacon": P("Mat_Amber_Beacon", "#FF8F00", metallic=0.05, roughness=0.20, emission_hex="#FF8F00", emission_strength=2.4),
        "tire": P("Mat_Tire_Rubber", "#1B1D20", roughness=0.86),
        "cab_inner": GT._make_vertex_color_mat("Mat_Inner_View", roughness=0.82),
    }
    nt = m["decal"].node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(atlas_path)
    tex.image.name = "snowplow_decals"
    nt.links.new(tex.outputs["Color"], next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED').inputs["Base Color"])
    # build_garbage_truck.py kabin fonksiyonlarinin bekledigi adlar
    m["cab_white"], m["chassis"], m["cab_trim"], m["cab_glass"] = m["orange"], m["dark"], m["trim"], m["glass"]
    return m


def make(name, bm, mats, col, origin=(0, 0, 0), smooth=35.0):
    return GT.create_mesh_object(name, bm, [mats[s] for s in SLOTS], origin=origin, smooth_angle=smooth, col=col)


def prism(bm, a, b, mat):
    """Iki es cokgen (3B nokta listesi) arasinda kapali govde."""
    va, vb = [bm.verts.new(p) for p in a], [bm.verts.new(p) for p in b]
    n = len(a)
    fs = [bm.faces.new(va), bm.faces.new(list(reversed(vb)))]
    for i in range(n):
        fs.append(bm.faces.new((va[i], vb[i], vb[(i + 1) % n], va[(i + 1) % n])))
    for f in fs:
        f.material_index = mat


def prism_y(bm, xz, y0, y1, mat):
    prism(bm, [(x, y0, z) for x, z in xz], [(x, y1, z) for x, z in xz], mat)


# ------------------------------------------------------------------------------------------
# 3. SASI (6x4): kirisler, akslar, depo, hava tanklari, camurluk, on bicak baglantisi
# ------------------------------------------------------------------------------------------
Y_FRONT, Y_R1, Y_R2, R = -2.25, 0.91, 2.19, 0.50
Y_BOGIE = (Y_R1 + Y_R2) / 2


def build_chassis(mats, col):
    bm = bmesh.new()
    for sx in (-1, 1):
        box(bm, (sx * 0.43, -0.22, 0.86), (0.09, 6.46, 0.24), DARK)
        box(bm, (sx * 0.43, 1.06, 1.045), (0.09, 3.60, 0.13), DARK)
    for cy in (-3.25, -1.25, -0.20, 1.55, 2.90):
        box(bm, (0, cy, 0.86), (0.80, 0.10, 0.18), DARK)
    # On aks, makaslar
    box(bm, (0, Y_FRONT, 0.49), (1.78, 0.11, 0.11), DARK)
    for sx in (-1, 1):
        box(bm, (sx * 0.43, Y_FRONT, 0.64), (0.08, 1.10, 0.09), DARK)
    # Cift arka aks, diferansiyeller, denge makasi
    for ay in (Y_R1, Y_R2):
        cyl(bm, (0, ay, R), 0.085, 1.50, segments=10, axis='X', mat_idx=DARK)
        GT._bm_add_ball(bm, (0, ay, R), (0.22, 0.22, 0.22), DARK, u=10, v=6)
    for sx in (-1, 1):
        prism(bm, [(sx * 0.38, y, z) for y, z in ((0.85, 0.58), (1.55, 0.78), (2.25, 0.58), (2.25, 0.50), (1.55, 0.66), (0.85, 0.50))],
              [(sx * 0.48, y, z) for y, z in ((0.85, 0.58), (1.55, 0.78), (2.25, 0.58), (2.25, 0.50), (1.55, 0.66), (0.85, 0.50))], DARK)
    tube(bm, (0, -1.35, 0.68), (0, 0.75, 0.52), 0.055, segments=8, mat_idx=DARK)
    # Sag (-X): aluminyum yakit deposu + kelepceler. Sol (+X): aku kutusu + hava tuplari
    prof = [(-0.525, 0.10), (-0.51, 0.20), (-0.48, 0.255), (-0.44, 0.275), (0.44, 0.275), (0.48, 0.255), (0.51, 0.20), (0.525, 0.10)]
    tmp = bmesh.new()
    rings = W.lathe(tmp, prof, 18, ALU, 1)
    for e in (0, -1):
        tmp.faces.new([r[e] for r in rings]).material_index = ALU
    bmesh.ops.transform(tmp, matrix=Matrix.Translation((-0.80, -0.58, 0.64)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'), verts=tmp.verts)
    GT._merge_bmesh(bm, tmp)
    tmp.free()
    for sy in (-0.88, -0.28):
        cyl(bm, (-0.80, sy, 0.64), 0.283, 0.045, segments=18, axis='Y', mat_idx=DARK)
    cyl(bm, (-0.80, -1.00, 0.93), 0.05, 0.05, segments=10, mat_idx=DARK)
    box(bm, (0.80, -0.80, 0.66), (0.50, 0.54, 0.44), DARK, bevel=0.02)
    box(bm, (0.80, -0.80, 0.885), (0.46, 0.50, 0.02), ALU)
    for z in (0.55, 0.80):
        cyl(bm, (0.80, -0.12, z), 0.115, 0.66, segments=12, axis='Y', mat_idx=DARK)
    # Yan koruma barlari + kehribar reflektor
    for sx in (-1, 1):
        for z in (0.44, 0.64):
            box(bm, (sx * 1.15, -0.60, z), (0.045, 1.52, 0.10), ALU, bevel=0.008)
        for py in (-1.15, -0.05):
            box(bm, (sx * 1.11, py, 0.62), (0.04, 0.05, 0.46), DARK)
            box(bm, (sx * 0.78, py, 0.90), (0.64, 0.05, 0.05), DARK)
        for ry in (-1.10, -0.60, -0.10):
            box(bm, (sx * 1.175, ry, 0.64), (0.014, 0.11, 0.042), AMBER)
        # Cift dingil camurlugu: tek parca, iki ucu kavisli
        pts = []
        for ro, rev in ((0.615, False), (0.585, True)):
            arc = [(Y_R1 - math.cos(math.radians(a)) * ro, R + math.sin(math.radians(a)) * ro) for a in range(0, 91, 18)]
            arc += [(Y_R2 + math.cos(math.radians(a)) * ro, R + math.sin(math.radians(a)) * ro) for a in range(90, -1, -18)]
            pts += list(reversed(arc)) if rev else arc
        n = len(pts) // 2
        for i in range(n - 1):                                    # dis bukey olmayan kesit: dortgen parcalarla
            q = [pts[i], pts[i + 1], pts[2 * n - 2 - i], pts[2 * n - 1 - i]]
            prism(bm, [(sx * 0.60, y, z) for y, z in q], [(sx * 1.235, y, z) for y, z in q], DARK)
        box(bm, (sx * 0.905, 2.80, 0.42), (0.62, 0.022, 0.52), DARK)
        box(bm, (sx * 0.905, 0.335, 0.40), (0.62, 0.020, 0.26), DARK)
    # Arka carpma bari + stop lambalari + plaka
    box(bm, (0, 3.02, 0.60), (2.30, 0.09, 0.12), DARK, bevel=0.012)
    for sx in (-1, 1):
        box(bm, (sx * 0.43, 2.98, 0.75), (0.09, 0.10, 0.26), DARK)
        box(bm, (sx * 0.96, 3.01, 0.79), (0.42, 0.09, 0.17), DARK, bevel=0.01)
        box(bm, (sx * 1.07, 3.062, 0.79), (0.15, 0.022, 0.12), RED_L)
        box(bm, (sx * 0.945, 3.062, 0.79), (0.08, 0.022, 0.12), AMBER)
        box(bm, (sx * 0.845, 3.062, 0.79), (0.08, 0.022, 0.12), WHITE_L)
    decal_back(bm, -0.945, 3.066, 0.60, 0.40, 0.083, "plate", 0.004)
    # On bicak baglanti plakasi (kamyona sabit)
    box(bm, (0, -3.765, 0.60), (0.98, 0.07, 0.46), DARK, bevel=0.012)
    for sx in (-1, 1):
        box(bm, (sx * 0.43, -3.60, 0.70), (0.10, 0.34, 0.20), DARK)
        for e in (-0.045, 0.045):
            box(bm, (sx * 0.42 + e, -3.84, 0.46), (0.022, 0.13, 0.15), DARK)
        box(bm, (sx * 0.055, -3.82, 0.95), (0.022, 0.16, 0.30), DARK)
        cyl(bm, (sx * 0.30, -3.81, 0.72), 0.032, 0.04, segments=8, axis='Y', mat_idx=ALU)
    return make("Chassis_Body", bm, mats, col)


# ------------------------------------------------------------------------------------------
# 4. TEKERLEKLER
# ------------------------------------------------------------------------------------------
def build_wheels(mats, col):
    out = {}
    for s, sx in (("L", 1), ("R", -1)):
        bm = bmesh.new()
        W.front_wheel(bm, sx, TIRE, ALU, R)
        o = make(f"Wheel_F{s}", bm, mats, col, smooth=40)
        o.location = (sx * 1.02, Y_FRONT, R)
        out["F" + s] = o
        bm = bmesh.new()
        W.dual_wheel(bm, sx, TIRE, ALU, R)
        o = make(f"Wheel_R{s}", bm, mats, col, smooth=40)
        o.location = (sx * 0.915, Y_R1, R)
        o2 = bpy.data.objects.new(f"Wheel_R{s}2", o.data)       # ayni mesh: dosya buyumez
        m = o2.modifiers.new("SharpNormals", 'EDGE_SPLIT')
        m.use_edge_angle, m.use_edge_sharp = False, True
        o2.location = (sx * 0.915, Y_R2, R)
        col.objects.link(o2)
        out["R" + s], out["R" + s + "2"] = o, o2
    return out


# ------------------------------------------------------------------------------------------
# 5. KABIN
# ------------------------------------------------------------------------------------------
def build_cab(mats, col):
    bm = bmesh.new()
    wy, wz, r_cut = Y_FRONT, R, 0.58
    cab_yz = [(-3.58, 0.84), (-3.60, 1.56), (-3.45, 2.66), (-3.26, 2.94), (-1.54, 2.96), (-1.48, 2.86), (-1.48, 0.62), (-1.68, 0.62)]
    cab_yz += [(wy + math.cos(math.radians(12 + 13 * i)) * r_cut, wz + math.sin(math.radians(12 + 13 * i)) * r_cut) for i in range(13)]
    cab_yz += [(-2.88, 0.62), (-3.42, 0.62)]
    shell, cavity = GT._carve_cab_shell(cab_yz, mats)              # 0 = turuncu, 1 = koyu (kapi derzi)
    GT._merge_bmesh(bm, shell)
    shell.free()
    GT.build_windows(bm, trim=TRIM, glass=GLASS, alu=ALU)

    # Tekerlek yuvasi: astar, kapama, lastik dodik
    arc = lambda r, a0=8.0, a1=172.0, n=10: [(wy + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * r, wz + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * r) for i in range(n + 1)]
    profile_x(bm, arc(0.615) + list(reversed(arc(0.565))), -1.15, 1.15, mat_idx=DARK)
    for sx in (-1, 1):
        profile_x(bm, arc(0.585), sx * 0.555 - 0.01, sx * 0.555 + 0.01, mat_idx=DARK)
        profile_x(bm, arc(0.655) + list(reversed(arc(0.575))), min(sx * 1.14, sx * 1.215), max(sx * 1.14, sx * 1.215), mat_idx=DARK, bevel=0.008)
        box(bm, (sx * 1.00, -1.66, 0.42), (0.34, 0.022, 0.36), DARK)
    box(bm, (0, -3.13, 0.612), (2.24, 0.58, 0.02), DARK)
    box(bm, (0, -1.585, 0.612), (2.24, 0.19, 0.02), DARK)

    # Tampon: koyu, agir hizmet; iki ucta far grubu
    box(bm, (0, -3.55, 0.67), (2.36, 0.30, 0.40), DARK, bevel=0.035, bevel_segs=2)
    box(bm, (0, -3.60, 0.455), (2.20, 0.20, 0.07), DARK, bevel=0.012)
    for sx in (-1, 1):
        box(bm, (sx * 0.86, -3.695, 0.70), (0.50, 0.05, 0.21), TRIM, bevel=0.010)
        box(bm, (sx * 0.80, -3.715, 0.715), (0.28, 0.03, 0.15), WHITE_L, bevel=0.006)
        box(bm, (sx * 1.03, -3.712, 0.715), (0.12, 0.03, 0.15), AMBER, bevel=0.006)
        # Bicak indigi zaman farin onunu kapatir: on cam alt kosesinde ek calisma farlari
        box(bm, (sx * 1.045, -3.660, 1.560), (0.20, 0.115, 0.135), TRIM, bevel=0.012)
        box(bm, (sx * 1.015, -3.722, 1.565), (0.115, 0.016, 0.095), WHITE_L, bevel=0.004)
        box(bm, (sx * 1.112, -3.722, 1.565), (0.048, 0.016, 0.095), AMBER, bevel=0.004)
        box(bm, (sx * 1.08, -3.585, 1.15), (0.12, 0.055, 0.52), DARK, bevel=0.010)     # kose hava kanali
        box(bm, (sx * 1.172, -1.68, 1.18), (0.024, 0.11, 0.048), AMBER)

    # Izgara, marka, plaka, kaput levhasi
    slope = -math.atan2(0.02, 0.72)
    fy = lambda z: -3.58 - 0.02 * (z - 0.84) / 0.72
    box(bm, (0, -3.600, 1.035), (1.90, 0.045, 0.31), DARK, bevel=0.014)
    for k in range(4):
        box(bm, (0, -3.628, 0.925 + k * 0.073), (1.80, 0.024, 0.032), TRIM)
    decal_front(bm, -0.50, -3.640, 1.035, 0.70, 0.131, "brand", 0, 0.006)
    decal_front(bm, 0.50, -3.640, 1.0385, 0.50, 0.104, "plate", 0, 0.006)
    box(bm, (0, fy(1.395) - 0.006, 1.395), (1.86, 0.018, 0.40), TRIM, rot_euler=(-slope, 0, 0))
    decal_front(bm, 0, fy(1.395) - 0.0165, 1.395, 1.80, 0.394, "hood", -slope, 0.004)

    # On alinlik: KARLA MUCADELE levhasi
    tilt = GT.WS_ANGLE
    box(bm, (0, -3.415, 2.925), (2.02, 0.10, 0.255), TRIM, rot_euler=(tilt, 0, 0), bevel=0.012)
    n = Euler((tilt, 0, 0)).to_matrix() @ Vector((0, -1, 0))
    c = Vector((0, -3.415, 2.925)) + n * 0.052
    decal_front(bm, c.x, c.y, c.z, 1.92, 0.225, "visor", tilt, 0.004)

    # Tepe lambasi (LED bar): iki uzun kehribar cam + orta govde + ayaklar + anten
    for sx in (-1, 1):
        box(bm, (sx * 0.52, -2.98, 2.985), (0.06, 0.16, 0.08), DARK)
        box(bm, (sx * 0.44, -2.98, 3.095), (0.60, 0.24, 0.075), BEACON, bevel=0.018)
        box(bm, (sx * 0.755, -2.98, 3.095), (0.030, 0.25, 0.085), DARK, bevel=0.010)
    box(bm, (0, -2.98, 3.045), (1.54, 0.26, 0.030), DARK, bevel=0.006)
    box(bm, (0, -2.98, 3.095), (0.28, 0.23, 0.078), DARK, bevel=0.015)
    tube(bm, (-0.95, -2.75, 2.94), (-0.95, -2.66, 3.40), 0.006, segments=5, mat_idx=DARK)

    for sx in (-1, 1):
        X = 1.160
        # Basamaklar
        box(bm, (sx * 1.11, -3.14, 0.70), (0.14, 0.36, 0.30), DARK, bevel=0.008)
        for z in (0.58, 0.80):
            box(bm, (sx * 1.13, -3.14, z), (0.13, 0.32, 0.024), ALU)
        # Kapi: kol, mentese, esik fitili, tutamak
        box(bm, (sx * (X + 0.0015), -1.925, 1.50), (0.006, 0.200, 0.092), TRIM)
        box(bm, (sx * (X + 0.017), -1.930, 1.512), (0.016, 0.168, 0.030), DARK, bevel=0.005)
        for hz in (1.10, 1.50):
            box(bm, (sx * (X + 0.007), -3.352, hz), (0.018, 0.050, 0.070), DARK, bevel=0.005)
        box(bm, (sx * (X + 0.012), -2.56, 1.682), (0.022, 1.50, 0.018), TRIM)
        pipe(bm, [(sx * 1.155, -1.690, 1.42), (sx * 1.205, -1.690, 1.45), (sx * 1.205, -1.690, 2.16), (sx * 1.155, -1.690, 2.19)], 0.0125, segments=6, mat_idx=DARK)
        decal_side(bm, sx, X, -2.665, 1.500, 1.15, 0.320, "door", 0.004)
    # Kabin arkasi hava emis borusu
    box(bm, (0.86, -1.42, 2.10), (0.22, 0.14, 1.55), DARK, bevel=0.02)
    cab = make("Cab_Body", bm, mats, col)
    for part in GT.build_cab_interior(mats, col, cavity) + GT.build_exterior_wipers(mats, col):
        GT._parent_keep_world(part, cab)
    return cab


# ------------------------------------------------------------------------------------------
# 6. TUZ KASASI + SOLUSYON TANKLARI + SERPME UNITESI
# ------------------------------------------------------------------------------------------
Y0, Y1 = -0.70, 2.86          # kasa on / arka duvar
DISC_C = (0.0, 3.27, 0.47)


def build_spreader(mats, col):
    bm = bmesh.new()
    ym, yl = (Y0 + Y1) / 2, Y1 - Y0
    # Tabla + kenar kirisi
    box(bm, (0, ym, 1.165), (2.26, yl + 0.06, 0.09), ORANGE, bevel=0.010)
    # V hazne + dik ust kusak
    prism_y(bm, [(-0.42, 1.20), (0.42, 1.20), (1.10, 2.16), (1.15, 2.20), (1.15, 2.58), (-1.15, 2.58), (-1.15, 2.20), (-1.10, 2.16)], Y0, Y1, ORANGE)
    posts = (Y0 + 0.05, ym, Y1 - 0.05)
    for sx in (-1, 1):
        box(bm, (sx * 1.155, ym, 2.605), (0.085, yl + 0.05, 0.085), ORANGE, bevel=0.012)
        box(bm, (sx * 1.158, ym, 2.200), (0.045, yl + 0.02, 0.055), ORANGE, bevel=0.008)
        for py in posts:
            box(bm, (sx * 1.105, py, 1.69), (0.085, 0.085, 0.98), ORANGE, bevel=0.010)
            if py != ym:
                box(bm, (sx * 1.165, py, 2.39), (0.050, 0.075, 0.36), ORANGE, bevel=0.008)
        for a, b in zip(posts, posts[1:]):                        # iki solusyon tanki
            c, w = (a + b) / 2, b - a - 0.21
            box(bm, (sx * 0.84, c, 1.585), (0.50, w, 0.70), TANK, bevel=0.075, bevel_segs=2)
            for q in (-0.36, -0.12, 0.12, 0.36):                  # dokum kaburgalari
                box(bm, (sx * 1.088, c + w * q, 1.585), (0.036, w * 0.155, 0.50), TANK, bevel=0.017)
            box(bm, (sx * 1.112, c, 1.585), (0.022, b - a, 0.060), DARK)
            cyl(bm, (sx * 0.99, c, 1.955), 0.065, 0.060, segments=10, mat_idx=DARK)
        pipe(bm, [(sx * 1.00, Y0 + 0.20, 1.24), (sx * 1.06, Y0 - 0.02, 1.10), (sx * 0.80, Y0 - 0.02, 1.02)], 0.022, segments=6, mat_idx=DARK)
        decal_side(bm, sx, 1.150, ym, 2.395, 2.50, 0.293, "board", 0.006)
        for ry in (Y0 + 0.35, ym, Y1 - 0.35):
            box(bm, (sx * 1.133, ry, 1.165), (0.012, 0.13, 0.045), AMBER)
        # Kabin koruma sacinin yan ayaklari
        prism(bm, [(sx * 1.05, y, z) for y, z in ((-0.70, 2.55), (-0.70, 2.84), (-1.05, 2.90))],
              [(sx * 1.09, y, z) for y, z in ((-0.70, 2.55), (-0.70, 2.84), (-1.05, 2.90))], ORANGE)
    # On duvar ustu + kabin koruma saci
    box(bm, (0, Y0 - 0.02, 2.70), (2.20, 0.06, 0.34), ORANGE)
    prism(bm, [(-1.12, y, z) for y, z in ((-0.68, 2.86), (-0.68, 2.90), (-1.36, 2.965), (-1.36, 2.925))],
          [(1.12, y, z) for y, z in ((-0.68, 2.86), (-0.68, 2.90), (-1.36, 2.965), (-1.36, 2.925))], ORANGE)
    # Kabin arkasinda stepne (tasiyicili)
    tmp = bmesh.new()
    W.tire(tmp, 0, 1, TIRE, 0.27, segs=24)
    W.rim(tmp, 0, 1, False, ALU, TIRE, segs=24)
    bmesh.ops.transform(tmp, matrix=Matrix.Translation((-0.28, -1.07, 1.70)) @ Matrix.Rotation(math.radians(-90), 4, 'Z'), verts=tmp.verts)
    GT._merge_bmesh(bm, tmp)
    tmp.free()
    box(bm, (-0.28, -0.82, 1.45), (0.16, 0.24, 1.00), DARK)
    box(bm, (-0.28, -1.05, 1.13), (0.60, 0.34, 0.05), DARK)
    # Branda: kemerler arasinda hafif cokuk
    cols, rows, half = 9, 13, 1.165
    grid = []
    for j in range(rows):
        y = Y0 + 0.02 + (yl - 0.04) * j / (rows - 1)
        sag = 0.0 if j % 2 == 0 else 0.028
        row = [bm.verts.new((-half - 0.035, y, 2.545)), bm.verts.new((-half - 0.020, y, 2.655))]
        for i in range(1, cols):
            t = -1 + 2 * i / cols
            row.append(bm.verts.new((t * half, y, 2.665 + (0.20 - sag) * (1 - t * t) - sag * 0.4)))
        row += [bm.verts.new((half + 0.020, y, 2.655)), bm.verts.new((half + 0.035, y, 2.545))]
        grid.append(row)
    for j in range(rows - 1):
        for i in range(len(grid[0]) - 1):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])).material_index = TARP
    for g in (grid[0], grid[-1]):
        bm.faces.new(g).material_index = TARP

    # --- Arka: bant cikisi, dusme olugu, tasiyici ayaklar, kumanda dolabi, merdiven ---
    yb = Y1
    box(bm, (0, yb + 0.14, 1.58), (0.62, 0.30, 0.74), ORANGE, bevel=0.015)
    box(bm, (0, yb + 0.298, 1.66), (0.34, 0.016, 0.20), TRIM, bevel=0.004)
    prism(bm, [(-0.25, yb + 0.02, 1.22), (0.25, yb + 0.02, 1.22), (0.25, yb + 0.30, 1.22), (-0.25, yb + 0.30, 1.22)],
          [(-0.15, yb + 0.26, 0.60), (0.15, yb + 0.26, 0.60), (0.15, yb + 0.48, 0.60), (-0.15, yb + 0.48, 0.60)], ORANGE)
    box(bm, (0, DISC_C[1] + 0.02, 0.665), (0.40, 0.36, 0.05), DARK, bevel=0.008)
    cyl(bm, (0, DISC_C[1], 0.58), 0.045, 0.14, segments=10, mat_idx=ALU)
    box(bm, (0.17, DISC_C[1] + 0.03, 0.76), (0.17, 0.19, 0.14), ALU, bevel=0.012)            # hidrolik motor
    for sx in (-1, 1):
        prism(bm, [(sx * 0.60, yb + 0.02, 1.16), (sx * 0.74, yb + 0.02, 1.16), (sx * 0.74, yb + 0.15, 1.16), (sx * 0.60, yb + 0.15, 1.16)],
              [(sx * 0.60, yb + 0.34, 0.50), (sx * 0.74, yb + 0.34, 0.50), (sx * 0.74, yb + 0.44, 0.50), (sx * 0.60, yb + 0.44, 0.50)], ORANGE)
        a, b = Vector((0, yb + 0.15, 1.16)), Vector((0, yb + 0.44, 0.50))
        lo, hi = a.lerp(b, 0.92), a.lerp(b, 0.14)
        decal(bm, [(sx * 0.67 + 0.055, lo.y, lo.z), (sx * 0.67 - 0.055, lo.y, lo.z), (sx * 0.67 - 0.055, hi.y, hi.z), (sx * 0.67 + 0.055, hi.y, hi.z)], "chev_rw", 0.004, along=True)
        # Tepe lambalari (arka)
        cyl(bm, (sx * 1.02, yb - 0.02, 2.685), 0.060, 0.07, segments=10, mat_idx=DARK)
        cyl(bm, (sx * 1.02, yb - 0.02, 2.775), 0.055, 0.11, segments=10, mat_idx=BEACON, bevel=0.018)
    ring = [(math.cos(math.radians(a)) * 0.64, DISC_C[1] + 0.02 + math.sin(math.radians(a)) * 0.42, 0.50) for a in range(0, 181, 30)]
    pipe(bm, [(0.67, yb + 0.40, 0.50)] + ring[1:-1] + [(-0.67, yb + 0.40, 0.50)], 0.020, segments=6, mat_idx=DARK)
    # Kumanda dolabi + hortumlar (sag, -X)
    box(bm, (-0.60, yb + 0.10, 1.70), (0.36, 0.20, 0.50), ORANGE, bevel=0.015)
    box(bm, (-0.60, yb + 0.205, 1.80), (0.24, 0.014, 0.16), TRIM)
    box(bm, (-0.60, yb + 0.207, 1.60), (0.10, 0.018, 0.03), ALU)
    for i, dx in enumerate((0.0, 0.07)):
        pipe(bm, [(-0.52 + dx, yb + 0.12, 1.46), (-0.44 + dx, yb + 0.30, 1.10), (-0.28 + dx, yb + 0.44, 0.84), (0.10, yb + 0.46, 0.76 + i * 0.05)], 0.014, segments=5, mat_idx=DARK)
    # Merdiven (sol, +X)
    for x in (0.66, 1.00):
        pipe(bm, [(x, yb + 0.10, 0.98), (x, yb + 0.10, 2.58), (x, yb - 0.03, 2.72)], 0.017, segments=6, mat_idx=ALU)
    for k in range(6):
        tube(bm, (0.66, yb + 0.10, 1.10 + k * 0.28), (1.00, yb + 0.10, 1.10 + k * 0.28), 0.013, segments=5, mat_idx=ALU)
    decal_back(bm, -0.12, yb, 2.250, 0.98, 0.410, "rear", 0.010)
    body = make("Spreader_Body", bm, mats, col)

    # Serpme diski: donen ayri parca
    d = bmesh.new()
    cyl(d, (0, 0, 0), 0.31, 0.014, segments=22, mat_idx=ALU)
    cyl(d, (0, 0, 0.030), 0.070, 0.050, segments=10, mat_idx=DARK)
    for k in range(6):
        a = k * math.pi / 3
        box(d, (math.cos(a) * 0.185, math.sin(a) * 0.185, 0.030), (0.23, 0.014, 0.048), DARK, rot_euler=(0, 0, a + 0.22))
    disc = make("Spreader_Disc", d, mats, col)
    disc.location = DISC_C
    return body, disc


# ------------------------------------------------------------------------------------------
# 7. KAR BICAGI
# ------------------------------------------------------------------------------------------
PLOW_UP, PLOW_YAW = math.radians(17.0), math.radians(27.0)
P_LIFT = Vector((0, -3.86, 0.46))            # sasi mafsali
P_BLADE = Vector((0, -4.74, 0.42))           # bicagin saga/sola donme mili
W_BLADE = 3.10
YB = -4.82                                   # bicak referans duzlemi (y = YB - d)
# Bicak kesiti: (d ileri, z). Ic bukey: alt ve ust kenar onde
CURVE = [(0.150, 0.050), (0.105, 0.170), (0.080, 0.310), (0.078, 0.450), (0.105, 0.590), (0.165, 0.725), (0.260, 0.850)]
PIN = {                                      # pistonlar: govde mili, mil ucu (dunya, dinlenme halinde), govde boyu, mil boyu
    "Lift": (Vector((0, -3.86, 1.03)), Vector((0, -4.42, 0.53)), 0.43, 0.46),
    "Angle_L": (Vector((0.46, -4.06, 0.42)), Vector((0.42, -4.66, 0.42)), 0.39, 0.43),
    "Angle_R": (Vector((-0.46, -4.06, 0.42)), Vector((-0.42, -4.66, 0.42)), 0.39, 0.43),
}


def _curve_at(x, r):
    """Bicak on yuzeyi: r. satir; her parcanin ust kenari yay cizer, uclar hafif yuksek."""
    d, z = CURVE[r]
    seg = W_BLADE / 5
    t = ((x + W_BLADE / 2) % seg) / seg
    if abs(abs(x) - W_BLADE / 2) < 1e-6:
        t = 0.0
    k = max(0.0, (r - 3) / 3.0)
    z += k * k * (0.075 * math.sin(math.pi * t) + 0.09 * (abs(x) / (W_BLADE / 2)) ** 2)
    return Vector((x, YB - d, z))


def build_plow(mats, col):
    # --- Itme catisi (Plow_Lift) ---
    f = bmesh.new()
    for sx in (-1, 1):
        cyl(f, (sx * 0.42, P_LIFT.y, P_LIFT.z), 0.045, 0.060, segments=10, axis='X', mat_idx=DARK)
        prism(f, [(sx * 0.42 - 0.04, P_LIFT.y, 0.41), (sx * 0.42 + 0.04, P_LIFT.y, 0.41), (sx * 0.42 + 0.04, P_LIFT.y, 0.51), (sx * 0.42 - 0.04, P_LIFT.y, 0.51)],
              [(sx * 0.13 - 0.04, -4.66, 0.37), (sx * 0.13 + 0.04, -4.66, 0.37), (sx * 0.13 + 0.04, -4.66, 0.47), (sx * 0.13 - 0.04, -4.66, 0.47)], DARK)
        for dz in (-0.055, 0.055):
            box(f, (sx * 0.46, -4.06, 0.42 + dz), (0.12, 0.12, 0.018), DARK)
        cyl(f, (sx * 0.46, -4.06, 0.42), 0.022, 0.15, segments=8, mat_idx=ALU)
        box(f, (sx * 0.045, -4.42, 0.53), (0.018, 0.12, 0.14), DARK)
        pipe(f, [(sx * 0.24, -3.82, 0.74), (sx * 0.30, -4.00, 0.76), (sx * 0.38, -4.12, 0.58), (sx * 0.47, -4.16, 0.47)], 0.013, segments=5, mat_idx=TRIM)
    box(f, (0, -4.06, 0.42), (0.86, 0.09, 0.09), DARK)
    box(f, (0, -4.42, 0.43), (0.48, 0.10, 0.08), DARK)
    for dz in (-0.105, 0.105):
        box(f, (0, -4.70, 0.42 + dz), (0.36, 0.20, 0.030), DARK, bevel=0.006)
    cyl(f, (0, P_BLADE.y, 0.42), 0.040, 0.29, segments=10, mat_idx=ALU)
    lift = make("Plow_Lift", f, mats, col, origin=P_LIFT)

    # --- Bicak (Plow_Blade) ---
    b = bmesh.new()
    uv = b.loops.layers.uv.verify()
    seg, hw, th = W_BLADE / 5, W_BLADE / 2, 0.014
    arc = [0.0]
    for p, q in zip(CURVE, CURVE[1:]):
        arc.append(arc[-1] + math.dist(p, q))
    for s in range(5):
        xa, xb = -hw + s * seg, -hw + (s + 1) * seg
        xs = [xa + (xb - xa) * i / 4 for i in range(5)]
        if s == 0:
            xs = [xa, xa + 0.11, xa + 0.22, xa + 0.42, xb]
        if s == 4:
            xs = [xa, xb - 0.42, xb - 0.22, xb - 0.11, xb]
        front = [[_curve_at(min(max(x, xa + 1e-9), xb - 1e-9), r) for x in xs] for r in range(len(CURVE))]
        if s < 4:
            for row in front:
                row[-1].x -= 0.006
        V0 = [[b.verts.new(p) for p in row] for row in front]
        V1 = []
        for r, row in enumerate(front):                          # arka yuz: kesit normaline gore kalinlik
            a, c = CURVE[max(r - 1, 0)], CURVE[min(r + 1, len(CURVE) - 1)]
            t = Vector((0, -(c[0] - a[0]), c[1] - a[1])).normalized()
            nb = Vector((0, t.z, -t.y))
            V1.append([b.verts.new(p + nb * th) for p in row])
        nr, nc = len(V0), len(xs)
        for r in range(nr - 1):
            for c in range(nc - 1):
                q = b.faces.new((V0[r][c], V0[r][c + 1], V0[r + 1][c + 1], V0[r + 1][c]))
                b.faces.new((V1[r][c], V1[r + 1][c], V1[r + 1][c + 1], V1[r][c + 1])).material_index = ORANGE
                edge = min(abs(xs[c] + hw), abs(xs[c + 1] + hw)) < 0.12 or min(abs(xs[c] - hw), abs(xs[c + 1] - hw)) < 0.12
                q.material_index = DECAL if edge else ORANGE
                if edge:                                          # uc seritleri: kirmizi-beyaz
                    for lp in q.loops:
                        rr = r if lp.vert in V0[r] else r + 1
                        cc = V0[rr].index(lp.vert)
                        lp[uv].uv = uv_of("chev_rw", arc[rr] / arc[-1], (hw - abs(xs[cc])) / 0.22)
        for r in range(nr - 1):
            for c in (0, nc - 1):
                b.faces.new((V0[r][c], V0[r + 1][c], V1[r + 1][c], V1[r][c])).material_index = ORANGE
        for c in range(nc - 1):
            for r in (0, nr - 1):
                b.faces.new((V0[r][c], V0[r][c + 1], V1[r][c + 1], V1[r][c])).material_index = ORANGE
        # Celik kesme agzi + civatalar
        x0, x1 = xa + 0.006, xb - 0.012
        prof = [(YB - 0.196, 0.012), (YB - 0.176, 0.012), (YB - 0.112, 0.175), (YB - 0.128, 0.180)]
        profile_x(b, prof, x0, x1, mat_idx=DARK)
        for t in (0.22, 0.78):
            p = Vector((x0 + (x1 - x0) * t, YB - 0.150, 0.118))
            tube(b, p, p + Vector((0, -0.016, -0.006)), 0.014, segments=5, mat_idx=ALU)
    # Kaburgalar + uc saclari
    back = [(YB + 0.075, 0.70), (YB + 0.085, 0.42), (YB + 0.060, 0.14)]
    for i in range(6):
        x = max(-hw + 0.012, min(hw - 0.012, -hw + i * seg))
        end = i in (0, 5)
        fr = [(YB - d + (0.004 if not end else -0.018), z) for d, z in CURVE[(0 if end else 1):(7 if end else 6)]]
        profile_x(b, fr + back, x - 0.012, x + 0.012, mat_idx=ORANGE)
    # Arka kirisler + mafsal blogu + aci pistonu kulaklari
    box(b, (0, YB + 0.055, 0.42), (2.66, 0.085, 0.125), DARK, bevel=0.008)
    box(b, (0, YB + 0.030, 0.68), (3.00, 0.050, 0.060), DARK)
    box(b, (0, P_BLADE.y, 0.42), (0.24, 0.16, 0.165), DARK, bevel=0.010)
    for sx in (-1, 1):
        for dz in (-0.050, 0.050):
            box(b, (sx * 0.42, -4.680, 0.42 + dz), (0.10, 0.14, 0.018), DARK)
        cyl(b, (sx * 0.42, -4.66, 0.42), 0.017, 0.145, segments=8, mat_idx=ALU)
        # Kizak ayaklari
        box(b, (sx * 0.95, YB + 0.13, 0.24), (0.055, 0.055, 0.42), DARK)
        box(b, (sx * 0.95, YB + 0.10, 0.42), (0.10, 0.12, 0.10), DARK)
        cyl(b, (sx * 0.95, YB + 0.13, 0.030), 0.095, 0.030, segments=12, mat_idx=ALU, bevel=0.008)
    # Ust lastik perde: kari one dusurur, cama savurmaz
    flap = [(YB - 0.248, 0.848), (YB - 0.380, 0.880), (YB - 0.425, 0.700), (YB - 0.411, 0.697), (YB - 0.368, 0.865), (YB - 0.248, 0.833)]
    for q in ((0, 1, 4, 5), (1, 2, 3, 4)):
        pts = [flap[i] for i in q]
        prism(b, [(-hw + 0.03, y, z) for y, z in pts], [(hw - 0.03, y, z) for y, z in pts], TRIM)
    up = Vector((0, flap[1][0] - flap[2][0], flap[1][1] - flap[2][1]))
    lo = Vector((0, flap[2][0], flap[2][1])) + up * 0.08
    hi = Vector((0, flap[2][0], flap[2][1])) + up * 0.92
    for sx in (-1, 1):
        x0, x1 = sorted((sx * 0.86, sx * 1.50))
        decal(b, [(x0, lo.y, lo.z), (x1, lo.y, lo.z), (x1, hi.y, hi.z), (x0, hi.y, hi.z)], "chev_ok", 0.003)
        # Uc isaret cubugu (surucu bicagin ucunu gorsun) + pozisyon lambasi
        x, y = sx * (hw - 0.035), YB - 0.10
        box(b, (x, y + 0.02, 0.86), (0.035, 0.05, 0.22), DARK)
        for face in range(4):
            a = face * math.pi / 2
            n = Vector((math.sin(a), -math.cos(a), 0))
            r = Vector((math.cos(a), math.sin(a), 0)) * 0.017
            c = Vector((x, y, 0)) + n * 0.013
            decal(b, [c - r + Vector((0, 0, .95)), c + r + Vector((0, 0, .95)), c + r + Vector((0, 0, 1.62)), c - r + Vector((0, 0, 1.62))], "chev_rw", 0.004, along=True)
        lx = sx * (hw - 0.26)
        tube(b, (lx, YB - 0.12, 0.82), (lx, YB - 0.10, 1.05), 0.012, segments=6, mat_idx=DARK)
        box(b, (lx, YB - 0.10, 1.085), (0.10, 0.075, 0.085), DARK, bevel=0.012)
        box(b, (lx, YB - 0.141, 1.085), (0.078, 0.012, 0.062), WHITE_L)
    blade = make("Plow_Blade", b, mats, col, origin=P_BLADE, smooth=30)

    # --- Pistonlar: orijinleri kendi millerinde ---
    parts = {"Plow_Lift": lift, "Plow_Blade": blade}
    for key, (pb, pr, lb, lr) in PIN.items():
        u = (pr - pb).normalized()
        thick = 0.045 if key == "Lift" else 0.038
        ax = 'X' if key == "Lift" else 'Z'
        g = bmesh.new()
        cyl(g, pb, thick * 0.95, 0.055, segments=10, axis=ax, mat_idx=DARK)
        tube(g, pb + u * 0.02, pb + u * lb, thick, segments=12, mat_idx=DARK)
        tube(g, pb + u * (lb - 0.03), pb + u * (lb + 0.012), thick * 1.16, segments=12, mat_idx=DARK)
        name = key.split("_")
        suf = "_" + name[1] if len(name) > 1 else ""
        parts[f"Plow_{name[0]}Barrel{suf}"] = make(f"Plow_{name[0]}Barrel{suf}", g, mats, col, origin=pb)
        g = bmesh.new()
        cyl(g, pr, thick * 0.80, 0.050, segments=10, axis=ax, mat_idx=DARK)
        tube(g, pr, pr - u * lr, thick * 0.50, segments=10, mat_idx=CHROME)
        parts[f"Plow_{name[0]}Rod{suf}"] = make(f"Plow_{name[0]}Rod{suf}", g, mats, col, origin=pr)
    return parts


def pose_plow(parts, up, yaw):
    """up: 0 yerde .. 1 kalkik; yaw: -1..1. Oyundaki hesap birebir ayni olmali. Piston boylarini dondurur."""
    a, w = -PLOW_UP * up, PLOW_YAW * yaw
    parts["Plow_Lift"].rotation_euler.x = a
    parts["Plow_Blade"].rotation_euler.z = w
    out = {}
    # Kaldirma pistonu: YZ duzlemi. Govde sasiye, mil catiya bagli
    pb, pr = PIN["Lift"][0], PIN["Lift"][1]
    q = P_LIFT + Matrix.Rotation(a, 3, 'X') @ (pr - P_LIFT)
    d = math.atan2(q.z - pb.z, q.y - pb.y) - math.atan2(pr.z - pb.z, pr.y - pb.y)
    parts["Plow_LiftBarrel"].rotation_euler.x = d
    parts["Plow_LiftRod"].rotation_euler.x = d - a
    out["Lift"] = (q - pb).length
    # Aci pistonlari: cati duzleminde (XY). Govde catiya, mil bicaga bagli
    for s in ("L", "R"):
        pb, pr = PIN["Angle_" + s][0], PIN["Angle_" + s][1]
        q = P_BLADE + Matrix.Rotation(w, 3, 'Z') @ (pr - P_BLADE)
        d = math.atan2(q.y - pb.y, q.x - pb.x) - math.atan2(pr.y - pb.y, pr.x - pb.x)
        d = (d + math.pi) % (2 * math.pi) - math.pi
        parts["Plow_AngleBarrel_" + s].rotation_euler.z = d
        parts["Plow_AngleRod_" + s].rotation_euler.z = d - w
        out["Angle_" + s] = (q - pb).length
    bpy.context.view_layer.update()
    return out


# ------------------------------------------------------------------------------------------
# 8. HIYERARSI, KONTROL, RESIM, DISA AKTARMA
# ------------------------------------------------------------------------------------------
def build_hierarchy(chassis, wheels, cab, body, disc, plow, col):
    def empty(name, loc):
        e = bpy.data.objects.new(name, None)
        e.empty_display_size = 0.35
        e.location = loc
        col.objects.link(e)
        return e
    P = GT._parent_keep_world
    root = empty("SnowPlow_Root", (0, 0, 0))
    for o in (chassis, cab, body):
        P(o, root)
    P(disc, body)
    for s, sx in (("L", 1), ("R", -1)):
        piv = empty(f"SteerPivot_F{s}", (sx * 1.02, Y_FRONT, R))
        P(piv, root)
        P(wheels["F" + s], piv)
        bog = empty(f"Bogie_{s}", (sx * 0.915, Y_BOGIE, R))
        P(bog, root)
        P(wheels["R" + s], bog)
        P(wheels["R" + s + "2"], bog)
    P(plow["Plow_Lift"], root)
    P(plow["Plow_LiftBarrel"], root)
    P(plow["Plow_LiftRod"], plow["Plow_Lift"])
    P(plow["Plow_Blade"], plow["Plow_Lift"])
    for s in ("L", "R"):
        P(plow["Plow_AngleBarrel_" + s], plow["Plow_Lift"])
        P(plow["Plow_AngleRod_" + s], plow["Plow_Blade"])
    return root


def check_plow(plow):
    """Butun konumlarda: piston boyu yeterli mi, bicak yere/kamyona giriyor mu?"""
    blade = plow["Plow_Blade"]
    for up in (0, 0.5, 1):
        for yaw in (-1, 0, 1):
            L = pose_plow(plow, up, yaw)
            pts = [blade.matrix_world @ v.co for v in blade.data.vertices]
            near = max(p.y for p in pts if abs(p.x) < 1.25)
            print(f"  bicak up={up:3} yaw={yaw:+d}: en alt z={min(p.z for p in pts):.3f}  kamyona en yakin y={near:.3f} (tampon -3.80)  "
                  + "  ".join(f"{k}={v:.3f}/{PIN[k][2] + PIN[k][3]:.2f}" for k, v in L.items()))
            assert all(v <= PIN[k][2] + PIN[k][3] - 0.01 for k, v in L.items()), "piston kopuyor"
            assert all(v >= max(PIN[k][2] + 0.035, PIN[k][3]) for k, v in L.items()), "piston sikisiyor"
            assert min(p.z for p in pts) > -0.001
    pose_plow(plow, 0, 0)


def studio(col):
    _, cam = GT.setup_studio_scene()
    sc = bpy.context.scene
    sc.view_settings.view_transform = 'Standard'
    sc.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.55
    bpy.data.lights["Sun_Key"].energy = 2.6
    sc.eevee.taa_render_samples = 16 if FAST else 48
    sc.render.resolution_x, sc.render.resolution_y = (960, 600) if FAST else (1280, 800)
    # Surucu yalnizca onizlemede (oyunda ortak model takilir)
    drv = os.path.join(ROOT_DIR, "assets", "driver", "cab_driver.glb")
    if os.path.exists(drv):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=drv)
        new = [o for o in bpy.data.objects if o not in before]
        for o in [o for o in new if o.type == 'MESH' and not o.vertex_groups]:     # iceri aktaricinin kemik kuresi
            new.remove(o)
            bpy.data.objects.remove(o, do_unlink=True)
        for o in new:
            if o.parent is None:
                o.location.x += GT.DRIVER_X
            for c in list(o.users_collection):
                c.objects.unlink(o)
            bpy.data.collections["Studio"].objects.link(o)
        acts = [o.animation_data.action for o in new if o.animation_data and o.animation_data.action]
        if acts:
            a, b = acts[0].frame_range
            sc.frame_set(int(round((a + b) / 2)))
    return cam


SHOTS = {
    "on": ((6.6, -10.2, 3.1), (0, -1.1, 1.45), 42, 0, 0.0),
    "on_sag": ((-7.6, -11.2, 2.8), (0.25, -1.6, 1.35), 42, 0, -1.0),
    "yan": ((14.5, -0.8, 1.9), (0, -0.8, 1.55), 52, 1, 0.0),
    "arka": ((6.2, 9.4, 3.2), (0, 0.6, 1.45), 42, 0, 0.0),
    "arka_yakin": ((-2.6, 6.6, 1.9), (-0.1, 2.9, 1.25), 42, 0, 0.0),
    "bicak": ((3.1, -8.1, 1.9), (0, -4.5, 0.75), 42, 0, -1.0),
    "bicak_arka": ((3.4, -3.1, 1.5), (0.2, -4.5, 0.55), 36, 0, -1.0),
    "bicak_kalkik": ((5.2, -6.2, 0.9), (0, -4.1, 0.85), 45, 1, -1.0),
    "ust": ((7.5, -7.5, 9.0), (0, -0.9, 1.0), 44, 0, -1.0),
}


def render(cam, plow, names):
    sc = bpy.context.scene
    for n in names:
        loc, tgt, lens, up, yaw = SHOTS[n]
        pose_plow(plow, up, yaw)
        GT._aim_camera(cam, loc, tgt, lens)
        sc.render.filepath = os.path.join(ASSET_DIR, f"preview_{n}.png")
        bpy.ops.render.render(write_still=True)
    pose_plow(plow, 0, 0)


def demo_animation(plow, disc, wheels):
    """.blend icinde izlemek icin 160 karelik gosterim (GLB'ye girmez)."""
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, 160
    keys = [(1, 1, 0), (30, 0, 0), (50, 0, 1), (90, 0, 1), (115, 0, -1), (140, 0, 0), (160, 1, 0)]
    for (fa, ua, ya), (fb, ub, yb) in zip(keys, keys[1:]):
        for fr in range(fa, fb + 1, 5):
            t = (fr - fa) / (fb - fa)
            t = t * t * (3 - 2 * t)
            pose_plow(plow, ua + (ub - ua) * t, ya + (yb - ya) * t)
            for o in plow.values():
                o.keyframe_insert("rotation_euler", frame=fr)
    for fr, a in ((1, 0), (160, math.radians(360 * 8))):
        disc.rotation_euler.z = a
        disc.keyframe_insert("rotation_euler", frame=fr)
    disc.rotation_euler.z = 0


def export(col, plow, disc):
    pose_plow(plow, 0, 0)
    disc.rotation_euler.z = 0
    bpy.ops.object.select_all(action='DESELECT')
    for o in col.objects:
        o.select_set(True)
    path = os.path.join(ASSET_DIR, "snow_plow.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                              export_materials='EXPORT', export_normals=True, export_texcoords=True, export_animations=False, export_extras=False)
    print("Exported:", path, os.path.getsize(path) // 1024, "KB")


def main():
    GT.clear_scene()
    atlas = build_atlas()
    if "--atlas" in sys.argv:
        return
    col = GT.ensure_collection("SnowPlow")
    mats = setup_materials(atlas)
    chassis = build_chassis(mats, col)
    wheels = build_wheels(mats, col)
    cab = build_cab(mats, col)
    body, disc = build_spreader(mats, col)
    plow = build_plow(mats, col)
    build_hierarchy(chassis, wheels, cab, body, disc, plow, col)
    check_plow(plow)
    GT.verify_and_report(col)
    export(col, plow, disc)
    if "--resimsiz" not in sys.argv:
        want = [a[8:].split(",") for a in sys.argv if a.startswith("--resim=")]
        render(studio(col), plow, want[0] if want else list(SHOTS))
    if not FAST:
        demo_animation(plow, disc, wheels)
        bpy.context.scene.frame_set(1)
        bpy.data.images["snowplow_decals"].filepath = "//snowplow_decals.png"      # .blend tasinabilir kalsin
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ASSET_DIR, "snow_plow.blend"), relative_remap=False)
    print("SNOWPLOW OK")


if __name__ == "__main__":
    main()
