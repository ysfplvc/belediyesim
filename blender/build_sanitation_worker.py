"""
Temizlik gorevlisi (arka basamakta duran / yuruyen iki gorevli) - prosedurel heykel -> dusuk poligon + doku + iskelet.

Calistirma:  blender -b --factory-startup -P blender/build_sanitation_worker.py [-- --draft]
Cikti: assets/worker/sanitation_worker.glb/.blend, worker_a_color.jpg, worker_b_color.jpg, worker_normal.jpg
"-- --fire" ile itfaiyeci uretilir (kaskli, lacivert yanmaz takim): assets/worker/firefighter.glb, firefighter_color.jpg, firefighter_normal.jpg
Tek geometri, iki kisi: A sakalli + lacivert sapka (GLB icinde), B biyikli + sari sapka (worker_b_color.jpg, JS yukler).
Kemik adlari js/workers.js animasyonlariyla ayni: Pelvis, Torso, Head, Shoulder/Elbow/Hip/Knee_L|R (hepsi dinlenmede dondurulmemis).
Koordinat: Blender (yuz -Y, yukari Z, ayak tabani z=0). Heykel kollar acik (A-poz) yapilir, sonra kollar indirilir.
"""
import bpy, bmesh, math, os, sys, time
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import build_driver as D
from build_driver import V, F, ln, ell, cap, smin, smax, poly, sstep, cloth, srgb, mix, noise

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "worker")
DRAFT = "--draft" in sys.argv
NAME = "firefighter" if "--fire" in sys.argv else "sanitation_worker"
FIRE = "--fire" in sys.argv                    # itfaiyeci: kask + yanmaz takim
HEAD_TRIS, BODY_TRIS = (860 if FIRE else 720), 1800

D.HC = V(0, -.030, 1.637); D.HEAD_TILT = 0.0
SH, EL, WR = V(.212, 0, 1.400), V(.222, .004, 1.130), V(.232, -.006, .905)
HIP, KN, AN = V(.095, 0, .860), V(.095, 0, .450), V(.102, .014, .110)
TH = math.radians(38); C, S = math.cos(TH), math.sin(TH)
JOINTS = {"Pelvis": (None, (0, 0, .90)), "Torso": ("Pelvis", (0, 0, .985)), "Head": ("Torso", (0, 0, 1.485))}
for n_, s_ in (("L", 1), ("R", -1)):
    JOINTS["Shoulder_" + n_] = ("Torso", (s_ * SH[0], SH[1], SH[2])); JOINTS["Elbow_" + n_] = ("Shoulder_" + n_, (s_ * EL[0], 0, EL[2]))
    JOINTS["Hip_" + n_] = ("Pelvis", (s_ * HIP[0], 0, HIP[2])); JOINTS["Knee_" + n_] = ("Hip_" + n_, (s_ * KN[0], 0, KN[2]))


def to_rest(ax, z):
    dx, dz = ax - F(SH[0]), z - F(SH[2]); return dx * F(C) + dz * F(S) + F(SH[0]), -dx * F(S) + dz * F(C) + F(SH[2])


# ---------------------------------------------------------------- BAS + SAPKA
def head_parts(P):
    s, (x, ax, f, z) = D.head_parts(P); q = (x, f, z)
    line = F(.036) + F(.18) * f
    dome = smax(ell(q, (0, -.014, .040), (.0862, .1090, .0880)), line - z, .003)
    dome = smin(dome, ell(q, (0, -.014, .129), (.007, .007, .004)), .003)
    zb = F(.0535) - F(3.4) * x * x - F(.22) * (f - F(.085))
    brim = np.maximum(np.maximum(np.abs(z - zb) - F(.0024), (np.sqrt((x / F(.073)) ** 2 + ((f - F(.072)) / F(.092)) ** 2) - 1) * F(.07)), F(.060) - f)
    capd = smin(dome, brim, .004)
    if FIRE:                                   # itfaiye kaski: genis kubbe, tepe ibigi, cepecevre siperlik, one egik alt kenar
        line = F(.012) + F(.20) * f
        dome = smax(ell(q, (0, -.012, .046), (.1080, .1330, .1060)), line - z, .004)
        dome = smin(dome, smax(ell(q, (0, -.012, .050), (.0120, .1370, .1150)), line - z, .003), .010)
        rr = np.sqrt((x / F(.1230)) ** 2 + ((f + F(.012)) / F(.1540)) ** 2)
        brim = np.maximum(np.maximum(np.abs(z - line - F(.004) + F(.05) * np.maximum(rr - F(.85), 0)) - F(.0040), (rr - 1) * F(.1230)), (F(.80) - rr) * F(.1230))
        capd = smin(dome, brim, .008)
    s["hair"] = smax(s["hair"], z - line - F(.004), .003); s["cap"] = capd; s["line"] = line
    return s, (x, ax, f, z)


