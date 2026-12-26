"""
770 litrelik mavi, tekerlekli belediye cop konteyneri (Three.js / glTF 2.0 icin, Blender 5.x).

Eksenler: X = genislik, yukari +Z, tarak kenari (kaldiricinin tuttugu yuz) -Y, kapak mentesesi +Y. Zemin Z=0.
Oyunda (glTF, Y yukari): tarak kenari +Z, mentese -Z. js/world.js buildFullDumpsters bu dugumleri kullanir:
  Bin_Body         govde (plastik + galvaniz iki parca)
  Bin_Lid          kapak; orijini mentesede, rotation.x eksi = acilir
  Bin_Trash        tasan coper (dolu konteynerde gorunur)
  Bin_Wheel        tek teker, orijini aksta; oyun dort koseye koyar (WHEEL_X, WHEEL_Y)

  blender -b --factory-startup -P blender/build_trash_container.py [-- --resimsiz]
"""
import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_garbage_truck as GT
import wheels as W

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSET_DIR = os.path.join(ROOT_DIR, "assets", "container")
os.makedirs(ASSET_DIR, exist_ok=True)

box, tube, pipe = GT.bm_add_box_clean, GT.bm_add_tube_between, GT.bm_add_polyline_tube

# Boyalar: (renk, malzeme). Renk kose rengine yazilir; malzeme sayisi 3'te kalir.
PLASTIC, STEEL, DETAIL = range(3)
PAL = {n: i for i, n in enumerate(["blue", "blue2", "inner", "label", "steel", "bolt", "rubber", "hub", "red", "bagK", "bagW", "bagG", "knot", "card", "card2", "bottle"])}
HEX = {"blue": ("#2270CE", PLASTIC), "blue2": ("#195AAE", PLASTIC), "inner": ("#0D3266", PLASTIC), "label": ("#FFFFFF", PLASTIC),
       "steel": ("#C3C9CE", STEEL), "bolt": ("#8E959B", STEEL), "rubber": ("#1B1C1F", DETAIL), "hub": ("#6D737A", DETAIL), "red": ("#B3241C", DETAIL),
       "bagK": ("#1C1E22", DETAIL), "bagW": ("#C9CDD0", DETAIL), "bagG": ("#2E6B45", DETAIL), "knot": ("#33363B", DETAIL),
       "card": ("#A77E50", DETAIL), "card2": ("#8C6740", DETAIL), "bottle": ("#7FB7C9", DETAIL)}
NAMES = list(PAL)

HINGE = Vector((0, 0.47, 1.11))
WHEEL_X, WHEEL_Y, WHEEL_R = 0.47, 0.30, 0.105
Z0, Z1 = 0.235, 1.00                    # govdenin alt ve ust yuksekligi (yaka haric)


def half(z):
    """Govde disinin yari genislik/derinligi (yukari dogru acilir)."""
    t = (z - Z0) / (Z1 - Z0)
    return 0.550 + 0.058 * t, 0.355 + 0.070 * t


def rrect(hx, hy, r, z, n=3, cy=0.0):
    out = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(n):
            a = math.radians(a0 + 90 * k / (n - 1))
            out.append((sx * (hx - r) + math.cos(a) * r, cy + sy * (hy - r) + math.sin(a) * r, z))
    return out


def loft(bm, loops, mats, cap0=True, cap1=True):
    rings = [[bm.verts.new(p) for p in L] for L in loops]
    n = len(rings[0])
    for i, m in enumerate(mats):
        for j in range(n):
            bm.faces.new((rings[i][j], rings[i][(j + 1) % n], rings[i + 1][(j + 1) % n], rings[i + 1][j])).material_index = m
    if cap0:
        bm.faces.new(rings[0][::-1]).material_index = mats[0]
    if cap1:
        bm.faces.new(rings[-1]).material_index = mats[-1]


def hexa(bm, a, b, m):
    """Iki dortgen (ayni sirada) arasinda kapali kutu."""
    p, q = [bm.verts.new(v) for v in a], [bm.verts.new(v) for v in b]
    for f in [p[::-1], q] + [(p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i]) for i in range(4)]:
        bm.faces.new(f).material_index = m


