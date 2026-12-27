"""
Yeni belediye araclarinin (otobus, asfalt, sepetli) ortak govde parcalari.
Yuzler disari bakacak sekilde uretilir; bu dosyayi kullanan mesh'ler recalc_normals=False ile kaydedilir.
"""
import bpy, bmesh, math
from mathutils import Vector
import build_garbage_truck as GT


def lerp_table(rows, z):
    """rows: [(z, a, b, ...)] artan z. Aradaki degerleri dogrusal hesaplar."""
    if z <= rows[0][0]:
        return rows[0][1:]
    for p, q in zip(rows, rows[1:]):
        if z <= q[0]:
            t = (z - p[0]) / (q[0] - p[0])
            return tuple(a + (b - a) * t for a, b in zip(p[1:], q[1:]))
    return rows[-1][1:]


def face(bm, pts, mat, out=None, uv=None):
    """Tek yuz. out: disari yon (Vector); ters bakiyorsa cevrilir. Ust uste binen noktalar atilir."""
    keep = []
    for i, p in enumerate(pts):
        p = Vector(p)
        if all((p - q).length > 1e-5 for q, _ in keep):
            keep.append((p, uv[i] if uv else None))
    if len(keep) < 3:
        return None
    n = Vector((0, 0, 0))
    for i in range(1, len(keep) - 1):
        n += (keep[i][0] - keep[0][0]).cross(keep[i + 1][0] - keep[0][0])
    if n.length < 1e-8:
        return None
    if out is not None and n.dot(Vector(out)) < 0:
        keep.reverse()
    f = bm.faces.new([bm.verts.new(p) for p, _ in keep])
    f.material_index = mat
    if uv:
        layer = bm.loops.layers.uv.verify()
        for lp, (_, q) in zip(f.loops, keep):
            lp[layer].uv = q
    return f


def rring(cx, cy, z, hx, hy, r, n=3):
    """Yuvarlatilmis dikdortgen halka (yatay kesit)."""
    r = min(r, hx - 1e-4, hy - 1e-4)
    pts = []
    for qx, qy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + qx * (hx - r) + math.cos(a) * r, cy + qy * (hy - r) + math.sin(a) * r, z))
    return pts


def loft(bm, rings, mat, caps=(True, True), mats=None):
    """Esit noktali halkalari birlestirir (alttan uste, saat yonunun tersi). mats: her bant icin malzeme."""
    vr = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(vr[0])
    for k in range(len(vr) - 1):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((vr[k][i], vr[k][j], vr[k + 1][j], vr[k + 1][i])).material_index = mats[k] if mats else mat
    if caps[0]:
        bm.faces.new(list(reversed(vr[0]))).material_index = mats[0] if mats else mat
    if caps[1]:
        bm.faces.new(vr[-1]).material_index = mats[-1] if mats else mat


def pillow(bm, cx, cy, z0, z1, hx, hy, r, mat, edge=0.03, n=3, slope=0.0):
    """Kenarlari yumusak kapak/kutu: dik yan + pahli ust. slope: ustte ne kadar daralacagi."""
    loft(bm, [rring(cx, cy, z0, hx, hy, r, n), rring(cx, cy, z1 - edge, hx - slope, hy - slope, r, n),
              rring(cx, cy, z1 - edge * .3, hx - slope - edge * .3, hy - slope - edge * .3, r, n),
              rring(cx, cy, z1, hx - slope - edge, hy - slope - edge, r, n)], mat)


def lightbar(bm, cx, cy, z, half, base_mat, lens_mat, clear_mat):
    """Alcak profilli modern tepe lambasi: siyah taban, iki mercek, ortada seffaf bolme. lens_mat: tek malzeme ya da (sag, sol)."""
    lens = lens_mat if isinstance(lens_mat, tuple) else (lens_mat, lens_mat)
    for sx in (-1, 1):
        GT.bm_add_box_clean(bm, (cx + sx * half * .72, cy, z + .015), (.07, .16, .05), base_mat)
    loft(bm, [rring(cx, cy, z + .035, half, .125, .10), rring(cx, cy, z + .06, half + .012, .135, .11)], base_mat)
    w = half * .72
    for sx in (-1, 1):
        c = cx + sx * (half - w / 2)
        loft(bm, [rring(c, cy, z + .06, w / 2 - .006, .125, .09), rring(c, cy, z + .115, w / 2 - .016, .112, .085),
                  rring(c, cy, z + .135, w / 2 - .045, .080, .06)], lens[sx > 0], caps=(False, True))
    loft(bm, [rring(cx, cy, z + .06, half - w - .004, .12, .03, 1), rring(cx, cy, z + .118, half - w - .012, .10, .03, 1)], clear_mat, caps=(False, True))


