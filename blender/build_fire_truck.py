"""
Merdivenli itfaiye araci: kirmizi ustyapi, aluminyum panjurlar, doner merdiven kulesi, uc kademeli kafes merdiven,
su monitorlu kurtarma sepeti, dort denge ayagi.
Calistir: blender -b --factory-startup -P blender/build_fire_truck.py
Cikti: assets/fire/fire_truck.glb

Hareketli dugum zinciri (park halinde butun donusler 0):
  Fire_Turret (dikey eksen) > Fire_Ladder1 (yukari kalkar) > Fire_Ladder2 (kayar) > Fire_Ladder3 (kayar) > Fire_Basket (hep yatay) > Fire_Monitor
  Fire_Cyl (kulede) ve Fire_Rod (merdivende): kaldirma silindirlerinin iki yarisi, her zaman birbirine bakar.
  Fire_Feet: dort ayagin pabuclari, asagi iner.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_garbage_truck as GT
import bodykit as K

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "fire")
os.makedirs(OUT_DIR, exist_ok=True)

box, cyl, tube, prof_x, poly = GT.bm_add_box_clean, GT.bm_add_cyl, GT.bm_add_tube_between, GT.bm_add_extruded_profile_x, GT.bm_add_polyline_tube
Y_FRONT, Y_REAR, R = -2.25, 1.55, 0.50
HW = 1.205                                # ustyapinin yari eni
YA, YB = -1.26, 3.36                      # ustyapinin on ve arka yuzu
ZT, ZF = 2.28, 2.62                       # arka ve on (yuksek) catinin ustu
TY, TZ = 2.02, ZT                         # kule ekseni
P1 = (0.0, 2.78, 3.12)                    # merdiven mafsali
P3 = (0.0, -2.98, 3.14)                   # sepet mafsali
CA, CB = (0.0, 2.40, 2.56), (0.0, 1.18, 3.00)      # kaldirma silindirinin kule ve merdiven ucu
FEET = ((-1.02, 1.0), (2.62, 1.0))        # denge ayaklarinin y yeri
FLOOR, BY0, BY1, BX = 3.00, -3.80, -3.10, .62     # sepet tabani, on/arka kenari, yari eni


def main():
    GT.clear_scene()
    col = GT.ensure_collection("FireTruck")
    GT.CAB_DEPT = "İTFAİYE"
    g, P = GT.setup_materials(), GT._make_pbr_mat
    red = P("Mat_Fire_Red", "#C4120F", metallic=0.08, roughness=0.26, coat=0.45)
    white = P("Mat_Fire_White", "#F4F6F8", roughness=0.32)
    mats = [
        red, g["chassis"], g["alu"], white, g["chrome"],
        P("Mat_Shutter_Alu", "#C9CED4", metallic=0.55, roughness=0.42),
        P("Mat_Tape_Yellow", "#F5BE0B", roughness=0.30),
        P("Mat_Trim_Black", "#121417", roughness=0.45),
        g["light_red"], g["light_amber"], g["light_white"],
        P("Mat_Red_Beacon", "#FF1E1E", roughness=0.16, emission_hex="#FF1E1E", emission_strength=1.8),
        P("Mat_Blue_Beacon", "#1E5BFF", roughness=0.16, emission_hex="#1E5BFF", emission_strength=2.2),
        P("Mat_Hose_Rubber", "#17191C", roughness=0.80),
        P("Mat_Ladder_Steel", "#D5D9DE", metallic=0.35, roughness=0.40),
        P("Mat_Tape_Red", "#D6201B", roughness=0.28),
        P("Mat_Deck_Grey", "#8B9198", metallic=0.15, roughness=0.72),
    ]
    RED, DARK, ALU, WHITE, CHR, SLAT, YEL, BLK, LR, AMB, LW, BR, BB, HOSE, LAD, TR, DECK = range(len(mats))
    make = lambda name, bm, o=(0, 0, 0): GT.create_mesh_object(name, bm, mats, origin=o, smooth_angle=35.0, col=col, recalc_normals=False)
    M = dict(dark=DARK, alu=ALU, red=LR, amber=AMB, white=LW, refl=TR)
    text = GT._bm_add_text

    # ================= 1. KABIN =================
    g["cab_white"], g["green_dark"] = red, white                 # kirmizi kabin, beyaz kapi yazisi
    cab = GT.build_cab(g, col, door=True)
    K.cab_livery(cab, col, mats, YEL, 1.235, .062)
    bm = bmesh.new()                                             # merdiven ortadan gectigi icin tepe lambasi iki parca
    for sx in (-1, 1):
        lens = BB if sx > 0 else BR
        K.lightbar(bm, sx * .80, -2.35, 2.955, .27, DARK, lens, LW)
    GT._parent_keep_world(make("Cab_Beacon_Bar", bm), cab)

    # ================= 2. SASI (yalnizca gorunen parcalar) =================
    bm = bmesh.new()
    for sx in (-1, 1):
        box(bm, (sx * .43, -2.28, .84), (.07, 2.24, .24), DARK)
        box(bm, (sx * .43, -2.25, .67), (.08, 1.14, .07), DARK, bevel=.015)
        tube(bm, (sx * .52, -2.25, .52), (sx * .46, -2.02, .92), .035, 8, DARK)
    box(bm, (0, -2.25, .50), (1.76, .11, .11), DARK, bevel=.02)
    cyl(bm, (0, Y_REAR, .50), .085, 1.50, segments=12, axis='X', mat_idx=DARK)
    K.pillow(bm, 0, Y_REAR, .30, .72, .21, .20, .12, DARK, edge=.08)
    tube(bm, (0, -1.60, .70), (0, Y_REAR - .18, .52), .05, 10, DARK)

    # ================= 3. USTYAPI =================
    ra, n = .66, 14                                              # teker kemeri: lastikten 16 cm genis (yaylanma payi)
    arch = [(Y_REAR - math.cos(math.pi * i / n) * ra, .52 + math.sin(math.pi * i / n) * ra) for i in range(n + 1)]
    pts = [(YA, .52)] + arch + [(YB - .42, .52), (YB, .70), (YB, ZT), (-.30, ZT), (-.30, ZF), (YA, ZF)]
    em = [DARK] + [DARK] * n + [DARK, DARK, RED, DECK, RED, DECK, RED]
    K.extrude_x(bm, pts, -HW, HW, RED, em)
    prof_x(bm, [(a, z + .001) for a, z in arch], -.52, .52, mat_idx=DARK)          # iki teker yuvasinin arasi kapali: karsidan isik gecmez
    for sx in (-1, 1):                                           # kemer dudagi
        lip = [(Y_REAR - math.cos(math.pi * i / n) * r, .52 + math.sin(math.pi * i / n) * r) for r, seq in ((ra + .055, range(n + 1)), (ra - .005, range(n, -1, -1))) for i in seq]
        x0, x1 = sorted((sx * (HW - .03), sx * (HW + .014)))
        prof_x(bm, lip, x0, x1, mat_idx=DARK)
        box(bm, (sx * .95, Y_REAR + ra + .03, .33), (.46, .02, .34), DARK)      # paçalik
    # kose ve cati citalari
    for sx in (-1, 1):
        x = sx * (HW + .002)
        for y, z0, z1 in ((YA + .012, .52, ZF), (YB - .012, .70, ZT), (-.30 - .012, ZT, ZF)):
            box(bm, (x, y, (z0 + z1) / 2), (.02, .024, z1 - z0), ALU)
        box(bm, (x, (YA - .30) / 2, ZF - .012), (.02, -.30 - YA, .03), ALU)
        box(bm, (x, (YB - .30) / 2, ZT - .012), (.02, YB + .30, .03), ALU)
        # panel derzleri
        for y, z0, z1 in ((-.30, .52, ZT), (.96, 1.16, ZT), (.72, .52, 1.13)):
            K.face(bm, [(sx * (HW + .0015), y - .006, z0), (sx * (HW + .0015), y + .006, z0), (sx * (HW + .0015), y + .006, z1), (sx * (HW + .0015), y - .006, z1)], DARK, (sx, 0, 0))
        K.face(bm, [(sx * (HW + .0015), YA + .02, 1.150), (sx * (HW + .0015), YB - .02, 1.150), (sx * (HW + .0015), YB - .02, 1.162), (sx * (HW + .0015), YA + .02, 1.162)], DARK, (sx, 0, 0))
        # panjurlar: on yuksek dolap, arkada iki dolap
        for y0, y1, z1 in ((-1.16, -.40, 2.50), (1.06, 2.14, 2.14), (2.22, 3.26, 2.14)):
            K.shutter(bm, sx * HW, y0, y1, 1.235, z1, SLAT, DARK, ALU, YEL, BLK)
        K.tape_x(bm, sx * (HW + .003), -.29, .95, 1.32, .055, YEL)
        # tank: preslenmis kaburgalar ve belediye adi
        for z in (1.50, 2.12):
            K.beam(bm, sx * (HW + .002), [(-.20, z, .014, .035), (.86, z, .014, .035)], RED, r=.013, n=2)
        side = lambda u, v, d, yc, zc, e=.0015, s=sx: (s * (HW + e + d), yc + s * u, zc + v)
        text(bm, "ALTINTEPE", .135, WHITE, lambda u, v, d: side(u, v, d, .33, 1.90), spacing=1.0)
        text(bm, "BELEDİYESİ", .105, WHITE, lambda u, v, d: side(u, v, d, .33, 1.70), spacing=1.02)
        text(bm, "İTFAİYE", .19, TR, lambda u, v, d: side(u, v, d, 1.60, 1.76, .0085), spacing=1.0)
        text(bm, "110", .30, TR, lambda u, v, d: side(u, v, d, 2.74, 1.76, .0085), spacing=1.0)
        text(bm, "110", .21, TR, lambda u, v, d: side(u, v, d, -.78, 2.00, .0085), spacing=1.0)
        # denge ayagi yuvalari: sari/siyah ikaz
        for y, _ in FEET:
            box(bm, (sx * (HW + .012), y, .83), (.030, .22, .60), DARK, bevel=.006)
            K.stripes(bm, (sx * (HW + .0285), y - sx * .095, .56), (0, sx * .19, 0), (0, 0, .54), 5, (YEL, BLK), (sx, 0, 0), slant=.42)
        # alt etek: gomme pano (sol: pompa agizlari, sag: tupler), kapak, yan isaret lambalari
        xr = sx * (HW + .002)
        box(bm, (sx * (HW + .004), -.56, .82), (.012, .46, .40), BLK, bevel=.004)
        if sx > 0:
            for y, z in ((-.68, .90), (-.44, .90), (-.68, .72), (-.44, .72)):
                cyl(bm, (sx * (HW + .045), y, z), .058, .08, segments=14, axis='X', mat_idx=CHR, bevel=.01)
                cyl(bm, (sx * (HW + .092), y, z), .046, .02, segments=12, axis='X', mat_idx=TR)
        else:
            for z in (.72, .92):
                cyl(bm, (sx * (HW + .012), -.56, z), .075, .40, segments=14, axis='Y', mat_idx=ALU, bevel=.02)
        box(bm, (sx * (HW + .004), .20, .84), (.010, .66, .50), RED, bevel=.003)
        for y in (.02, .38):
            box(bm, (sx * (HW + .012), y, .66), (.016, .09, .035), BLK, bevel=.004)
        for y in (-.22, .80, 3.20):
            box(bm, (sx * (HW + .006), y, 1.08), (.014, .09, .035), AMB, bevel=.004)
        for k in range(3):                                       # kabin arkasinda catiya cikis basamaklari
            box(bm, (sx * (HW - .02), YA - .035, .80 + k * .40), (.16, .05, .025), ALU)

    # --- arka yuz ---
    y = YB
    rear = lambda u, v, d, xc, zc, e=.0015: (xc - u, YB + e + d, zc + v)
    xs, w, z0, z1 = -.02, 1.02, 1.12, 2.06
    box(bm, (xs, y + .003, (z0 + z1) / 2), (w, .012, z1 - z0), SLAT)
    for dx in (-w / 2, w / 2):
        box(bm, (xs + dx, y + .008, (z0 + z1) / 2), (.035, .026, z1 - z0 + .035), ALU)
    for z in (z0, z1):
        box(bm, (xs, y + .008, z), (w, .026, .035), ALU)
    for i in range(1, 11):
        z = z1 - i * (z1 - z0 - .13) / 11
        K.face(bm, [(xs - w / 2 + .02, y + .0098, z - .005), (xs + w / 2 - .02, y + .0098, z - .005), (xs + w / 2 - .02, y + .0098, z + .005), (xs - w / 2 + .02, y + .0098, z + .005)], DARK, (0, 1, 0))
    box(bm, (xs, y + .012, z0 + .085), (w - .05, .022, .055), YEL)
    for dx in (-.3, .3):
        box(bm, (xs + dx, y + .020, z0 + .045), (.07, .030, .035), BLK)
    text(bm, "İTFAİYE", .17, TR, lambda u, v, d: rear(u, v, d, xs, 1.82, .0115))
    text(bm, "110", .27, TR, lambda u, v, d: rear(u, v, d, xs, 1.48, .0115))
    K.tail_lamps(bm, M, y + .03, .88)
    for sx in (-1, 1):                                           # ust stop/ikaz lambalari
        box(bm, (sx * 1.09, y + .010, 2.12), (.15, .03, .10), BLK, bevel=.006)
        box(bm, (sx * 1.09, y + .028, 2.12), (.12, .014, .07), BB if sx > 0 else BR, bevel=.004)
        K.stripes(bm, (sx * .90 + .14, y + .002, 1.02), (-.28, 0, 0), (0, 0, .07), 3, (TR, WHITE), (0, 1, 0))
    box(bm, (0, y + .012, .88), (.54, .018, .13), DARK, bevel=.004)               # plaka
    box(bm, (0, y + .024, .88), (.50, .010, .10), WHITE)
    K.beam(bm, 0, [(3.36, .56, 1.15, .06), (3.48, .56, 1.15, .06)], DARK, r=.025)
    K.stripes(bm, (1.12, 3.482, .515), (-2.24, 0, 0), (0, 0, .09), 11, (TR, WHITE), (0, 1, 0))
    for sx in (-1, 1):
        box(bm, (sx * .60, 3.30, .60), (.08, .20, .14), DARK)
    # arka merdiven (sag kose, catiya cikar)
    lx, ly = -.86, y + .085
    for dx in (-.17, .17):
        poly(bm, [(lx + dx, ly, .98), (lx + dx, ly, 2.52), (lx + dx, ly - .10, 2.60), (lx + dx, ly - .34, 2.60), (lx + dx, ly - .38, ZT)], .017, segments=8, mat_idx=ALU)
        for z in (1.10, 2.10):
            tube(bm, (lx + dx, ly, z), (lx + dx, y, z), .012, 6, ALU)
    for i in range(5):
        tube(bm, (lx - .17, ly, 1.05 + i * .28), (lx + .17, ly, 1.05 + i * .28), .013, 6, ALU)

    # --- cati: korkuluk, malzeme sandigi, emis hortumlari, sabit monitor ---
    for sx in (-1, 1):
        x, z = sx * 1.12, ZT + .22
        poly(bm, [(x, -.24, ZT), (x, -.20, z), (x, 3.22, z), (x, 3.28, ZT)], .014, segments=6, mat_idx=ALU)
        for yy in (.45, 1.15, 1.85, 2.55):
            tube(bm, (x, yy, ZT), (x, yy, z), .011, 6, ALU)
        z = ZF + .13
        poly(bm, [(x, YA + .05, ZF), (x, YA + .08, z), (x, -.38, z), (x, -.35, ZF)], .012, segments=6, mat_idx=ALU)
    K.pillow(bm, .82, .50, ZT, ZT + .30, .22, .62, .02, ALU, edge=.015, n=1)
    box(bm, (.82, .50, ZT + .245), (.45, 1.25, .012), DARK)
    for yy in (.18, .82):
        box(bm, (.595, yy, ZT + .22), (.016, .07, .08), CHR, bevel=.004)
    for k in range(3):
        tube(bm, (-.66 - k * .15, -.10, ZT + .075), (-.66 - k * .15, 1.18, ZT + .075), .062, 12, HOSE)
        for yy in (-.13, 1.21):
            cyl(bm, (-.66 - k * .15, yy, ZT + .075), .070, .06, segments=12, axis='Y', mat_idx=ALU)
    for yy in (.15, .95):
        box(bm, (-.81, yy, ZT + .145), (.50, .05, .015), BLK)
    poly(bm, [(.72, -.78, ZF), (.72, -.78, ZF + .20), (.72, -.90, ZF + .28), (.72, -1.10, ZF + .30)], .045, segments=10, mat_idx=TR)
    tube(bm, (.72, -1.08, ZF + .30), (.72, -1.24, ZF + .315), .036, 10, CHR)
    cyl(bm, (.72, -.78, ZF + .05), .075, .06, segments=14, mat_idx=ALU)
    cyl(bm, (.80, -.78, ZF + .16), .055, .02, segments=12, axis='X', mat_idx=TR)
    # merdiven yastigi (catida, kabinin hemen arkasi)
    for sx in (-1, 1):
        tube(bm, (sx * .42, -.70, ZF), (sx * .34, -.70, 2.95), .030, 8, BLK)
    box(bm, (0, -.70, 2.965), (.84, .12, .05), HOSE, bevel=.01)
    body = make("Fire_Body", bm)

    bm = bmesh.new()
    for yy, _ in FEET:
        for sx in (-1, 1):
            cyl(bm, (sx * 1.09, yy, .74), .044, .64, segments=12, mat_idx=CHR)
            cyl(bm, (sx * 1.09, yy, .43), .058, .06, segments=12, mat_idx=DARK)
            cyl(bm, (sx * 1.09, yy, .385), .14, .035, segments=16, mat_idx=DARK, bevel=.01)
    feet = make("Fire_Feet", bm)

    # ================= 4. KULE =================
    bm = bmesh.new()
    cyl(bm, (0, TY, ZT + .05), .58, .10, segments=28, mat_idx=DARK)
    cyl(bm, (0, TY, ZT + .115), .54, .035, segments=28, mat_idx=ALU)
    K.pillow(bm, 0, TY + .10, ZT + .13, ZT + .20, .66, .62, .10, RED, edge=.015, n=2)
    zp = ZT + .19
    for sx in (-1, 1):                                           # yan plakalar: merdivenin iki yaninda
        x = sx * .455
        prof_x(bm, [(TY - .42, zp), (TY + .68, zp), (P1[1] + .16, P1[2] - .12), (P1[1] + .13, P1[2] + .10), (P1[1], P1[2] + .16), (P1[1] - .15, P1[2] + .10), (P1[1] - .22, P1[2] - .14), (TY - .30, zp + .16)],
               x - .022, x + .022, mat_idx=RED)
        cyl(bm, (sx * .485, P1[1], P1[2]), .10, .035, segments=18, axis='X', mat_idx=ALU, bevel=.008)
        cyl(bm, (sx * .505, P1[1], P1[2]), .045, .03, segments=10, axis='X', mat_idx=DARK)
        K.stripes(bm, (sx * .4785, TY + .18 - sx * .25, zp + .015), (0, sx * .50, 0), (0, 0, .07), 4, (YEL, BLK), (sx, 0, 0))
    cyl(bm, P1, .055, .90, segments=12, axis='X', mat_idx=CHR)
    box(bm, (0, TY + .62, zp + .12), (.88, .05, .24), RED)
    cyl(bm, (0, CA[1], CA[2]), .045, .90, segments=10, axis='X', mat_idx=DARK)
    # kumanda yeri (sol): platform, koltuk, konsol, projektor
    box(bm, (.80, TY + .10, zp + .02), (.40, .74, .035), ALU)
    box(bm, (.80, TY + .28, zp + .26), (.34, .32, .07), BLK, bevel=.025)
    box(bm, (.80, TY + .44, zp + .46), (.34, .06, .38), BLK, bevel=.025)
    tube(bm, (.80, TY + .28, zp + .03), (.80, TY + .28, zp + .24), .035, 8, DARK)
    box(bm, (.80, TY - .20, zp + .34), (.34, .14, .20), RED, rot_euler=(.35, 0, 0), bevel=.02)
    box(bm, (.80, TY - .20, zp + .13), (.10, .10, .24), DARK)
    for dx in (-.09, .09):
        tube(bm, (.80 + dx, TY - .15, zp + .42), (.80 + dx, TY - .11, zp + .54), .010, 6, CHR)
        cyl(bm, (.80 + dx, TY - .105, zp + .55), .02, .035, segments=8, mat_idx=BLK)
    box(bm, (-.58, TY + .20, zp + .20), (.18, .52, .36), WHITE, bevel=.02)         # hidrolik dolabi
    turret = make("Fire_Turret", bm, (0, TY, TZ))

    # kaldirma silindirleri (cift, birlikte hareket eder)
    a, b = Vector(CA), Vector(CB)
    d = (b - a).normalized()
    L = (b - a).length
    bm = bmesh.new()
    for x in (-.29, .29):
        o = Vector((x, 0, 0))
        tube(bm, a + o, a + o + d * (L - .20), .062, 14, RED)
        tube(bm, a + o + d * (L - .24), a + o + d * (L - .17), .070, 14, DARK)
    cyl_o = make("Fire_Cyl", bm, CA)
    bm = bmesh.new()
    for x in (-.29, .29):
        o = Vector((x, 0, 0))
        tube(bm, b + o, b + o - d * (L - .10), .036, 12, CHR)
        cyl(bm, b + o, .052, .10, segments=12, axis='X', mat_idx=DARK)
    rod_o = make("Fire_Rod", bm, CB)

    # ================= 5. MERDIVEN (uc kademe, ic ice) =================
    def ladder(bm, y0, y1, hw, z0, z1, r, bays, rungs, mat):
        """Kafes merdiven: dort boyuna profil, yan capraz ve dikmeler, basamaklar. y0: dip (arka), y1: uc (on)."""
        bar = lambda p, q, w: tube(bm, p, q, w, 4, mat)
        for sx in (-1, 1):
            x = sx * hw
            K.beam(bm, x, [(y1, z0, r, r * 1.35), (y0, z0, r, r * 1.35)], mat, r=.004, n=1)
            K.beam(bm, x, [(y1, z1, r * .85, r * .85), (y0, z1, r * .85, r * .85)], mat, r=.004, n=1)
            step = (y1 - y0) / bays
            for i in range(bays):
                ya = y0 + i * step
                bar((x, ya, z0), (x, ya + step / 2, z1), r * .62)
                bar((x, ya + step / 2, z1), (x, ya + step, z0), r * .62)
            for yy in (y0, y1):
                bar((x, yy, z0), (x, yy, z1), r * .9)
        for i in range(rungs):
            yy = y0 + (y1 - y0) * (i + .5) / rungs
            tube(bm, (-hw, yy, z0), (hw, yy, z0), .014, 6, mat, cap_ends=False)
        for yy in (y0, y1):
            bar((-hw, yy, z0), (hw, yy, z0), r)

    bm = bmesh.new()
    ladder(bm, 2.90, -2.62, .372, 3.035, 3.43, .026, 10, 17, LAD)
    for sx in (-1, 1):                                           # dip govde: kirmizi yan sac + sari kenar
        K.extrude_x(bm, [(1.02, 3.00), (2.98, 3.00), (2.98, 3.36), (2.86, 3.46), (1.34, 3.46)], sx * .398 - .012, sx * .398 + .012, RED, [RED] * 5)
        xo = sx * .4115
        K.face(bm, [(xo, 1.06, 3.008), (xo, 2.972, 3.008), (xo, 2.972, 3.040), (xo, 1.09, 3.040)], YEL, (sx, 0, 0))
        text(bm, "İTFAİYE 110", .15, WHITE, lambda u, v, d, s=sx: (s * (.4115 + d), 1.86 + s * u, 3.25 + v), spacing=1.0)
    box(bm, (0, CB[1], 3.00), (.80, .09, .07), RED, bevel=.01)
    tube(bm, (-.335, 2.60, 3.375), (-.335, -2.45, 3.375), .020, 8, ALU)            # su borusu
    ladder1 = make("Fire_Ladder1", bm, P1)
    bm = bmesh.new()
    ladder(bm, 2.62, -2.78, .292, 3.075, 3.375, .023, 11, 17, LAD)
    ladder2 = make("Fire_Ladder2", bm, P1)
    bm = bmesh.new()
    ladder(bm, 2.40, -2.92, .220, 3.110, 3.335, .020, 12, 17, LAD)
    for sx in (-1, 1):                                           # uc catal: sepet mafsali
        box(bm, (sx * .20, P3[1] + .04, P3[2]), (.03, .16, .13), RED, bevel=.008)
    cyl(bm, P3, .030, .56, segments=10, axis='X', mat_idx=CHR)
    ladder3 = make("Fire_Ladder3", bm, P1)

    # ================= 6. SEPET =================
    bm = bmesh.new()
    cy, hy, top = (BY0 + BY1) / 2, (BY1 - BY0) / 2, FLOOR + .84
    K.pillow(bm, 0, cy, FLOOR - .035, FLOOR, BX, hy, .05, ALU, edge=.008, n=2)
    ring = lambda z_, k=0.0: K.rring(0, cy, z_, BX - k, hy - k, .07, 2)
    loop, up = ring(FLOOR), Vector((0, 0, .30))
    gate = lambda p, q: abs(p.y - BY1) < .01 and abs(q.y - BY1) < .01             # arka kenar: merdivenden giris boslugu
    GX = .24
    GY = .255                                                    # sol kenar (+X): itfaiyecinin girdigi kapak (Fire_Gate), yari eni
    side = lambda p, q: abs(p.x - BX) < .01 and abs(q.x - BX) < .01
    ends = lambda p, q, zz: ((p, Vector((BX, cy + (GY if p.y > q.y else -GY), zz))), (Vector((BX, cy + (-GY if p.y > q.y else GY), zz)), q))
    def panel(p, q):
        mid = (p + q) / 2 - Vector((0, cy, 0)); mid.z = 0
        k = mid.normalized() * -.012
        K.face(bm, [p, q, q + up, p + up], RED, mid)
        K.face(bm, [p + k, q + k, q + up + k, p + up + k], DARK, -mid)
        K.face(bm, [p + up, q + up, q + up + k, p + up + k], RED, (0, 0, 1))
    for i in range(len(loop)):
        p, q = Vector(loop[i]), Vector(loop[(i + 1) % len(loop)])
        if gate(p, q):
            s = 1 if p.x > q.x else -1
            panel(p, Vector((s * GX, BY1, FLOOR))); panel(Vector((-s * GX, BY1, FLOOR)), q)
        elif side(p, q):
            for a, b in ends(p, q, FLOOR): panel(a, b)
        else:
            panel(p, q)
    for zz, r in ((FLOOR + .32, .014), (FLOOR + .58, .013), (top, .019)):
        lp = ring(zz)
        for i in range(len(lp)):
            p, q = Vector(lp[i]), Vector(lp[(i + 1) % len(lp)])
            if gate(p, q):
                s = 1 if p.x > q.x else -1
                tube(bm, p, (s * GX, BY1, zz), r, 6, RED); tube(bm, (-s * GX, BY1, zz), q, r, 6, RED)
            elif side(p, q):
                for a, b in ends(p, q, zz): tube(bm, a, b, r, 6, RED)
            else:
                tube(bm, p, q, r, 6, RED)
    for x, yy in [(sx * (BX - .02), cy + s * (hy - .02)) for sx in (-1, 1) for s in (-1, 1)] + [(sx * GX, BY1) for sx in (-1, 1)] + [(-BX, cy), (BX, cy - GY), (BX, cy + GY)] + [(sx * .30, BY0) for sx in (-1, 1)]:
        tube(bm, (x, yy, FLOOR), (x, yy, top), .015, 6, RED)
    for sx in (-1, 1):                                           # merdiven catalina baglanan kollar
        box(bm, (sx * .262, (P3[1] + BY1) / 2, P3[2]), (.028, BY1 - P3[1] - .10 if BY1 > P3[1] else .22, .11), DARK, bevel=.006)
        box(bm, (sx * .36, BY0 - .028, top - .10), (.13, .05, .09), BLK, bevel=.01)                   # projektorler
        box(bm, (sx * .36, BY0 - .055, top - .10), (.105, .008, .065), LW)
    K.stripes(bm, (-(BX + .003), cy + .24, FLOOR + .09), (0, -.48, 0), (0, 0, .11), 4, (WHITE, TR), (-1, 0, 0))
    text(bm, "İTFAİYE", .16, WHITE, lambda u, v, d: (u, BY0 - .0015 - d, FLOOR + .15 + v), spacing=1.05)
    box(bm, (.40, BY0 + .10, top - .05), (.24, .15, .11), BLK, rot_euler=(-.25, 0, 0), bevel=.012)     # kumanda kutusu
    tube(bm, (0, BY0 + .06, FLOOR + .28), (0, BY0 + .06, top + .01), .034, 10, TR)                     # monitor ayagi
    basket = make("Fire_Basket", bm, P3)
    bm = bmesh.new()                                             # kapak: on kenarindan menteseli, disari acilir
    g0, g1 = cy - GY + .022, cy + GY - .018
    panel(Vector((BX, g0, FLOOR + .015)), Vector((BX, g1, FLOOR + .015)))
    for zz, r in ((FLOOR + .32, .014), (FLOOR + .58, .013), (top - .005, .017)):
        tube(bm, (BX, g0, zz), (BX, g1, zz), r, 6, RED)
    for yy in (g0, g1):
        tube(bm, (BX, yy, FLOOR + .015), (BX, yy, top - .005), .013, 6, RED)
    box(bm, (BX + .012, g1 - .05, FLOOR + .66), (.03, .07, .05), BLK, bevel=.006)
    K.stripes(bm, (BX + .003, cy - .22, FLOOR + .09), (0, .44, 0), (0, 0, .11), 4, (WHITE, TR), (1, 0, 0))
    sgate = make("Fire_Gate", bm, (BX, cy - GY, FLOOR))
    bm = bmesh.new()
    mo = (0, BY0 + .06, top + .03)
    cyl(bm, mo, .046, .05, segments=12, mat_idx=ALU)
    tube(bm, (0, mo[1], mo[2]), (0, mo[1] - .10, mo[2] + .035), .036, 10, TR)
    tube(bm, (0, mo[1] - .08, mo[2] + .030), (0, mo[1] - .24, mo[2] + .045), .028, 10, CHR)
    cyl(bm, (0, mo[1] - .245, mo[2] + .045), .042, .05, segments=12, axis='Y', mat_idx=BLK)
    monitor = make("Fire_Monitor", bm, mo)

    # ================= 7. HIYERARSI, TEKERLEKLER =================
    root = bpy.data.objects.new("Fire_Root", None)
    col.objects.link(root)
    for o, p in ((cab, root), (body, root), (feet, root), (turret, root), (cyl_o, turret), (ladder1, turret), (rod_o, ladder1), (ladder2, ladder1), (ladder3, ladder2), (basket, ladder3), (monitor, basket), (sgate, basket)):
        GT._parent_keep_world(o, p)
    K.add_wheels(col, root, [g["tire"], g["alu"]], Y_FRONT, Y_REAR, R, xr=.915)
    K.export(col, os.path.join(OUT_DIR, "fire_truck.glb"))


if __name__ == "__main__":
    main()