def build_body():
    bm = bmesh.new()
    B, B2, IN, ST, BO = (PAL[k] for k in ("blue", "blue2", "inner", "steel", "bolt"))
    (x0, y0), (x1, y1) = half(Z0), half(Z1)
    # Kabuk: taban pahi > duvar > yaka alti > yaka > ic duvar > ic taban (tek kapali yuzey)
    loft(bm, [rrect(x0 - .05, y0 - .05, .06, Z0 - .022), rrect(x0, y0, .09, Z0 + .03), rrect(x1, y1, .095, Z1 - .02),
              rrect(x1 + .055, y1 + .050, .06, Z1), rrect(x1 + .062, y1 + .057, .06, Z1 + .085), rrect(x1 + .050, y1 + .045, .055, Z1 + .095),
              rrect(x1 - .012, y1 - .012, .085, Z1 + .095), rrect(x1 - .022, y1 - .022, .085, Z1 - .02), rrect(x0 - .012, y0 - .012, .08, Z0 + .05)],
         [B2, B, B2, B, B, B, IN, IN])
    # On ve arka yuzde hafif kabarik orta pano
    for s in (-1, 1):
        a, b = half(Z0 + .055), half(Z1 - .045)
        t = .010
        lo = [(-.30, s * (a[1] - .004), Z0 + .055), (.30, s * (a[1] - .004), Z0 + .055), (.315, s * (b[1] - .004), Z1 - .045), (-.315, s * (b[1] - .004), Z1 - .045)]
        hi = [(-.285, s * (a[1] + t), Z0 + .072), (.285, s * (a[1] + t), Z0 + .072), (.300, s * (b[1] + t), Z1 - .062), (-.300, s * (b[1] + t), Z1 - .062)]
        hexa(bm, lo, hi, B)
    # Yaka altindaki ucgen destekler
    def gusset(cx, cy, nx, ny):
        h, w = .105, .009
        ex, ey = (-ny * w, nx * w)
        tri = [(cx - nx * .006, cy - ny * .006, Z1 + .002), (cx + nx * .046, cy + ny * .046, Z1 + .002), (cx - nx * .012, cy - ny * .012, Z1 - h)]
        p = [[bm.verts.new((x + s * ex, y + s * ey, z)) for x, y, z in tri] for s in (-1, 1)]
        bm.faces.new(p[0][::-1]).material_index = B2
        bm.faces.new(p[1]).material_index = B2
        for i, j in ((1, 2), (2, 0)):
            bm.faces.new((p[0][i], p[0][j], p[1][j], p[1][i])).material_index = B2
    for k in range(7):
        x = -.48 + .16 * k
        gusset(x, -y1, 0, -1)
        gusset(x, y1, 0, 1)
    for s in (-1, 1):
        for y in (-.26, -.09, .09, .26):
            gusset(s * x1, y, s, 0)
    # Tarak kenari: on yakanin altina inen dudak (kaldirici buraya girer)
    box(bm, (0, -(y1 + .056), Z1 - .012), (2 * x1 - .06, .012, .05), B2)
    # Koselerdeki ici bos kulaklar (kapak mentesesi ve istif yuvasi)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy, z = sx * (x1 - .025), sy * (y1 + .083), Z1 + .050
            for dx, dz, w, h in ((0, .034, .13, .014), (0, -.034, .13, .014), (.058, 0, .014, .054), (-.058, 0, .014, .054)):
                box(bm, (cx + dx, cy, z + dz), (w, .060, h), B)
            box(bm, (cx, cy - sy * .024, z), (.11, .008, .058), PAL["inner"])
    # Yan tutma kollari: alti sivri galvaniz plaka + U boru
    for s in (-1, 1):
        def P(y, z, o):
            return (s * (half(z)[0] + o), y, z)
        out = [(-.125, .845), (.125, .845), (.125, .755), (.048, .655), (-.048, .655), (-.125, .755)]
        lo, hi = [bm.verts.new(P(y, z, -.004)) for y, z in out], [bm.verts.new(P(y, z, .007)) for y, z in out]
        bm.faces.new(hi if s > 0 else hi[::-1]).material_index = ST
        for i in range(6):
            j = (i + 1) % 6
            bm.faces.new((lo[i], lo[j], hi[j], hi[i])).material_index = ST
        pipe(bm, [P(-.092, .800, .004), P(-.092, .803, .052), P(-.074, .804, .066), P(.074, .804, .066), P(.092, .803, .052), P(.092, .800, .004)], .0105, 6, ST)
        for y, z in ((-.105, .825), (.105, .825), (-.105, .770), (.105, .770), (0, .675)):
            tube(bm, P(y, z, .006), P(y, z, .013), .009, 5, BO)
    # Arkada itme borusu + kapak mili
    pipe(bm, [(-.50, .455, 1.045), (-.47, .545, 1.055), (.47, .545, 1.055), (.50, .455, 1.045)], .013, 6, ST)
    tube(bm, (-.585, HINGE.y, HINGE.z), (.585, HINGE.y, HINGE.z), .009, 6, ST)
    # Tekerlek catallari, plakalari ve alt baglanti cubuklari
    for sx in (-1, 1):
        for sy in (-1, 1):
            wx, wy = sx * WHEEL_X, sy * WHEEL_Y
            box(bm, (wx, wy, .232), (.110, .100, .010), ST)
            tube(bm, (wx, wy, .222), (wx, wy, .240), .040, 8, PAL["red"])
            for c in (-1, 1):
                x = wx + c * .036
                hexa(bm, [(x - .003, wy - .045, .228), (x - .003, wy + .045, .228), (x - .003, wy + .020, .092), (x - .003, wy - .020, .092)],
                     [(x + .003, wy - .045, .228), (x + .003, wy + .045, .228), (x + .003, wy + .020, .092), (x + .003, wy - .020, .092)], ST)
            tube(bm, (wx - .045, wy, WHEEL_R), (wx + .045, wy, WHEEL_R), .011, 6, BO)
            if sy < 0:                                                                                      # frenli on tekerler
                box(bm, (wx, wy - .092, .195), (.050, .085, .010), PAL["rubber"], (math.radians(14), 0, 0))
        tube(bm, (sx * WHEEL_X, -WHEEL_Y + .05, .222), (sx * WHEEL_X, WHEEL_Y - .05, .222), .009, 5, ST)
    # Etiket: UV'si oyundaki kucuk dokuya acilir
    a, b = half(.55)[1] + .0125, half(.80)[1] + .0125
    hexa(bm, [(.17, -a + .004, .56), (-.17, -a + .004, .56), (-.17, -b + .004, .80), (.17, -b + .004, .80)],
         [(.17, -a, .56), (-.17, -a, .56), (-.17, -b, .80), (.17, -b, .80)], PAL["label"])
    return bm