# --- LED hat tabelasi: 5x7 nokta yazi -------------------------------------------------------
FONT = {
    'A': '01110100011000111111100011000110001', 'B': '11110100011000111110100011000111110', 'D': '11110100011000110001100011000111110',
    'E': '11111100001000011110100001000011111', 'H': '10001100011000111111100011000110001', 'K': '10001100101010011000101001001010001',
    'L': '10000100001000010000100001000011111', 'M': '10001110111010110101100011000110001', 'N': '10001110011010110011100011000110001',
    'O': '01110100011000110001100011000101110', 'R': '11110100011000111110101001001010001', 'S': '01111100001000001110000010000111110',
    'T': '11111001000010000100001000010000100', 'Y': '10001100010101000100001000010000100', 'Z': '11111000010001000100010001000011111',
    'İ': '00100000000010000100001000010000100', 'U': '10001100011000110001100011000101110', '-': '00000000000000011111000000000000000',
    '0': '01110100011001110101110011000101110', '1': '00100011000010000100001000010001110', ' ': '0' * 35,
}


def led_material(name, text='', cols=96, rows=13, px=5, lit=()):
    w, h = cols * px, rows * px
    buf = [0.012, 0.010, 0.008, 1.0] * (w * h)
    x0 = (cols - (len(text) * 6 - 1)) // 2
    lit = set(lit)
    for i, ch in enumerate(text):
        g = FONT[ch]
        for k in range(35):
            if g[k] == '1':
                lit.add((x0 + i * 6 + k % 5, rows - 1 - ((rows - 7) // 2 + k // 5)))
    for cy in range(rows):
        for cx in range(cols):
            c = (1.0, 0.60, 0.06) if (cx, cy) in lit else (0.075, 0.045, 0.015)
            for y in range(px - 1):
                for x in range(px - 1):
                    if (x in (0, px - 2)) and (y in (0, px - 2)):
                        continue
                    i = ((cy * px + y) * w + cx * px + x) * 4
                    buf[i:i + 3] = c
    img = bpy.data.images.new(name + "_img", w, h)
    img.pixels.foreach_set(buf)
    img.pack()
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1.6
    bsdf.inputs["Roughness"].default_value = 0.35
    return m


# --- Kamyon ustyapisi ortak parcalari ---------------------------------------------------------
def beam(bm, x, stations, mat, r=.03, n=2):
    """Y boyunca kutu profil kiris, koseleri yuvarlak. stations: [(y, z, yari_en, yari_yukseklik)]"""
    tmp = bmesh.new()
    loft(tmp, [[(x + px, y, z + pz) for px, pz, _ in rring(0, 0, 0, hw, hh, r, n)] for y, z, hw, hh in stations], mat)
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    GT._merge_bmesh(bm, tmp)
    tmp.free()


def plate_y(bm, xz, y, t, mat):
    """XZ duzleminde cokgen levha, Y yonunde t kalinlikta."""
    tmp = bmesh.new()
    a = [tmp.verts.new((x, y - t / 2, z)) for x, z in xz]
    b = [tmp.verts.new((x, y + t / 2, z)) for x, z in xz]
    tmp.faces.new(a)
    tmp.faces.new(list(reversed(b)))
    for i in range(len(xz)):
        j = (i + 1) % len(xz)
        tmp.faces.new((a[i], b[i], b[j], a[j]))
    for f in tmp.faces:
        f.material_index = mat
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    GT._merge_bmesh(bm, tmp)
    tmp.free()


def stripes(bm, origin, u, v, n, mats, normal, slant=1.0):
    """Egik ikaz seritleri: origin kosesinden u x v dikdortgeni, n cift serit. Dogrudan yuz olarak cizilir."""
    o, u, v, nn = Vector(origin), Vector(u), Vector(v), Vector(normal)
    k = slant * v.length / u.length
    cuts = [-k + (1 + k) * i / (2 * n) for i in range(2 * n + 1)]
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        poly = [(a, 0), (b, 0), (b + k, 1), (a + k, 1)]
        for side in (0, 1):                                    # 0 <= s <= 1 araligina kirp
            out = []
            for p, q in zip(poly, poly[1:] + poly[:1]):
                ins = lambda w: w[0] >= -1e-9 if side == 0 else w[0] <= 1 + 1e-9
                if ins(p):
                    out.append(p)
                if ins(p) != ins(q):
                    t = ((0 if side == 0 else 1) - p[0]) / (q[0] - p[0])
                    out.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
            poly = out
            if len(poly) < 3:
                break
        if len(poly) >= 3:
            face(bm, [o + u * s + v * t for s, t in poly], mats[i % 2], nn)


def truck_chassis(bm, M, rear_y, y_end, guard=(-1.02, .72)):
    """Iki akslı kamyon sasisi: M = dict(dark, alu, red, amber, white, refl). Camurluklar, depo, hava tupleri, yan koruma, stop grubu."""
    box, cyl, tube, prof = GT.bm_add_box_clean, GT.bm_add_cyl, GT.bm_add_tube_between, GT.bm_add_extruded_profile_x
    D, A = M['dark'], M['alu']
    y0 = -3.40
    for sx in (-1, 1):
        x = sx * .43
        box(bm, (x, (y0 + y_end) / 2, .84), (.03, y_end - y0, .24), D)                     # C profil: govde + iki baslik
        for z in (.73, .95):
            box(bm, (x - sx * .03, (y0 + y_end) / 2, z), (.09, y_end - y0, .02), D)
        for ay in (-2.25, rear_y):
            box(bm, (x, ay, .67), (.08, 1.14, .07), D, bevel=.015)                         # makas
            box(bm, (x, ay, .60), (.10, .16, .14), D)
        tube(bm, (sx * .52, -2.25, .52), (sx * .46, -2.02, .92), .035, 8, D)
    for y in (-3.2, -1.25, -.2, .8, rear_y + .75, y_end - .06):
        box(bm, (0, y, .84), (.84, .08, .18), D)
    box(bm, (0, -2.25, .50), (1.76, .11, .11), D, bevel=.02)
    cyl(bm, (0, rear_y, .50), .085, 1.50, segments=12, axis='X', mat_idx=D)
    pillow(bm, 0, rear_y, .30, .72, .21, .20, .12, D, edge=.08)
    tube(bm, (0, -1.35, .68), (0, rear_y - .18, .52), .05, 10, D)
    # sag: aluminyum depo + kayislar; sol: aku kutusu, iki hava tupu; egzoz
    tmp = bmesh.new()
    loft(tmp, [[(-.82 + px, y, .62 + pz) for px, pz, _ in rring(0, 0, 0, .27, .235, .07, 3)] for y in (-.98, -.06)], A)
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    GT._merge_bmesh(bm, tmp)
    tmp.free()
    for y in (-.78, -.28):
        box(bm, (-.82, y, .62), (.56, .045, .49), D, bevel=.06)
    box(bm, (-.74, .28, .64), (.40, .42, .36), D, bevel=.03)
    tube(bm, (-.74, .45, .52), (-1.02, .62, .42), .042, 10, A)
    box(bm, (.80, -.80, .64), (.46, .50, .38), D, bevel=.025)
    box(bm, (.80, -.80, .845), (.48, .52, .03), D, bevel=.01)
    for z in (.55, .77):
        cyl(bm, (.80, -.12, z), .10, .66, segments=14, axis='Y', mat_idx=D, bevel=.02)
    box(bm, (.80, .50, .64), (.42, .34, .36), D, bevel=.03)
    # yan koruma: iki aluminyum profil, dikmeler, amber reflektor
    ga, gb = guard
    for sx in (-1, 1):
        for z in (.44, .66):
            beam(bm, sx * 1.145, [(ga, z, .018, .05), (gb, z, .018, .05)], A, r=.012, n=1)
        for y in (ga + .22, gb - .22):
            box(bm, (sx * 1.10, y, .62), (.045, .05, .52), D)
            box(bm, (sx * .80, y, .87), (.64, .05, .05), D)
        for y in (ga + .10, (ga + gb) / 2, gb - .10):
            box(bm, (sx * 1.166, y, .66), (.010, .10, .04), M['amber'])


def rear_fenders(bm, M, rear_y, R=.50):
    """Arka camurluklar ayri parcadir ve dingille birlikte hareket eder: kasa yaylanirken lastik camurluga girmez."""
    box, prof, D = GT.bm_add_box_clean, GT.bm_add_extruded_profile_x, M['dark']
    # yuvarlatilmis kabuk + dudak, paçalik. Tepesi 1.07 m: kasa tabaninin (1.075) altinda kalir
    s = R / .50
    arc = lambda r, k=14: [(rear_y + math.cos(math.radians(-6 + 192 * i / k)) * r * s, R + math.sin(math.radians(-6 + 192 * i / k)) * r * s) for i in range(k + 1)]
    for sx in (-1, 1):
        x0, x1 = sorted((sx * .62, sx * 1.20))
        prof(bm, arc(.556) + list(reversed(arc(.534))), x0, x1, mat_idx=D)
        x0, x1 = sorted((sx * 1.185, sx * 1.215))
        prof(bm, arc(.570) + list(reversed(arc(.530))), x0, x1, mat_idx=D)
        box(bm, (sx * .91, rear_y + .590 * s, .30), (.60, .018, .36), D)
        box(bm, (sx * .91, rear_y + .590 * s + .011, .20), (.44, .012, .07), M['refl'])


WHEEL_GAP = .43                                                    # kasa cercevesindeki teker boslugunun yari boyu


def bed_frame(bm, y0, y1, z, hw, hh, mat, rear_y, r=.02):
    """Kasa alt cercevesi: arka tekerlerin ustunde yanlardan kesik (orta kiris surer), lastik ve camurluk cerceveye girmez."""
    a, b = rear_y - WHEEL_GAP, rear_y + WHEEL_GAP
    beam(bm, 0, [(y0, z, hw, hh), (a, z, hw, hh)], mat, r=r)
    beam(bm, 0, [(a - .01, z, .58, hh), (b + .01, z, .58, hh)], mat, r=r)
    beam(bm, 0, [(b, z, hw, hh), (y1, z, hw, hh)], mat, r=r)


def bed_tape(bm, y0, y1, z, x, mats, rear_y, step=.335, h=.05):
    """Cerceve kenarinda kirmizi/beyaz reflektif bant; teker boslugunda yoktur."""
    n = int((y1 - y0) / step + .5)
    for i in range(n):
        ya, yb = y0 + i * step, y0 + i * step + .30
        for a, b in ((ya, min(yb, rear_y - WHEEL_GAP - .01)), (max(ya, rear_y + WHEEL_GAP + .01), yb)):
            if b - a > .05:
                for sx in (-1, 1):
                    GT.bm_add_box_clean(bm, (sx * x, (a + b) / 2, z), (.006, b - a, h), mats[i % 2])


def tail_lamps(bm, M, y, z):
    """Arka stop grubu: siyah govde, geri vites / stop / sinyal mercekleri (oyundaki sinyal kutusu x=0.98'e oturur)."""
    box = GT.bm_add_box_clean
    for sx in (-1, 1):
        box(bm, (sx * .885, y - .02, z), (.50, .07, .17), M['dark'], bevel=.018)
        for x, w, m in ((.985, .20, 'amber'), (.80, .15, 'red'), (.685, .07, 'white')):
            box(bm, (sx * x, y + .015, z), (w, .02, .12), M[m], bevel=.006)


def rounded_cab(bm, cx, cy, sect, r, wall, glass, n=2):
    """Kose direkli camli kucuk kabin. sect: [(z, yari_x, y_on, y_arka, cam_mi)]; cam bandinda duz yuzler cam olur."""
    rings = []
    for z, hx, ya, yb, _ in sect:
        rings.append([bm.verts.new((px, py, z)) for px, py, _ in rring(cx, cy + (ya + yb) / 2, z, hx, (yb - ya) / 2, r, n)])
    m = len(rings[0])
    for k in range(len(rings) - 1):
        for i in range(m):
            j = (i + 1) % m
            flat = i % (n + 1) == n
            bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i])).material_index = glass if sect[k][4] and flat else wall
    bm.faces.new(list(reversed(rings[0]))).material_index = wall
    bm.faces.new(rings[-1]).material_index = wall