def head_sdf(P):
    s, _ = head_parts(P); d = smax(smin(s["skin"], s["brow"], .003), F(1.468) - P[2], .003)
    return np.minimum(np.minimum(np.minimum(d, s["ball"]), s["hair"]), s["cap"])


def head_color(v, who):
    kw = dict(A=dict(), B=dict(skin_hex="#CB9875", hair_hex="#3A3430", beard_kind="mustache"))[who]
    c = D.head_color(v, **kw); P = tuple(v[:, i].astype(F) for i in range(3)); s, (x, ax, f, z) = head_parts(P); n = len(v)
    capm = s["cap"] < np.minimum(np.minimum(s["skin"], s["hair"]), s["ball"]) + .0003
    k = np.tile(srgb({"A": "#1C3D63", "B": "#E2AC12"}[who]), (n, 1)) * (1 + .05 * noise(P, 700))[:, None]
    seam = (ax < .0011) * (z > .055) + (np.abs(np.abs(x) - .75 * (f + .014)) < .0012) * (z > .06)
    k *= (1 - .35 * np.clip(seam, 0, 1))[:, None]
    k = mix(k, srgb("#E9EDF0"), ((ax < .021) & (np.abs(z - .083) < .0105) & (f > .04)) * 1.)
    k = mix(k, srgb("#1F7A3A"), ((ax < .017) & (np.abs(z - .083) < .0035) & (f > .04)) * 1.)
    k = mix(k, k * .45, ((z < .0505 - 3.4 * x * x - .22 * (f - .085)) & (f > .095)) * 1.)
    if FIRE:                                   # sari kabuk, koyu alt kenar, gumus bant, kirmizi arma
        ln_ = s["line"]
        k = np.tile(srgb("#F0B90B"), (n, 1)) * (1 + .03 * noise(P, 500))[:, None]
        k = mix(k, srgb("#C6CBD0"), (np.abs(z - ln_ - .026) < .0075) * 1.)
        k = mix(k, srgb("#17191C"), (z < ln_ + .0095) * 1.)
        k = mix(k, srgb("#B81410"), ((ax < .026) & (z > ln_ + .038) & (z < ln_ + .082) & (f > .05)) * 1.)
        k = mix(k, srgb("#F4F6F8"), ((ax < .017) & (np.abs(z - ln_ - .060) < .0040) & (f > .05)) * 1.)
    return np.where(capm[:, None], k, c)


