"""
Kamyon kokpiti (kabin ici) uretici - Blender 5.x
================================================
Calistirma:
  blender --background --factory-startup --python blender/build_cockpit.py -- [--preview] [--bake]

  --preview : sadece onizleme resimleri (hizli)
  --bake    : isik/golge dokusunu isler, .blend ve .glb dosyalarini kaydeder

Butun olculer OYUN koordinatinda yazilir (metre):
  +X = surucu (sol), +Y = yukari, +Z = kamyonun onu.
Blender'a aktarirken (x, y, z) -> (x, -z, y) donusumu yapilir; glTF cikisi bunu geri cevirir.
Olculer garbage_truck / road_sweeper kabin kabugundan alinmistir (X +-1.16, on cam egimi 7.8 derece).
"""

import bpy
import bmesh
import math
import os
import sys
import random
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "cockpit")
os.makedirs(OUT, exist_ok=True)
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []

C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # oyun -> Blender
CI = C.inverted()

# --- Kabinin ana olculeri -------------------------------------------------------------------
EYE = Vector((0.50, 2.30, 2.33))
FLOOR = 1.14
REAR = 1.56
SLOPE = 0.136                               # on cam: her 1 m yukselmede 13.6 cm geriye yatar
WS = dict(x=1.07, y0=1.70, y1=2.64)         # on cam acikligi
SW = dict(z0=2.06, z1=3.30, y0=1.735, y1=2.56)  # yan cam acikligi


def glass_z(y):
    return 3.56 - SLOPE * (y - 1.56)


# name: (renk sRGB, puruzluluk, metal)
MATS = {
    "CK_Dark":        ("#34363a", 0.62, 0.0),
    "CK_Light":       ("#b9b4a8", 0.62, 0.0),
    "CK_Headliner":   ("#c6c2b9", 0.90, 0.0),
    "CK_Fabric":      ("#303236", 0.95, 0.0),
    "CK_FabricLight": ("#aba698", 0.95, 0.0),
    "CK_Floor":       ("#5d5a54", 0.88, 0.0),
    "CK_Rubber":      ("#1f2124", 0.55, 0.0),
    "CK_Gloss":       ("#0f1114", 0.12, 0.0),
    "CK_Metal":       ("#a9adb2", 0.30, 0.8),
    "CK_Red":         ("#b3241c", 0.45, 0.0),
    "CK_Yellow":      ("#d9a514", 0.45, 0.0),
}
MAT_NAMES = list(MATS)


