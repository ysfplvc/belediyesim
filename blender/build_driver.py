"""
Cop kamyonu surucusu (oturan, elleri direksiyonda) - prosedurel heykel -> dusuk poligon + doku.

Calistirma:  blender -b --factory-startup -P blender/build_driver.py [-- --draft]
Cikti: assets/driver/cab_driver.blend (Cab_Driver), driver_color.jpg, driver_normal.jpg, preview_driver*.png
Koordinat: Blender (x: arac solu +, y: ileri -, z: yukari). Orta ekseni x=0; build_garbage_truck.py koltuga tasir.
"""
import bpy, bmesh, math, os, sys
import numpy as np
import openvdb
from concurrent.futures import ThreadPoolExecutor
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "driver")
os.makedirs(OUT, exist_ok=True)
DRAFT = "--draft" in sys.argv
F = np.float32

# Direksiyon (build_garbage_truck.py ile ayni)
WHEEL_C = np.array([0.0, -2.85, 1.83]); WHEEL_TILT = 0.55; RIM_R = 0.215; RIM_T = 0.018
HC = np.array([0.0, -2.372, 2.246])          # bas merkezi
HEAD_TILT = 0.05


# ---------------------------------------------------------------- SDF yardimcilari
def V(*a): return np.array(a, dtype=float)
def ln(x, y, z): return np.sqrt(x * x + y * y + z * z)
def ell(p, c, r):
    x, y, z = p[0] - F(c[0]), p[1] - F(c[1]), p[2] - F(c[2])
    k0 = ln(x / F(r[0]), y / F(r[1]), z / F(r[2])); k1 = ln(x / F(r[0] ** 2), y / F(r[1] ** 2), z / F(r[2] ** 2))
    return k0 * (k0 - 1) / np.maximum(k1, F(1e-6))