# ---------------------------------------------------------------- GOVDE
def parts(P):
    x, y, z = P; ax = np.sqrt(x * x + F(1e-8)); m = (ax, y, z)
    # govde
    t = ell(P, (0, .008, 1.270), (.172, .122, .190))
    t = smin(t, ell(P, (0, -.006, 1.100), (.154, .122, .160)), .07)
    t = smin(t, ell(P, (0, .008, .935), (.170, .132, .120)), .06)
    t = smin(t, cap(m, (.040, .018, 1.448), (.178, .006, 1.402), .044, .056), .045)
    fold = cloth(P, .0040, 14, 20, 58, .4) * np.exp(-((z - 1.02) / .09) ** 2) + cloth(P, .0022, 40, 25, -34, 2.)
    torso = t + fold
    # kol (dinlenme duzeninde hesaplanir)
    rx, rz = to_rest(ax, z); Q = (rx, y, rz); N = (rx * np.sign(x), y, rz)
    arm = smin(cap(Q, SH, EL, .0600, .0500), cap(Q, EL, WR + (0, 0, .015), .0500, .0375), .03)
    de = ln(rx - F(EL[0]), y - F(EL[1]), rz - F(EL[2])); ds = ln(rx - F(SH[0]), y, rz - F(SH[2]))
    arm = arm + cloth(N, .0052, 30, 58, 30, 1.1) * np.exp(-(de / .10) ** 2) + cloth(N, .0032, 55, 10, 48, 2.) * np.exp(-(ds / .12) ** 2) + cloth(N, .0016, 22, 40, 85, .7)
    # yaka
    rr = np.sqrt(x * x + ((y - F(.016)) / F(1.05)) ** 2); zc = z - F(1.486) - (y - F(.016)) * F(.32)
    collar = np.maximum(np.abs(rr - F(.0690) - np.maximum(zc, -.02) * F(.12)) - F(.0050), np.abs(zc + F(.012)) - F(.0360))
    collar = smax(collar, -np.maximum(ax - F(.010) - np.maximum(z - F(1.455), 0) * F(.5), y - F(.016)), .004)
    jacket = smax(torso, F(.872) - z, .006)
    jacket = smin(jacket, ell(P, (0, .004, 1.442), (.064, .062, .030)), .012)     # yaka ici (atlet)
    jacket = smin(smin(jacket, arm, .034), collar, .010)
    # yelek
    vneck = np.maximum(ax - np.maximum(z - F(1.330), 0) * F(.42) - F(.002), y - F(.01))
    hole = ln((ax - F(.236)) * F(.95), y * F(.80), (z - F(1.392)) * F(.80)) - F(.078)
    vest = smax(smax(torso - F(.0085), -vneck, .004), -hole, .004)
    vest = smax(vest, ax - F(.200), .004); vest = np.maximum(np.maximum(vest, F(.918) - z), z - F(1.488))
    vest = np.where(z > F(1.462), np.maximum(vest, F(.077) - rr), vest)
    bx = np.maximum(np.maximum(np.abs(x - F(.088)) - F(.020), np.abs(y + F(.122)) - F(.016)), np.abs(z - F(1.290)) - F(.040))   # telsiz
    radio = smax(bx, bx, .004)
    # pantolon
    leg = smin(cap(m, (.096, .006, .850), KN + (.004, -.004, 0), .0900, .0640), cap(m, KN + (.004, -.004, 0), AN, .0640, .0570), .03)
    leg = smin(leg, ell(m, (.101, .022, .330), (.056, .056, .110)), .03)
    leg = leg + cloth(P, .0046, 26, 40, 46, .9) * np.exp(-((z - .46) / .075) ** 2) + cloth(P, .0052, 20, 24, 95, .3) * np.exp(-((z - .13) / .06) ** 2) + cloth(P, .0022, 30, 34, 18, 2.)
    pock = sstep(.125, .140, ax) * sstep(.066, .058, np.abs(y - F(.006))) * sstep(.088, .080, np.abs(z - F(.640)))
    kp = sstep(-.012, -.030, y) * sstep(.075, .060, np.abs(z - F(.455))) * sstep(.050, .040, np.abs(ax - F(.100)))
    leg = leg - F(.0085) * pock - F(.0065) * kp
    tr = smax(smin(ell(P, (0, .010, .915), (.158, .122, .118)), leg, .035), F(.082) - z, .006)
    # bot
    b = cap(m, (.102, .016, .165), (.102, .012, .070), .0450, .0440)
    b = smin(b, ell(m, (.103, -.050, .052), (.0445, .105, .0440)), .02); b = smin(b, ell(m, (.104, -.106, .046), (.0450, .056, .0400)), .015)
    b = smin(b, ell(m, (.102, .036, .045), (.0400, .045, .0450)), .015); b = smax(b, F(.004) - z, .003)
    sole = np.maximum(cap((ax, y, z * 0), (.102, .034, 0), (.105, -.106, 0), .0450, .0490), np.abs(z - F(.0135)) - F(.0135))
    # eldiven
    g = smin(cap(Q, (.236, -.028, .862), (.236, .018, .862), .0195), cap(Q, (.237, -.027, .838), (.237, .020, .838), .0180), .015)
    g = smin(g, cap(Q, (.235, -.006, .872), WR, .0240, .0300), .02)
    g = smin(g, cap(Q, (.232, -.006, .935), (.234, -.006, .898), .0415, .0385), .008)
    for yo, r in ((-.0315, .0108), (-.0105, .0114), (.0105, .0110), (.0295, .0098)):
        g = smin(g, poly(Q, [(.241, yo, .828), (.239, yo, .800), (.222, yo, .784), (.203, yo, .791), (.198, yo, .810)], [r, r, r, r * .95, r * .85], .003), .0035)
    g = smin(g, poly(Q, [(.228, -.036, .866), (.212, -.050, .838), (.203, -.044, .814)], [.0135, .0115, .0098], .004), .010)
    return dict(jacket=jacket, vest=vest, radio=radio, tr=tr, boot=b, sole=sole, glove=g), (x, ax, y, z, rx, rz)


