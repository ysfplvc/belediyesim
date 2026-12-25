"""
Uc aracin (cop kamyonu, yol supurme, karla mucadele) ortak tekerlegi.
Lastik (bombeli yanak, pahli omuz) + jant (dudak, tabak, gobek, 8 havalandirma deligi, 10 bijon).

Yerel eksen: X = aks, tekerlek merkezi (0, 0, 0). sx = +1 sol, -1 sag; disari daima +sx.
Olculer 0.50 m yaricap icindir; baska yaricapta butun kesit oranli kuculur.
"""
import math
import bmesh
from mathutils import Vector, Matrix


def lathe(bm, prof, segs, mat, sx, closed=False):
    """prof: (x, r) noktalari. X ekseni etrafinda dondurur."""
    rings = []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        rings.append([bm.verts.new((sx * x, math.cos(a) * r, math.sin(a) * r)) for x, r in prof])
    n = len(prof) if closed else len(prof) - 1
    for i in range(segs):
        p, q = rings[i], rings[(i + 1) % segs]
        for j in range(n):
            k = (j + 1) % len(prof)
            bm.faces.new((p[j], q[j], q[k], p[k])).material_index = mat
    return rings


def _rod_x(bm, x0, x1, y, z, r, segs, mat):
    """X yonunde kapali silindir (bijon, kasnak)."""
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r, radius2=r, depth=abs(x1 - x0),
                                matrix=Matrix.Translation(((x0 + x1) / 2, y, z)) @ Vector((0, 0, 1)).rotation_difference(Vector((1 if x1 > x0 else -1, 0, 0))).to_matrix().to_4x4())
    for f in {f for v in res["verts"] for f in v.link_faces}:
        f.material_index = mat


def tire(bm, x0, sx, mat, w=0.29, R=0.50, segs=26):
    """x0: lastik merkezi (disari arti)."""
    h, k = w / 2, R / 0.50
    rr = 0.285 * k
    lathe(bm, [(x0 - h * .82, rr), (x0 - h, rr + .10 * k), (x0 - h * .96, R - .035 * k), (x0 - h * .78, R),
               (x0 + h * .78, R), (x0 + h * .96, R - .035 * k), (x0 + h, rr + .10 * k), (x0 + h * .82, rr)], segs, mat, sx, closed=True)


def rim(bm, x0, sx, front, mat, hole_mat, R=0.50, segs=26):
    """Dis yuz: jant dudagi, tabak, gobek; delikler ve bijonlar. front: on aks (disa bombeli), degilse cift teker (icbukey)."""
    s = R / 0.50
    d = (0.115, 0.075, 0.020, 0.055, 0.060) if front else (0.115, 0.060, -0.075, -0.080, -0.075)
    prof = [(.122, .292), (.128, .272), (d[1], .252), (d[2], .235), (d[3], .165), (d[4], .105)]
    hub = [(d[4] + .055, .092), (d[4] + .075, .060)] if front else [(d[4] + .13, .098), (d[4] + .165, .070)]
    rings = lathe(bm, [(x0 + x * s, r * s) for x, r in prof + hub], segs, mat, sx)
    bm.faces.new([r[-1] for r in rings]).material_index = mat
    hx, hr = (d[2] + d[3]) / 2 + .004, .200
    slope = (d[3] - d[2]) / .07
    for k in range(8):                                          # havalandirma delikleri
        a = 2 * math.pi * k / 8
        vs = []
        for j in range(6):
            b = 2 * math.pi * j / 6
            r, t = hr + math.cos(b) * .022, math.sin(b) * .027
            vs.append(bm.verts.new((sx * (x0 + (hx + (hr - r) * slope) * s), (math.cos(a) * r - math.sin(a) * t) * s, (math.sin(a) * r + math.cos(a) * t) * s)))
        bm.faces.new(vs).material_index = hole_mat
    for k in range(10):                                         # bijonlar
        a = 2 * math.pi * (k + .5) / 10
        x = d[4] - .002
        _rod_x(bm, sx * (x0 + x * s), sx * (x0 + (x + .030) * s), math.cos(a) * .130 * s, math.sin(a) * .130 * s, .013 * s, 5, mat)


def front_wheel(bm, sx, tire_mat, rim_mat, R=0.50, w=0.30):
    tire(bm, 0.0, sx, tire_mat, w, R)
    rim(bm, 0.0, sx, True, rim_mat, tire_mat, R)
    _rod_x(bm, sx * -0.11, sx * -0.01, 0, 0, 0.284 * R / 0.50, 12, tire_mat)      # fren kampanasi: jantin arkasi kapali kalsin


def dual_wheel(bm, sx, tire_mat, rim_mat, R=0.50, w=0.28, off=0.155):
    """Arka cift teker: disarida jantli lastik, iceride sade lastik, arada kasnak."""
    tire(bm, off, sx, tire_mat, w, R)
    tire(bm, -off, sx, tire_mat, w, R, segs=22)
    rim(bm, off, sx, False, rim_mat, tire_mat, R)
    _rod_x(bm, -0.08, 0.08, 0, 0, 0.27 * R / 0.50, 12, tire_mat)