def build_lid():
    """Orijin = mentese; kapak -Y'ye uzanir."""
    bm = bmesh.new()
    B, B2 = PAL["blue"], PAL["blue2"]
    cy, hx, hy = -.475, .655, .490
    n = 3
    loft(bm, [rrect(hx - .03, hy - .03, .05, .004, n, cy), rrect(hx, hy, .06, -.012, n, cy), rrect(hx + .004, hy + .004, .06, .026, n, cy), rrect(hx - .020, hy - .020, .06, .044, n, cy),
              rrect(hx - .105, hy - .095, .07, .058, n, cy), rrect(hx - .150, hy - .140, .07, .082, n, cy)], [PAL["inner"], B2, B, B, B], cap0=True)
    # Ustte uc kabarik kusak (suyu akitan bombeler)
    for x, w in ((-.335, .105), (0, .155), (.335, .105)):
        loft(bm, [rrect(w, .375, .035, .050, 2, cy + .015), rrect(w - .012, .360, .035, .097, 2, cy + .015), rrect(w - .040, .325, .03, .106, 2, cy + .015)], [B, B], cap0=False)
        for L in list(bm.verts)[-24:]:                                                                     # sekil: kusaklar duvardan disari tasinca kapak yuvarlanir
            L.co.x += x
    # On kenarda iki tutma agzi
    for x in (-.33, .33):
        box(bm, (x, cy - hy + .010, .040), (.200, .060, .034), B)
        box(bm, (x, cy - hy - .0205, .040), (.150, .004, .016), PAL["inner"])
    # Mentese yuvalari
    for x in (-.50, -.17, .17, .50):
        tube(bm, (x - .045, 0, 0), (x + .045, 0, 0), .020, 8, B2)
        box(bm, (x, -.020, .010), (.080, .045, .026), B2)
    return bm