KEYS = ("jacket", "vest", "radio", "tr", "boot", "sole", "glove")


def body_sdf(P):
    b, _ = parts(P); d = b["jacket"]
    for k in KEYS[1:]: d = np.minimum(d, b[k])
    return d


def body_color(v):
    P = tuple(v[:, i].astype(F) for i in range(3)); b, (x, ax, y, z, rx, rz) = parts(P); n = len(v)
    who = np.argmin(np.stack([b[k] for k in KEYS]), 0)
    weave = (1 + .05 * noise(P, 700) + .07 * noise(P, 45))[:, None]
    T = lambda h: np.tile(srgb(h), (n, 1))
    silver = srgb("#C6CBD0")
    ja = T("#24344E") * weave
    band = (np.abs(rz - 1.235) < .0235) & (rx > .15) & (b["jacket"] < b["vest"])
    ja = mix(ja, silver, band * 1.); ja = mix(ja, srgb("#121A28"), ((np.abs(np.abs(rz - 1.235) - .0255) < .0025) & (rx > .15)) * .8)
    ve = T("#C9DC1E") * weave
    vs = np.abs(ax - .112) < .0215; hs = (np.abs(z - 1.020) < .0245) | (np.abs(z - 1.140) < .0245)
    edge = (np.abs(np.abs(ax - .112) - .0240) < .0028) & (z > 1.165) | (np.abs(np.abs(z - 1.020) - .0270) < .0028) | (np.abs(np.abs(z - 1.140) - .0270) < .0028)
    ve = mix(ve, srgb("#8FA012"), edge * 1.); ve = mix(ve, silver, (hs | vs & (z > 1.165)) * 1.)
    ve = mix(ve, srgb("#3A3F20"), ((ax < .0036) & (y < -.05)) * 1.); ve = mix(ve, srgb("#8FA012"), (z < .926) * .8)
    tr = T("#1F2A3C") * weave
    tr = mix(tr, silver, ((np.abs(z - .255) < .0215) | (np.abs(z - .335) < .0215)) * 1.)
    tr = mix(tr, srgb("#141B27"), ((np.abs(z - .455) < .062) & (y < -.028) & (np.abs(ax - .100) < .042)) * .75)
    tr = mix(tr, srgb("#121926"), ((np.abs(z - .700) < .0030) & (ax > .13)) * .8)
    bo = T("#2B2420") * (1 + .10 * noise(P, 160))[:, None]
    lace = (y < -.02) & (y > -.085) & (np.abs(ax - .103) < .018) & (np.sin(z * 520 - y * 160) > .55); bo = mix(bo, srgb("#8A7A58"), lace * .9)
    bo = mix(bo, srgb("#1B1817"), (y < -.118) * .7)
    so = T("#141414"); so = mix(so, srgb("#B07A1E"), ((z > .0205) & (z < .0265)) * .6)
    gl = T("#30353A") * weave; gl = mix(gl, srgb("#C46A1C"), ((rx < .2365) & (rz < .872)) * .8); gl = mix(gl, srgb("#14171A"), (np.abs(rz - .905) < .004) * .9)
    ra = T("#111317"); ra = mix(ra, srgb("#3C434B"), ((z > 1.272) & (z < 1.305) & (np.abs(x - .088) < .014)) * (np.sin(z * 1400) > 0))
    if FIRE:                                   # lacivert yanmaz takim: sari/gumus/sari bantlar
        lime = srgb("#C9DC1E")
        def bands(c, m, h, w=.0215):
            c = mix(c, lime, (m & (np.abs(h) < w + .011)) * 1.); return mix(c, silver, (m & (np.abs(h) < w - .006)) * 1.)
        ja = bands(T("#1A2130") * weave, (rx > .15) & (b["jacket"] < b["vest"]), rz - 1.235)
        ja = bands(ja, (rx > .15) & (b["jacket"] < b["vest"]), rz - .985)
        ve = T("#1A2130") * weave
        ve = bands(ve, z > 0, z - 1.020); ve = bands(ve, z > 0, z - 1.180)
        ve = mix(ve, srgb("#0D1119"), ((ax < .0060) & (y < -.05)) * 1.); ve = mix(ve, srgb("#0D1119"), (z < .930) * .8)
        tr = bands(T("#1A2130") * weave, z < .5, z - .280)
        tr = mix(tr, srgb("#0F141D"), ((np.abs(z - .455) < .062) & (y < -.028) & (np.abs(ax - .100) < .042)) * .8)
        bo = T("#15161A") * (1 + .10 * noise(P, 160))[:, None]; bo = mix(bo, srgb("#D9A50F"), ((z > .135) & (z < .150)) * .9)
        gl = T("#3A2C1C") * weave; gl = mix(gl, srgb("#C9A06A"), ((rx < .2365) & (rz < .872)) * .7)
    c = np.stack([ja, ve, ra, tr, bo, so, gl])[who, np.arange(n)]
    return np.maximum(c, 0)