def extrude_x(bm, yz, x0, x1, side_mat, edge_mats):
    """(y, z) cokgenini X boyunca kati govde yapar; her kenar icin ayri malzeme (edge_mats[i]: i -> i+1 kenari)."""
    tmp = bmesh.new()
    a, b = [tmp.verts.new((x0, y, z)) for y, z in yz], [tmp.verts.new((x1, y, z)) for y, z in yz]
    fs = [tmp.faces.new(a), tmp.faces.new(list(reversed(b)))]
    for f in fs:
        f.material_index = side_mat
    for i in range(len(yz)):
        j = (i + 1) % len(yz)
        tmp.faces.new((a[i], b[i], b[j], a[j])).material_index = edge_mats[i]
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    bmesh.ops.triangulate(tmp, faces=fs)
    GT._merge_bmesh(bm, tmp)
    tmp.free()


def shutter(bm, x, y0, y1, z0, z1, m_slat, m_line, m_frame, m_tape, m_latch, pitch=.075):
    """Aluminyum panjur kapak (yan yuzde, x = yuzey): cerceve, lamel cizgileri, alt tutamak cubugu ve kilitler."""
    s, box = (1 if x > 0 else -1), GT.bm_add_box_clean
    yc, w, zc, h = (y0 + y1) / 2, y1 - y0, (z0 + z1) / 2, z1 - z0
    box(bm, (x, yc, zc), (.012, w, h), m_slat)
    for y in (y0, y1):
        box(bm, (x + s * .006, y, zc), (.026, .035, h + .035), m_frame)
    for z in (z0, z1):
        box(bm, (x + s * .006, yc, z), (.026, w, .035), m_frame)
    n = int((h - .16) / pitch)
    for i in range(1, n + 1):
        z = z1 - i * (h - .13) / (n + 1)
        face(bm, [(x + s * .0068, y0 + .018, z - .005), (x + s * .0068, y1 - .018, z - .005), (x + s * .0068, y1 - .018, z + .005), (x + s * .0068, y0 + .018, z + .005)], m_line, (s, 0, 0))
    box(bm, (x + s * .010, yc, z0 + .085), (.022, w - .05, .055), m_tape)
    for k in (.2, .8):
        box(bm, (x + s * .018, y0 + w * k, z0 + .045), (.030, .07, .035), m_latch)


