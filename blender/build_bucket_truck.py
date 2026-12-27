"""
Sepetli platform (sokak aydinlatma bakim araci): doner kule, camli operator kabini, teleskopik ana bom, katlanir ust bom,
yandan asili korkuluklu sepet, dort hidrolik denge ayagi.
Calistir: blender -b --factory-startup -P blender/build_bucket_truck.py
Cikti: assets/bucket/bucket_truck.glb

Hareketli dugum zinciri (oyunda js/extra-vehicles.js cozer; park halinde butun donusler 0):
  Bucket_Turret (dikey) > Bucket_Boom1 (yukari) > Bucket_Boom1_Ext (teleskop, kayar) > Bucket_Boom2 (dirsek) > Bucket_Basket (hep yatay)
  Bucket_Cyl (kulede) ve Bucket_Rod (ana bomda) hidrolik silindirin iki yarisi: her zaman birbirine bakar.
  Bucket_Feet: dort ayagin pabuclari, asagi iner.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_garbage_truck as GT
import bodykit as K

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "bucket")
os.makedirs(OUT_DIR, exist_ok=True)

box, cyl, tube, prof_x, poly = GT.bm_add_box_clean, GT.bm_add_cyl, GT.bm_add_tube_between, GT.bm_add_extruded_profile_x, GT.bm_add_polyline_tube
Y_FRONT, Y_REAR, R = -2.25, 1.55, 0.50
TY, TZ = -.10, 1.10                       # kule ekseni
BX = -.30                                 # ana bomun yanal yeri
P1 = (BX, -.35, 2.05)                     # ana bom mafsali
P2 = (0.0, 2.90, 2.05)                    # dirsek
P3 = (.12, .70, 2.05)                     # sepet mafsali
CA, CB = (BX, -.05, 1.50), (BX, .90, 1.89)     # silindirin kule ve bom ucu
SX, SY, FLOOR = .61, .70, 1.22            # sepet merkezi ve tabani


def main():
    GT.clear_scene()
    col = GT.ensure_collection("BucketTruck")
    GT.CAB_DEPT = "FEN İŞLERİ"
    g, P = GT.setup_materials(), GT._make_pbr_mat
    mats = [
        P("Mat_BoomPaint_Orange", "#D94411", metallic=0.08, roughness=0.34, coat=0.35),
        g["chassis"], g["alu"], g["cab_white"], g["chrome"],
        P("Mat_Pod_Glass", "#0B151B", roughness=0.06, alpha=0.46),
        P("Mat_Tape_Yellow", "#F5BE0B", roughness=0.30),
        P("Mat_Trim_Black", "#121417", roughness=0.45),
        g["light_red"], g["light_amber"], g["light_white"],
        P("Mat_Amber_Beacon", "#FF8F00", roughness=0.16, emission_hex="#FF8F00", emission_strength=1.8),
        P("Mat_Tape_White", "#F1F5F9", roughness=0.25),
        P("Mat_Tape_Red", "#D6201B", roughness=0.28),
        P("Mat_Hose_Rubber", "#17191C", roughness=0.80),
        P("Mat_Wood", "#9C7646", roughness=0.85),
        P("Mat_Cone_Orange", "#F2600C", roughness=0.45),
    ]
    ORG, DARK, ALU, WHITE, CHR, GLASS, YEL, BLK, RED, AMB, WHT, BCN, TW, TR, HOSE, WOOD, CONE = range(len(mats))
    make = lambda name, bm, o=(0, 0, 0): GT.create_mesh_object(name, bm, mats, origin=o, smooth_angle=35.0, col=col, recalc_normals=False)
    M = dict(dark=DARK, alu=ALU, red=RED, amber=AMB, white=WHT, refl=TR)
    text = GT._bm_add_text

    # ================= 1. KABIN =================
    cab = GT.build_cab(g, col, door=True)
    bm = bmesh.new()
    K.lightbar(bm, 0, -2.50, 2.955, .62, DARK, BCN, TW)
    GT._parent_keep_world(make("Cab_Beacon_Bar", bm), cab)

    # ================= 2. SASI + SAC KASA =================
    bm = bmesh.new()
    K.truck_chassis(bm, M, Y_REAR, 3.06, guard=(-.94, .74))
    K.tail_lamps(bm, M, 3.10, .80)
    box(bm, (0, 3.07, .80), (1.24, .04, .18), DARK, bevel=.01)
    K.beam(bm, 0, [(3.06, .50, 1.10, .065), (3.16, .50, 1.10, .065)], DARK, r=.02)
    K.stripes(bm, (1.08, 3.162, .445), (-2.16, 0, 0), (0, 0, .11), 9, (TR, TW), (0, 1, 0))
    for sx in (-1, 1):
        box(bm, (sx * .62, 3.03, .64), (.08, .10, .30), DARK)
    # kasa tabani: kenar profili + baklava sac
    K.bed_frame(bm, -1.32, 3.06, 1.035, 1.16, .05, DARK, Y_REAR)
    K.bed_tape(bm, -1.15, 2.87, 1.035, 1.163, (TW, TR), Y_REAR)
    box(bm, (0, .87, 1.092), (2.22, 4.30, .018), ALU)
    # alcak yan kapaklar: dik kaburga, mandal, reflektif bant
    bays = [(-1.02, .28), (.32, 1.50), (1.54, 2.76)]
    for sx in (-1, 1):
        for y0, y1 in bays:
            yc, w = (y0 + y1) / 2, y1 - y0
            K.beam(bm, sx * 1.145, [(y0, 1.235, .018, .135), (y1, 1.235, .018, .135)], ORG, r=.012, n=1)
            n = 4
            for k in range(n):
                box(bm, (sx * 1.167, y0 + w * (k + .5) / n, 1.235), (.014, .035, .22), ORG)
            box(bm, (sx * 1.165, yc, 1.355), (.018, w - .02, .022), ORG)
            for dy in (-w / 2 + .12, w / 2 - .12):
                box(bm, (sx * 1.176, yc + dy, 1.16), (.014, .05, .07), ALU, bevel=.004)
        for y in (.30, 1.52):
            box(bm, (sx * 1.145, y, 1.23), (.05, .04, .28), DARK)
    K.beam(bm, 0, [(3.005, 1.235, 1.02, .135), (3.04, 1.235, 1.02, .135)], ORG, r=.012, n=1)
    # kabin arkasi koruma cercevesi + iki parca aluminyum merdiven
    for x in (-.98, 0, .98):
        tube(bm, (x, -1.34, 1.08), (x, -1.34, 1.98), .024, 8, BLK)
    for z in (1.55, 1.98):
        tube(bm, (-.98, -1.34, z), (.98, -1.34, z), .024, 8, BLK)
    # denge ayaklari: govdeden gecen kiris + orange dikme, serit
    for y in (-1.17, 2.91):
        box(bm, (0, y, .88), (2.20, .15, .15), DARK, bevel=.012)
        for sx in (-1, 1):
            K.pillow(bm, sx * 1.115, y, .50, 1.42, .072, .085, .02, ORG, edge=.02, n=2)
            K.stripes(bm, (sx * 1.1885, y - sx * .062, .56), (0, sx * .124, 0), (0, 0, .40), 3, (TR, TW), (sx, 0, 0), slant=.35)
            box(bm, (sx * 1.115, y, 1.44), (.10, .10, .05), BLK, bevel=.012)
            poly(bm, [(sx * 1.08, y - .06, 1.40), (sx * 1.00, y - .10, 1.30), (sx * .96, y - .08, 1.10)], .011, segments=6, mat_idx=HOSE)
    # kasadaki malzeme: takim sandigi, kablo makarasi, dubalar
    K.pillow(bm, -.80, 1.02, 1.10, 1.50, .26, .52, .03, ALU, edge=.02, n=1)
    box(bm, (-.80, 1.02, 1.42), (.53, 1.05, .012), DARK)
    for y in (.75, 1.29):
        box(bm, (-.532, y, 1.40), (.016, .07, .08), CHR, bevel=.004)
    for dx in (-.19, .19):
        cyl(bm, (.62 + dx, 2.18, 1.44), .34, .035, segments=22, axis='X', mat_idx=WOOD)
    cyl(bm, (.62, 2.18, 1.44), .24, .34, segments=18, axis='X', mat_idx=HOSE)
    cyl(bm, (.62, 2.18, 1.44), .05, .44, segments=8, axis='X', mat_idx=DARK)
    for y in (1.86, 2.50):
        box(bm, (.62, y, 1.13), (.46, .07, .06), WOOD)
    for k in range(3):
        z = 1.11 + k * .085
        box(bm, (-.86, 2.52, z), (.27, .27, .02), BLK)
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, segments=14, radius1=.105, radius2=.024, depth=.42)
        bmesh.ops.translate(tmp, verts=tmp.verts, vec=(-.86, 2.52, z + .22))
        for f in tmp.faces:
            f.material_index = CONE
        GT._merge_bmesh(bm, tmp); tmp.free()
    cyl(bm, (-.86, 2.52, 1.555), .056, .075, segments=14, mat_idx=TW)
    # sepete cikis basamagi (sol yan, sepetin hizasi): JS adim noktalari js/extra-vehicles.js BASKET_STEPS ile ayni
    for y in (.44, .76):
        poly(bm, [(1.13, y, 1.06), (1.215, y, 1.02), (1.215, y, .46)], .016, segments=6, mat_idx=ALU)
    for z in (.50, .80):
        box(bm, (1.215, .60, z), (.075, .34, .026), ALU, bevel=.005)
    # bom yastigi
    for dx in (-.14, .14):
        tube(bm, (BX + dx * 1.6, 2.20, 1.10), (BX + dx, 2.20, 1.84), .032, 8, BLK)
    box(bm, (BX, 2.20, 1.50), (.36, .04, .05), BLK)
    box(bm, (BX, 2.20, 1.86), (.36, .14, .04), HOSE, bevel=.01)
    for dx in (-.165, .165):
        box(bm, (BX + dx, 2.20, 1.92), (.03, .12, .12), BLK)
    deck = make("Bucket_Deck", bm)
    bm = bmesh.new()
    K.rear_fenders(bm, M, Y_REAR)
    fenders = make("Rear_Fenders", bm, (0, Y_REAR, R))

    bm = bmesh.new()
    for y in (-1.17, 2.91):
        for sx in (-1, 1):
            cyl(bm, (sx * 1.115, y, .70), .042, .56, segments=12, mat_idx=CHR)
            cyl(bm, (sx * 1.115, y, .435), .055, .05, segments=12, mat_idx=DARK)
            cyl(bm, (sx * 1.115, y, .395), .15, .035, segments=16, mat_idx=DARK, bevel=.01)
    feet = make("Bucket_Feet", bm)

    # ================= 3. KULE + OPERATOR KABINI =================
    bm = bmesh.new()
    cyl(bm, (0, TY, 1.16), .50, .12, segments=28, mat_idx=DARK)
    cyl(bm, (0, TY, 1.235), .46, .05, segments=28, mat_idx=ALU)
    for k in range(14):
        a = 2 * math.pi * k / 14
        cyl(bm, (math.cos(a) * .42, TY + math.sin(a) * .42, 1.268), .018, .02, segments=6, mat_idx=DARK)
    K.pillow(bm, .06, TY, 1.26, 1.32, .72, .46, .10, ORG, edge=.012, n=2)
    for x in (BX - .19, BX + .19):                                   # yan plakalar
        prof_x(bm, [(TY - .44, 1.31), (TY + .42, 1.31), (TY + .30, 1.62), (TY - .02, 2.16), (TY - .16, 2.22), (TY - .34, 2.20), (TY - .43, 2.02)], x - .02, x + .02, mat_idx=ORG)
        cyl(bm, (x, P1[1], P1[2]), .085, .07, segments=16, axis='X', mat_idx=DARK)
        cyl(bm, (x, CA[1], CA[2]), .055, .06, segments=12, axis='X', mat_idx=DARK)
    box(bm, (BX, TY - .40, 1.62), (.36, .05, .56), ORG)
    cyl(bm, (BX, P1[1], P1[2]), .05, .50, segments=12, axis='X', mat_idx=CHR)
    poly(bm, [(BX - .24, TY + .30, 1.34), (BX - .26, TY + .12, 1.70), (BX - .25, P1[1] + .10, 2.02)], .016, segments=6, mat_idx=HOSE)
    # kabin: beyaz alt govde, dort yani cam, beyaz tavan
    cx, y0, y1 = .46, -.64, .20
    K.rounded_cab(bm, cx, 0, [(1.32, .33, y0 + .05, y1 - .02, 0), (1.37, .355, y0 + .01, y1, 0), (1.74, .36, y0 - .01, y1 + .01, 0), (1.78, .355, y0 - .01, y1 + .01, 1),
                              (2.50, .325, y0 + .09, y1 - .03, 0), (2.56, .345, y0 + .05, y1, 0), (2.62, .335, y0 + .06, y1 - .01, 0), (2.66, .27, y0 + .13, y1 - .08, 0)], .07, WHITE, GLASS)
    for sx in (-1, 1):
        K.stripes(bm, (cx + sx * .3625, -.22 - sx * .32, 1.47), (0, sx * .64, 0), (0, 0, .16), 5, (YEL, BLK), (sx, 0, 0))
    K.stripes(bm, (cx - .26, y0 - .007, 1.47), (.52, 0, 0), (0, 0, .16), 4, (YEL, BLK), (0, -1, 0))
    K.stripes(bm, (cx + .26, y1 + .009, 1.47), (-.52, 0, 0), (0, 0, .16), 4, (YEL, BLK), (0, 1, 0))
    box(bm, (cx, -.05, 1.46), (.36, .36, .10), BLK, bevel=.03)       # koltuk, kumanda kollari
    box(bm, (cx, .145, 1.78), (.34, .06, .56), BLK, bevel=.025)
    box(bm, (cx, -.46, 1.80), (.46, .14, .10), BLK, bevel=.02)
    for dx in (-.10, .10):
        tube(bm, (cx + dx, -.44, 1.84), (cx + dx, -.40, 1.98), .010, 6, CHR)
        cyl(bm, (cx + dx, -.395, 1.99), .02, .035, segments=8, mat_idx=BLK)
    cyl(bm, (cx, .05, 2.69), .055, .05, segments=12, mat_idx=DARK)
    cyl(bm, (cx, .05, 2.75), .048, .08, segments=12, mat_idx=BCN, bevel=.015)
    turret = make("Bucket_Turret", bm, (0, TY, TZ))

    # hidrolik silindir: govde kulede, mil bomda
    bm = bmesh.new()
    a, b = Vector(CA), Vector(CB)
    d = (b - a).normalized()
    tube(bm, a, a + d * .93, .070, 14, BLK)
    tube(bm, a + d * .90, a + d * .95, .080, 14, DARK)
    cyl_o = make("Bucket_Cyl", bm, CA)
    bm = bmesh.new()
    tube(bm, b, b - d * .90, .040, 12, CHR)
    cyl(bm, CB, .06, .16, segments=12, axis='X', mat_idx=DARK)
    rod_o = make("Bucket_Rod", bm, CB)

    # ================= 4. BOMLAR =================
    z = P1[2]
    bm = bmesh.new()
    K.beam(bm, BX, [(-.50, z - .01, .10, .11), (-.42, z, .125, .15), (.95, z, .130, .165), (2.42, z, .120, .145)], ORG, r=.035)
    K.beam(bm, BX, [(2.40, z, .135, .160), (2.52, z, .135, .160)], BLK, r=.035)
    for x in (BX - .10, BX + .10):
        prof_x(bm, [(.68, z - .15), (1.12, z - .15), (.98, z - .245), (.82, z - .245)], x - .012, x + .012, mat_idx=ORG)
    box(bm, (BX - .142, 1.05, z + .02), (.03, 2.50, .07), BLK, bevel=.008)               # hortum kanali
    for dz in (-.012, .012, .036):
        tube(bm, (BX - .165, -.22, z + dz), (BX - .165, 2.40, z + dz), .009, 5, HOSE)
    for sx in (-1, 1):
        side = lambda u, v, d_, s=sx: (BX + s * (.1295 + d_), 1.62 + s * u, z + .02 + v)
        if sx > 0:
            text(bm, "SEPETLİ PLATFORM", .10, WHITE, lambda u, v, d_: side(u, v, d_), spacing=1.05)
    boom1 = make("Bucket_Boom1", bm, P1)

    bm = bmesh.new()                                                                      # teleskop + dirsek catali
    K.beam(bm, BX, [(.55, z, .095, .115), (2.70, z, .095, .115)], ALU, r=.02)
    K.beam(bm, BX, [(2.62, z, .110, .130), (2.76, z, .120, .150), (3.02, z, .110, .130)], ORG, r=.035)
    cyl(bm, (BX / 2 + .01, P2[1], z), .155, .50, segments=20, axis='X', mat_idx=DARK, bevel=.015)
    for x in (BX - .125, .125):
        cyl(bm, (x, P2[1], z), .10, .02, segments=16, axis='X', mat_idx=ALU)
        cyl(bm, (x, P2[1], z), .04, .035, segments=8, axis='X', mat_idx=DARK)
    ext = make("Bucket_Boom1_Ext", bm, P1)

    bm = bmesh.new()
    K.beam(bm, 0, [(P2[1] + .10, z, .080, .11), (P2[1] - .15, z, .088, .125), (1.6, z, .080, .105), (P3[1] - .06, z, .065, .08)], ORG, r=.025)
    tube(bm, (0, P2[1] - .35, z + .15), (0, P2[1] - 1.05, z + .145), .035, 10, BLK)       # sepet dengeleme silindiri
    tube(bm, (0, P2[1] - 1.05, z + .145), (0, P3[1] + .32, z + .13), .020, 8, CHR)
    for y, dz in ((P2[1] - .35, .13), (P3[1] + .32, .115)):
        box(bm, (0, y, z + dz), (.07, .08, .08), DARK, bevel=.01)
    cyl(bm, (.03, P3[1], z), .085, .17, segments=16, axis='X', mat_idx=DARK, bevel=.01)
    boom2 = make("Bucket_Boom2", bm, P2)

    # ================= 5. SEPET =================
    bm = bmesh.new()
    hx, hy, f, top = .45, .40, FLOOR, FLOOR + 1.06
    K.pillow(bm, SX, SY, f - .05, f, hx, hy, .05, ALU, edge=.01, n=2)
    ring = lambda z_, g_=0.0: K.rring(SX, SY, z_, hx - g_, hy - g_, .06, 2)
    loop = ring(f + .02)
    # alt panel: disi turuncu, ici koyu
    for i in range(len(loop)):
        j = (i + 1) % len(loop)
        p, q = Vector(loop[i]), Vector(loop[j])
        mid = (p + q) / 2 - Vector((SX, SY, 0)); mid.z = 0
        up = Vector((0, 0, .34))
        K.face(bm, [p, q, q + up, p + up], ORG, mid)
        k = mid.normalized() * -.012
        K.face(bm, [p + k, q + k, q + up + k, p + up + k], DARK, -mid)
        K.face(bm, [p + up, q + up, q + up + k, p + up + k], ORG, (0, 0, 1))
    gx, g0, g1 = SX + hx, SY - .27, SY + .27                                              # dis (+X) kenarda kapi boslugu
    for zz, r in ((f + .36, .016), (f + .70, .015), (top, .021)):
        lp = ring(zz)
        for i in range(len(lp)):
            p, q = Vector(lp[i]), Vector(lp[(i + 1) % len(lp)])
            if zz > f + .5 and abs(p.x - gx) < .01 and abs(q.x - gx) < .01 and abs(p.y - q.y) > .4:
                a_, b_ = sorted((p, q), key=lambda v: v.y)
                tube(bm, a_, (gx, g0, zz), r, 6, ORG)
                tube(bm, (gx, g1, zz), b_, r, 6, ORG)
                continue
            tube(bm, p, q, r, 6, ORG)
    for y in (g0, g1):
        tube(bm, (gx, y, f + .34), (gx, y, top), .017, 8, ORG)
    for px, py in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        tube(bm, (SX + px * (hx - .018), SY + py * (hy - .018), f), (SX + px * (hx - .018), SY + py * (hy - .018), top), .020, 8, ORG)
    for px, py in ((0, -1), (0, 1)):
        tube(bm, (SX + px * hx, SY + py * hy, f + .34), (SX + px * hx, SY + py * hy, top), .014, 6, ORG)
    for s in (-1, 1):
        K.stripes(bm, (SX - s * .32, SY + s * (hy + .004), f + .12), (s * .64, 0, 0), (0, 0, .13), 5, (TR, TW), (0, s, 0))
    K.stripes(bm, (SX + hx + .004, SY - .28, f + .12), (0, .56, 0), (0, 0, .13), 4, (TR, TW), (1, 0, 0))
    # ic taraftaki baglanti: dikme + doner bas
    box(bm, (SX - hx - .012, SY, f + .50), (.055, .20, 1.02), BLK, bevel=.012)
    cyl(bm, (.135, P3[1], z), .10, .05, segments=16, axis='X', mat_idx=ALU)
    # kumanda kutusu, projektor, alet cantasi
    box(bm, (SX - .22, SY + hy - .02, top - .06), (.30, .17, .13), BLK, rot_euler=(.25, 0, 0), bevel=.015)
    for k, m in enumerate((RED, WHT, AMB)):
        cyl(bm, (SX - .30 + k * .08, SY + hy - .04, top + .012), .014, .02, segments=8, mat_idx=m)
    tube(bm, (SX + .36, SY - hy, top), (SX + .36, SY - hy, top + .12), .012, 6, BLK)
    box(bm, (SX + .36, SY - hy, top + .16), (.14, .07, .10), BLK, bevel=.012)
    box(bm, (SX + .36, SY - hy - .038, top + .16), (.11, .008, .075), WHT)
    K.pillow(bm, SX + .24, SY - .24, f + .005, f + .22, .15, .09, .03, YEL, edge=.02, n=1)
    basket = make("Bucket_Basket", bm, P3)
    bm = bmesh.new()                                                                      # sepet kapisi: mentese arka dikmede (+Y)
    e = .030
    for zz, r in ((f + .70, .015), (top, .021)):
        tube(bm, (gx, g0 + e, zz), (gx, g1 - e, zz), r, 6, YEL)
    for y in (g0 + e, g1 - e):
        tube(bm, (gx, y, f + .44), (gx, y, top), .015, 6, YEL)
    tube(bm, (gx, g0 + e, f + .44), (gx, g1 - e, f + .44), .014, 6, YEL)
    for zz in (f + .52, top - .08):
        cyl(bm, (gx, g1 - .012, zz), .026, .05, segments=8, mat_idx=BLK)
    box(bm, (gx + .02, g0 + .02, top - .10), (.03, .07, .05), BLK, bevel=.006)
    gate = make("Bucket_Gate", bm, (gx, g1, 0))

    # ================= 6. HIYERARSI, TEKERLEKLER =================
    root = bpy.data.objects.new("Bucket_Root", None)
    col.objects.link(root)
    for o, p in ((cab, root), (deck, root), (fenders, root), (feet, root), (turret, root), (cyl_o, turret), (boom1, turret), (rod_o, boom1), (ext, boom1), (boom2, ext), (basket, boom2), (gate, basket)):
        GT._parent_keep_world(o, p)
    K.add_wheels(col, root, [g["tire"], g["alu"]], Y_FRONT, Y_REAR, R)
    K.export(col, os.path.join(OUT_DIR, "bucket_truck.glb"))


if __name__ == "__main__":
    main()