# ---------------------------------------------------------------- agirliklar + kollari indirme
def weights(p, is_head):
    x, y, z = p.T; ax = np.abs(x); dx, dz = ax - SH[0], z - SH[2]
    u = dx * S - dz * C; rx = dx * C + dz * S; rz = SH[2] - u
    arm = sstep(-.030, .055, u) * sstep(-.095, -.062, rx) * ~is_head; fore = sstep(EL[2] + .040, EL[2] - .040, rz)
    leg = sstep(.915, .780, z) * ~is_head * (1 - arm); right = sstep(.012, -.012, x); shin = sstep(KN[2] + .045, KN[2] - .045, z)
    head = np.where(is_head, sstep(1.470, 1.525, z), 0.)
    core = (1 - arm - leg - head); up = np.where(is_head, 1., sstep(.920, 1.060, z)); W = {k: np.zeros(len(p)) for k in JOINTS}
    W["Head"] = head; W["Torso"] = core * up; W["Pelvis"] = core * (1 - up)
    for n, sd in (("L", 1 - right), ("R", right)):
        a = arm * ((x > 0) if n == "L" else (x <= 0))
        W["Shoulder_" + n] = a * (1 - fore); W["Elbow_" + n] = a * fore; W["Hip_" + n] = leg * sd * (1 - shin); W["Knee_" + n] = leg * sd * shin
    r = np.stack([rx + SH[0], y, dz * C - dx * S + SH[2]], 1); r[:, 0] *= np.where(x > 0, 1, -1)
    return W, p * (1 - arm[:, None]) + r * arm[:, None]