def cap(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = float(d @ d)
    x, y, z = p[0] - F(a[0]), p[1] - F(a[1]), p[2] - F(a[2])
    t = np.clip((x * F(d[0]) + y * F(d[1]) + z * F(d[2])) / F(L), 0, 1)
    return ln(x - t * F(d[0]), y - t * F(d[1]), z - t * F(d[2])) - (F(ra) + t * F(rb - ra))
def smin(a, b, k):
    h = np.maximum(F(k) - np.abs(a - b), 0) / F(k); return np.minimum(a, b) - h * h * F(k * .25)
def smax(a, b, k): return -smin(-a, -b, k)
def poly(p, pts, rs, k=0.004):
    d = None
    for i in range(len(pts) - 1):
        c = cap(p, pts[i], pts[i + 1], rs[i], rs[i + 1]); d = c if d is None else smin(d, c, k)
    return d
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- BAS
def head_parts(P):
    # yerel: x yan, f ileri, z yukari (hafif one egik)
    a = HEAD_TILT; y0, z0 = P[1] - F(HC[1]), P[2] - F(HC[2])
    f = -(y0 * F(math.cos(a)) + z0 * F(math.sin(a))); z = -y0 * F(math.sin(a)) + z0 * F(math.cos(a))
    x = P[0]; ax = np.sqrt(x * x + F(1e-8)); q = (x, f, z); m = (ax, f, z)
    cran = ell(q, (0, -.014, .034), (.0745, .096, .083))
    d = smin(cran, ell(q, (0, .028, -.030), (.0600, .060, .084)), .03)
    d = smin(d, cap(m, (.050, -.004, -.052), (.016, .066, -.097), .0165, .0150), .028)          # cene kemigi
    d = smin(d, ell(q, (0, .072, -.098), (.021, .015, .0135)), .016)                             # cene ucu
    d = smin(d, ell(m, (.043, .046, -.014), (.022, .020, .0150)), .026)                          # elmacik
    d = smin(d, cap(m, (.046, .061, .024), (.010, .0785, .0215), .0085, .0095), .014)            # kas kemeri
    d = smin(d, ell(q, (0, .066, -.060), (.030, .024, .024)), .018)                              # agiz cevresi
    d = smax(d, -ell(m, (.0315, .093, .0040), (.0175, .0150, .0110)), .013)                      # goz cukuru
    d = smax(d, -ell(m, (.056, .062, -.050), (.013, .014, .022)), .026)                          # yanak cukuru
    # burun
    d = smin(d, poly(q, [(0, .079, .014), (0, .092, -.008), (0, .1045, -.0275)], [.0068, .0072, .0088], .006), .010)
    d = smin(d, ell(q, (0, .1035, -.0300), (.0105, .0105, .0085)), .006)
    d = smin(d, ell(m, (.0125, .0900, -.0330), (.0062, .0100, .0068)), .0055)
    d = smax(d, -ell(m, (.0065, .0985, -.0395), (.0036, .0060, .0032)), .003)
    # dudaklar
    lipz = -.0605 + 9.0 * x * x
    up = ell((x, f, z - 7.0 * x * x), (0, .0865, -.0565), (.0235, .0080, .0050))
    lo = ell((x, f, z - 11.0 * x * x), (0, .0855, -.0660), (.0195, .0085, .0062))
    d = smin(d, up, .0045); d = smin(d, lo, .0045)
    line = np.maximum(np.abs(z - lipz) - F(.0009), np.maximum(ax - F(.0235), F(.070) - f))
    d = smax(d, -line, .0025)
    d = smax(d, -ell(q, (0, .0885, -.0790), (.016, .0070, .0050)), .008)                         # alt dudak alti
    d = smin(d, poly(q, [(0, -.018, -.055), (0, -.040, -.130), (0, -.052, -.200)], [.055, .058, .066], .02), .024)
    d = smin(d, cap(m, (.052, -.022, -.050), (.014, .010, -.185), .0085, .0090), .020)           # boyun kasi
    d = smin(d, ell(q, (0, .012, -.140), (.010, .012, .012)), .016)
    # kulak
    ex = ax - F(.0725) - .30 * np.maximum(-(f + F(.004)), -.012); er = np.sqrt(((f + F(.010)) / F(.0170)) ** 2 + ((z - F(.0015)) / F(.0300)) ** 2)
    ear = smax(np.abs(ex - F(.004)) - F(.0045), (er - 1) * F(.017), .005)
    ear = smax(ear, -ell((ax, f, z), (.0850, -.0060, -.001), (.0065, .0085, .0165)), .004)
    d = smin(d, ear, .006)
    # goz: kure + kapaklar
    ec = (.0315, .0655, .0030); er_ = .0125
    ball = ell(m, ec, (er_, er_, er_))
    lid = ell(m, ec, (er_ + .0019, er_ + .0019, er_ + .0019))
    ap = (z - F(ec[2])) ; ux = (ax - F(ec[0])) / F(.0125)
    opening = np.maximum(ap - .0056 * (1 - ux * ux) , -.0042 * (1 - ux * ux) - ap)
    opening = np.maximum(opening, F(ec[1]) - f)
    lid = smax(lid, -opening, .0012)
    d = smin(d, lid, .0050)
    # sac
    zb = np.interp(f, [-.12, -.075, -.045, -.022, -.004, .006, .012, .030, .036, .060, .075, .12],
                   [-.052, -.058, -.050, -.012, .028, .026, -.012, -.010, .036, .055, .062, .066]).astype(F)
    zb += .0010 * np.sin(ax * 260) * sstep(.03, .06, f)
    top = sstep(.0, .09, z)
    strand = .0007 * np.sin(x * 900 + 9 * np.sin(f * 55 + 1.3) + 4 * np.sin(z * 90) + f * 150) + .0005 * np.sin(x * 260 + 5 * np.sin(f * 70) + z * 120) * np.sin(f * 210 + 3 * np.sin(x * 120))
    hair = ell(q, (0, -.015, .035), (.0775, .1000, .0870)) - F(.0025) - top * F(.0075) + strand * (.5 + top)
    hair = smax(hair, (zb - z) * F(.75), .007)
    brow = poly(m, [(.0145, .0835, .0205), (.030, .0800, .0255), (.0465, .0670, .0215)], [.0034, .0036, .0020], .003)
    return dict(skin=d, ball=ball, hair=hair, brow=brow), (x, ax, f, z)


def head_sdf(P):
    s, _ = head_parts(P)
    d = smin(s["skin"], s["brow"], .0030)
    return np.minimum(np.minimum(d, s["ball"]), s["hair"])


# ---------------------------------------------------------------- GOVDE
ct, st_ = math.cos(WHEEL_TILT), math.sin(WHEEL_TILT)
WU = V(0, -st_, ct)          # direksiyon duzleminde yukari
WN = V(0, ct, st_)           # surucuye bakan normal


def arm_pose(s):
    ang = math.radians(8)
    r = V(s * math.cos(ang), 0, 0) + WU * math.sin(ang); t = -V(s * math.sin(ang), 0, 0) + WU * math.cos(ang)
    rim = WHEEL_C + r * RIM_R
    palm = rim + r * .020 + WN * .031 - t * .004
    wrist = palm + V(s * .010, .062, -.022)
    sh = V(s * .182, -2.300, 1.985)
    d = wrist - sh; L = np.linalg.norm(d); u = d / L; a, b = .292, .262
    ca = (a * a + L * L - b * b) / (2 * a * L); h = a * math.sqrt(max(0, 1 - ca * ca))
    down = V(s * .42, 0, -.91); down -= u * (down @ u); down /= np.linalg.norm(down)
    el = sh + u * a * ca + down * h
    return dict(r=r, t=t, rim=rim, palm=palm, wrist=wrist, sh=sh, el=el)


ARMS = {s: arm_pose(s) for s in (-1, 1)}


def hand_sdf(P, s):
    A = ARMS[s]; r, t, rim, palm, wr = A["r"], A["t"], A["rim"], A["palm"], A["wrist"]
    d = cap(P, palm + t * .024 + r * .004, palm - t * .024 + r * .004, .0165)
    d = smin(d, cap(P, palm + t * .020 + V(0, .022, -.004), palm - t * .018 + V(0, .026, -.006), .0185), .016)
    d = smin(d, cap(P, palm + V(0, .022, -.006), wr + V(0, .03, -.01), .023, .0245), .020)
    for i, (off, ln_, rad) in enumerate(((.030, 1.0, .0086), (.0105, 1.06, .0090), (-.0090, 1.0, .0086), (-.0275, .86, .0076))):
        c = rim + t * off; pts = []
        for k in range(6):
            ph = math.radians(48 - ln_ * 215 * k / 5); R = RIM_T + rad + (.004 if k in (1,) else .0005)
            pts.append(c + r * math.cos(ph) * R + WN * math.sin(ph) * R)
        d = smin(d, poly(P, pts, [rad * 1.08, rad * 1.06, rad, rad * .98, rad * .92, rad * .82], .002), .0035)
    base = palm + t * .026 + V(0, .012, 0) - r * .006
    d = smin(d, poly(P, [base, rim + WN * .031 + t * .046 - r * .004, rim + WN * .028 + t * .064 - r * .003], [.0130, .0108, .0090], .004), .008)
    return d


def cloth(P, amp, a, b, c, ph):
    return F(amp) * np.sin(P[0] * F(a) + P[1] * F(b) + P[2] * F(c) + F(ph) + F(1.6) * np.sin(P[0] * F(c * .33) - P[2] * F(a * .4 + 9) + P[1] * F(17) + F(ph)))


def body_parts(P):
    x, y, z = P; ax = np.sqrt(x * x + F(1e-8)); m = (ax, y, z)
    t = ell(P, (0, -2.262, 1.590), (.185, .140, .130))
    t = smin(t, ell(P, (0, -2.318, 1.700), (.158, .128, .145)), .06)
    t = smin(t, ell(P, (0, -2.303, 1.885), (.168, .118, .165)), .07)
    t = smin(t, cap(m, (.040, -2.285, 2.040), (.165, -2.297, 1.998), .046, .058), .045)
    t = smin(t, cap(m, (.095, -2.300, 1.560), (.130, -2.700, 1.555), .085, .070), .05)
    fold = cloth(P, .0040, 14, 20, 62, .4) * np.exp(-((z - 1.72) / .10) ** 2) + cloth(P, .0022, 40, 25, -34, 2.)
    torso = t + fold
    sl = None
    for s in (-1, 1):
        A = ARMS[s]; w = A["wrist"] + (A["el"] - A["wrist"]) * .10
        a1 = cap(P, A["sh"], A["el"], .0610, .0500); a2 = cap(P, A["el"], w, .0500, .0355)
        e = smin(a1, a2, .030)
        de = ln(P[0] - F(A["el"][0]), P[1] - F(A["el"][1]), P[2] - F(A["el"][2]))
        dsh = ln(P[0] - F(A["sh"][0]), P[1] - F(A["sh"][1]), P[2] - F(A["sh"][2]))
        e = e + cloth(P, .0052, 30 * s, 58, 30, 1.1 * s) * np.exp(-(de / .11) ** 2) + cloth(P, .0034, 55 * s, 10, 48, 2.) * np.exp(-(dsh / .12) ** 2) + cloth(P, .0016, 22, 85, 20, .7)
        cuff = cap(P, w + (A["el"] - w) * .10, w - (A["el"] - w) * .01, .0385, .0375)
        e = smin(e, cuff, .006)
        sl = e if sl is None else np.minimum(sl, e)
    # yaka
    rr = np.sqrt((x / F(1.0)) ** 2 + ((y + F(2.318)) / F(1.05)) ** 2); zc = z - F(2.070) - (y + F(2.318)) * F(.42)
    collar = np.maximum(np.abs(rr - F(.0665) - np.maximum(zc, -.02) * F(.12)) - F(.0048), np.abs(zc) - F(.0230))
    gap = np.maximum(ax - F(.010) - np.maximum(z - F(2.030), 0) * F(.55), y + F(2.318))
    collar = smax(collar, -gap, .004)
    jacket = smin(smin(torso, sl, .034), collar, .010)
    # yelek
    vneck = np.maximum(ax - np.maximum(z - F(1.880), 0) * F(.42) - F(.002), y + F(2.30))
    hole = ln((ax - F(.205)) * F(.95), (y + F(2.300)) * F(.80), (z - F(1.975)) * F(.80)) - F(.083)
    vest = torso - F(.0085)
    vest = smax(vest, -vneck, .004); vest = smax(vest, -hole, .004)
    vest = smax(vest, ax - F(.215), .004); vest = np.maximum(vest, F(1.600) - z); vest = np.maximum(vest, y * 0 + z - F(2.085))
    vest = np.maximum(vest, F(-2.470) - y)
    # emniyet kemeri: sol omuzdan sag kalcaya
    bd = (x * F(.80) - (z - F(1.835)) * F(.60)); belt = np.maximum(torso - F(.0125), np.abs(bd) - F(.024))
    belt = np.maximum(belt, np.maximum(y + F(2.30), F(1.620) - z))
    return dict(jacket=jacket, vest=vest, belt=belt), (x, ax, y, z)


def body_sdf(P):
    b, _ = body_parts(P); d = np.minimum(np.minimum(b["jacket"], b["vest"]), b["belt"])
    for s in (-1, 1): d = np.minimum(d, hand_sdf(P, s))
    return d


# ---------------------------------------------------------------- mesh cikarma
def extract(fn, lo, hi, vs):
    ax = [np.arange(lo[i], hi[i], vs, dtype=F) for i in range(3)]
    n = 20; shape = [len(a) for a in ax]
    # kaba tarama: yuzeyden uzak bloklar hic hesaplanmaz (hiz)
    cen = [np.array([a[min(i + n // 2, len(a) - 1)] for i in range(0, len(a), n)], dtype=F) for a in ax]
    dc = fn(tuple(np.meshgrid(*cen, indexing='ij'))); lim = F(vs * n * .9 + .022)
    out = np.empty(shape, dtype=F)
    def block(ix):
        sl = tuple(slice(i * n, min((i + 1) * n, l)) for i, l in zip(ix, shape)); d = dc[ix]
        out[sl] = d if abs(d) > lim else fn(tuple(np.meshgrid(*[a[q] for a, q in zip(ax, sl)], indexing='ij')))
    with ThreadPoolExecutor(6) as ex: list(ex.map(block, np.ndindex(dc.shape)))
    out = np.clip(out / F(vs), -3, 3)
    g = openvdb.FloatGrid(3.0); g.copyFromArray(out)
    pts, tr, qd = g.convertToPolygons(0.0, 0.0)
    return pts * vs + np.array([a[0] for a in ax]), tr, qd


def srgb(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def mix(c, col, w): w = np.asarray(w)[:, None]; return c * (1 - w) + (col if np.ndim(col) == 2 else np.asarray(col)[None]) * w
def noise(p, s):
    return (np.sin(p[0] * s + 2 * np.sin(p[1] * s * .7)) * np.sin(p[1] * s * 1.1 + 2 * np.sin(p[2] * s * .8)) * np.sin(p[2] * s * .9 + 2 * np.sin(p[0] * s * .6)))


def head_color(v, skin_hex="#C08A68", hair_hex="#1E1713", beard_kind="full"):
    P = tuple(v[:, i].astype(F) for i in range(3)); s, (x, ax, f, z) = head_parts(P); n = len(v)
    skin = np.tile(srgb(skin_hex), (n, 1))
    skin = mix(skin, srgb("#B5684F"), .22 * np.exp(-(((ax - .045) / .020) ** 2 + ((z + .025) / .018) ** 2)) * (f > .02))
    skin = mix(skin, srgb("#B4654C"), .28 * np.exp(-((x / .014) ** 2 + ((z + .030) / .012) ** 2)) * (f > .085))
    skin = mix(skin, srgb("#B0664E"), .22 * (ax > .078))
    skin = mix(skin, srgb("#8E5C48"), .55 * np.exp(-(((ax - .0315) / .017) ** 2 + ((z + .008) / .006) ** 2)) * (f > .04))
    skin *= (1 + .05 * noise(P, 420) + .04 * noise(P, 130))[:, None]
    # kisa sakal + biyik
    zt = np.interp(ax, [0, .012, .028, .040, .055, .075], [-.042, -.043, -.052, -.047, -.030, -.004])
    beard = sstep(.004, -.004, z - zt) * sstep(-.125, -.108, z) * sstep(-.004, .012, f)
    beard *= 1 - np.exp(-((x / .021) ** 2 + ((z + .0615) / .0068) ** 2) ** 2) * .95
    if beard_kind == "mustache": beard = beard * ((z > -.0555) & (ax < .030)) + beard * .22
    skin = mix(skin, srgb("#2A1D17"), np.clip(beard * (.74 + .22 * noise(P, 900)), 0, 1))
    lip = np.exp(-((x / .0205) ** 2 + ((z - 9 * x * x + .0612) / .0062) ** 2) ** 2) * (f > .075)
    skin = mix(skin, srgb("#9A5145"), .80 * lip)
    skin = mix(skin, srgb("#3A1C18"), .85 * np.exp(-((z - 9 * x * x + .0605) / .0013) ** 2) * (ax < .0225) * (f > .070))
    c = skin
    bz = np.interp(ax, [.0125, .020, .032, .042, .050], [.0185, .0215, .0258, .0245, .0200])
    bw = np.interp(ax, [.0105, .0140, .022, .036, .050, .052], [.0, .0040, .0046, .0036, .0010, 0])
    c = mix(c, srgb("#1E1511"), np.clip(sstep(1.25, .55, np.abs(z - bz) / np.maximum(bw, 1e-5)) * (bw > 1e-4) * (f > .03) * (.86 + .25 * np.sin(ax * 1900 + z * 1300)), 0, 1))
    hair = s["hair"] < np.minimum(s["skin"], s["ball"]) + .0004
    hc = np.tile(srgb(hair_hex), (n, 1)) * (1 + .40 * np.sin(x * 1500 + 9 * np.sin(f * 55 + 1.3) + 4 * np.sin(z * 90) + f * 250) + .2 * noise(P, 500))[:, None]
    hc = mix(hc, srgb("#6E6660"), .35 * sstep(.030, -.02, z) * (np.abs(f) < .06))
    c = np.where(hair[:, None], hc, c)
    ball = s["ball"] < np.minimum(s["skin"], s["hair"]) + .0002
    r = np.sqrt((ax - .0315) ** 2 + (z - .0030) ** 2)
    ec = np.tile(srgb("#D9D2C8"), (n, 1)); ec = mix(ec, srgb("#4A2E1C"), (r < .0060) * 1.); ec = mix(ec, srgb("#080605"), (r < .0027) * 1.)
    ec = mix(ec, srgb("#FFFFFF"), (np.sqrt((x - np.sign(x) * .0315 - .0018) ** 2 + (z - .0052) ** 2) < .0010) * 1.)
    c = np.where(ball[:, None], ec, c)
    lash = np.abs(ax - .0315) < .0125; ap = z - .0030; ux = (ax - .0315) / .0125
    c = mix(c, srgb("#1A1210"), .85 * lash * (f > .070) * np.exp(-((ap - .0058 * (1 - ux * ux)) / .0010) ** 2))
    return c


def body_color(v):
    P = tuple(v[:, i].astype(F) for i in range(3)); b, (x, ax, y, z) = body_parts(P); n = len(v)
    weave = 1 + .05 * noise(P, 700) + .06 * noise(P, 60)
    c = np.tile(srgb("#22314A"), (n, 1)) * weave[:, None]
    c = mix(c, srgb("#15181D"), (z < 1.60) * (y < -2.36) * 1.)
    h = np.minimum(hand_sdf(P, -1), hand_sdf(P, 1))
    vest = b["vest"] < np.minimum(b["jacket"], h) + .0002
    vc = np.tile(srgb("#C9DC1E"), (n, 1)) * weave[:, None]
    refl = (np.abs(z - 1.715) < .0240) | (np.abs(ax - .098 + (z - 1.9) * .05) < .0215) & (z > 1.739)
    edge = (np.abs(np.abs(z - 1.715) - .0265) < .0028) | (np.abs(np.abs(ax - .098 + (z - 1.9) * .05) - .0240) < .0028) & (z > 1.742)
    vc = mix(vc, srgb("#8FA012"), edge * 1.); vc = mix(vc, srgb("#C4C9CE"), refl * 1.)
    vc = mix(vc, srgb("#3A3F20"), (ax < .0032) * (y < -2.33) * 1.)
    c = np.where(vest[:, None], vc, c)
    belt = b["belt"] < np.minimum(np.minimum(b["jacket"], b["vest"]), h) + .0002
    c = np.where(belt[:, None], np.tile(srgb("#17191C"), (n, 1)) * weave[:, None], c)
    skin = h < np.minimum(b["jacket"], b["vest"]) + .0002
    sc = np.tile(srgb("#B98363"), (n, 1)) * (1 + .05 * noise(P, 400))[:, None]
    for s in (-1, 1):       # tirnak & bogum
        A = ARMS[s]
        for off in (.030, .0105, -.009, -.0275):
            k = A["rim"] + A["t"] * off + A["r"] * .030 + WN * -.004
            sc = mix(sc, srgb("#A5644C"), .45 * np.exp(-(((v - k) ** 2).sum(1)) / .009 ** 2))
    return np.where(skin[:, None], sc, c)


def to_mesh(name, pts, tr, qd, col):
    me = bpy.data.meshes.new(name)
    qd, tr = np.asarray(qd), np.asarray(tr); nq, nt = len(qd), len(tr)
    me.vertices.add(len(pts)); me.vertices.foreach_set("co", np.asarray(pts, np.float32).ravel())
    me.loops.add(nq * 4 + nt * 3); me.loops.foreach_set("vertex_index", np.concatenate([qd.ravel(), tr.ravel()]).astype(np.int32))
    me.polygons.add(nq + nt); me.polygons.foreach_set("loop_start", np.concatenate([np.arange(nq) * 4, nq * 4 + np.arange(nt) * 3]).astype(np.int32))
    me.update(calc_edges=True)
    a = me.color_attributes.new("Col", 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set("color", np.hstack([np.clip(col, 0, 1), np.ones((len(col), 1))]).astype(np.float32).ravel())
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob


def decimated(ob, target, name):
    me = ob.data.copy(); low = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(low)
    n = sum(len(p.vertices) - 2 for p in me.polygons)
    m = low.modifiers.new("d", 'DECIMATE'); m.ratio = target / n
    bpy.context.view_layer.objects.active = low; bpy.ops.object.select_all(action='DESELECT'); low.select_set(True)
    bpy.ops.object.modifier_apply(modifier="d"); return low


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    hv, bv = (.0022, .0055) if DRAFT else (.0011, .0030)
    p, t, q = extract(head_sdf, HC + V(-.105, -.130, -.190), HC + V(.105, .130, .145), hv); hi_h = to_mesh("hi_head", p, t, q, head_color(p))
    p, t, q = extract(body_sdf, V(-.36, -2.96, 1.46), V(.36, -2.08, 2.13), bv); hi_b = to_mesh("hi_body", p, t, q, body_color(p))
    print("HIGH", len(hi_h.data.polygons), len(hi_b.data.polygons))
    # boynun yaka altinda kalan ucu + koltugun icinde kalan sirt / oturma kismi low-poly'den atilir
    lh = decimated(hi_h, 1500, "low_head"); lb = decimated(hi_b, 2100, "low_body")
    cuts = ((lh, (((0, 0, 2.045), (0, 0, -1)),)),
            (lb, (((0, 0, 1.575), (0, 0, -1)), ((0, -2.165, 0), (0, 1, 0)), ((0, -2.66, 1.70), (0, -.30, -.95)))))
    for ob, planes in cuts:
        bm = bmesh.new(); bm.from_mesh(ob.data)
        for co, no in planes:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
        bm.to_mesh(ob.data); bm.free()
    bpy.ops.object.select_all(action='DESELECT'); lh.select_set(True); lb.select_set(True); bpy.context.view_layer.objects.active = lb
    # UV: yuz daha cok piksel alsin
    for ob, k in ((lh, 1.0), (lb, 1.0)):
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        while ob.data.uv_layers: ob.data.uv_layers.remove(ob.data.uv_layers[0])
        ob.data.uv_layers.new(name="UVMap")
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.006); bpy.ops.object.mode_set(mode='OBJECT')
        uv = ob.data.uv_layers[0].data
        for l in uv: l.uv = (l.uv[0] * .5 + (0 if ob is lh else .5), l.uv[1])
    bpy.ops.object.select_all(action='DESELECT'); lh.select_set(True); lb.select_set(True); bpy.context.view_layer.objects.active = lb
    bpy.ops.object.join(); low = lb; low.name = "Cab_Driver"; low.data.name = "Cab_Driver"
    while low.data.color_attributes: low.data.color_attributes.remove(low.data.color_attributes[0])
    # ust uste kose birlestir, normaller disa
    low.data.polygons.foreach_set("use_smooth", [True] * len(low.data.polygons))
    low.data.validate()
    print("LOW", sum(len(p.vertices) - 2 for p in low.data.polygons))
    # pisirme
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 8 if DRAFT else 48; sc.cycles.device = 'CPU'
    hm = bpy.data.materials.new("hi"); hm.use_nodes = True; nt = hm.node_tree; nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial"); e = nt.nodes.new("ShaderNodeEmission"); vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Col"
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion"); ao.inputs["Distance"].default_value = .07; ao.samples = 8
    pw = nt.nodes.new("ShaderNodeMapRange"); pw.inputs["To Min"].default_value = .22
    mx = nt.nodes.new("ShaderNodeVectorMath"); mx.operation = 'SCALE'
    nt.links.new(ao.outputs["AO"], pw.inputs["Value"]); nt.links.new(vc.outputs["Color"], mx.inputs[0]); nt.links.new(pw.outputs[0], mx.inputs["Scale"])
    nt.links.new(mx.outputs[0], e.inputs["Color"]); nt.links.new(e.outputs[0], o.inputs["Surface"])
    for h in (hi_h, hi_b): h.data.materials.append(hm)
    lm = bpy.data.materials.new("Mat_Driver_View"); lm.use_nodes = True; nt = lm.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs["Roughness"].default_value = .72; b.inputs["Metallic"].default_value = 0
    low.data.materials.clear(); low.data.materials.append(lm); lm.use_backface_culling = True
    size = 1024; imgs = {}
    for kind, cs in (("color", 'sRGB'), ("normal", 'Non-Color')):
        im = bpy.data.images.new("driver_" + kind, size, size); im.colorspace_settings.name = cs; im.generated_color = (.5, .5, 1, 1) if kind == "normal" else (.05, .05, .06, 1)
        nd = nt.nodes.new("ShaderNodeTexImage"); nd.image = im; nt.nodes.active = nd; imgs[kind] = (im, nd)
        bpy.ops.object.select_all(action='DESELECT'); hi_h.select_set(True); hi_b.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type='EMIT' if kind == "color" else 'NORMAL', use_selected_to_active=True, cage_extrusion=.006, max_ray_distance=.016, margin=6, use_clear=False)
        im.filepath_raw = os.path.join(OUT, f"driver_{kind}.jpg"); im.file_format = 'JPEG'; im.save(quality=90)
    for kind, (im, nd) in imgs.items():
        j = bpy.data.images.load(os.path.join(OUT, f"driver_{kind}.jpg")); j.colorspace_settings.name = im.colorspace_settings.name; nd.image = j
    nt.links.new(imgs["color"][1].outputs["Color"], b.inputs["Base Color"])
    nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(imgs["normal"][1].outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs[0], b.inputs["Normal"])
    for h in (hi_h, hi_b): bpy.data.objects.remove(h, do_unlink=True)
    for im, _ in imgs.values(): bpy.data.images.remove(im)
    # onizleme
    w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.55, .62, .70, 1); sc.world = w
    ld = bpy.data.lights.new("s", 'SUN'); ld.energy = 2.6; lo = bpy.data.objects.new("s", ld); lo.rotation_euler = (-.75, .45, 0); sc.collection.objects.link(lo)
    cd = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cd); sc.collection.objects.link(co); sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = 640, 640; sc.cycles.samples = 24; sc.view_settings.view_transform = 'Standard'
    for nme, loc, tgt, lens in (("yuz", (.28, -3.35, 2.32), (0, -2.40, 2.25), 85), ("on", (0.5, -4.6, 2.35), (0, -2.45, 1.98), 75), ("yan", (2.3, -2.75, 2.25), (0, -2.5, 1.98), 72)):
        co.location = loc; cd.lens = lens; co.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(OUT, f"preview_{nme}.png"); bpy.ops.render.render(write_still=True)
    for ob in (co, lo): bpy.data.objects.remove(ob, do_unlink=True)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "cab_driver.blend"))
    print("DRIVER OK")


if __name__ == "__main__":
    main()
