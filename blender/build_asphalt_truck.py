"""
Termos kasali asfalt bakim kamyonu: beyaz kabin, izoleli sari silo (V taban, kaburgalar, cift kapak), brulor platformu,
arkada helezon + katlanan dokum olugu, yon oklu LED tabela. Sag arka dolap acilir; icinde plakali kompaktor, yan duvarda tirmik.
Hareketli dugumler (js/road-crew.js): Asphalt_Chute, Asphalt_Door, Tool_Compactor > Tool_Compactor_Handle, Tool_Rake
Calistir: blender -b --factory-startup -P blender/build_asphalt_truck.py
Cikti: assets/asphalt/asphalt_truck.glb
"""
import bpy, bmesh, math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_garbage_truck as GT
import bodykit as K

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "asphalt")
os.makedirs(OUT_DIR, exist_ok=True)

box, cyl, tube, prof_x = GT.bm_add_box_clean, GT.bm_add_cyl, GT.bm_add_tube_between, GT.bm_add_extruded_profile_x
Y_FRONT, Y_REAR, R = -2.25, 1.55, 0.50
CHUTE = (0, 3.60, .66)                       # katlanan olugun mafsali


def arrow_dots(cols, rows):
    """Iki yone ok (gecis iki taraftan)."""
    lit, m = set(), rows // 2
    for s in (-1, 1):
        for x in range(4, 19):
            lit |= {(cols // 2 + s * x - (s < 0), m), (cols // 2 + s * x - (s < 0), m - 1)}
        for k in range(6):
            for d in (0, 1):
                lit |= {(cols // 2 + s * (19 - k + d) - (s < 0), m + k), (cols // 2 + s * (19 - k + d) - (s < 0), m - 1 - k)}
    return lit


def main():
    GT.clear_scene()
    col = GT.ensure_collection("AsphaltTruck")
    GT.CAB_DEPT = "FEN İŞLERİ"
    g, P = GT.setup_materials(), GT._make_pbr_mat
    mats = [
        P("Mat_AsphaltPaint_Yellow", "#E39C00", metallic=0.06, roughness=0.36, coat=0.35),
        g["chassis"], g["alu"],
        P("Mat_Cabinet_Black", "#171A1F", metallic=0.18, roughness=0.50),
        g["light_red"], g["light_amber"], g["light_white"],
        P("Mat_Amber_Beacon", "#FF8F00", roughness=0.16, emission_hex="#FF8F00", emission_strength=1.8),
        P("Mat_Tape_White", "#F1F5F9", roughness=0.25),
        P("Mat_Tape_Red", "#D6201B", roughness=0.28),
        P("Mat_Cone_Orange", "#F2600C", roughness=0.45),
        K.led_material("Mat_Arrow_LED", cols=48, rows=14, px=6, lit=arrow_dots(48, 14)),
        g["chrome"],
        P("Mat_Gas_Blue", "#2F6FA8", metallic=0.2, roughness=0.42),
        P("Mat_Hose_Rubber", "#17191C", roughness=0.80),
        P("Mat_Asphalt_Residue", "#24262A", roughness=0.95),
        P("Mat_Tool_Orange", "#EF8412", roughness=0.42),
        P("Mat_Tool_Grey", "#7E858E", roughness=0.60),
    ]
    YEL, DARK, ALU, CAB, RED, AMB, WHT, BCN, TW, TR, CONE, LED, CHR, GAS, HOSE, ASPH, TORG, TGRY = range(len(mats))
    make = lambda name, bm, origin=(0, 0, 0): GT.create_mesh_object(name, bm, mats, origin=origin, smooth_angle=35.0, col=col, recalc_normals=False)
    M = dict(dark=DARK, alu=ALU, red=RED, amber=AMB, white=WHT, refl=TR)
    text = GT._bm_add_text

    # ================= 1. KABIN + TEPE LAMBASI =================
    cab = GT.build_cab(g, col, door=True)
    bm = bmesh.new()
    K.lightbar(bm, 0, -2.50, 2.955, .62, DARK, BCN, TW)
    bar = make("Cab_Beacon_Bar", bm)
    GT._parent_keep_world(bar, cab)

    # ================= 2. SASI =================
    bm = bmesh.new()
    K.truck_chassis(bm, M, Y_REAR, 3.10)
    K.tail_lamps(bm, M, 3.25, .84)
    box(bm, (0, 3.20, .84), (1.24, .04, .20), DARK, bevel=.01)
    # carpma barı: kirmizi beyaz egik seritli profil
    K.beam(bm, 0, [(3.20, .50, 1.10, .065), (3.30, .50, 1.10, .065)], DARK, r=.02)
    K.stripes(bm, (1.08, 3.302, .445), (-2.16, 0, 0), (0, 0, .11), 9, (TR, TW), (0, 1, 0))
    for sx in (-1, 1):
        box(bm, (sx * .62, 3.16, .66), (.08, .10, .32), DARK)
    chassis = make("Asphalt_Chassis", bm)
    bm = bmesh.new()
    K.rear_fenders(bm, M, Y_REAR)
    fenders = make("Rear_Fenders", bm, (0, Y_REAR, R))

    # ================= 3. TERMOS SILO =================
    bm = bmesh.new()
    Y0, Y1 = -.22, 3.02
    # platform cercevesi
    K.bed_frame(bm, -1.30, 3.12, 1.02, 1.17, .055, YEL, Y_REAR)
    K.bed_tape(bm, -1.23, 3.12, 1.02, 1.172, (TW, TR), Y_REAR)
    # silo: V taban -> dik yan duvar -> flans -> egimli cati
    ring = lambda z, hx, ya, yb, r=.05: K.rring(0, (ya + yb) / 2, z, hx, (yb - ya) / 2, r, 2)
    K.loft(bm, [ring(1.07, .60, .10, 2.70), ring(1.50, .72, .02, 2.80), ring(1.98, 1.125, Y0, Y1), ring(2.50, 1.135, Y0, Y1),
                ring(2.50, 1.175, Y0 - .035, Y1 + .035), ring(2.565, 1.175, Y0 - .035, Y1 + .035), ring(2.565, 1.10, Y0 + .03, Y1 - .03),
                ring(2.72, .86, Y0 + .16, Y1 - .16)], YEL)
    # dis kaburgalar: V bolgesinde ucgen bayrak, ustte dik profil
    ribs = [Y0 + .05, .60, 1.40, 2.20, Y1 - .05]
    for y in ribs:
        for sx in (-1, 1):
            K.plate_y(bm, [(sx * 1.10, 2.50), (sx * 1.172, 2.50), (sx * 1.172, 1.62), (sx * .78, 1.62), (sx * .78, 1.55), (sx * .70, 1.55), (sx * 1.10, 1.98)], y, .06, YEL)
    for k in range(4):                                               # on ve arka duvarda dikey kaburga
        x = -.72 + k * .48
        box(bm, (x, Y0 - .018, 2.24), (.055, .05, .50), YEL)
    # iki mentese kapak, tutamak, mentese, acma pistonu
    for sx in (-1, 1):
        for y0, y1 in ((Y0 + .20, 1.375), (1.425, Y1 - .20)):
            yc, hy = (y0 + y1) / 2, (y1 - y0) / 2
            tmp = bmesh.new()
            K.pillow(tmp, sx * .41, yc, 2.70, 2.79, .385, hy, .05, YEL, edge=.03, n=2)
            GT._merge_bmesh(bm, tmp); tmp.free()
            box(bm, (sx * .41, yc, 2.795), (.56, hy * 1.5, .02), YEL, bevel=.008)
            for dy in (-.38, .38):
                box(bm, (sx * .80, yc + dy, 2.735), (.07, .10, .05), DARK, bevel=.01)
            tube(bm, (sx * .12, yc - .16, 2.835), (sx * .12, yc + .16, 2.835), .013, 6, DARK)
            for dy in (-.16, .16):
                tube(bm, (sx * .12, yc + dy, 2.785), (sx * .12, yc + dy, 2.835), .013, 6, DARK)
        tube(bm, (sx * .98, 1.40, 2.60), (sx * .62, 1.40, 2.80), .026, 8, DARK)
        tube(bm, (sx * .70, 1.40, 2.757), (sx * .50, 1.40, 2.868), .015, 8, CHR)
    # takim dolaplari: V tabanin altinda, gomme kapak + kilit + mentese
    for sx in (-1, 1):
        for y0, y1 in ((-.18, .56), (.64, 1.36), (1.44, 2.16), (2.24, 2.97)):
            yc, w = (y0 + y1) / 2, y1 - y0
            if sx < 0 and y0 > 2.2:                                  # kompaktor dolabi: ici bos, kapagi ayri parca
                for y in (y0 + .015, y1 - .015):
                    K.plate_y(bm, [(-.62, 1.075), (-1.15, 1.075), (-1.15, 1.53), (-1.09, 1.585), (-.62, 1.62)], y, .03, YEL)
                K.plate_y(bm, [(-.62, 1.535), (-1.145, 1.535), (-1.09, 1.585), (-.62, 1.62)], yc, w, YEL)
                box(bm, (-.885, yc, 1.082), (.53, w, .014), DARK)
                box(bm, (-.628, yc, 1.31), (.016, w - .06, .45), CAB)
                continue
            xs = [(sx * .62, 1.075), (sx * 1.15, 1.075), (sx * 1.15, 1.53), (sx * 1.09, 1.585), (sx * .62, 1.62)]
            K.plate_y(bm, xs, yc, w, YEL)
            K.beam(bm, sx * 1.152, [(yc - w / 2 + .05, 1.30, .008, .19), (yc + w / 2 - .05, 1.30, .008, .19)], CAB, r=.006, n=1)
            box(bm, (sx * 1.164, yc, 1.30), (.012, w - .20, .28), CAB, bevel=.005)
            box(bm, (sx * 1.172, yc, 1.17), (.014, .13, .045), ALU, bevel=.004)
            for dy in (-w * .30, w * .30):
                cyl(bm, (sx * 1.163, yc + dy, 1.492), .013, .09, segments=6, axis='Y', mat_idx=ALU)
    for y in (.60, 1.40):                                            # tirmik askilari
        box(bm, (-1.195, y, 1.645), (.06, .04, .018), DARK)
        box(bm, (-1.222, y, 1.665), (.012, .04, .05), DARK)
    # yazilar
    for sx in (1, -1):
        side = lambda u, v, d, yc, zc, s=sx: (s * (1.137 + d), yc + s * u, zc + v)
        text(bm, "ASFALT", .13, CAB, lambda u, v, d: side(u, v, d, 1.00 if sx > 0 else 1.80, 2.24), spacing=1.10)
        text(bm, "BAKIM", .13, CAB, lambda u, v, d: side(u, v, d, 1.80 if sx > 0 else 1.00, 2.24), spacing=1.10)

    # ================= 4. ON PLATFORM: brulor, gaz tupleri, baca, merdiven, korkuluk =================
    box(bm, (0, -.80, 1.085), (2.26, .92, .02), ALU)
    K.pillow(bm, .52, -.74, 1.10, 1.66, .40, .30, .05, CAB, edge=.03, n=2)
    for k in range(6):
        box(bm, (.52, -1.045, 1.24 + k * .055), (.52, .016, .026), DARK)
        box(bm, (.925, -.74, 1.24 + k * .055), (.016, .38, .026), DARK)
    cyl(bm, (.52, -.38, 1.40), .12, .22, segments=14, axis='Y', mat_idx=ALU)
    tube(bm, (.72, -.62, 1.64), (.72, -.62, 2.42), .045, 12, ALU)
    tube(bm, (.72, -.62, 1.80), (.72, -.62, 2.20), .062, 12, ALU)
    tube(bm, (.72, -.62, 2.42), (.72, -.74, 2.53), .045, 12, ALU)
    for x in (-.14, -.44):
        cyl(bm, (x, -.82, 1.44), .135, .62, segments=16, mat_idx=GAS, bevel=.05)
        cyl(bm, (x, -.82, 1.79), .05, .10, segments=10, mat_idx=ALU)
        cyl(bm, (x, -.82, 1.115), .125, .04, segments=16, mat_idx=DARK)
    box(bm, (-.29, -.68, 1.52), (.64, .025, .05), DARK)
    GT.bm_add_polyline_tube(bm, [(-.14, -.82, 1.83), (0, -.70, 1.88), (.18, -.66, 1.60)], .014, segments=6, mat_idx=HOSE)
    for sx in (-1, 1):
        for y in (-1.24, -.80, -.36):
            tube(bm, (sx * 1.10, y, 1.07), (sx * 1.10, y, 2.02), .019, 8, YEL)
        GT.bm_add_polyline_tube(bm, [(sx * 1.10, -1.24, 2.02), (sx * 1.10, -.36, 2.02)], .021, segments=8, mat_idx=YEL)
        tube(bm, (sx * 1.10, -1.24, 1.55), (sx * 1.10, -.36, 1.55), .016, 8, YEL)
    # sag on kosede siloya cikan merdiven
    for x in (-1.02, -.72):
        tube(bm, (x, -.30, 1.10), (x, -.30, 2.75), .018, 8, ALU)
    for k in range(6):
        tube(bm, (-1.02, -.30, 1.28 + k * .27), (-.72, -.30, 1.28 + k * .27), .014, 6, ALU)

    # ================= 5. ARKA: helezon, oluk, kumanda, tabela, kompaktor =================
    yb = Y1 + .001
    tmp = bmesh.new()                                                # V tabandan inen helezon yuvasi
    K.loft(tmp, [[(px, y, z + pz) for px, pz, _ in K.rring(0, 0, 0, hx, hz, r, 3)] for y, z, hx, hz, r in
                 ((2.70, 1.40, .34, .24, .10), (3.05, 1.36, .24, .20, .12), (3.12, 1.35, .19, .19, .18), (3.46, 1.35, .19, .19, .18))], YEL)
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    GT._merge_bmesh(bm, tmp); tmp.free()
    for y, r in ((3.13, .23), (3.44, .23)):
        cyl(bm, (0, y, 1.35), r, .035, segments=18, axis='Y', mat_idx=DARK)
    for k in range(8):
        a = math.radians(22.5 + 45 * k)
        cyl(bm, (math.cos(a) * .205, 3.465, 1.35 + math.sin(a) * .205), .012, .016, segments=6, axis='Y', mat_idx=ALU)
    cyl(bm, (0, 3.50, 1.35), .10, .11, segments=14, axis='Y', mat_idx=CAB, bevel=.015)
    for sx in (-1, 1):
        GT.bm_add_polyline_tube(bm, [(sx * .07, 3.52, 1.43), (sx * .16, 3.52, 1.60), (sx * .34, 3.30, 1.66), (.52 + sx * .05, 3.10, 1.62)], .013, segments=6, mat_idx=HOSE)
    # donen dokum olugu
    cyl(bm, (0, 3.30, 1.10), .15, .16, segments=16, mat_idx=DARK)
    cyl(bm, (0, 3.30, 1.035), .185, .03, segments=16, mat_idx=YEL)
    tmp = bmesh.new()
    K.loft(tmp, [K.rring(0, y, z, hx, hy, .05, 2) for y, z, hx, hy in ((3.47, .72, .12, .08), (3.41, .84, .14, .11), (3.30, 1.02, .15, .15))], CAB)
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    GT._merge_bmesh(bm, tmp); tmp.free()
    box(bm, (0, 3.47, .717), (.19, .11, .012), ASPH)
    for sx in (-1, 1):                                               # katlanan olugun mafsal kollari
        tube(bm, (sx * .175, 3.30, .80), (sx * .175, CHUTE[1], CHUTE[2]), .018, 8, DARK)
        tube(bm, (sx * .175, 3.24, .56), (sx * .175, CHUTE[1], CHUTE[2]), .014, 8, DARK)
        cyl(bm, (sx * .175, CHUTE[1], CHUTE[2]), .03, .035, segments=12, axis='X', mat_idx=DARK)
    # sag arkada kumanda panosu
    box(bm, (.60, 3.10, 1.52), (.30, .14, .40), CAB, bevel=.015)
    for k, m in enumerate((RED, WHT, AMB)):
        cyl(bm, (.52 + k * .08, 3.175, 1.64), .018, .016, segments=10, axis='Y', mat_idx=m)
    for k in range(3):
        tube(bm, (.52 + k * .08, 3.165, 1.46), (.52 + k * .08, 3.225, 1.52), .008, 6, CHR)
        cyl(bm, (.52 + k * .08, 3.23, 1.525), .015, .02, segments=8, axis='Y', mat_idx=CAB)
    # yon tabelasi + iki calisma lambasi + iki doner ikaz
    box(bm, (0, yb + .035, 2.29), (1.06, .05, .36), CAB, bevel=.012)
    K.face(bm, [(.50, yb + .062, 2.135), (-.50, yb + .062, 2.135), (-.50, yb + .062, 2.445), (.50, yb + .062, 2.445)], LED, (0, 1, 0), [(0, 0), (1, 0), (1, 1), (0, 1)])
    for sx in (-1, 1):
        box(bm, (sx * .80, yb + .05, 2.40), (.20, .07, .12), CAB, bevel=.015)
        box(bm, (sx * .80, yb + .088, 2.40), (.16, .012, .085), WHT)
        cyl(bm, (sx * .98, 2.86, 2.60), .075, .07, segments=12, mat_idx=DARK)
        cyl(bm, (sx * .98, 2.86, 2.69), .065, .11, segments=14, mat_idx=BCN, bevel=.02)
        # alt koselerde kirmizi-beyaz ikaz levhasi
        x0 = sx * 1.12
        K.stripes(bm, (x0, yb + .005, 2.02), (-sx * .22, 0, 0), (0, 0, .46), 2, (TR, TW), (0, 1, 0), slant=.5)
        box(bm, (sx * .98, 3.10, 1.20), (.28, .02, .22), DARK)
        K.stripes(bm, (sx * 1.12, 3.115, 1.09), (-sx * .28, 0, 0), (0, 0, .22), 3, (TR, TW), (0, 1, 0))
    for k in range(3):
        z = 1.11 + k * .085
        box(bm, (-.88, -.62, z), (.27, .27, .02), CAB)
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, segments=14, radius1=.105, radius2=.024, depth=.42)
        bmesh.ops.translate(tmp, verts=tmp.verts, vec=(-.88, -.62, z + .22))
        for f in tmp.faces:
            f.material_index = CONE
        GT._merge_bmesh(bm, tmp); tmp.free()
    cyl(bm, (-.88, -.62, 1.555), .056, .075, segments=14, mat_idx=TW)
    hopper = make("Asphalt_Body", bm)

    # ================= 6. HAREKETLI PARCALAR VE EL ALETLERI =================
    poly = GT.bm_add_polyline_tube
    # katlanan dokum olugu: mafsaldan arkaya (+Y) uzanan U kesitli tekne
    cx, cy, cz = CHUTE
    bm = bmesh.new()
    ya, yb2 = cy - .18, cy + .86
    box(bm, (0, (ya + yb2) / 2, cz), (.28, yb2 - ya, .012), CAB)
    box(bm, (0, (ya + yb2) / 2, cz + .008), (.24, yb2 - ya - .02, .006), ASPH)
    for sx in (-1, 1):
        box(bm, (sx * .138, (ya + yb2) / 2, cz + .045), (.012, yb2 - ya, .09), CAB)
        box(bm, (sx * .148, (ya + yb2) / 2, cz + .086), (.022, yb2 - ya, .014), YEL)
    K.stripes(bm, (.13, cy + .10, cz - .0075), (0, .70, 0), (-.26, 0, 0), 4, (TR, TW), (0, 0, -1))
    chute = make("Asphalt_Chute", bm, CHUTE)
    chute.rotation_euler.x = 1.50                                    # park: dik katli

    # kompaktor dolabinin yukari acilan kapagi
    yc, w, hinge = 2.605, .73, (-1.152, 2.605, 1.492)
    bm = bmesh.new()
    K.beam(bm, -1.156, [(yc - w / 2 + .04, 1.305, .008, .20), (yc + w / 2 - .04, 1.305, .008, .20)], CAB, r=.006, n=1)
    box(bm, (-1.166, yc, 1.30), (.012, w - .20, .28), CAB, bevel=.005)
    box(bm, (-1.174, yc, 1.17), (.014, .13, .045), ALU, bevel=.004)
    for dy in (-w * .30, w * .30):
        cyl(bm, (-1.165, yc + dy, 1.492), .013, .09, segments=6, axis='Y', mat_idx=ALU)
    door = make("Asphalt_Door", bm, hinge)

    # plakali kompaktor: on = -Y, orijin yerde ve ortada
    bm = bmesh.new()
    prof_x(bm, [(-.30, .085), (-.245, .012), (.22, .012), (.29, .065), (.285, .085), (.215, .036), (-.235, .036), (-.29, .105)], -.20, .20, mat_idx=DARK)
    K.pillow(bm, 0, -.02, .035, .135, .145, .19, .04, CAB, edge=.02, n=2)
    for sx in (-1, 1):
        box(bm, (sx * .165, 0, .160), (.045, .46, .045), TORG, bevel=.008)
        for y in (-.17, .17):
            cyl(bm, (sx * .165, y, .10), .03, .08, segments=10, mat_idx=HOSE)
        poly(bm, [(sx * .165, -.20, .17), (sx * .165, -.20, .33), (sx * .165, -.13, .405), (sx * .165, .11, .405), (sx * .165, .20, .32), (sx * .165, .20, .17)], .014, segments=7, mat_idx=TORG)
        cyl(bm, (sx * .18, .20, .30), .025, .03, segments=10, axis='X', mat_idx=DARK)
    for y in (-.21, .21):
        box(bm, (0, y, .160), (.33, .04, .045), TORG, bevel=.008)
    for y in (-.11, .10):
        tube(bm, (-.165, y, .405), (.165, y, .405), .012, 7, TORG)
    box(bm, (0, -.005, .408), (.05, .22, .014), TORG)
    cyl(bm, (0, -.155, .285), .092, .285, segments=16, axis='X', mat_idx=TGRY, bevel=.03)
    cyl(bm, (0, -.155, .383), .022, .02, segments=8, mat_idx=CAB)
    box(bm, (.01, .065, .245), (.20, .20, .15), CAB, bevel=.02)
    box(bm, (.01, .055, .345), (.16, .15, .06), TW, bevel=.02)
    cyl(bm, (-.115, .065, .25), .068, .05, segments=14, axis='X', mat_idx=DARK, bevel=.012)
    cyl(bm, (.125, .02, .19), .075, .035, segments=14, axis='X', mat_idx=CAB, bevel=.01)
    cyl(bm, (.06, .165, .33), .032, .11, segments=10, axis='X', mat_idx=ALU, bevel=.008)
    poly(bm, [(.13, -.17, .21), (.185, -.255, .19), (.185, -.262, .14), (-.185, -.262, .14)], .009, segments=6, mat_idx=GAS)
    comp = make("Tool_Compactor", bm)
    bm = bmesh.new()
    poly(bm, [(-.197, .20, .30), (-.197, .47, .78), (-.187, .50, .825), (-.155, .515, .85), (.155, .515, .85), (.187, .50, .825), (.197, .47, .78), (.197, .20, .30)], .0135, segments=8, mat_idx=DARK)
    tube(bm, (-.13, .515, .85), (.13, .515, .85), .018, 8, HOSE)
    handle = make("Tool_Compactor_Handle", bm, (0, .20, .30))

    # asfalt tirmigi (gelberi): sap +Z, orijin agzin yere degen ortasinda
    bm = bmesh.new()
    K.plate_y(bm, [(-.30, 0), (.30, 0), (.30, .075), (.06, .10), (-.06, .10), (-.30, .075)], 0, .010, ALU)
    for sx in (-1, 1):
        tube(bm, (sx * .13, .006, .07), (0, .010, .26), .008, 6, DARK)
    tube(bm, (0, .008, .08), (0, .008, 1.58), .0145, 8, TORG)
    tube(bm, (0, .008, 1.38), (0, .008, 1.59), .0175, 8, HOSE)
    rake = make("Tool_Rake", bm)

    # ================= 7. HIYERARSI, TEKERLEKLER =================
    root = bpy.data.objects.new("Asphalt_Root", None)
    col.objects.link(root)
    GT._parent_keep_world(handle, comp)
    comp.location = (-.885, yc, 1.09)                                # dolapta, onu aracin arkasina bakar
    comp.rotation_euler.z = math.pi
    comp.scale = (.95, .95, .95)
    handle.rotation_euler.x = 2.09
    handle.scale = (1, .7, .7)
    rake.location, rake.rotation_euler = (-1.205, .22, 1.668), (-math.pi / 2, math.pi / 2, 0)
    bpy.context.view_layer.update()
    for o in (cab, chassis, fenders, hopper, chute, door, comp, rake):
        GT._parent_keep_world(o, root)
    K.add_wheels(col, root, [g["tire"], g["alu"]], Y_FRONT, Y_REAR, R)
    K.export(col, os.path.join(OUT_DIR, "asphalt_truck.glb"))


if __name__ == "__main__":
    main()