def srgb(hexs):
    out = []
    for i in (1, 3, 5):
        c = int(hexs[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


# =============================================================================================
# Geometri yardimcilari (hepsi oyun koordinatinda calisir)
# =============================================================================================
def T(x, y, z):
    return Matrix.Translation((x, y, z))


def R(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def frame(o, face=0.0, tilt=0.0, roll=0.0):
    """Surucuye bakan panel duzlemi. Yerel u = bakana gore sag, v = yukari, n = panelden disari.
    face>0: +X'e (surucuye) doner, tilt>0: yukari bakar."""
    return T(*o) @ R('Y', -face) @ R('X', tilt) @ R('Y', 180) @ R('Z', roll)


class Part:
    def __init__(self):
        self.bm = bmesh.new()

    def merge(self, tmp, M=None, mat=None, recalc=True):
        if M is not None:
            bmesh.ops.transform(tmp, matrix=M, verts=tmp.verts)
        if recalc:
            bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        if mat is not None:
            idx = MAT_NAMES.index(mat)
            for f in tmp.faces:
                f.material_index = idx
        me = bpy.data.meshes.new("_t")
        tmp.to_mesh(me)
        tmp.free()
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)

    # --- temel sekiller -----------------------------------------------------------------
    def box(self, M, size, mat, r=0.0, seg=1, taper=None):
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1.0)
        for v in t.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
            if taper and v.co.y > 0:          # ust kismi daralt
                v.co.x *= taper[0]
                v.co.z *= taper[1]
        if r > 0:
            r = min(r, 0.49 * min(size))
            bmesh.ops.bevel(t, geom=list(t.edges), offset=r, offset_type='OFFSET', segments=seg,
                            profile=0.5, affect='EDGES', clamp_overlap=True)
        self.merge(t, M, mat)

    def wbox(self, c, size, mat, r=0.0, seg=1, rot=None, taper=None):
        M = T(*c)
        if rot is not None:
            M = M @ rot
        self.box(M, size, mat, r, seg, taper)

    def cyl(self, M, r1, r2, h, mat, seg=16, caps=True, bevel=0.0):
        """Ekseni yerel Z; -h/2..h/2."""
        t = bmesh.new()
        bmesh.ops.create_cone(t, cap_ends=caps, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h)
        if bevel > 0 and caps:
            e = [e for e in t.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5 and e.verts[0].co.z > 0]
            bmesh.ops.bevel(t, geom=e, offset=bevel, offset_type='OFFSET', segments=1, profile=0.5, affect='EDGES')
        self.merge(t, M, mat)

    def torus(self, M, R0, r, mat, nu=32, nv=8, a0=0.0, a1=360.0, sy=1.0):
        t = bmesh.new()
        full = abs(a1 - a0 - 360.0) < 1e-6
        n = nu if full else nu + 1
        rings = []
        for i in range(n):
            a = math.radians(a0 + (a1 - a0) * i / nu)
            ring = []
            for j in range(nv):
                b = 2 * math.pi * j / nv
                rr = R0 + r * math.cos(b)
                ring.append(t.verts.new((math.cos(a) * rr, math.sin(a) * rr * sy, r * math.sin(b))))
            rings.append(ring)
        for i in range(nu):
            A, B = rings[i], rings[(i + 1) % n]
            for j in range(nv):
                t.faces.new((A[j], B[j], B[(j + 1) % nv], A[(j + 1) % nv]))
        if not full:
            t.faces.new(rings[0])
            t.faces.new(rings[-1])
        self.merge(t, M, mat)

    def tube(self, pts, r, mat, seg=8, sub=0):
        """Noktalardan gecen boru; sub>0 ise Catmull-Rom ile yumusatilir."""
        P = [Vector(p) for p in pts]
        if sub:
            Q = []
            for i in range(len(P) - 1):
                p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
                for s in range(sub):
                    t = s / sub
                    Q.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                                    + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
            P = Q + [P[-1]]
        t = bmesh.new()
        rings = []
        up = Vector((0.13, 0.97, 0.21)).normalized()
        for i, p in enumerate(P):
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            a = d.cross(up)
            if a.length < 1e-3:
                a = d.cross(Vector((1, 0, 0)))
            a.normalize()
            b = d.cross(a).normalized()
            up = -b if (-b).dot(up) > 0 else b
            rings.append([t.verts.new(p + a * math.cos(2 * math.pi * j / seg) * r
                                      + up * math.sin(2 * math.pi * j / seg) * r) for j in range(seg)])
        for A, B in zip(rings, rings[1:]):
            for j in range(seg):
                t.faces.new((A[j], B[j], B[(j + 1) % seg], A[(j + 1) % seg]))
        t.faces.new(rings[0])
        t.faces.new(rings[-1])
        self.merge(t, None, mat)

    def prism(self, M, poly, depth, mat, r=0.0, seg=1):
        """(u,v) cokgenini n boyunca 0..-depth uzatir (on yuz n=0)."""
        t = bmesh.new()
        f = t.faces.new([t.verts.new((p[0], p[1], 0.0)) for p in poly])
        ret = bmesh.ops.extrude_face_region(t, geom=[f])
        for v in ret["geom"]:
            if isinstance(v, bmesh.types.BMVert):
                v.co.z -= depth
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        if r > 0:
            e = [e for e in t.edges if all(abs(v.co.z) < 1e-6 for v in e.verts)]
            bmesh.ops.bevel(t, geom=e, offset=r, offset_type='OFFSET', segments=seg, profile=0.5,
                            affect='EDGES', clamp_overlap=True)
        self.merge(t, M, mat)

    def loft(self, secs, mats, closed=False, toward=(0, 2.1, 2.4), cap=False, colmats=None):
        """Kesitler arasina yuzey gerer. mats: tek isim ya da segment basina liste."""
        t = bmesh.new()
        V = [[t.verts.new(p) for p in s] for s in secs]
        n = len(secs[0])
        m = n if closed else n - 1
        for i in range(len(V) - 1):
            for j in range(m):
                q = (V[i][j], V[i + 1][j], V[i + 1][(j + 1) % n], V[i][(j + 1) % n])
                if len({tuple(round(c, 5) for c in v.co) for v in q}) < 3:
                    continue
                f = t.faces.new(q)
                name = colmats(i, j) if colmats else (mats if isinstance(mats, str) else mats[j])
                f.material_index = MAT_NAMES.index(name)
        if cap:
            for s in (V[0], V[-1]):
                f = t.faces.new(s)
                f.material_index = MAT_NAMES.index(mats if isinstance(mats, str) else mats[0])
        t.normal_update()
        if closed:
            bmesh.ops.recalc_face_normals(t, faces=t.faces)
        else:
            ref = Vector(toward)
            s = sum(f.normal.dot((ref - f.calc_center_median()).normalized()) * f.calc_area() for f in t.faces)
            if s < 0:
                bmesh.ops.reverse_faces(t, faces=list(t.faces))
        self.merge(t, None, None, recalc=False)

    # --- hazir parcalar -----------------------------------------------------------------
    def vent(self, M, w, h, slats=4):
        self.box(M, (w, h, 0.012), "CK_Rubber", 0.005)
        for i in range(slats):
            y = -h / 2 + h * (i + 0.5) / slats
            self.box(M @ T(0, y, 0.008) @ R('X', 28), (w - 0.016, 0.004, 0.016), "CK_Dark")
        self.box(M @ T(0, 0, 0.012), (0.010, h - 0.012, 0.012), "CK_Metal", 0.002)
        for s in (-1, 1):
            self.box(M @ T(s * (w / 2 + 0.002), 0, 0.006), (0.006, h + 0.008, 0.018), "CK_Dark", 0.002)
            self.box(M @ T(0, s * (h / 2 + 0.002), 0.006), (w + 0.008, 0.006, 0.018), "CK_Dark", 0.002)

    def knob(self, M, r, h, mat="CK_Rubber", ring=True, seg=16):
        if ring:
            self.cyl(M @ T(0, 0, 0.002), r * 1.18, r * 1.18, 0.006, "CK_Metal", seg)
        self.cyl(M @ T(0, 0, h / 2), r, r * 0.9, h, mat, seg, bevel=r * 0.12)


S = Part()        # hareket etmeyen her sey
W = Part()        # direksiyon simidi (yerel eksende)
QUADS = []        # (nesne adi, 4 kose, uv) ekran / ayna / dugme yuzeyleri
DECALS = []       # (4 kose, hucre no)


def quad(name, M, w, h, uv=(0, 0, 1, 1), flip=False):
    """M duzleminde ekran. uv=(u0,v0,u1,v1); flip: ayna goruntusu (sag-sol ters)."""
    P = [M @ Vector((x * w / 2, y * h / 2, 0)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    u0, v0, u1, v1 = uv
    if flip:
        u0, u1 = u1, u0
    QUADS.append((name, P, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]))


def decal(M, w, h, cell):
    DECALS.append(([M @ Vector((x * w / 2, y * h / 2, 0)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], cell))


def button(M, w, h, cell=None, live=None, mat="CK_Rubber"):
    if live:
        S.box(M, (w, h, 0.012), "CK_Rubber", 0.003)
        quad(live, M @ T(0, 0, 0.0068), w * 0.86, h * 0.80)
        decal(M @ T(0, 0, 0.0076), h * 0.80, h * 0.80, cell)
    else:
        S.box(M, (w, h, 0.012), mat, 0.003)
        if cell is not None:
            decal(M @ T(0, 0, 0.0068), h * 0.80, h * 0.80, cell)


# Dugme simgeleri (js/cockpit.js icindeki atlas ile ayni sira, 8x2 hucre)
IC = {k: i for i, k in enumerate(
    ["far", "sis", "dortlu", "tepe", "pto", "damper", "isitma", "klima",
     "cam", "kilit", "ayna", "fan", "ses", "tel", "arti", "eksi"])}


# =============================================================================================
# 1) KABIN KABUGU: zemin, duvarlar, tavan, direkler
# =============================================================================================
def build_shell():
    # Zemin + ayak tahtasi
    xs = [-1.10, -0.30, 0.30, 1.10]
    S.loft([[(x, FLOOR, REAR), (x, FLOOR, 2.30), (x, FLOOR, 3.08), (x, 1.30, 3.36), (x, 1.62, 3.44)] for x in xs],
           "CK_Floor")
    # Motor tuneli
    prof = [(-0.33, FLOOR), (-0.27, 1.30), (-0.22, 1.34), (0.22, 1.34), (0.27, 1.30), (0.33, FLOOR)]
    S.loft([[(x, y, REAR) for x, y in prof], [(x, y, 2.70) for x, y in prof],
            [(x * 0.96, FLOOR + (y - FLOOR) * 0.55, 2.84) for x, y in prof]], "CK_Floor", toward=(0, 3, 2.3))
    # Paspaslar
    for sx in (-1, 1):
        S.wbox((sx * 0.68, FLOOR + 0.008, 2.72), (0.60, 0.016, 0.62), "CK_Rubber", 0.007)
        for k in range(6):
            S.wbox((sx * 0.68, FLOOR + 0.018, 2.50 + k * 0.085), (0.50, 0.008, 0.030), "CK_Rubber", 0.003)

    # Arka duvar: alt koyu, raf, ust acik dosemeler
    S.loft([[(x, 1.14, REAR), (x, 1.92, REAR), (x, 1.955, REAR + 0.09), (x, 1.985, REAR + 0.09),
             (x, 2.00, REAR + 0.015), (x, 2.80, REAR + 0.015)] for x in (-1.10, 0.0, 1.10)],
           ["CK_Fabric", "CK_Dark", "CK_Dark", "CK_Dark", "CK_Headliner"])
    for x in (-0.71, 0.0, 0.71):
        S.wbox((x, 2.38, REAR + 0.035), (0.66, 0.66, 0.055), "CK_Light", 0.022, 2)
        S.wbox((x, 1.58, REAR + 0.018), (0.66, 0.56, 0.045), "CK_Fabric", 0.018, 1)
    for x in (-0.355, 0.355):   # aski kancalari
        S.wbox((x, 2.52, REAR + 0.045), (0.030, 0.075, 0.020), "CK_Metal", 0.006)
        S.tube([(x, 2.50, REAR + 0.05), (x, 2.47, REAR + 0.095), (x, 2.505, REAR + 0.115)], 0.006, "CK_Metal", 6)

    # Tavan
    def roof(z):
        return [(1.10, 2.555, z), (1.085, 2.68, z), (1.03, 2.775, z), (0.90, 2.825, z), (0.45, 2.845, z),
                (-0.45, 2.845, z), (-0.90, 2.825, z), (-1.03, 2.775, z), (-1.085, 2.68, z), (-1.10, 2.555, z)]
    S.loft([roof(REAR), roof(2.2), roof(2.94), roof(3.40)], "CK_Headliner")
    # Tavan paneli + okuma lambalari
    S.wbox((0, 2.835, 2.22), (0.62, 0.024, 0.66), "CK_Light", 0.010)
    S.wbox((0, 2.822, 2.30), (0.30, 0.022, 0.13), "CK_Dark", 0.008)
    quad("Dome_Light", T(0, 2.8095, 2.30) @ R('X', 90), 0.15, 0.075)
    for sx in (-1, 1):
        S.knob(T(sx * 0.115, 2.812, 2.30) @ R('X', 90), 0.012, 0.012, "CK_Rubber")

    # On ust raf (Ford tarzi): takograf, radyo, acik gozler
    prof = [(2.845, 2.92), (2.80, 2.885), (2.712, 2.875), (2.682, 2.895), (2.668, 2.94), (2.660, 3.10),
            (2.655, glass_z(2.655) - 0.02)]
    xs = [-1.10, -1.02, -0.40, 0.40, 1.02, 1.10]
    def shelf(x):
        e = 0.05 if abs(x) > 1.05 else 0.0
        return [(x, y - e * 0.3, z + e) for y, z in prof]
    S.loft([shelf(x) for x in xs], "CK_Headliner", toward=(0, 1.6, 2.0))
    F = frame((0, 2.758, 2.876), 0, -6)
    # gozler: koyu ic + cerceve
    for x, w in ((-0.76, 0.46), (-0.22, 0.46)):
        G = F @ T(-x, 0, 0)
        S.box(G, (w, 0.082, 0.010), "CK_Rubber", 0.004)
        S.box(G @ T(0, -0.040, 0.010), (w + 0.01, 0.014, 0.022), "CK_Dark", 0.005)
        for s in (-1, 1):
            S.box(G @ T(s * w / 2, 0, 0.004), (0.010, 0.088, 0.016), "CK_Dark", 0.003)
    # takograf + telsiz
    G = F @ T(-0.62, 0, 0)
    S.box(G, (0.68, 0.094, 0.014), "CK_Dark", 0.005)
    S.box(G @ T(-0.17, 0, 0.008), (0.24, 0.062, 0.012), "CK_Gloss", 0.004)
    S.box(G @ T(-0.17, -0.020, 0.014), (0.13, 0.006, 0.004), "CK_Metal")
    quad("Screen_Tacho", G @ T(-0.17, 0.010, 0.0146), 0.13, 0.026)
    S.box(G @ T(0.11, 0, 0.008), (0.22, 0.062, 0.012), "CK_Gloss", 0.004)
    for k in range(5):
        button(G @ T(0.045 + k * 0.032, -0.016, 0.016), 0.026, 0.016)
    S.knob(G @ T(0.195, 0.010, 0.014), 0.012, 0.014)
    for k in range(3):
        button(G @ T(0.265 + k * 0.028, 0, 0.012), 0.022, 0.050)

    # Gunesklikler (katli)
    for x in (-0.56, 0.56):
        S.wbox((x, 2.648, 3.17), (0.80, 0.020, 0.21), "CK_Light", 0.009, 1, R('X', 5))
        for s in (-1, 1):
            S.wbox((x + s * 0.30, 2.655, 3.285), (0.035, 0.022, 0.03), "CK_Dark", 0.005)

    for sx in (-1, 1):
        # A direkleri (acik gri)
        secs = []
        for y in (1.62, 1.80, 2.20, 2.55, 2.68):
            dz = -SLOPE * (y - 1.56)
            k = 0.010 * math.sin((y - 1.6) / 1.1 * math.pi)
            secs.append([(sx * a, y, b + dz) for a, b in (
                (1.085, 3.575), (1.062 + k * 0.4, 3.548), (1.060 + k * 0.4, 3.505), (1.074 + k * 0.4, 3.440), (1.088, 3.400),
                (1.097, 3.375), (1.125, 3.375), (1.14, 3.575))])
        S.loft(secs, "CK_Light", closed=True)
        # Tutamak
        S.tube([(sx * 1.080, 1.90, 3.375), (sx * 1.045, 1.93, 3.350), (sx * 1.034, 2.02, 3.335),
                (sx * 1.031, 2.24, 3.305), (sx * 1.040, 2.33, 3.295), (sx * 1.080, 2.36, 3.310)],
               0.0115, "CK_Rubber", 8, 3)
        # B diregi + arka yan panel
        S.loft([[(sx * 1.10, 1.14, z), (sx * 1.095, 1.735, z), (sx * 1.09, 1.76, z), (sx * 1.09, 2.60, z)]
                for z in (REAR, SW["z0"] - 0.05, SW["z0"])], ["CK_Dark", "CK_Dark", "CK_Light"])
        S.wbox((sx * 1.083, 2.18, 1.93), (0.024, 0.70, 0.17), "CK_Light", 0.010, 1)
        # Emniyet kemeri
        S.wbox((sx * 1.060, 2.46, 1.92), (0.030, 0.075, 0.055), "CK_Dark", 0.008)
        S.loft([[(sx * 1.045, 2.46, 1.895), (sx * 1.045, 2.46, 1.945)], [(sx * 1.045, 1.75, 1.885), (sx * 1.045, 1.75, 1.935)],
                [(sx * 0.99, 1.42, 1.90), (sx * 0.99, 1.42, 1.95)]], "CK_Rubber")
        S.wbox((sx * 1.043, 1.98, 1.915), (0.012, 0.060, 0.050), "CK_Metal", 0.004)

        # Yan cam fitilleri
        z0, z1, y0, y1 = SW["z0"], SW["z1"], SW["y0"], SW["y1"]
        zm = (z0 + z1) / 2
        S.wbox((sx * 1.10, y1, zm - 0.045), (0.05, 0.026, z1 - z0 - 0.03), "CK_Rubber", 0.006)
        S.wbox((sx * 1.10, (y0 + y1) / 2, z0), (0.05, y1 - y0, 0.030), "CK_Rubber", 0.006)
        S.wbox((sx * 1.110, (y0 + y1) / 2, 3.375 - SLOPE * ((y0 + y1) / 2 - 1.56) - 0.006), (0.034, y1 - y0 + 0.03, 0.026), "CK_Rubber", 0.006, 1, R('X', -math.degrees(math.atan(SLOPE))))
        S.wbox((sx * 1.108, y0 + 0.002, zm + 0.025), (0.030, 0.022, z1 - z0 + 0.05), "CK_Rubber", 0.005)

    # On cam fitili
    a = -math.degrees(math.atan(SLOPE))
    ym = (WS["y0"] + WS["y1"]) / 2
    for y in (WS["y0"] - 0.012, WS["y1"] + 0.006):
        S.wbox((0, y, glass_z(y)), (2 * WS["x"] + 0.06, 0.034, 0.030), "CK_Rubber", 0.006, 1, R('X', a))
    for sx in (-1, 1):
        S.wbox((sx * (WS["x"] + 0.008), ym, glass_z(ym)), (0.030, 0.99, 0.030), "CK_Rubber", 0.006, 1, R('X', a))


# =============================================================================================
# 2) KAPILAR
# =============================================================================================
def build_doors():
    base = [(1.115, 1.742), (1.050, 1.736), (1.034, 1.712), (1.044, 1.535), (1.040, 1.510), (0.965, 1.496),
            (0.945, 1.470), (0.955, 1.432), (1.042, 1.395), (1.052, 1.300), (0.990, 1.288), (0.978, 1.268),
            (0.990, 1.165), (1.060, 1.140)]
    mats = ["CK_Rubber", "CK_Dark", "CK_Light", "CK_Dark", "CK_Dark", "CK_Dark", "CK_Dark", "CK_Dark", "CK_Fabric",
            "CK_Dark", "CK_Dark", "CK_Dark", "CK_Dark"]
    for sx in (-1, 1):
        secs = []
        for z, arm, poc in ((2.06, .15, .1), (2.10, .85, .8), (2.16, 1, 1), (2.75, 1, 1), (2.88, .55, 1), (2.98, .12, .8), (3.08, 0, 0), (3.30, 0, 0), (3.42, 0, 0)):
            s = []
            for i, (x, y) in enumerate(base):
                if 5 <= i <= 7:
                    x = 1.042 + (x - 1.042) * arm
                if 10 <= i <= 12:
                    x = 1.052 + (x - 1.052) * poc
                if z > 3.40:                      # pervaz ucu on direge kapanir
                    x = max(x, 1.092)
                s.append((sx * x, y, z))
            secs.append(s)
        S.loft(secs, mats)
        D = T(sx * 1.040, 0, 0) @ R('Y', -90 * sx)     # kapi yuzeyi: n iceri bakar
        def on(z, y, n=0.0):
            return D @ T((z if sx < 0 else -z) * -1, y, n) if False else T(sx * (1.040 - n), y, z) @ R('Y', -90 * sx)
        # Kapi kolu
        S.box(on(2.84, 1.622, 0.004), (0.19, 0.074, 0.012), "CK_Rubber", 0.005)
        S.tube([(sx * 1.030, 1.622, 2.765), (sx * 1.008, 1.624, 2.785), (sx * 1.004, 1.626, 2.86), (sx * 1.022, 1.622, 2.915)],
               0.010, "CK_Metal", 8, 2)
        # Kol dayama ustu + cam dugmeleri
        S.box(T(sx * 0.998, 1.504, 2.36) @ R('X', -90), (0.070, 0.34, 0.020), "CK_Fabric", 0.009)
        G = T(sx * 0.998, 1.503, 2.655) @ R('X', -90) @ R('Z', 180)
        S.box(G, (0.066, 0.20, 0.014), "CK_Gloss", 0.005)
        for k, ic in enumerate(("cam", "cam", "ayna", "kilit") if sx > 0 else ("cam", "kilit")):
            button(G @ T(0, 0.072 - k * 0.047, 0.010), 0.044, 0.030, IC[ic])
        # Hoparlor
        O = on(2.90, 1.345, -0.002)
        S.cyl(O, 0.074, 0.070, 0.016, "CK_Rubber", 20)
        S.torus(O @ T(0, 0, 0.006), 0.073, 0.005, "CK_Metal", 24, 5)
        for rr in (0.052, 0.032):
            S.torus(O @ T(0, 0, 0.008), rr, 0.0035, "CK_Dark", 16, 4)
        # Cep icinde sise/evrak
        S.wbox((sx * 1.02, 1.330, 2.42), (0.022, 0.10, 0.22), "CK_Light", 0.003)


# =============================================================================================
# 3) TORPIDO
# =============================================================================================
def knee(x):
    pts = [(-1.10, 3.13), (-0.95, 3.09), (-0.60, 3.05), (-0.30, 3.01), (0.0, 3.03), (0.22, 3.07), (0.50, 3.05), (0.80, 3.05), (1.10, 3.10)]
    for (a, za), (b, zb) in zip(pts, pts[1:]):
        if a <= x <= b:
            t = (x - a) / (b - a)
            t = t * t * (3 - 2 * t)
            return za + (zb - za) * t
    return pts[-1][1]


def build_dash():
    xs = [-1.09, -1.04, -0.90, -0.70, -0.50, -0.34, -0.26, -0.10, 0.05, 0.20, 0.35, 0.50, 0.65, 0.80, 0.95, 1.04, 1.09]

    def sec(x):
        k = knee(x)
        return [(x, y, z) for y, z in (
            (1.650, 3.575), (1.700, 3.47), (1.722, 3.32), (1.724, k + 0.115), (1.712, k + 0.052), (1.684, k + 0.012),
            (1.640, k), (1.560, k + 0.012), (1.515, k + 0.034), (1.498, k + 0.062), (1.486, k + 0.066), (1.476, k + 0.040),
            (1.462, k + 0.026), (1.320, k + 0.040), (1.272, k + 0.070), (1.245, k + 0.150), (1.240, 3.46))]

    def cm(i, j):
        x = (xs[i] + xs[i + 1]) / 2
        if j <= 1:
            return "CK_Dark"
        if j <= 7:
            return "CK_Light" if x < -0.26 else "CK_Dark"
        if j in (9,):
            return "CK_Metal"
        return "CK_Dark"
    S.loft([sec(x) for x in xs], None, colmats=cm)

    # Buz cozucu izgaralari + yolcu tepsisi
    for x, w in ((-0.55, 0.78), (0.50, 0.62)):
        S.wbox((x, 1.713, 3.405), (w, 0.012, 0.045), "CK_Rubber", 0.004, 1, R('X', 9))
        for k in range(3):
            S.wbox((x, 1.720, 3.392 + k * 0.013), (w - 0.03, 0.006, 0.004), "CK_Dark", 0, 1, R('X', 9))
    S.wbox((-0.66, 1.726, 3.245), (0.56, 0.010, 0.10), "CK_Rubber", 0.004)
    for s in (-1, 1):
        S.wbox((-0.66, 1.730, 3.245 + s * 0.055), (0.58, 0.014, 0.010), "CK_Dark", 0.004)

    # Yolcu: torpido gozu, havalandirma, tutamak
    k = knee(-0.68)
    G = frame((-0.68, 1.392, k + 0.028), -6, -5)
    S.box(G, (0.54, 0.120, 0.016), "CK_Dark", 0.006)
    S.box(G @ T(0, 0.044, 0.008), (0.13, 0.022, 0.012), "CK_Rubber", 0.005)
    S.box(G @ T(0, 0.049, 0.015), (0.11, 0.006, 0.006), "CK_Metal", 0.002)
    for x, w, f in ((-0.92, 0.15, -8), (-0.44, 0.15, -8)):
        S.vent(frame((x, 1.607, knee(x) - 0.002), f, 3), w, 0.066, 4)
    # Surucu sol: far anahtari + havalandirma
    S.vent(frame((0.90, 1.622, knee(0.90) - 0.004), 9, 3), 0.15, 0.070, 4)
    G = frame((0.90, 1.400, knee(0.90) + 0.022), 7, -4)
    S.box(G, (0.20, 0.100, 0.014), "CK_Gloss", 0.006)
    S.knob(G @ T(-0.050, 0, 0.006), 0.026, 0.020, "CK_Rubber", True, 20)
    for i, c in enumerate(("far", "sis", "isitma", "kilit")):
        button(G @ T(0.022 + (i % 2) * 0.044, 0.020 - (i // 2) * 0.042, 0.010), 0.036, 0.030, IC[c])

    # Alt koyu panel arkasi (diz bolgesi)
    S.wbox((0.52, 1.36, 3.25), (0.98, 0.22, 0.20), "CK_Dark", 0.03)


def build_binnacle():
    """Gosterge yuvasi: surucunun onunde kavisli koyu kapak."""
    cx = 0.50

    def arch(w, y0, y1, z, dz=0.0, n=14, p=5.0):
        out = []
        for i in range(n + 1):
            a = math.pi * i / n
            c, s = math.cos(a), math.sin(a)
            u = math.copysign(abs(c) ** (2 / p), c)
            v = abs(s) ** (2 / p)
            out.append((cx + w * u, y0 + (y1 - y0) * v, z + dz * v))
        return out
    secs = [arch(0.245, 1.68, 1.745, 3.42), arch(0.268, 1.66, 1.868, 3.27), arch(0.280, 1.64, 1.915, 3.13),
            arch(0.282, 1.63, 1.925, 3.035, 0.02), arch(0.276, 1.63, 1.922, 3.018, 0.02),
            arch(0.262, 1.645, 1.907, 3.022, 0.02), arch(0.254, 1.665, 1.886, 3.155)]
    S.loft(secs, "CK_Dark", toward=(0.5, 4.0, 2.4))
    # Ic yuz + kadran
    F = frame((cx, 1.783, 3.148), 0, 12)
    S.box(F @ T(0, -0.012, -0.012), (0.44, 0.165, 0.020), "CK_Rubber", 0.004)
    sw, sh = 0.420, 0.131
    quad("Screen_Cluster", F @ T(0, 0.018, 0.002), sw, sh)
    for px in (212, 812):
        S.torus(F @ T((px / 1024 - 0.5) * sw, 0.018 + (0.5 - 156 / 320) * sh, 0.004), 141 / 1024 * sw, 0.0042, "CK_Metal", 28, 5)
    # Alt dudak
    S.wbox((cx, 1.655, 3.075), (0.50, 0.040, 0.13), "CK_Dark", 0.014, 1, R('X', 12))
    for i, c in enumerate(("fan", "ses", "tel", "arti", "eksi")):
        button(F @ T(-0.08 + i * 0.04, -0.066, 0.004), 0.032, 0.020, IC[c])


def build_center():
    """Surucuye donuk orta konsol + alt konsol."""
    F = frame((-0.045, 1.640, 2.925), 18, 17)
    hw, hb, ht = 0.250, -0.185, 0.180
    poly = [(-hw, hb + .03), (-hw + .03, hb), (hw - .05, hb), (hw - .012, hb + .035), (hw, ht - .05), (hw - .03, ht - .008),
            (hw - .07, ht), (-hw + .05, ht), (-hw + .012, ht - .012), (-hw, ht - .05)]
    S.prism(F, poly, 0.30, "CK_Dark", 0.014, 2)
    # Ekran
    G = F @ T(-0.052, 0.078, 0.002)
    S.box(G, (0.238, 0.158, 0.014), "CK_Gloss", 0.005)
    quad("Screen_Nav", G @ T(0, 0.002, 0.0076), 0.216, 0.135)
    # Sanziman tus takimi
    G = F @ T(-0.208, 0.078, 0.002)
    S.box(G, (0.060, 0.150, 0.012), "CK_Gloss", 0.004)
    quad("Screen_Keypad", G @ T(0, 0, 0.0066), 0.054, 0.112)
    # Dikey havalandirma
    S.vent(F @ T(0.152, 0.078, 0.004), 0.124, 0.142, 6)
    # Dugme siralari
    row = ["far", "dortlu", "tepe", "pto", "damper", "sis", "ayna"]
    live = {"far": "Btn_Lights", "dortlu": "Btn_Hazard", "tepe": "Btn_Beacon", "pto": "Btn_PTO"}
    for i, c in enumerate(row):
        button(F @ T(-0.192 + i * 0.0635, -0.034, 0.004), 0.054, 0.034, IC[c], live.get(c))
    for i, c in enumerate(("isitma", "klima", "fan", "cam", "kilit")):
        button(F @ T(-0.192 + i * 0.0475, -0.080, 0.004), 0.041, 0.028, IC[c])
    # Klima dugmeleri + havali fren (sari/kirmizi)
    for i in range(3):
        S.knob(F @ T(-0.175 + i * 0.070, -0.132, 0.002), 0.021, 0.020)
        S.box(F @ T(-0.175 + i * 0.070, -0.120, 0.022), (0.003, 0.014, 0.003), "CK_Metal")
    for u, m in ((0.090, "CK_Yellow"), (0.165, "CK_Red")):
        S.cyl(F @ T(u, -0.112, 0.012), 0.008, 0.008, 0.030, "CK_Metal", 8)
        S.cyl(F @ T(u, -0.112, 0.032), 0.026, 0.021, 0.016, m, 8, bevel=0.003)

    # Alt konsol: bardaklik, tepsi, cekmece (Ford tarzi)
    prof = [(3.16, 1.142), (2.74, 1.142), (2.655, 1.20), (2.640, 1.395), (2.665, 1.432), (3.16, 1.452)]
    t = Matrix(((0, 0, 1, 0.13), (0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 0, 1)))    # (u,v,n) -> (n, v, u)
    for poly_t, d, off in ((prof, 0.54, 0.0),):
        tmp = bmesh.new()
        A = [tmp.verts.new((0.13 + off, y, z)) for z, y in poly_t]
        B = [tmp.verts.new((0.13 + off - d, y, z)) for z, y in poly_t]
        n = len(A)
        tmp.faces.new(A)
        tmp.faces.new(B)
        for i in range(n):
            tmp.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=0.022, offset_type='OFFSET', segments=2, profile=0.5,
                        affect='EDGES', clamp_overlap=True)
        S.merge(tmp, None, "CK_Dark")
    S.wbox((-0.14, 1.440, 2.86), (0.45, 0.012, 0.28), "CK_Rubber", 0.005, 1, R('X', -2.3))
    for s in (-1, 1):
        S.wbox((-0.14 + s * 0.232, 1.446, 2.86), (0.016, 0.022, 0.31), "CK_Dark", 0.006, 1, R('X', -2.3))
    S.wbox((-0.14, 1.441, 2.708), (0.47, 0.022, 0.016), "CK_Dark", 0.006)
    for x in (-0.28, -0.17):                                   # bardakliklar
        S.torus(T(x, 1.450, 2.80) @ R('X', 90), 0.043, 0.0055, "CK_Metal", 20, 5)
        S.cyl(T(x, 1.449, 2.80) @ R('X', 90), 0.040, 0.040, 0.004, "CK_Gloss", 20)
    cup = T(-0.28, 1.450, 2.80) @ R('X', -90)                  # karton bardak
    S.cyl(cup @ T(0, 0, 0.052), 0.029, 0.038, 0.105, "CK_Headliner", 16)
    S.cyl(cup @ T(0, 0, 0.056), 0.0325, 0.0368, 0.046, "CK_Fabric", 16, caps=False)
    S.cyl(cup @ T(0, 0, 0.109), 0.040, 0.038, 0.012, "CK_Rubber", 16, bevel=0.003)
    S.wbox((0.02, 1.452, 2.84), (0.085, 0.016, 0.15), "CK_Gloss", 0.006, 1, R('Y', 12))     # telsiz/telefon
    G = frame((-0.14, 1.300, 2.644), 0, -4)
    S.box(G, (0.46, 0.130, 0.014), "CK_Dark", 0.006)
    S.box(G @ T(0, 0.045, 0.008), (0.16, 0.020, 0.012), "CK_Rubber", 0.005)
    S.box(G @ T(0, 0, 0.007), (0.40, 0.004, 0.006), "CK_Metal")

    # Telefon tutucu (canli rota ekrani)
    P = frame((-0.360, 1.850, 3.190), 24, 10)
    S.tube([(-0.370, 1.735, 3.235), (-0.368, 1.79, 3.225), (-0.362, 1.84, 3.200)], 0.007, "CK_Rubber", 6, 2)
    S.cyl(T(-0.370, 1.732, 3.235) @ R('X', 90), 0.026, 0.026, 0.014, "CK_Rubber", 14)
    S.box(P, (0.070, 0.136, 0.010), "CK_Gloss", 0.004)
    for s in (-1, 1):
        S.box(P @ T(s * 0.037, -0.01, 0.0), (0.008, 0.034, 0.018), "CK_Rubber", 0.003)
    quad("Screen_Phone", P @ T(0, 0, 0.0056), 0.062, 0.122)


# =============================================================================================
# 4) DIREKSIYON
# =============================================================================================
# Teleskopik kolon surucuye dogru 16 cm uzatildi: kollar saat 9-3 tutusta her aciya yetisir (build_driver.py WHEEL_C)
COLUMN = 0.16
WHEEL_M = T(0.50, 1.775, 2.925) @ R('X', math.degrees(0.58)) @ T(0, 0, -COLUMN)
DRIVER_LOC = (0.50, 0.030, 0.050)            # Blender ekseni: build_driver.py WHEEL_C -> WHEEL_M


def build_wheel():
    """Yerel eksen: simit XY duzleminde, -Z surucuye bakar (oyun rotation.z ile dondurur)."""
    F = R('Y', 180)   # u=sag, v=yukari, n=surucuye
    W.torus(Matrix.Identity(4), 0.222, 0.0170, "CK_Rubber", 48, 10)
    for s in (0, 180):
        W.torus(R('Z', s), 0.222, 0.0188, "CK_Fabric", 8, 10, -24, 24)
    # Gobek
    pad = [(-0.082, -0.066), (-0.050, -0.084), (0.050, -0.084), (0.082, -0.066), (0.096, -0.010), (0.092, 0.040),
           (0.060, 0.056), (-0.060, 0.056), (-0.092, 0.040), (-0.096, -0.010)]
    W.prism(F @ T(0, 0, 0.026), pad, 0.050, "CK_Dark", 0.012, 2)
    W.torus(F @ T(0, -0.008, 0.027), 0.023, 0.0028, "CK_Metal", 24, 6)
    W.cyl(F @ T(0, -0.008, 0.026), 0.021, 0.021, 0.003, "CK_Gloss", 24)
    W.cyl(F @ T(0, 0, -0.045), 0.058, 0.046, 0.055, "CK_Dark", 16)
    for s in (-1, 1):
        # Yatay kollar (metalik) + tus takimi
        arm = [(s * 0.080, 0.036), (s * 0.150, 0.030), (s * 0.212, 0.022), (s * 0.212, -0.014), (s * 0.150, -0.022), (s * 0.085, -0.030)]
        W.prism(F @ T(0, 0, 0.012), arm if s < 0 else arm[::-1], 0.022, "CK_Metal", 0.005, 1)
        W.prism(F @ T(0, 0, 0.017), [(s * 0.098, 0.026), (s * 0.165, 0.020), (s * 0.165, -0.013), (s * 0.100, -0.021)][::s * -1 or 1],
                0.012, "CK_Gloss", 0.003, 1)
        for u in (0.113, 0.132, 0.151):
            for v in (0.010, -0.006):
                W.box(F @ T(s * u, v, 0.018), (0.014, 0.011, 0.005), "CK_Dark", 0.0015)
        # Alt kollar
        leg = [(s * 0.030, -0.074), (s * 0.072, -0.066), (s * 0.128, -0.176), (s * 0.092, -0.198)]
        W.prism(F @ T(0, 0, 0.012), leg if s < 0 else leg[::-1], 0.022, "CK_Dark", 0.005, 1)
        inl = [(s * 0.056, -0.090), (s * 0.068, -0.086), (s * 0.112, -0.172), (s * 0.100, -0.179)]
        W.prism(F @ T(0, 0, 0.0145), inl if s < 0 else inl[::-1], 0.006, "CK_Metal", 0.002, 1)
    # Sabit parca: kolon + kumanda kollari
    M = WHEEL_M
    S.box(M @ T(0, -0.006, 0.120), (0.150, 0.120, 0.120), "CK_Dark", 0.022, 2)
    S.cyl(M @ T(0, -0.02, 0.270 + COLUMN / 2), 0.062, 0.050, 0.22 + COLUMN, "CK_Rubber", 14)
    S.cyl(M @ T(0, -0.02, 0.190), 0.066, 0.066, 0.022, "CK_Dark", 14, bevel=0.004)
    for s in (-1, 1):
        a = M @ Vector((s * 0.060, 0.012, 0.085))
        b = M @ Vector((s * 0.150, 0.026, 0.078))
        c = M @ Vector((s * 0.208, 0.036, 0.070))
        S.tube([a, b], 0.0075, "CK_Dark", 8)
        S.tube([b, c], 0.0125, "CK_Rubber", 8)


# =============================================================================================
# 5) KOLTUKLAR, PEDALLAR, ARA KONSOL
# =============================================================================================
def build_seat(cx, driver):
    # Surucu koltugu rayda ileride ve daha dik: sirt/oturma yuzeyi surucunun govdesine oturur
    dz, lean = (0.14, -3) if driver else (0.0, -11)
    # Ayak + koruk
    S.wbox((cx, 1.180, 2.16 + dz), (0.44, 0.080, 0.46), "CK_Dark", 0.016)
    for k in range(3):
        S.wbox((cx, 1.245 + k * 0.045, 2.16 + dz), (0.36 - (k % 2) * 0.03, 0.044, 0.38), "CK_Rubber", 0.014)
    S.wbox((cx, 1.405, 2.17 + dz), (0.47, 0.070, 0.50), "CK_Dark", 0.020)
    # Minder
    M = T(cx, 1.492, 2.20 + dz) @ R('X', -5)
    S.box(M, (0.50, 0.125, 0.56), "CK_Fabric", 0.045, 3)
    S.box(M @ T(0, 0.052, 0.012), (0.30, 0.048, 0.49), "CK_FabricLight", 0.020, 2)
    for s in (-1, 1):
        S.box(M @ T(s * 0.205, 0.046, 0.0) @ R('Z', s * 14), (0.105, 0.078, 0.52), "CK_Fabric", 0.034, 2)
    # Sirtlik
    B = T(cx, 1.555, 1.945 + dz) @ R('X', lean)
    S.box(B @ T(0, 0.330, -0.045), (0.48, 0.700, 0.115), "CK_Fabric", 0.045, 3, taper=(0.86, 0.9))
    S.box(B @ T(0, 0.300, 0.010), (0.275, 0.560, 0.050), "CK_FabricLight", 0.020, 2, taper=(0.92, 1))
    for s in (-1, 1):
        S.box(B @ T(s * 0.190, 0.265, 0.010) @ R('Y', -s * 18), (0.105, 0.540, 0.090), "CK_Fabric", 0.036, 2, taper=(0.8, 0.8))
    S.box(B @ T(0, 0.330, -0.108), (0.40, 0.600, 0.020), "CK_Dark", 0.009)
    # Baslik
    for s in (-1, 1):
        S.tube([B @ Vector((s * 0.060, 0.65, -0.045)), B @ Vector((s * 0.060, 0.74, -0.045))], 0.007, "CK_Metal", 6)
    S.box(B @ T(0, 0.795, -0.035) @ R('X', 5), (0.265, 0.165, 0.095), "CK_Fabric", 0.038, 3)
    S.box(B @ T(0, 0.795, 0.008) @ R('X', 5), (0.180, 0.115, 0.022), "CK_FabricLight", 0.010, 1)
    # Kol dayama (ic taraf)
    s = -1 if cx > 0 else 1
    if driver:                                     # yukari katli: sag dirsegin yolunda durmaz
        S.box(B @ T(s * 0.285, 0.325, -0.030), (0.062, 0.330, 0.060), "CK_Fabric", 0.024, 2)
    else:
        S.box(B @ T(s * 0.285, 0.185, 0.150) @ R('X', 9), (0.062, 0.060, 0.340), "CK_Fabric", 0.024, 2)
    S.cyl(B @ T(s * 0.262, 0.180, 0.000) @ R('Y', 90), 0.034, 0.034, 0.036, "CK_Dark", 12)
    # Kemer tokasi
    S.wbox((cx + s * 0.268, 1.505, 2.02 + dz), (0.026, 0.130, 0.042), "CK_Rubber", 0.007, 1, R('X', 10))
    S.wbox((cx + s * 0.268, 1.572, 2.032 + dz), (0.022, 0.016, 0.034), "CK_Red", 0.004, 1, R('X', 10))
    # Yan ayar kolu
    S.wbox((cx - s * 0.245, 1.415, 2.28 + dz), (0.024, 0.034, 0.15), "CK_Rubber", 0.008)


def build_misc():
    build_seat(0.50, True)
    build_seat(-0.55, False)
    # Koltuk arasi konsol + el freni + dosya gozu
    S.wbox((0, 1.415, 1.88), (0.30, 0.170, 0.52), "CK_Dark", 0.024, 2)
    S.wbox((0, 1.510, 1.84), (0.27, 0.034, 0.36), "CK_Fabric", 0.014, 2)
    S.wbox((0, 1.502, 2.085), (0.22, 0.012, 0.075), "CK_Rubber", 0.005)
    S.wbox((0.060, 1.372, 2.33), (0.110, 0.070, 0.22), "CK_Dark", 0.018, 1)
    S.wbox((0.060, 1.412, 2.33), (0.024, 0.012, 0.15), "CK_Rubber", 0.004)
    S.tube([(0.060, 1.41, 2.36), (0.060, 1.49, 2.335), (0.060, 1.535, 2.325)], 0.0085, "CK_Metal", 8)
    S.box(T(0.060, 1.560, 2.318) @ R('X', -12), (0.036, 0.066, 0.040), "CK_Rubber", 0.013, 2)
    S.wbox((-0.085, 1.350, 2.36), (0.13, 0.030, 0.24), "CK_Rubber", 0.012)
    # Pedallar
    for x, w, h, y in ((0.40, 0.070, 0.180, 1.27), (0.52, 0.090, 0.095, 1.31), (0.655, 0.085, 0.090, 1.31)):
        M = T(x, y, 3.06) @ R('Y', 180) @ R('X', -28)
        S.box(M, (w, h, 0.016), "CK_Rubber", 0.005)
        for k in range(4):
            S.box(M @ T(0, (k - 1.5) * h * 0.22, 0.010), (w * 0.82, h * 0.08, 0.006), "CK_Metal", 0.001)
        S.tube([(x, y, 3.07), (x, y + 0.10, 3.17)], 0.010, "CK_Metal", 6)
    # Tavan altinda geri gorus ekrani
    M = frame((0.20, 2.585, 3.115), 8, -13)
    S.box(M @ T(0, 0, -0.018), (0.290, 0.160, 0.034), "CK_Dark", 0.010, 2)
    S.box(M @ T(0, 0.003, 0.0), (0.274, 0.140, 0.004), "CK_Gloss")
    S.box(M @ T(0, 0.083, 0.018), (0.290, 0.008, 0.052), "CK_Dark", 0.003)
    quad("Screen_Rear", M @ T(0, 0.004, 0.0028), 0.264, 0.132, flip=True)
    quad("Screen_RearOverlay", M @ T(0, 0.0585, 0.0042), 0.264, 0.023)
    S.tube([(0.20, 2.60, 3.145), (0.20, 2.665, 3.17)], 0.014, "CK_Rubber", 8)


# =============================================================================================
# 6) DIS AYNALAR + SILECEKLER
# =============================================================================================
def build_mirrors():
    for sx, face in ((1, -30), (-1, 40)):
        M = frame((sx * 1.375, 2.205, 3.30), face, 0)
        poly = [(-.125, -.330), (-.095, -.350), (.095, -.350), (.125, -.330), (.130, .320), (.095, .350), (-.095, .350), (-.130, .320)]
        S.prism(M, poly, 0.090, "CK_Dark", 0.012, 1)
        S.box(M @ T(0, 0.095, 0.0), (0.226, 0.456, 0.006), "CK_Rubber", 0.002)
        S.box(M @ T(0, -0.235, 0.0), (0.226, 0.186, 0.006), "CK_Rubber", 0.002)
        side = "L" if sx > 0 else "R"
        # Ana ayna goruntunun orta (yakin) kismini, alt ayna tamamini (genis aci) gosterir
        quad("Mirror_Main_" + side, M @ T(0, 0.095, 0.0036), 0.212, 0.440, (0.24, 0.05, 0.76, 0.915), flip=True)
        quad("Mirror_Wide_" + side, M @ T(0, -0.235, 0.0036), 0.212, 0.172, (0.0, 0.12, 1.0, 0.77), flip=True)
        for y in (2.50, 1.93):
            S.tube([(sx * 1.13, y, 3.36), (sx * 1.25, y + 0.01, 3.40), (sx * 1.375, y, 3.36)], 0.013, "CK_Rubber", 6, 2)


WIPERS = [("Wiper_R", -0.86, 0.52, 0.70, 0.17, 0.87), ("Wiper_L", 0.14, 0.53, 0.70, 0.19, 0.89)]


def build_wiper(arm, blade, rmin, rmax):
    p = Part()
    p.cyl(Matrix.Identity(4), 0.024, 0.030, 0.034, "CK_Rubber", 10)
    p.box(T(arm / 2, 0.012, -0.006), (arm, 0.013, 0.012), "CK_Rubber", 0.003)
    p.box(T(arm / 2 - 0.02, 0.030, -0.006), (arm - 0.06, 0.008, 0.010), "CK_Rubber")
    c = (rmin + rmax) / 2
    p.box(T(c, 0.030, -0.008), (blade * 0.60, 0.012, 0.012), "CK_Rubber", 0.003)
    for s in (-1, 1):
        p.box(T(c + s * blade * 0.25, 0.020, -0.006), (blade * 0.34, 0.009, 0.010), "CK_Rubber")
    p.box(T(c, 0.009, -0.002), (blade, 0.012, 0.008), "CK_Rubber")
    return p


# =============================================================================================
# Sahneye aktarma
# =============================================================================================
def make_materials():
    out = []
    for n, (hx, rough, metal) in MATS.items():
        m = bpy.data.materials.new(n)
        m.use_nodes = True
        b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
        b.inputs["Base Color"].default_value = srgb(hx)
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
        m.use_backface_culling = True
        out.append(m)
    return out


def to_object(name, part, mats, M=None):
    """part.bm (yerel oyun koordinati) -> Blender nesnesi. M: oyun koordinatinda nesne matrisi."""
    bm = part.bm
    bmesh.ops.transform(bm, matrix=C, verts=bm.verts)
    me = bpy.data.meshes.new(name)
    for m in mats:
        me.materials.append(m)
    # UV0: metre olcekli kutu izdusumu (kumas / plastik doku icin)
    bm.normal_update()
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        n = f.normal
        a = max(range(3), key=lambda i: abs(n[i]))
        i, j = ((1, 2), (0, 2), (0, 1))[a]
        for lp in f.loops:
            lp[uv].uv = (lp.vert.co[i], lp.vert.co[j])
    lim = math.radians(48)
    for e in bm.edges:
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0.0) <= lim
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if M is not None:
        ob.matrix_world = C @ M @ CI
    w = ob.modifiers.new("WN", 'WEIGHTED_NORMAL')
    w.keep_sharp = True
    w.weight = 60
    return ob


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def quad_objects():
    objs = {}
    blank = bpy.data.materials.new("CK_Screen")
    blank.use_nodes = True
    b = next(x for x in blank.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs["Base Color"].default_value = (0.02, 0.05, 0.08, 1)
    b.inputs["Roughness"].default_value = 0.1

    def mk(name, faces):
        me = bpy.data.meshes.new(name)
        vs, fs, uvs = [], [], []
        for P, U in faces:
            fs.append(tuple(range(len(vs), len(vs) + 4)))
            vs += [C @ p for p in P]
            uvs += U
        me.from_pydata([tuple(v) for v in vs], [], fs)
        l = me.uv_layers.new(name="UVMap")
        for i, u in enumerate(uvs):
            l.data[i].uv = u
        me.materials.append(blank)
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        objs[name] = ob
    for name, P, U in QUADS:
        mk(name, [(P, U)])
    faces = []
    for P, c in DECALS:
        u0, v0 = (c % 8) / 8, 1 - (c // 8 + 1) / 2
        faces.append((P, [(u0, v0), (u0 + 1 / 8, v0), (u0 + 1 / 8, v0 + .5), (u0, v0 + .5)]))
    mk("Decals", faces)
    return objs


def setup_cycles(samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences
        for t in ('OPTIX', 'CUDA'):
            try:
                pr.compute_device_type = t
                pr.get_devices()
                if any(d.type == t for d in pr.devices):
                    for d in pr.devices:
                        d.use = d.type == t
                    sc.cycles.device = 'GPU'
                    break
            except Exception:
                pass
    except Exception as e:
        print("GPU yok:", e)
    # Gokyuzu: ustte acik, ufkun altinda koyu zemin
    w = bpy.data.worlds.new("Sky")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs[1].default_value, mr.inputs[2].default_value = -0.06, 0.10
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.inputs[6].default_value = (0.42, 0.41, 0.39, 1)
    mix.inputs[7].default_value = (0.94, 0.98, 1.05, 1)
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], mr.inputs[0])
    nt.links.new(mr.outputs[0], mix.inputs[0])
    nt.links.new(mix.outputs[2], bg.inputs[0])
    bg.inputs[1].default_value = 2.4


def bake_helpers():
    """Isigin sadece camlardan girmesi icin dis kabuk + hafif ic dolgu isigi (oyuna aktarilmaz)."""
    m = bpy.data.materials.new("_blk")
    p = Part()
    for c, s in (((0, 1.00, 2.5), (2.7, 0.04, 2.6)), ((0, 2.93, 2.45), (2.5, 0.04, 2.1)), ((0, 2.0, 1.48), (2.5, 2.0, 0.04)),
                 ((0, 1.30, 3.66), (2.5, 0.66, 0.04)), ((0, 2.80, 3.46), (2.5, 0.24, 0.04))):
        p.wbox(c, s, "CK_Dark")
    for sx in (-1, 1):
        for c, s in (((sx * 1.17, 1.36, 2.5), (0.03, 0.72, 2.3)), ((sx * 1.17, 2.77, 2.5), (0.03, 0.38, 2.3)),
                     ((sx * 1.17, 2.1, 1.76), (0.03, 1.8, 0.56))):
            p.wbox(c, s, "CK_Dark")
    ob = to_object("_Blocker", p, [m] * len(MAT_NAMES))
    ob.modifiers.clear()
    L = bpy.data.lights.new("_Fill", 'POINT')
    L.energy = 5.5
    L.shadow_soft_size = 0.35
    lo = bpy.data.objects.new("_Fill", L)
    lo.location = C @ Vector((0, 2.45, 2.45))
    bpy.context.scene.collection.objects.link(lo)
    return [ob, lo]


def render(path, eye, target, fov=66, size=(1500, 760)):
    sc = bpy.context.scene
    cam = bpy.data.objects.get("_Cam")
    if not cam:
        cam = bpy.data.objects.new("_Cam", bpy.data.cameras.new("_Cam"))
        sc.collection.objects.link(cam)
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle = math.radians(fov)
    cam.data.clip_start = 0.03
    e, t = C @ Vector(eye), C @ Vector(target)
    cam.location = e
    cam.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.view_settings.view_transform = 'Standard'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


VIEWS = {
    "surucu": (EYE, (0.40, 1.72, 4.4)),
    "yolcu": (EYE, (-0.75, 1.75, 3.1)),
    "sol": (EYE, (1.45, 2.05, 3.05)),
    "arka": ((0.30, 2.40, 2.75), (-0.25, 1.85, 1.6)),
    "asagi": ((0.50, 2.30, 2.45), (0.42, 1.55, 2.95)),
    "sagyan": ((-0.55, 2.25, 2.60), (0.45, 1.75, 2.45)),
    "genel": ((0.0, 2.52, 1.75), (0.0, 1.75, 3.2)),
}


def save_detail_texture():
    """256px dikissiz detay dokusu: R=plastik gren, G=kumas orgu, B=koltuk deseni."""
    import numpy as np
    n = 256
    rng = np.random.default_rng(7)
    yy, xx = np.mgrid[0:n, 0:n] / n

    def lit(h, k):
        d = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) + 0.6 * (np.roll(h, 1, 1) - np.roll(h, -1, 1))
        return np.clip(0.5 + d * k, 0, 1)
    # R: deri/plastik greni (dikissiz voronoi)
    pts = rng.random((620, 2))
    d1 = np.full((n, n), 9.0)
    d2 = np.full((n, n), 9.0)
    for px, py in pts:
        dx = np.abs(xx - px); dx = np.minimum(dx, 1 - dx)
        dy = np.abs(yy - py); dy = np.minimum(dy, 1 - dy)
        d = np.sqrt(dx * dx + dy * dy)
        d2 = np.where(d < d1, d1, np.minimum(d2, d))
        d1 = np.minimum(d1, d)
    r = lit(np.clip((d2 - d1) * 55, 0, 1), 0.34)
    # G: orgu
    f = 32
    a = np.sin(2 * np.pi * f * xx) * np.sin(2 * np.pi * f * yy)
    g = np.clip(0.5 + 0.26 * a + (rng.random((n, n)) - 0.5) * 0.22, 0, 1)
    # B: koltuk altigen kapitone
    sx, sy = xx * 4, yy * 4
    def hexd(px, py):
        row = np.round(py)
        best = np.full(px.shape, 9.0); sec = best.copy()
        for o in (-1, 0, 1):
            rr = row + o
            off = np.where(np.mod(rr, 2) == 0, 0.0, 0.5)
            for c in (-1, 0, 1):
                cc = np.round(px - off) + c + off
                d = np.hypot(px - cc, (py - rr) * 0.98)
                sec = np.where(d < best, best, np.minimum(sec, d))
                best = np.minimum(best, d)
        return sec - best
    e = np.clip(hexd(sx, sy) * 3.2, 0, 1)
    e = e * e * (3 - 2 * e)
    b = np.clip(lit(e, 1.9) * 0.75 + e * 0.22 - 0.02 + (rng.random((n, n)) - 0.5) * 0.10, 0, 1)
    px = np.stack([r, g, b, np.ones_like(r)], -1)[::-1].astype(np.float32)
    im = bpy.data.images.new("cockpit_detail", n, n)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw = os.path.join(OUT, "cockpit_detail.png")
    im.file_format = 'PNG'
    im.save()


def bake(joined, res=2048, samples=2048):
    import numpy as np
    sc = bpy.context.scene
    setup_cycles(samples)
    img = bpy.data.images.new("cockpit_light", res, res, float_buffer=True, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    for m in joined.data.materials:
        nd = m.node_tree.nodes.new('ShaderNodeTexImage')
        nd.image = img
        nd.name = "_bake"
        m.node_tree.nodes.active = nd
    bpy.ops.object.select_all(action='DESELECT')
    joined.select_set(True)
    bpy.context.view_layer.objects.active = joined
    joined.data.uv_layers.active = joined.data.uv_layers["Light"]
    b = sc.render.bake
    b.use_pass_direct = b.use_pass_indirect = True
    b.use_pass_color = False
    b.margin = 6
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, uv_layer="Light", margin=6, use_clear=True)
    px = np.empty(res * res * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(res, res, 4)
    lum = px[..., :3].mean(-1)
    print("LIGHT p5/p50/p95/max:", [round(float(np.percentile(lum[lum > 0], q)), 3) for q in (5, 50, 95, 100)])
    # Karekok kodlama: karanlik bolgelerde 8-bit bantlasmayi onler (oyun: L = t*t*RANGE)
    enc = np.sqrt(np.clip(px[..., :3] / LIGHT_RANGE, 0, 1))
    enc += (np.random.default_rng(1).random(enc.shape) - 0.5) / 255.0
    out = np.ones_like(px)
    out[..., :3] = np.clip(enc, 0, 1)
    im8 = bpy.data.images.new("cockpit_light8", res, res)
    im8.colorspace_settings.name = 'Non-Color'
    im8.pixels.foreach_set(out.ravel())
    im8.filepath_raw = os.path.join(OUT, "cockpit_light.jpg")
    im8.file_format = 'JPEG'
    sc.render.image_settings.quality = 92
    im8.save(quality=92)
    for m in joined.data.materials:
        nd = m.node_tree.nodes.get("_bake")
        if nd:
            m.node_tree.nodes.remove(nd)


LIGHT_RANGE = 3.0


def load_driver():
    """Bassiz kokpit surucusu (build_driver.py). Isik islenirken yerinde durur: koltuga/zemine dogal golge duser."""
    with bpy.data.libraries.load(os.path.join(ROOT, "assets", "driver", "cockpit_driver.blend"), link=False) as (src, dst):
        dst.objects = ["Driver_Rig", "Driver_Cockpit"]
    rig, mesh = dst.objects
    for o in (rig, mesh):
        bpy.context.scene.collection.objects.link(o)
    rig.location = DRIVER_LOC
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 50
    sc.frame_set(25)                               # 25 = direksiyon duz
    return rig, mesh


def bake_driver_light(mesh, samples):
    """Kabin isigini surucunun koselerine isler (COLOR_0, karekok kodlu; oyunda js/cockpit.js LIT_VERTEX)."""
    import numpy as np
    setup_cycles(samples)
    me = mesh.data
    while me.color_attributes:
        me.color_attributes.remove(me.color_attributes[0])
    at = me.color_attributes.new("Light", 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = at
    me.color_attributes.render_color_index = 0
    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    b = bpy.context.scene.render.bake
    b.use_pass_direct = b.use_pass_indirect = True
    b.use_pass_color = False
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
    n = len(me.vertices)
    c = np.empty(n * 4, np.float32)
    at.data.foreach_get("color", c)
    c = c.reshape(n, 4)
    ed = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get("vertices", ed)
    ed = ed.reshape(-1, 2)
    for _ in range(2):                             # gurultuyu ve sivri golge kenarini yumusat
        a, k = c.copy(), np.ones((n, 1), np.float32)
        np.add.at(a, ed[:, 0], c[ed[:, 1]]); np.add.at(a, ed[:, 1], c[ed[:, 0]]); np.add.at(k, ed.ravel(), 1)
        c = a / k
    print("SURUCU ISIK p5/p50/p95:", [round(float(np.percentile(c[:, :3].mean(1), q)), 3) for q in (5, 50, 95)])
    c[:, :3] = np.sqrt(np.clip(c[:, :3] / LIGHT_RANGE, 0, 1))
    c[:, 3] = 1
    at.data.foreach_set("color", c.ravel())


def main():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    build_shell()
    build_doors()
    build_dash()
    build_binnacle()
    build_center()
    build_wheel()
    build_misc()
    build_mirrors()
    mats = make_materials()
    static = to_object("Cockpit_Static", S, mats)
    wheel = to_object("Steering_Wheel", W, mats, WHEEL_M)
    wipers = []
    a = -math.degrees(math.atan(SLOPE))
    for name, x, arm, blade, r0, r1 in WIPERS:
        y = WS["y0"] - 0.005
        wipers.append(to_object(name, build_wiper(arm, blade, r0, r1), mats, T(x, y, glass_z(y) + 0.022) @ R('X', a)))
    quads = quad_objects()
    n = {o.name: tris(o) for o in [static, wheel] + wipers}
    print("UCGEN:", n, "toplam", sum(n.values()) + 2 * (len(QUADS) + len(DECALS)))

    rig, driver = load_driver()
    helpers = bake_helpers()
    if "--preview" in ARGS or not ARGS:
        setup_cycles(48)
        bpy.context.scene.cycles.use_denoising = True
        only = [a[7:] for a in ARGS if a.startswith("--view=")]
        for k, (e, t) in VIEWS.items():
            if only and k not in only:
                continue
            render(os.path.join(OUT, f"preview_{k}.png"), e, t, 78 if k == "genel" else 66)

    if "--bake" in ARGS:
        for ob in [static, wheel] + wipers:      # normalleri sabitle
            bpy.ops.object.select_all(action='DESELECT')
            ob.select_set(True)
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.modifier_apply(modifier="WN")
        # Sabit govde + direksiyonu tek isik haritasina ac
        nst = len(static.data.polygons)
        wm = wheel.matrix_world.copy()
        bpy.ops.object.select_all(action='DESELECT')
        for ob in (static, wheel):
            ob.data.uv_layers.new(name="Light")
            at = ob.data.attributes.new("part", 'INT', 'FACE')
            at.data.foreach_set("value", [1 if ob is wheel else 0] * len(ob.data.polygons))
        wheel.select_set(True)
        static.select_set(True)
        bpy.context.view_layer.objects.active = static
        bpy.ops.object.join()
        static.data.uv_layers.active = static.data.uv_layers["Light"]
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=0.0018)
        bpy.ops.object.mode_set(mode='OBJECT')
        bake(static, samples=256 if "--hizli" in ARGS else 2048)
        bake_driver_light(driver, 128 if "--hizli" in ARGS else 512)
        # Direksiyonu geri ayir
        bpy.ops.object.select_all(action='DESELECT')
        static.select_set(True)
        bpy.context.view_layer.objects.active = static
        me = static.data
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='DESELECT')
        bpy.ops.object.mode_set(mode='OBJECT')
        val = [0] * len(me.polygons)
        me.attributes["part"].data.foreach_get("value", val)
        me.polygons.foreach_set("select", [v == 1 for v in val])
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_mode(type='FACE')
        bpy.ops.mesh.separate(type='SELECTED')
        bpy.ops.object.mode_set(mode='OBJECT')
        wheel = next(o for o in bpy.context.selected_objects if o is not static)
        wheel.name = "Steering_Wheel"
        wheel.data.transform(wm.inverted() @ wheel.matrix_world)
        wheel.matrix_world = wm
        export = [static, wheel] + wipers + list(quads.values())
        for ob in (static, wheel):
            ob.data.attributes.remove(ob.data.attributes["part"])
            ob.data.uv_layers.active = ob.data.uv_layers["UVMap"]
            ob.data.uv_layers["UVMap"].active_render = True
        save_detail_texture()
        bpy.ops.object.select_all(action='DESELECT')
        for ob in export:
            ob.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "cockpit.glb"), export_format='GLB', use_selection=True,
                                  export_yup=True, export_apply=False, export_normals=True, export_texcoords=True,
                                  export_animations=False, export_materials='EXPORT', export_image_format='NONE')
        bpy.ops.object.select_all(action='DESELECT')
        rig.select_set(True)
        driver.select_set(True)
        bpy.context.view_layer.objects.active = driver
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "cockpit_driver.glb"), export_format='GLB', use_selection=True, export_yup=True,
                                  export_normals=True, export_texcoords=True, export_skins=True, export_animations=True,
                                  export_animation_mode='ACTIVE_ACTIONS', export_force_sampling=False, export_optimize_animation_size=False,
                                  export_def_bones=False, export_influence_nb=4, export_vertex_color='ACTIVE', export_image_format='AUTO')
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "cockpit.blend"), compress=True)
        print("KAYDEDILDI:", OUT, os.path.getsize(os.path.join(OUT, "cockpit.glb")) // 1024, "KB")


main()
