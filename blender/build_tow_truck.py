"""
Cekici (kayar kasali kurtarici): arkaya kayip yere kadar egilen platform, isikli on cerceve, elektrikli vinc,
arkada katlanir teker kaldirma kolu.
Calistir: blender -b --factory-startup -P blender/build_tow_truck.py
Cikti: assets/tow/tow_truck.glb

Hareketli dugum zinciri (park halinde butun donusler 0):
  Tow_Tilt (alt cerceve; arka mafsal etrafinda egilir) > Tow_Bed (platform; alt cerceve uzerinde arkaya kayar) > Tow_Hook (vinc kancasi)
  17 derece egim + 2,73 m kayma: platformun arka ucu yere deger.
  Tow_Cyl (sasede) ve Tow_Rod (alt cercevede): egim silindirlerinin iki yarisi, her zaman birbirine bakar.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_garbage_truck as GT
import bodykit as K

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "tow")
os.makedirs(OUT_DIR, exist_ok=True)

box, cyl, tube, prof_x, poly = GT.bm_add_box_clean, GT.bm_add_cyl, GT.bm_add_tube_between, GT.bm_add_extruded_profile_x, GT.bm_add_polyline_tube
Y_FRONT, Y_REAR, R = -2.25, 1.55, 0.46    # platform alcak kalsin diye tekerler digerlerinden 4 cm kucuk
HW = 1.19                                 # platformun yari eni
YA, YB = -1.24, 3.60                      # platformun on ve arka ucu
Z0, Z1 = 1.085, 1.20                      # platformun alti ve ustu
PV = (0.0, 2.70, 1.00)                    # egim mafsali
CA, CB = (0.0, .25, .70), (0.0, .90, 1.00)     # egim silindirinin sase ve cerceve ucu


def main():
    GT.clear_scene()
    col = GT.ensure_collection("TowTruck")
    GT.CAB_DEPT = "YOL YARDIM"
    g, P = GT.setup_materials(), GT._make_pbr_mat
    navy = P("Mat_Tow_Navy", "#143A73", roughness=0.32, coat=0.3)
    mats = [
        g["cab_white"], g["chassis"], g["alu"], navy, g["chrome"],
        P("Mat_Deck_Steel", "#4A4F56", metallic=0.45, roughness=0.62),
        P("Mat_Tape_Yellow", "#F5A60B", roughness=0.30),
        P("Mat_Trim_Black", "#121417", roughness=0.45),
        g["light_red"], g["light_amber"], g["light_white"],
        P("Mat_Amber_Beacon", "#FF8F00", roughness=0.16, emission_hex="#FF8F00", emission_strength=1.8),
        P("Mat_Tape_White", "#F1F5F9", roughness=0.25),
        P("Mat_Tape_Red", "#D6201B", roughness=0.28),
        P("Mat_Hose_Rubber", "#17191C", roughness=0.80),
    ]
    WHITE, DARK, ALU, NAVY, CHR, DECK, YEL, BLK, RED, AMB, LW, BCN, TW, TR, HOSE = range(len(mats))
    make = lambda name, bm, o=(0, 0, 0): GT.create_mesh_object(name, bm, mats, origin=o, smooth_angle=35.0, col=col, recalc_normals=False)
    M = dict(dark=DARK, alu=ALU, red=RED, amber=AMB, white=LW, refl=TR)
    text = GT._bm_add_text

    # ================= 1. KABIN =================
    g["green_dark"] = navy
    cab = GT.build_cab(g, col, door=True)
    K.cab_livery(cab, col, mats, YEL, 1.235, .050)
    K.cab_livery(cab, col, mats, NAVY, 1.290, .035)
    bm = bmesh.new()
    K.lightbar(bm, 0, -2.45, 2.955, .74, DARK, BCN, TW)
    GT._parent_keep_world(make("Cab_Beacon_Bar", bm), cab)

    # ================= 2. SASI =================
    bm = bmesh.new()
    K.truck_chassis(bm, M, Y_REAR, 2.80, guard=(-1.04, .74))
    for sx in (-1, 1):
        box(bm, (sx * .43, PV[1], .95), (.12, .20, .16), DARK, bevel=.02)                 # arka mafsal yatagi
        cyl(bm, (sx * .43, PV[1], PV[2]), .055, .16, segments=14, axis='X', mat_idx=CHR)
        box(bm, (sx * .30, CA[1], CA[2]), (.10, .12, .12), DARK, bevel=.015)
        for y in (-1.05, .95):                                                            # cercevenin oturdugu takozlar
            box(bm, (sx * .50, y, .985), (.10, .16, .05), HOSE)
    # yan takim dolabi (tekerin arkasi) + kumanda kollari (sol)
    for sx in (-1, 1):
        K.pillow(bm, sx * .93, 2.42, .50, .98, .20, .25, .02, WHITE, edge=.015, n=1)
        box(bm, (sx * 1.133, 2.42, .74), (.012, .42, .38), WHITE, bevel=.004)
        box(bm, (sx * 1.143, 2.42, .88), (.014, .10, .035), BLK, bevel=.004)
        box(bm, (sx * 1.141, 2.42, .60), (.010, .30, .05), TR)
    for k in range(5):
        tube(bm, (1.10, .40 + k * .055, .82), (1.17, .40 + k * .055, .90), .008, 6, CHR)
        cyl(bm, (1.172, .40 + k * .055, .905), .014, .022, segments=8, mat_idx=(BLK, TR, BLK, YEL, BLK)[k])
    box(bm, (1.06, .51, .80), (.10, .34, .10), DARK, bevel=.01)
    # teker kaldirma kolu ("gozluk"), katli: sasenin altindan cikar, platformun altinda kalir
    box(bm, (0, 2.78, .62), (.26, .16, .34), DARK, bevel=.02)
    K.beam(bm, 0, [(2.70, .44, .075, .06), (3.36, .44, .065, .05)], WHITE, r=.012, n=1)
    K.stripes(bm, (.0655, 2.90, .405), (0, .42, 0), (0, 0, .07), 4, (TR, TW), (1, 0, 0))
    K.stripes(bm, (-.0655, 3.32, .405), (0, -.42, 0), (0, 0, .07), 4, (TR, TW), (-1, 0, 0))
    box(bm, (0, 3.38, .44), (1.50, .11, .10), DARK, bevel=.015)
    for sx in (-1, 1):
        box(bm, (sx * .62, 3.20, .43), (.30, .30, .035), DARK, bevel=.008)
        box(bm, (sx * .62, 3.06, .47), (.30, .035, .10), YEL, bevel=.006)
        box(bm, (sx * .755, 3.38, .44), (.012, .10, .09), TR)
    chassis = make("Tow_Chassis", bm)
    bm = bmesh.new()
    K.rear_fenders(bm, M, Y_REAR, R)
    fenders = make("Rear_Fenders", bm, (0, Y_REAR, R))

    # egim silindirleri (cift)
    a, b = Vector(CA), Vector(CB)
    d, L = (b - a).normalized(), (b - a).length
    bm = bmesh.new()
    for x in (-.30, .30):
        o = Vector((x, 0, 0))
        tube(bm, a + o, a + o + d * (L - .10), .048, 12, BLK)
        tube(bm, a + o + d * (L - .13), a + o + d * (L - .08), .054, 12, DARK)
    cyl_o = make("Tow_Cyl", bm, CA)
    bm = bmesh.new()
    for x in (-.30, .30):
        o = Vector((x, 0, 0))
        tube(bm, b + o, b + o - d * (L - .08), .030, 12, CHR)
        cyl(bm, b + o, .042, .08, segments=10, axis='X', mat_idx=DARK)
    rod_o = make("Tow_Rod", bm, CB)

    # ================= 3. ALT CERCEVE (egilen) =================
    bm = bmesh.new()
    for sx in (-1, 1):
        K.beam(bm, sx * .50, [(-1.12, 1.045, .045, .036), (2.78, 1.045, .045, .036)], DARK, r=.008, n=1)
        prof_x(bm, [(2.55, 1.06), (2.82, 1.06), (2.78, .96), (2.70, .93), (2.62, .96)], sx * .50 - .03, sx * .50 + .03, mat_idx=DARK)
        K.beam(bm, sx * .50, [(-.60, 1.066, .055, .012), (2.70, 1.066, .055, .012)], ALU, r=.004, n=1)     # kayma lamasi
    for y in (-1.05, .10, .90, 1.75, 2.60):
        box(bm, (0, y, 1.040), (.96, .07, .05), DARK)
    tilt = make("Tow_Tilt", bm, PV)

    # ================= 4. PLATFORM (kayan) =================
    bm = bmesh.new()
    ye, zt, zb = YB - .62, 1.105, 1.055                           # arka 62 cm kama: ustu ve alti inceler
    K.extrude_x(bm, [(YA, Z0), (ye, Z0), (YB, zb), (YB, zt), (ye, Z1 - .012), (YA, Z1 - .012)], -HW + .05, HW - .05, DARK, [DARK, DARK, DARK, DECK, DECK, DARK])
    top = lambda y: Z1 - .012 if y <= ye else Z1 - .012 + (zt - Z1 + .012) * (y - ye) / (YB - ye)
    for y0, y1 in ((YA + .30, ye - .02), (ye + .02, YB - .05)):   # iki teker izi: baklava dokulu serit
        for sx in (-1, 1):
            xa, xb = sorted((sx * .42, sx * 1.02))
            K.face(bm, [(xa, y0, top(y0) + .003), (xb, y0, top(y0) + .003), (xb, y1, top(y1) + .003), (xa, y1, top(y1) + .003)], BLK, (0, 0, 1))
            n = max(2, int((y1 - y0) / .16))
            for i in range(n):
                y = y0 + (y1 - y0) * (i + .5) / n
                box(bm, (sx * .72, y, top(y) + .006), (.54, .022, .010), DECK)
    for sx in (-1, 1):                                            # yan kirisler: beyaz profil, sari hat, kirmizi/beyaz bant
        x0, x1 = sorted((sx * (HW - .055), sx * HW))
        prof_x(bm, [(YA, Z0 - .012), (ye, Z0 - .012), (YB, zb), (YB, zt + .025), (ye, Z1 + .045), (YA, Z1 + .045)], x0, x1, mat_idx=WHITE)
        x = sx * (HW + .0015)
        K.tape_x(bm, x, YA + .02, ye, 1.215, .030, YEL)
        for i in range(6):
            y = YA + .10 + i * .70
            K.tape_x(bm, x, y, y + .30, 1.135, .055, TR)
        for i in range(7):                                        # baglama halkalari
            y = YA + .55 + i * .60
            box(bm, (sx * (HW - .028), y, Z1 + .052), (.04, .09, .016), DARK, bevel=.004)
        # on alt kose kapagi + "CEKICI"
        text(bm, "ÇEKİCİ", .11, NAVY, lambda u, v, d, s=sx: (s * (HW + .0265 + d), -.92 + s * u, 1.42 + v), spacing=1.0)
        prof_x(bm, [(YA, Z1 + .04), (-.62, Z1 + .04), (-.70, Z1 + .33), (-1.06, 1.98), (YA, 1.98)], sx * (HW + .012) - .012, sx * (HW + .012) + .012, mat_idx=WHITE)
        K.stripes(bm, (sx * (HW + .0255), -1.02 - sx * .17, 1.60), (0, sx * .26, 0), (0, 0, .20), 2, (TR, TW), (sx, 0, 0), slant=.6)
    # on cerceve: tup kasa, sac pano, ust lamba kirisi
    K.extrude_x(bm, [(YA, Z1 - .01), (YA + .05, Z1 - .01), (YA + .05, 1.67), (YA, 1.67)], -HW + .02, HW - .02, WHITE, [WHITE] * 4)
    for z, h in ((1.80, .035), (2.02, .06)):
        K.beam(bm, 0, [(YA - .005, z, HW + .02, h), (YA + .065, z, HW + .02, h)], WHITE, r=.018, n=2)
    for x in (-.60, 0, .60):
        box(bm, (x, YA + .03, 1.80), (.05, .045, .40), WHITE)
    for sx in (-1, 1):
        box(bm, (sx * .80, YA + .075, 2.02), (.46, .025, .095), BLK, bevel=.008)
        for k, m in enumerate((AMB, RED, RED)):
            cyl(bm, (sx * (.95 - k * .15), YA + .092, 2.02), .040, .018, segments=16, axis='Y', mat_idx=m)
        box(bm, (sx * .42, YA + .085, 1.735), (.15, .05, .09), BLK, bevel=.01)                             # calisma projektoru
        box(bm, (sx * .42, YA + .112, 1.735), (.12, .008, .065), LW)
    text(bm, "ÇEKİCİ", .17, NAVY, lambda u, v, d: (-u, YA + .0515 + d, 1.515 + v), spacing=1.05)
    for z in (1.235, 1.640):
        box(bm, (0, YA + .053, z), (1.9, .008, .022), YEL)
    # vinc: tambur, motor, disli kutusu, tel
    for dx in (-.24, .24):
        box(bm, (dx, YA + .24, Z1 + .10), (.035, .24, .20), DARK, bevel=.01)
    cyl(bm, (0, YA + .24, Z1 + .11), .052, .46, segments=14, axis='X', mat_idx=DARK)
    cyl(bm, (0, YA + .24, Z1 + .11), .075, .30, segments=18, axis='X', mat_idx=ALU)
    cyl(bm, (.38, YA + .24, Z1 + .11), .075, .24, segments=16, axis='X', mat_idx=BLK, bevel=.015)
    box(bm, (-.34, YA + .24, Z1 + .11), (.16, .20, .18), YEL, bevel=.02)
    box(bm, (0, YA + .24, Z1 + .005), (.95, .30, .02), DARK)
    for dx in (-.10, .10):                                        # tel kilavuzu
        cyl(bm, (dx, YA + .42, Z1 + .09), .016, .14, segments=8, mat_idx=CHR)
    box(bm, (0, YA + .42, Z1 + .010), (.30, .06, .02), DARK)
    # arka uc: stop lambalari kama kalinliginin icinde, sari/siyah ikaz
    box(bm, (0, YB + .004, 1.080), (2.30, .012, .046), DARK)
    for sx in (-1, 1):
        for x, w, m in ((1.02, .20, AMB), (.80, .20, RED), (.62, .12, LW)):
            box(bm, (sx * x, YB + .010, 1.081), (w, .014, .036), m)
    K.stripes(bm, (.46, YB + .0105, 1.062), (-.92, 0, 0), (0, 0, .038), 7, (YEL, BLK), (0, 1, 0))
    bed = make("Tow_Bed", bm, (0, YA, Z1))
    # kanca: telin ucunda, park halinde vincin onunde durur
    bm = bmesh.new()
    hy, hz = YA + .56, Z1 + .09
    tube(bm, (0, hy, hz), (0, hy + .06, hz), .018, 8, DARK)
    pts = [(0, hy + .06 + .05 * (1 - math.cos(t)) + .02, hz - .055 * math.sin(t)) for t in (0, .8, 1.6, 2.4, 3.1, 3.8)]
    poly(bm, [(0, hy + .06, hz)] + pts, .011, segments=6, mat_idx=TR)
    hook = make("Tow_Hook", bm, (0, hy, hz))
    bm = bmesh.new()                                              # tel: birim boy (1 m, +Y); oyunda boyu olceklenir
    tube(bm, (0, YA + .24, hz), (0, YA + 1.24, hz), .007, 6, CHR)
    cable = make("Tow_Cable", bm, (0, YA + .24, hz))
    cable.scale.y = hy - (YA + .24)

    # ================= 5. HIYERARSI, TEKERLEKLER =================
    root = bpy.data.objects.new("Tow_Root", None)
    col.objects.link(root)
    bpy.context.view_layer.update()
    for o, p in ((cab, root), (chassis, root), (fenders, root), (cyl_o, root), (tilt, root), (rod_o, tilt), (bed, tilt), (hook, bed), (cable, bed)):
        GT._parent_keep_world(o, p)
    K.add_wheels(col, root, [g["tire"], g["alu"]], Y_FRONT, Y_REAR, R, xr=.915)
    K.export(col, os.path.join(OUT_DIR, "tow_truck.glb"))


if __name__ == "__main__":
    main()
