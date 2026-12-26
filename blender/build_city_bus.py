"""
Belediye otobusu: 9.4 m, alcak tabanli, yuvarlatilmis govde, boydan cam, iceri acilan cift kanatli kapilar.
Calistir: blender -b --factory-startup -P blender/build_city_bus.py
Cikti: assets/bus/city_bus.glb

Eksenler: burun -Y, yukari +Z, surucu (sol) +X, zemin Z=0.
Govde tek yuzeydir: her yukseklikte (LEVELS) yuvarlatilmis bir cevre cizgisi, cevre boyunca sutunlar. Cam, direk,
bant ve boya bu yuzeyin parcalaridir; farlar, izgaralar ve yazilar ayni yuzeyin birkac mm onune oturur (patch).
Hareketli dugumler: SteerPivot_FL/FR > Wheel_FL/FR, Wheel_RL/RR, Bus_Door_F1/F2/M1/M2 (mentese ekseni dikey),
                    Ext_Steering_Wheel, Ext_Wiper_L/R.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_garbage_truck as GT
import bodykit as K

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "bus")
os.makedirs(OUT_DIR, exist_ok=True)

box, cyl, tube, prof_x = GT.bm_add_box_clean, GT.bm_add_cyl, GT.bm_add_tube_between, GT.bm_add_extruded_profile_x
face = K.face

Y_FRONT, Y_REAR, R = -2.70, 2.10, 0.50
ARCH = 0.57
#          z     yari en  on y    arka y  on kose r  on bombe
LEVELS = [(0.34, 1.175, -4.60, 4.600, 0.34, 0.10), (0.46, 1.215, -4.67, 4.655, 0.34, 0.10), (0.70, 1.235, -4.71, 4.680, 0.33, 0.10),
          (1.06, 1.235, -4.705, 4.680, 0.33, 0.10), (1.24, 1.232, -4.675, 4.678, 0.32, 0.10), (2.52, 1.200, -4.550, 4.650, 0.27, 0.09),
          (2.70, 1.188, -4.520, 4.640, 0.25, 0.08), (2.82, 1.150, -4.465, 4.600, 0.25, 0.08), (2.91, 1.075, -4.370, 4.520, 0.25, 0.08),
          (2.97, 0.950, -4.220, 4.380, 0.25, 0.08), (3.00, 0.700, -3.950, 4.100, 0.22, 0.06)]
ROWS = [0.34, 0.42, 0.56, 0.70, 0.88, 1.06, 1.13, 1.19, 1.25, 2.13, 2.155, 2.52, 2.70, 2.82, 2.91, 2.97, 3.00]
A0 = 12.0                      # on kose yayinin baslangic acisi: on bombenin egimiyle ayni
REAR_R, REAR_BOW, RA0 = 0.17, 0.035, 4.0
YS0, YS1 = -4.19, 4.44         # yan sutunlarin ilk/son y'si

DOORS = {'F': (-4.16, -3.31), 'M': (-0.72, 0.52)}     # sag (-X) kapi bosluklari
DOOR_Z = (0.42, 2.52)
PANES = {1: [(-4.10, -3.16), (-3.06, -1.62), (-1.54, -0.10), (-0.02, 1.42), (1.50, 2.94), (3.02, 4.26)],
         -1: [(-3.21, -2.02), (-1.94, -0.80), (0.60, 1.74), (1.82, 2.94), (3.02, 4.26)]}


def S(kind, t, z, off=0.0):
    """Govde yuzeyi. kind: 'f' on (t 0..1 duz, 1..2 kose), 's' yan (t=y), 'r' arka (t 0..1, 1..2). +X tarafi."""
    w, yf, yr, r, bow = K.lerp_table(LEVELS, z)
    if kind == 's':
        lo = yf + bow + r * math.cos(math.radians(A0))
        hi = yr - REAR_BOW - REAR_R * math.cos(math.radians(RA0))
        a, b = max(lo, YS0), min(hi, YS1)
        return Vector((w + off, a + (t - YS0) * (b - a) / (YS1 - YS0), z))
    rr, bw, a0, y0, d = (r, bow, A0, yf, 1) if kind == 'f' else (REAR_R, REAR_BOW, RA0, yr, -1)
    xs = w - rr * (1 - math.sin(math.radians(a0)))
    if t <= 1:
        n = Vector((2 * bw * t / xs, -d, 0)).normalized()
        return Vector((t * xs, y0 + d * bw * t * t, z)) + n * off
    a = math.radians(a0 + (90 - a0) * (t - 1))
    ra = math.radians(a0)
    n = Vector((math.sin(a), -d * math.cos(a), 0))
    return Vector((xs + rr * (math.sin(a) - math.sin(ra)), y0 + d * (bw + rr * (math.cos(ra) - math.cos(a))), z)) + n * off


def out_dir(p):
    return Vector((p.x, p.y - max(-3.2, min(3.4, p.y)), max(0, p.z - 2.6) * 1.5))


def patch(bm, kind, sx, t0, t1, z0, z1, mat, off=0.006, nt=1, skew=0.0, edge=None, uv=False):
    """Yuzeyin 'off' kadar onune oturan parca. edge: cevresine kalinlik (yan yuz) veren malzeme."""
    zs = [z0] + [l[0] for l in LEVELS if z0 + .02 < l[0] < z1 - .02] + [z1]
    P = lambda i, z, o=off: (lambda v: Vector((v.x * sx, v.y, v.z)))(S(kind, t0 + (t1 - t0) * i / nt + skew * (z - z0), z, o))
    for i in range(nt):
        for a, b in zip(zs, zs[1:]):
            q = [P(i, a), P(i + 1, a), P(i + 1, b), P(i, b)]
            u = [((i + di) / nt, (zz - z0) / (z1 - z0)) for di, zz in ((0, a), (1, a), (1, b), (0, b))] if uv else None
            face(bm, q, mat, out_dir(sum(q, Vector()) / 4), u)
    if edge is not None:
        for i in range(nt):
            for z, up in ((z0, -1), (z1, 1)):
                face(bm, [P(i, z), P(i + 1, z), P(i + 1, z, -.004), P(i, z, -.004)], edge, (0, 0, up))
        for i, z in ((0, 0), (nt, 1)):
            c = P(nt / 2, (z0 + z1) / 2)
            for a, b in zip(zs, zs[1:]):
                q = [P(i, a), P(i, b), P(i, b, -.004), P(i, a, -.004)]
                face(bm, q, edge, sum(q, Vector()) / 4 - c)


def columns(sx):
    """On ortadan arka ortaya sutunlar: (kind, t, alt_z)"""
    cols = [('f', t, 0.34) for t in (0, .25, .5, .75, 1)] + [('f', 1 + t, 0.34) for t in (.22, .45, .72, 1.0)]
    ys = {YS0, YS1, 4.0}
    for a, b in PANES[sx]:
        ys |= {a, b}
    if sx < 0:
        for a, b in DOORS.values():
            ys |= {a, b}
    side = [(y, 0.34) for y in ys if all(abs(y - wy) > ARCH + .004 for wy in (Y_FRONT, Y_REAR))]
    for wy in (Y_FRONT, Y_REAR):
        side += [(wy - ARCH, 0.34), (wy + ARCH, 0.34)]
        inner = [y for y in ys if abs(y - wy) <= ARCH + .004]
        arc = [wy + ARCH * math.cos(math.radians(15 * k)) for k in range(13)]
        arc = [y for y in arc if all(abs(y - q) > .05 for q in inner)] + inner
        side += [(y, 0.50 + math.sqrt(max(0, ARCH ** 2 - (y - wy) ** 2))) for y in arc]
    # tekerlek boslugunun iki kenarinda ayni y'de iki sutun olur: once uzun, sonra kisa (arka kenarda tersi)
    def key(c):
        y, b = c
        for wy in (Y_FRONT, Y_REAR):
            if abs(y - (wy + ARCH)) < 1e-6:
                return (round(y, 5), 0 if b > .4 else 1)
        return (round(y, 5), 0 if b < .4 else 1)
    side.sort(key=key)
    cols += [('s', y, b) for y, b in side]
    cols += [('r', 1 + t, 0.34) for t in (1.0, .5)] + [('r', t, 0.34) for t in (1, .5, 0)]
    return cols


def build_shell(bm, y_lo, y_hi, M):
    """Govde kabugu; y_lo..y_hi arasi (on kabin ve yolcu bolumu ayri mesh olur)."""
    BLUE, WHITE, TRIM, DARK, GLASS = M
    for sx in (1, -1):
        cols = columns(sx)
        for (ka, ta, ba), (kb, tb, bb) in zip(cols, cols[1:]):
            if ka == 's' and kb == 's':
                kind, mid = 's', (ta + tb) / 2
            elif 'f' in (ka, kb):
                kind, mid = 'f', (ta + (tb if kb == 'f' else 2)) / 2
            else:
                kind, mid = 'r', (tb + (ta if ka == 'r' else 2)) / 2
            for z0, z1 in zip(ROWS, ROWS[1:]):
                zm = (z0 + z1) / 2
                P = lambda k, t, z, b: (lambda v: Vector((v.x * sx, v.y, v.z)))(S(k, t, max(z, b)))
                q = [P(ka, ta, z0, ba), P(kb, tb, z0, bb), P(kb, tb, z1, bb), P(ka, ta, z1, ba)]
                c = sum(q, Vector()) / 4
                if not (y_lo <= c.y < y_hi):
                    continue
                if kind == 's' and sx < 0 and DOOR_Z[0] < zm < DOOR_Z[1] and any(a < mid < b for a, b in DOORS.values()):
                    continue
                m = BLUE
                if zm < .42:
                    m = DARK
                elif zm > 2.70:
                    m = WHITE
                elif kind == 'f':
                    if zm > 1.13:
                        m = GLASS if mid < 1.45 and zm < 2.52 else TRIM
                    elif zm > 1.06:
                        m = TRIM if mid < 1.45 else WHITE
                elif zm > 2.52:
                    m = TRIM
                elif kind == 's':
                    if 1.13 < zm < 1.19:
                        m = WHITE
                    elif zm > 1.19:
                        pane = zm > 1.25 and any(a < mid < b for a, b in PANES[sx])
                        m = GLASS if pane and not (2.13 < zm < 2.155 and mid > -3.1) else TRIM
                else:
                    if 1.13 < zm < 1.19:
                        m = WHITE
                    elif zm > 1.25:
                        m = GLASS if mid < 1 and zm < 2.52 and zm > 1.25 else TRIM
                    elif zm > 1.19:
                        m = TRIM
                face(bm, q, m, out_dir(c))
    # tavan ortasi
    ring = []
    for sx, cs in ((1, columns(1)), (-1, list(reversed(columns(-1))))):
        for k, t, _ in cs:
            v = S(k, t, 3.00)
            ring.append(Vector((v.x * sx, v.y, v.z)))
    pts = []
    for a, b in zip(ring, ring[1:] + ring[:1]):      # y_lo / y_hi duzlemlerinde kes
        pts.append(a)
        for yc in (y_lo, y_hi):
            if (a.y - yc) * (b.y - yc) < 0:
                pts.append(a.lerp(b, (yc - a.y) / (b.y - a.y)))
    face(bm, [p for p in pts if y_lo - 1e-6 <= p.y <= y_hi + 1e-6], WHITE, (0, 0, 1))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4)


def seat(bm, x, y, z, SEAT, ACC, DARK, YLW):
    """Ikili yolcu koltugu: kaliplanmis minder ve sirt, sari tutamak."""
    for dx in (-.205, .205):
        box(bm, (x + dx, y - .02, z + .43), (.39, .42, .07), SEAT, bevel=.025)
        box(bm, (x + dx, y + .20, z + .76), (.38, .07, .60), SEAT, rot_euler=(-.13, 0, 0), bevel=.025)
        box(bm, (x + dx, y + .155, z + .80), (.24, .02, .40), ACC, rot_euler=(-.13, 0, 0))
    box(bm, (x, y + .02, z + .20), (.09, .30, .40), DARK)
    tube(bm, (x - .30, y + .27, z + 1.08), (x + .30, y + .27, z + 1.08), .014, 6, YLW)


def main():
    GT.clear_scene()
    col = GT.ensure_collection("CityBus")
    P = GT._make_pbr_mat
    mats = [
        P("Mat_BusPaint_Blue", "#1488D8", metallic=0.06, roughness=0.30, coat=0.45),
        P("Mat_BusPaint_White", "#F1F4F7", metallic=0.04, roughness=0.34, coat=0.35),
        P("Mat_Cab_Trim", "#0E1115", metallic=0.10, roughness=0.30, coat=0.30),
        P("Mat_Chassis_Dark", "#1D2127", metallic=0.32, roughness=0.68),
        P("Mat_Cab_Glass", "#0A1318", roughness=0.05, alpha=0.36),
        P("Mat_Metal_Alu", "#C8CDD3", metallic=0.88, roughness=0.28),
        P("Mat_Tire_Rubber", "#1A1C1F", roughness=0.86),
        P("Mat_Pole_Yellow", "#FACC15", metallic=0.10, roughness=0.34, coat=0.20),
        P("Mat_Seat_Blue", "#23447E", roughness=0.80),
        P("Mat_Interior_Grey", "#9AA3AD", roughness=0.82),
        P("Mat_Light_White", "#FFF6DC", roughness=0.12, emission_hex="#FFF6DC", emission_strength=1.6),
        P("Mat_Light_Amber", "#FF8F00", roughness=0.18, emission_hex="#FF8F00", emission_strength=1.6),
        P("Mat_Light_Red", "#C81A14", roughness=0.18, emission_hex="#C81A14", emission_strength=1.2),
        P("Mat_Seat_Accent", "#3F78C9", roughness=0.80),
        K.led_material("Mat_Bus_LED", "01 MERKEZ-HASTANE", cols=108),
        P("Mat_Chrome_Badge", "#D9DDE2", metallic=0.45, roughness=0.20, coat=0.4),
    ]
    (BLUE, WHITE, TRIM, DARK, GLASS, ALU, TIRE, YLW, SEAT, INTG, WL, AMB, RL, ACC, LED, CHROME) = range(len(mats))
    make = lambda name, bm, orig=(0, 0, 0): GT.create_mesh_object(name, bm, mats, origin=orig, smooth_angle=38.0, col=col, recalc_normals=False)
    text = GT._bm_add_text
    SPLIT = -2.13                                   # kokpit kamerasinda gizlenen on bolumun siniri

    # ================= 1. ON BOLUM: Cab_Body =================
    bm = bmesh.new()
    build_shell(bm, -9, SPLIT, (BLUE, WHITE, TRIM, DARK, GLASS))
    # hat tabelasi, cam ustu bandin onunde
    n = 6
    for i in range(n):
        u0, u1 = i / n * 2 - 1, (i + 1) / n * 2 - 1
        g = lambda u, z: (lambda v: Vector((math.copysign(v.x, u) if u else 0, v.y, v.z)))(S('f', abs(u) * .98, z, .010))
        face(bm, [g(u0, 2.535), g(u1, 2.535), g(u1, 2.69), g(u0, 2.69)], LED, (0, -1, 0),
             [(i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1)])
    # farlar: koyu yuva, iki mercek, gunduz farı seridi, kose sinyali
    for sx in (1, -1):
        patch(bm, 'f', sx, .56, 1.62, .66, .90, TRIM, .008, nt=5, edge=TRIM)
        patch(bm, 'f', sx, .60, 1.16, .672, .692, WL, .013, nt=3)
        patch(bm, 'f', sx, 1.22, 1.56, .70, .86, AMB, .013, nt=2)
        for t, r in ((.70, .064), (.93, .072)):
            c = S('f', t, .79, .004)
            for rr, d, m in ((r + .012, .020, ALU), (r, .028, WL)):
                cyl(bm, (sx * c.x, c.y - d / 2, .79), rr, d, segments=16, axis='Y', mat_idx=m, bevel=.004)
        patch(bm, 'f', sx, .62, .98, .45, .55, TRIM, .008, nt=2, edge=TRIM)
        c = S('f', .80, .50, .008)
        cyl(bm, (sx * c.x, c.y, .50), .038, .02, segments=12, axis='Y', mat_idx=WL)
        # alt hava girisi ve tampon ek yeri
        patch(bm, 'f', sx, 0, .54, .43, .60, DARK, .007, nt=2, edge=DARK)
        for z in (.475, .515, .555):
            patch(bm, 'f', sx, 0, .54, z, z + .012, TRIM, .013, nt=2)
        for a, b in ((0, .25), (.25, .5), (.5, .75), (.75, 1), (1, 1.22), (1.22, 1.45), (1.45, 1.72), (1.72, 2)):
            patch(bm, 'f', sx, a, b, .632, .641, DARK, .003)
        # cam alti siyah maske ve servis kapagi cizgisi
        patch(bm, 'f', sx, 0, .50, .931, .938, DARK, .004, nt=2)
        patch(bm, 'f', sx, .497, .503, .70, .935, DARK, .003)
        # tepe lambalari
        c = S('f', .82, 2.86)
        K.pillow(bm, sx * c.x, c.y + .02, 2.85, 2.90, .06, .035, .03, AMB, edge=.012, n=2)
        # aynalar: govdeden one kivrilan kol + yuvarlak kose kutu
        a = S('f', 1.5, 2.60)
        pts = [(sx * a.x, a.y, 2.62), (sx * (a.x + .13), a.y - .20, 2.66), (sx * (a.x + .20), a.y - .33, 2.60), (sx * (a.x + .21), a.y - .34, 2.36)]
        for p, r_ in zip(pts, pts[1:]):
            tube(bm, p, r_, .019, 7, TRIM)
        mx, my = sx * (a.x + .21), a.y - .34
        K.loft(bm, [K.rring(mx, my, z, hx, hy, .035, 2) for z, hx, hy in
                    ((1.90, .085, .035), (1.93, .108, .055), (2.33, .112, .058), (2.38, .085, .035))], TRIM)
        face(bm, [(mx - .092, my + .0595, 1.955), (mx + .092, my + .0595, 1.955), (mx + .095, my + .0615, 2.31), (mx - .095, my + .0615, 2.31)], ALU, (0, 1, 0))
        # yan sinyal
        patch(bm, 's', sx, -3.60 if sx > 0 else -2.22, -3.50 if sx > 0 else -2.14, .93, .97, AMB, .010, edge=TRIM)
    # marka
    text(bm, "BORVAN", .082, CHROME, lambda u, v, d: (u, S('f', min(1, abs(u) / .9), .80 + v).y - .004 - d, .80 + v), depth=.012, spacing=1.5, resolution=3)

    # surucu mahalli
    prof_x(bm, [(-4.42, .98), (-4.42, 1.20), (-4.22, 1.33), (-3.98, 1.35), (-3.90, 1.24), (-3.98, .50), (-4.42, .50)], -1.00, 1.08, mat_idx=TRIM)
    prof_x(bm, [(-4.16, 1.33), (-4.10, 1.46), (-3.96, 1.45), (-3.92, 1.33)], .34, .90, mat_idx=TRIM)
    box(bm, (.62, -3.905, 1.385), (.44, .012, .09), DARK, rot_euler=(-.2, 0, 0))
    tube(bm, (.62, -4.00, 1.50), (.62, -4.12, 1.36), .03, 8, TRIM)
    box(bm, (.62, -3.20, .72), (.36, .40, .36), DARK)
    box(bm, (.62, -3.22, .955), (.50, .50, .12), SEAT, bevel=.035)
    box(bm, (.62, -2.955, 1.32), (.48, .12, .70), SEAT, rot_euler=(-.12, 0, 0), bevel=.035)
    box(bm, (.62, -2.90, 1.75), (.28, .09, .18), SEAT, rot_euler=(-.10, 0, 0), bevel=.03)
    box(bm, (.66, -2.80, 1.06), (.98, .035, 1.20), INTG)
    box(bm, (.66, -2.80, 1.95), (.98, .012, .56), GLASS)
    tube(bm, (.17, -2.80, .44), (.17, -2.80, 2.60), .018, 8, YLW)
    box(bm, (.14, -3.92, 1.02), (.16, .26, .34), INTG, bevel=.02)     # biletmatik
    box(bm, (.14, -3.915, 1.215), (.12, .16, .05), TRIM, rot_euler=(.35, 0, 0))

    # iki bolumde de kullanilan ic yuzeyler
    def liner(b, y0, y1):
        yc, ly = (y0 + y1) / 2, y1 - y0
        box(b, (0, yc, .39), (2.26, ly, .04), DARK)                       # alcak taban
        box(b, (0, yc, 2.665), (2.14, ly, .03), INTG)                      # tavan
        for sx in (-1, 1):
            box(b, (sx * .52, yc, 2.645), (.10, ly - .3, .012), WL)        # tavan aydinlatmasi
            segs = [(y0, y1)]
            for wy in (Y_FRONT, Y_REAR):                                   # tekerlek boslugu
                segs = [s for a, c in segs for s in ((a, min(c, wy - .60)), (max(a, wy + .60), c)) if s[1] - s[0] > .02]
            if sx < 0:
                for d0, d1 in DOORS.values():
                    segs = [s for a, c in segs for s in ((a, min(c, d0)), (max(a, d1), c)) if s[1] - s[0] > .02]
            for a, c in segs:
                box(b, (sx * 1.165, (a + c) / 2, .80), (.03, c - a, .84), INTG)
    liner(bm, -4.18, SPLIT)
    cab = make("Cab_Body", bm)

    # ================= 2. YOLCU BOLUMU: Bus_Body =================
    bm = bmesh.new()
    build_shell(bm, SPLIT, 9, (BLUE, WHITE, TRIM, DARK, GLASS))
    liner(bm, SPLIT, 4.42)
    # tekerlek davlumbazlari: disarida lastik dudak + kalkik kenar, iceride kutu
    for wy in (Y_FRONT, Y_REAR):
        arc = lambda r, k=14: [(wy + math.cos(math.radians(180 * i / k)) * r, .50 + math.sin(math.radians(180 * i / k)) * r) for i in range(k + 1)]
        for sx in (-1, 1):
            x0, x1 = sorted((sx * 1.10, sx * 1.252))
            prof_x(bm, arc(ARCH + .035) + list(reversed(arc(ARCH - .012))), x0, x1, mat_idx=DARK)
            x0, x1 = sorted((sx * .62, sx * 1.13))
            prof_x(bm, arc(ARCH + .02, 8) + list(reversed(arc(ARCH - .012, 8))), x0, x1, mat_idx=DARK)
            box(bm, (sx * .625, wy, .78), (.03, 1.18, .74), INTG)
            box(bm, (sx * 1.00, wy + .63, .33), (.40, .02, .26), DARK)      # paçalik
    box(bm, (0, 0, .33), (1.10, 8.6, .10), DARK)
    # arka yukseltilmis bolum ve son sira
    box(bm, (0, 3.55, .62), (2.26, 1.90, .42), INTG)
    box(bm, (0, 2.585, .62), (1.20, .03, .42), YLW)
    # yan ayrintilar: panel ek yerleri, yan isaretler, motor izgarasi, belediye yazisi
    for sx in (1, -1):
        seams = [-1.62, -.10, 1.42] if sx > 0 else [-2.02 + .62, .62, 1.40]
        for y in seams:
            patch(bm, 's', sx, y - .004, y + .004, .42, 1.13, DARK, .002)
        for y in ((-1.86, -.45, 1.10, 3.30) if sx > 0 else (-1.80, 1.00, 3.30)):
            patch(bm, 's', sx, y - .05, y + .05, .50, .54, AMB, .010, edge=TRIM)
        patch(bm, 's', sx, 3.42, 4.12, .52, 1.00, DARK, .003, edge=DARK)
        for k in range(8):
            patch(bm, 's', sx, 3.45, 4.09, .548 + k * .056, .575 + k * .056, TRIM, .016, edge=TRIM)
        # arka sehir seritleri
        for y, wd, m in ((2.84, .10, WHITE), (3.00, .05, WHITE), (3.10, .025, WHITE)):
            patch(bm, 's', sx, y, y + wd, .42, 1.13, m, .003, skew=.32)
        side = lambda u, v, d, yc, zc, s=sx: (s * (S('s', yc, zc + v).x + .004 + d), yc + s * u, zc + v)
        yc, h = (-.32, .21) if sx > 0 else (-1.52, .115)
        text(bm, "BELEDİYE", h, WHITE, lambda u, v, d: side(u, v, d, yc, .82), spacing=1.08)
        if sx > 0:
            text(bm, "ŞEHİR İÇİ TOPLU TAŞIMA", .062, WHITE, lambda u, v, d: side(u, v, d, yc, .635), spacing=1.12)
    # klima, havalandirma, tavan kapaklari
    K.pillow(bm, 0, -.75, 2.99, 3.22, .86, 1.35, .22, WHITE, edge=.06, slope=.05)
    for sx in (-1, 1):
        for k in range(4):
            box(bm, (sx * .842, -1.55 + k * .54, 3.10), (.03, .42, .09), DARK)
        for y in (-1.35, -.15):
            cyl(bm, (sx * .40, y, 3.222), .24, .012, segments=18, mat_idx=DARK)
            cyl(bm, (sx * .40, y, 3.232), .07, .012, segments=10, mat_idx=TRIM)
    for y in (1.35, 3.10):
        K.pillow(bm, 0, y, 2.99, 3.05, .40, .36, .07, WHITE, edge=.02, n=2)
    # arka yuz: motor kapagi, izgara, dikey stoplar, ust fren lambasi, hat numarasi
    for sx in (1, -1):
        patch(bm, 'r', sx, 0, .74, .56, 1.10, TRIM, .004, nt=2, edge=DARK)
        for k in range(8):
            patch(bm, 'r', sx, 0, .70, .60 + k * .058, .628 + k * .058, DARK, .015, nt=2, edge=DARK)
        patch(bm, 'r', sx, .86, 1.60, .62, 1.10, TRIM, .006, nt=3, edge=TRIM)
        for z0, z1, m in ((.95, 1.07, RL), (.80, .93, AMB), (.66, .78, WL)):
            patch(bm, 'r', sx, .89, 1.50, z0, z1, m, .012, nt=3)
        patch(bm, 'r', sx, .80, 1.45, 2.56, 2.64, RL, .010, nt=3)
        patch(bm, 'r', sx, 0, .30, 2.735, 2.775, RL, .010)
        patch(bm, 'r', sx, 0, 1.98, .40, .55, DARK, .012, nt=4, edge=DARK)
    face(bm, [(.46, S('r', 0, 2.55, .012).y, 2.545), (-.46, S('r', 0, 2.55, .012).y, 2.545), (-.46, S('r', 0, 2.68, .012).y, 2.675), (.46, S('r', 0, 2.68, .012).y, 2.675)],
         LED, (0, 1, 0), [(0, .0), (1, .0), (1, 1), (0, 1)])
    cyl(bm, (.80, 4.60, .30), .045, .22, segments=10, axis='Y', mat_idx=ALU)
    # koltuklar ve sari tutamaklar
    for y in (-1.72, -.92, -.12, .68):
        seat(bm, .70, y, .41, SEAT, ACC, DARK, YLW)
    seat(bm, -.70, 1.02, .41, SEAT, ACC, DARK, YLW)
    for y in (2.72, 3.52):
        for sx in (-1, 1):
            seat(bm, sx * .70, y, .83, SEAT, ACC, DARK, YLW)
    for sx in (-1, 1):
        seat(bm, sx * .74, 4.18, .83, SEAT, ACC, DARK, YLW)
        tube(bm, (sx * .34, -2.05, 2.28), (sx * .34, 4.10, 2.28), .016, 6, YLW)
    for x, y, z in ((.34, -1.45, .41), (.34, .15, .41), (.34, 1.35, .41), (.34, 3.0, .83), (-.34, -.86, .41), (-.34, .66, .41), (-.34, 1.75, .41), (-.34, 3.0, .83)):
        tube(bm, (x, y, z), (x, y, 2.65), .016, 6, YLW)
    body = make("Bus_Body", bm)

    # ================= 3. KAPILAR =================
    doors = []
    for key, (d0, d1) in DOORS.items():
        mid = (d0 + d1) / 2
        for i, (a, b, hinge) in enumerate(((d0 + .012, mid - .006, d0 + .012), (mid + .006, d1 - .012, d1 - .012))):
            bd = bmesh.new()
            z0, z1 = DOOR_Z[0] + .01, DOOR_Z[1] - .012
            ys, zs = [a, a + .045, b - .045, b], [z0, z0 + .10, 2.0, z1 - .06, z1]
            for side_off, o in ((0.0, -1), (-.036, 1)):
                for yi in range(3):
                    for zi in range(4):
                        glass = yi == 1 and zi in (1, 2)
                        q = [(-(S('s', y, z).x + side_off), y, z) for y, z in ((ys[yi], zs[zi]), (ys[yi + 1], zs[zi]), (ys[yi + 1], zs[zi + 1]), (ys[yi], zs[zi + 1]))]
                        face(bd, q, GLASS if glass else TRIM, (o, 0, 0))
            X = lambda z, d: -(S('s', a, z).x + d)
            for y, o in ((a, -1), (b, 1)):
                for za, zb in zip(zs, zs[1:]):
                    face(bd, [(X(za, 0), y, za), (X(zb, 0), y, zb), (X(zb, -.036), y, zb), (X(za, -.036), y, za)], DARK, (0, o, 0))
            for z, o in ((z0, -1), (z1, 1)):
                face(bd, [(X(z, 0), a, z), (X(z, 0), b, z), (X(z, -.036), b, z), (X(z, -.036), a, z)], DARK, (0, 0, o))
            bmesh.ops.remove_doubles(bd, verts=bd.verts, dist=1e-5)
            hy = b - .10 if hinge < mid else a + .10                       # ic tutamak, serbest kenarda
            for p, q in (((-1.150, hy, .95), (-1.150, hy, 1.85)), ((-1.180, hy, .95), (-1.150, hy, .95)), ((-1.180, hy, 1.85), (-1.150, hy, 1.85))):
                tube(bd, p, q, .014, 6, YLW)
            doors.append(make(f"Bus_Door_{key}{i + 1}", bd, (-1.195, hinge, 0.0)))

    # ================= 4. DIREKSIYON, SILECEKLER =================
    sw = bmesh.new()
    GT._bm_add_torus(sw, (0, 0, 0), GT.WHEEL_R, 0.0165, 0.0, seg=28, ring=6, mat_idx=TRIM)
    box(sw, (0, .004, -.012), (.150, .040, .115), TRIM, bevel=.012)
    for dx, dz in ((1, 0), (-1, 0), (.62, -.785), (-.62, -.785)):
        tube(sw, (0, .002, -.008), (dx * GT.WHEEL_R, 0, dz * GT.WHEEL_R), .0125, 6, TRIM)
    ext_sw = make("Ext_Steering_Wheel", sw)
    ext_sw.location = (0.62, -3.95, 1.56)
    ext_sw.rotation_euler = (GT.WHEEL_TILT, 0, 0)

    ws_tilt = -math.atan2(.125, 1.28)
    wipers = []
    for name, px in (("Ext_Wiper_R", -.90), ("Ext_Wiper_L", .06)):
        bw = bmesh.new()
        cyl(bw, (0, -.014, 0), .023, .034, segments=12, axis='Y', mat_idx=TRIM)
        tube(bw, (0, -.030, .004), (.46, -.026, .020), .008, 6, TRIM)
        box(bw, (.46, -.018, .026), (.78, .010, .016), TRIM)
        box(bw, (.46, -.008, .022), (.80, .012, .008), DARK)
        o = make(name, bw)
        o.location = (px, S('f', .55, 1.17).y - .012, 1.165)
        o.rotation_euler = (ws_tilt, 0, 0)
        wipers.append(o)

    # ================= 5. HIYERARSI, TEKERLEKLER =================
    root = bpy.data.objects.new("Bus_Root", None)
    col.objects.link(root)
    for o in [cab, body] + doors[2:]:
        GT._parent_keep_world(o, root)
    for o in [ext_sw] + wipers + doors[:2]:                 # on kapi, kokpit kamerasinda on bolumle birlikte gizlenir
        GT._parent_keep_world(o, cab)
    K.add_wheels(col, root, [mats[TIRE], mats[ALU]], Y_FRONT, Y_REAR, R, xf=1.06, xr=.98)
    K.export(col, os.path.join(OUT_DIR, "city_bus.glb"))


if __name__ == "__main__":
    main()