def bag(bm, c, r, m, rnd, squash=.82):
    res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    ph = [rnd.uniform(0, 6.28) for _ in range(4)]
    for v in res["verts"]:
        d = v.co.normalized()
        k = 1 + .07 * math.sin(d.x * 6 + ph[0]) * math.sin(d.y * 5 + ph[1]) + .06 * math.sin(d.z * 7 + d.x * 4 + ph[2])
        up = max(0, d.z)
        k *= 1 - .16 * up ** 3
        v.co = Vector(c) + Vector((d.x * r * k, d.y * r * k, d.z * r * k * squash))
    for f in {f for v in res["verts"] for f in v.link_faces}:
        f.material_index = PAL[m]
    top = Vector(c) + Vector((0, 0, r * squash * .80))
    res = bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=r * .15, radius2=r * .30, depth=r * .36)
    for v in res["verts"]:
        v.co = Vector((v.co.x * rnd.uniform(.7, 1.2), v.co.y * rnd.uniform(.7, 1.2), v.co.z)) + top + Vector((0, 0, r * .10))
    for f in {f for v in res["verts"] for f in v.link_faces}:
        f.material_index = PAL["knot"] if m == "bagK" else PAL[m]


def build_trash():
    """Kapak 0.34 rad aralikken altina sigar: kapagin alti = 1.11 + 0.35 * (menteseye uzaklik)."""
    bm = bmesh.new()
    rnd = random.Random(7)
    for c, r, m in (((-.36, -.20, 1.05), .200, "bagK"), ((-.02, -.24, 1.07), .205, "bagW"), ((.36, -.19, 1.04), .195, "bagK"),
                    ((-.20, .10, .98), .200, "bagG"), ((.20, .11, .97), .205, "bagK"), ((.46, .10, .96), .13, "bagW"), ((-.46, .12, .96), .14, "bagK")):
        bag(bm, c, r, m, rnd)
    box(bm, (.175, -.335, 1.165), (.235, .165, .150), PAL["card"], (.28, .16, .34))
    box(bm, (.175, -.335, 1.165), (.239, .034, .154), PAL["card2"], (.28, .16, .34))
    box(bm, (-.21, -.375, 1.145), (.230, .195, .032), PAL["card"], (.55, -.12, -.30))
    tube(bm, (-.52, -.30, 1.075), (-.42, -.41, 1.15), .032, 7, PAL["bottle"])
    tube(bm, (-.42, -.41, 1.15), (-.395, -.437, 1.17), .013, 5, PAL["red"])
    return bm


def build_wheel():
    bm = bmesh.new()
    R, w = WHEEL_R, .021
    W.lathe(bm, [(-w * .8, .064), (-w, R - .012), (-w * .5, R), (w * .5, R), (w, R - .012), (w * .8, .064)], 14, PAL["rubber"], 1)
    for s in (-1, 1):                                                           # gobek diski
        ring = W.lathe(bm, [(s * w * .8, .064), (s * w * .3, .050), (s * w * 1.05, .024)], 14, PAL["hub"], 1)
        bm.faces.new([r[-1] for r in ring][::s]).material_index = PAL["hub"]
    return bm


def shade(name, co, tone):
    """Kose rengine yazilan golge: zemine yakin, yaka alti ve ic kisim koyulasir."""
    if name == "Bin_Body":
        if tone == "inner":
            return .30 + .70 * max(0, min(1, (co.z - .70) / .38))
        g = .66 + .34 * max(0, min(1, (co.z - .15) / .45))
        if tone in ("blue", "blue2") and .86 < co.z < Z1 + .001:
            g *= .84 if abs(co.y) < half(co.z)[1] + .02 and abs(co.x) < half(co.z)[0] + .02 else .92
        return g
    if name == "Bin_Trash":
        return .42 + .58 * max(0, min(1, (co.z - .92) / .24))
    if name == "Bin_Lid" and tone != "inner":
        return .90 + .10 * max(0, min(1, co.z / .08))
    return 1.0