def tape_x(bm, x, y0, y1, z, h, mat):
    """Yan yuzde ince reflektif bant (tek yuz)."""
    s = 1 if x > 0 else -1
    face(bm, [(x, y0, z - h / 2), (x, y1, z - h / 2), (x, y1, z + h / 2), (x, y0, z + h / 2)], mat, (s, 0, 0))


def cab_livery(cab, col, mats, mat, z, h, y_back=-1.485):
    """Kabin yanlarina bant: govdeyle ve (acilan) yolcu kapisiyla ayni mesh'e katilir, ek cizim yuku kapi basina birdir."""
    for ob in (cab, bpy.data.objects.get("Cab_Door_R")):
        if ob is None:
            continue
        bm = bmesh.new()
        if ob is cab:
            tape_x(bm, 1.1625, -3.33, y_back, z, h, 0)
            tape_x(bm, -1.1625, -1.79, y_back, z, h, 0)
        else:
            tape_x(bm, -1.1625, -3.33, -1.81, z, h, 0)
        o = GT.create_mesh_object("_livery", bm, [mats[mat]], col=col, recalc_normals=False)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True); ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.join()


def add_wheels(col, root, wm, y_front, y_rear, R, xf=1.02, xr=.94):
    """SteerPivot_FL/FR > Wheel_FL/FR ve cift arka tekerlekler."""
    import wheels as W
    for s, sx in (("L", 1), ("R", -1)):
        piv = bpy.data.objects.new(f"SteerPivot_F{s}", None)
        piv.location = (sx * xf, y_front, R)
        col.objects.link(piv)
        GT._parent_keep_world(piv, root)
        for name, fn, x, y, par in ((f"Wheel_F{s}", W.front_wheel, xf, y_front, piv), (f"Wheel_R{s}", W.dual_wheel, xr, y_rear, root)):
            bw = bmesh.new()
            fn(bw, sx, 0, 1, R)
            o = GT.create_mesh_object(name, bw, wm, smooth_angle=35.0, col=col)
            o.location = (sx * x, y, R)
            GT._parent_keep_world(o, par)


def export(col, path):
    bpy.ops.object.select_all(action='DESELECT')
    for o in col.objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True)
    print("EXPORTED:", path)