def back_text(hi):
    out = []
    for s, zc, w in ((("İTFAİYE", 1.300, .205),) if FIRE else (("BELEDİYE", 1.335, .150), ("TEMİZLİK", 1.285, .150))):
        cu = bpy.data.curves.new(s, 'FONT'); cu.body = s; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 3
        fp = "C:/Windows/Fonts/arialbd.ttf"
        if os.path.exists(fp): cu.font = bpy.data.fonts.load(fp)
        ob = bpy.data.objects.new(s, cu); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.update()
        k = w / ob.dimensions.x; ob.scale = (k, k, k); ob.rotation_euler = (math.pi / 2, 0, math.pi); ob.location = (0, .30, zc)
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        bpy.ops.object.convert(target='MESH'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        for v in ob.data.vertices:
            hit, loc, _, _ = hi.ray_cast((v.co.x, .30, v.co.z), (0, -1, 0)); v.co.y = (loc.y if hit else .13) + .0030
        ob.data.update()
        a = ob.data.color_attributes.new("Col", 'FLOAT_COLOR', 'POINT'); col = np.tile(np.append(srgb("#E9EDF0" if FIRE else "#16233A"), 1.), (len(ob.data.vertices), 1)).astype(np.float32)
        a.data.foreach_set("color", col.ravel()); out.append(ob)
    return out


T0 = time.time()
def tick(m): print('SURE %-10s %.1f' % (m, time.time() - T0), flush=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    hv, bv = (.0024, .0060) if DRAFT else (.0013, .0032)
    HC = D.HC
    ph, t, q = D.extract(head_sdf, HC + V(-.130, -.185, -.190), HC + V(.130, .175, .180), hv) if FIRE else D.extract(head_sdf, HC + V(-.105, -.185, -.190), HC + V(.105, .130, .145), hv); hi_h = D.to_mesh("hi_head", ph, t, q, head_color(ph, "A"))
    pb, t, q = D.extract(body_sdf, V(-.66, -.20, -.015), V(.66, .17, 1.53), bv); hi_b = D.to_mesh("hi_body", pb, t, q, body_color(pb))
    print("HIGH", len(hi_h.data.polygons), len(hi_b.data.polygons)); bpy.context.view_layer.update()
    tick('heykel'); text = back_text(hi_b); his = [hi_h, hi_b] + text
    lh = D.decimated(hi_h, HEAD_TRIS, "low_head"); lb = D.decimated(hi_b, BODY_TRIS, "low_body")
    bm = bmesh.new(); bm.from_mesh(lh.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 1.4695), plane_no=(0, 0, -1), clear_outer=True); bm.to_mesh(lh.data); bm.free()
    g = lh.vertex_groups.new(name="isH"); g.add(range(len(lh.data.vertices)), 1.0, 'REPLACE')
    for ob, (u0, uw) in ((lh, (0, .34)), (lb, (.34, .66))):
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        while ob.data.uv_layers: ob.data.uv_layers.remove(ob.data.uv_layers[0])
        ob.data.uv_layers.new(name="UVMap")
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.006); bpy.ops.object.mode_set(mode='OBJECT')
        for l in ob.data.uv_layers[0].data: l.uv = (l.uv[0] * uw + u0, l.uv[1])
    bpy.ops.object.select_all(action='DESELECT'); lh.select_set(True); lb.select_set(True); bpy.context.view_layer.objects.active = lb
    bpy.ops.object.join(); low = lb; low.name = low.data.name = "Worker_Body"
    while low.data.color_attributes: low.data.color_attributes.remove(low.data.color_attributes[0])
    low.data.polygons.foreach_set("use_smooth", [True] * len(low.data.polygons)); low.data.validate()
    tick('sade')
    # pisirme
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 8 if DRAFT else 12; sc.cycles.device = 'CPU'
    hm = bpy.data.materials.new("hi"); hm.use_nodes = True; nt = hm.node_tree; nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial"); e = nt.nodes.new("ShaderNodeEmission"); vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Col"
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion"); ao.inputs["Distance"].default_value = .07; ao.samples = 8
    pw = nt.nodes.new("ShaderNodeMapRange"); pw.inputs["To Min"].default_value = .28
    mx = nt.nodes.new("ShaderNodeVectorMath"); mx.operation = 'SCALE'
    nt.links.new(ao.outputs["AO"], pw.inputs["Value"]); nt.links.new(vc.outputs["Color"], mx.inputs[0]); nt.links.new(pw.outputs[0], mx.inputs["Scale"])
    nt.links.new(mx.outputs[0], e.inputs["Color"]); nt.links.new(e.outputs[0], o.inputs["Surface"])
    for h in his: h.data.materials.clear(); h.data.materials.append(hm)
    lm = bpy.data.materials.new("Mat_Worker_Body"); lm.use_nodes = True; nt = lm.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs["Roughness"].default_value = .74; b.inputs["Metallic"].default_value = 0
    low.data.materials.clear(); low.data.materials.append(lm); lm.use_backface_culling = True; nodes = {}
    for kind, size, cs in (("a_color", 1024, 'sRGB'),) + (() if FIRE else (("b_color", 1024, 'sRGB'),)) + (("normal", 1024, 'Non-Color'),):
        if kind == "b_color":
            hi_h.data.color_attributes["Col"].data.foreach_set("color", np.hstack([np.clip(head_color(ph, "B"), 0, 1), np.ones((len(ph), 1))]).astype(np.float32).ravel()); hi_h.data.update()
        im = bpy.data.images.new("worker_" + kind, size, size); im.colorspace_settings.name = cs; im.generated_color = (.5, .5, 1, 1) if kind == "normal" else (.05, .05, .06, 1)
        nd = nt.nodes.new("ShaderNodeTexImage"); nd.image = im; nt.nodes.active = nd
        bpy.ops.object.select_all(action='DESELECT'); [h.select_set(True) for h in his]; low.select_set(True); bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type='NORMAL' if kind == "normal" else 'EMIT', use_selected_to_active=True, cage_extrusion=.010, max_ray_distance=.024, margin=6, use_clear=False)
        fp = os.path.join(OUT, f"firefighter_{kind.replace('a_', '')}.jpg" if FIRE else f"worker_{kind}.jpg"); im.filepath_raw = fp; im.file_format = 'JPEG'; im.save(quality=88)
        j = bpy.data.images.load(fp); j.colorspace_settings.name = cs; nd.image = j; nodes[kind] = nd; bpy.data.images.remove(im)
    if not FIRE: nt.nodes.remove(nodes["b_color"])
    nt.links.new(nodes["a_color"].outputs["Color"], b.inputs["Base Color"])
    nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(nodes["normal"].outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs[0], b.inputs["Normal"])
    for h in his: bpy.data.objects.remove(h, do_unlink=True)
    tick('pisirme')
    # iskelet
    gi = low.vertex_groups["isH"].index; is_h = np.array([any(g.group == gi for g in v.groups) for v in low.data.vertices])
    p = np.array([v.co for v in low.data.vertices]); W, rest = weights(p, is_h)
    low.vertex_groups.clear(); low.data.vertices.foreach_set("co", rest.astype(np.float32).ravel()); low.data.update()
    tot = sum(W.values()); assert np.allclose(tot, 1, atol=1e-5), (tot.min(), tot.max())
    for k, w in W.items():
        g = low.vertex_groups.new(name=k)
        for i in np.nonzero(w > .004)[0]: g.add([int(i)], float(w[i]), 'REPLACE')
    arm = bpy.data.armatures.new("Worker_Root"); root = bpy.data.objects.new("Worker_Root", arm); sc.collection.objects.link(root)
    bpy.ops.object.select_all(action='DESELECT'); root.select_set(True); bpy.context.view_layer.objects.active = root; bpy.ops.object.mode_set(mode='EDIT')
    for k, (par, c) in JOINTS.items():
        eb = arm.edit_bones.new(k); eb.head = c; eb.tail = Vector(c) + Vector((0, 0, .08)); eb.align_roll(Vector((0, -1, 0)))
        if par: eb.parent = arm.edit_bones[par]
    bpy.ops.object.mode_set(mode='OBJECT')
    low.parent = root; md = low.modifiers.new("Armature", 'ARMATURE'); md.object = root
    zz = rest[:, 2]; print("WORKER TRIS", sum(len(f.vertices) - 2 for f in low.data.polygons), "bas", int(is_h.sum()), "z", zz.min().round(4), zz.max().round(4))
    bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, NAME + ".blend"))
    bpy.ops.object.select_all(action='DESELECT'); root.select_set(True); low.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, NAME + ".glb"), export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_animations=False, export_skins=True, export_extras=False)
    tick('glb')
    # onizleme
    w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.55, .62, .70, 1); sc.world = w
    ld = bpy.data.lights.new("s", 'SUN'); ld.energy = 2.6; lo = bpy.data.objects.new("s", ld); lo.rotation_euler = (-.75, .45, 0); sc.collection.objects.link(lo)
    ld2 = bpy.data.lights.new("s2", 'SUN'); ld2.energy = 1.6; l2 = bpy.data.objects.new("s2", ld2); l2.rotation_euler = (.8, -.4, 0); sc.collection.objects.link(l2)
    co = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(co); sc.camera = co
    sc.cycles.samples = 12; sc.view_settings.view_transform = 'Standard'
    for nme, loc, tgt, lens, rx, ry in (("yuz", (.35, -1.25, 1.70), (0, -.03, 1.62), 80, 560, 560), ("on", (1.1, -4.2, 1.35), (0, 0, .90), 72, 480, 760), ("arka", (-1.3, 4.1, 1.45), (0, 0, .90), 72, 480, 760)):
        sc.render.resolution_x, sc.render.resolution_y = rx, ry; co.location = loc; co.data.lens = lens
        co.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(OUT, f"preview_{NAME}_{nme}.png" if FIRE else f"preview_{nme}.png"); bpy.ops.render.render(write_still=True)
    print("WORKER OK")


if __name__ == "__main__":
    main()