def paint(name, bm):
    """material_index (boya) -> kose rengi + gercek malzeme; etiketin UV'si."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    col = bm.loops.layers.float_color.new("Col")
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        tone = NAMES[f.material_index]
        hexc, mat = HEX[tone]
        c = GT._hex_to_rgba(hexc)
        for L in f.loops:
            k = shade(name, L.vert.co, tone)
            L[col] = (c[0] * k, c[1] * k, c[2] * k, 1)
            if tone == "label":
                L[uv].uv = (.25 + .75 * (L.vert.co.x + .17) / .34, (L.vert.co.z - .56) / .24)
            else:
                L[uv].uv = (.06, .5)
        f.material_index = mat


def main():
    GT.clear_scene()
    sc = bpy.context.scene
    mats = []
    for n, rough, metal in (("Mat_Bin_Plastic", .42, 0), ("Mat_Bin_Steel", .34, .85), ("Mat_Bin_Detail", .78, 0)):
        m = bpy.data.materials.new(n)
        m.use_nodes = True
        m.use_backface_culling = True
        nt = m.node_tree
        b = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')
        b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = rough, metal
        a = nt.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "Col"
        nt.links.new(a.outputs[0], b.inputs["Base Color"])
        mats.append(m)
    objs = {}
    for name, bm, origin in (("Bin_Body", build_body(), (0, 0, 0)), ("Bin_Lid", build_lid(), HINGE), ("Bin_Trash", build_trash(), (0, 0, 0)), ("Bin_Wheel", build_wheel(), (0, 0, 0))):
        paint(name, bm)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        for m in mats:
            me.materials.append(m)
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(60 if name == "Bin_Trash" else 38))
        me.color_attributes.active_color = me.color_attributes["Col"]
        o = bpy.data.objects.new(name, me)
        o.location = origin
        sc.collection.objects.link(o)
        objs[name] = o
        print("%-10s ucgen=%d malzeme=%s" % (name, sum(len(p.vertices) - 2 for p in me.polygons), sorted({p.material_index for p in me.polygons})))
    bpy.ops.object.select_all(action='SELECT')
    path = os.path.join(ASSET_DIR, "trash_container.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_materials='EXPORT',
                              export_normals=True, export_texcoords=True, export_vertex_color='MATERIAL', export_all_vertex_colors=False,
                              export_active_vertex_color_when_no_material=False, export_animations=False, export_extras=False)
    print("GLB", os.path.getsize(path) // 1024, "KB")

    # .blend ve onizleme: tekerler yerinde, kapak dolu durusunda
    wh = objs["Bin_Wheel"]
    for i, (sx, sy) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        o = wh if i == 0 else bpy.data.objects.new("Bin_Wheel_%d" % i, wh.data)
        if i:
            sc.collection.objects.link(o)
        o.location = (sx * WHEEL_X, sy * WHEEL_Y, WHEEL_R)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ASSET_DIR, "trash_container.blend"))
    if "--resimsiz" in sys.argv:
        return
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.80, .84, .88, 1)
    sc.world = w
    for e, r in ((3.0, (-.75, .45, .2)), (1.0, (.9, -.5, 0))):
        ld = bpy.data.lights.new("s", 'SUN')
        ld.energy = e
        lo = bpy.data.objects.new("s", ld)
        lo.rotation_euler = r
        sc.collection.objects.link(lo)
    bpy.ops.mesh.primitive_plane_add(size=30)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 24
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x, sc.render.resolution_y = 760, 700
    for nme, loc, lid, full in (("kapali", (2.6, -3.4, 1.75), 0, False), ("dolu", (-2.4, -3.3, 2.0), -.34, True), ("arka", (2.3, 3.4, 1.7), 0, False), ("acik", (1.5, -2.6, 2.9), -1.6, False)):
        objs["Bin_Lid"].rotation_euler.x = lid
        objs["Bin_Trash"].hide_render = not full
        cam.location = loc
        cam.data.lens = 62
        cam.rotation_euler = (Vector((0, 0, .66)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(ASSET_DIR, "preview_%s.png" % nme)
        bpy.ops.render.render(write_still=True)
    print("CONTAINER OK")


main()
