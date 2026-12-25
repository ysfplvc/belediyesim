"""
Belediye soforu - prosedurel heykel -> dusuk poligon + doku + kemik + direksiyon animasyonu. Iki surum ayni iskeleti kullanir:
  Cab_Driver     : disaridan camin arkasinda gorunen (basli, bacaksiz)     -> assets/driver/cab_driver.glb (iki arac paylasir)
  Driver_Cockpit : kokpit kamerasinda gorunen (BASSIZ, bacakli, ince elli) -> assets/driver/cockpit_driver.blend (isik + glb: build_cockpit.py)

Calistirma:  blender -b --factory-startup -P blender/build_driver.py [-- --dis | --kokpit] [--draft] [--onizleme]
Koordinat: Blender (x: arac solu +, y: ileri -, z: yukari). Orta ekseni x=0; araclar WHEEL_C'yi kendi simidinin merkezine tasir.
"""
import bpy, bmesh, math, os, sys
import numpy as np
import openvdb
from concurrent.futures import ThreadPoolExecutor
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "driver")
os.makedirs(OUT, exist_ok=True)
DRAFT = "--draft" in sys.argv
F = np.float32

# Direksiyon (kokpit ve iki dis kabin ile ayni olcu ve egim)
WHEEL_C = np.array([0.0, -2.821, 1.813]); WHEEL_TILT = 0.58; RIM_R = 0.222; RIM_T = 0.018
FULL = False                                 # True: kokpit surumu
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
GRIP = math.radians(13)      # saat 9-3: yatay direksiyon kolunun hemen ustu
UP_L, FORE_L = .300, .270    # ust kol, on kol


def unit(v): return v / np.linalg.norm(v)


def two_bone(S, W, pole, a, b):
    """Iki kemikli kol/bacak: dirsek (diz) konumu; pole = dirsegin acilacagi yon."""
    d = W - S; L = np.linalg.norm(d); u = d / L
    ca = np.clip((a * a + L * L - b * b) / (2 * a * L), -1, 1); h = a * math.sqrt(max(0, 1 - ca * ca))
    p = pole - u * (pole @ u)
    return S + u * a * ca + unit(p) * h


WR = (.045, .020, -.012)     # bilegin avuca gore yeri: simit normali, geriye, asagi


def arm_pose(s):
    r = V(s * math.cos(GRIP), 0, 0) + WU * math.sin(GRIP); t = -V(s * math.sin(GRIP), 0, 0) + WU * math.cos(GRIP)
    rim = WHEEL_C + r * RIM_R
    palm = rim + r * .020 + WN * .031 - t * .004
    wrist = palm + WN * WR[0] + V(s * .010, WR[1], WR[2])
    sh = V(s * .182, -2.300, 1.985)
    el = two_bone(sh, wrist, V(s * .42, 0, -.91), UP_L, FORE_L)
    return dict(r=r, t=t, rim=rim, palm=palm, wrist=wrist, sh=sh, el=el)


ARMS = {s: arm_pose(s) for s in (-1, 1)}


def leg_pose(s):
    """Sag ayak (s=-1) gaz pedalinda, sol ayak pedallarin solunda yerde (yalniz kokpit modelinde)."""
    hip = V(s * .092, -2.275, 1.600)
    an, toe = (V(-.108, -2.965, 1.186), V(-.104, -3.072, 1.232)) if s < 0 else (V(.205, -2.885, 1.176), V(.225, -3.030, 1.120))
    return dict(hip=hip, kn=two_bone(hip, an, V(s * .55, -.25, .80), .430, .420), an=an, toe=toe)


LEGS = {s: leg_pose(s) for s in (-1, 1)}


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
        kn = c + r * (RIM_T + rad) * .72 + WN * (RIM_T + rad) * .80        # parmak kok bogumu
        d = smin(d, ell(P, kn + (r + WN) * .0035, (rad * 1.02,) * 3), .006)
        d = smin(d, cap(P, kn, palm + V(0, .030, .006) + t * off * .45 + r * .012, .0034, .0030), .008)   # el ustu tendonu
    base = palm + t * .026 + V(0, .012, 0) - r * .006
    d = smin(d, poly(P, [base, rim + WN * .031 + t * .046 - r * .004, rim + WN * .028 + t * .064 - r * .003], [.0130, .0108, .0090], .004), .008)
    return d


def cloth(P, amp, a, b, c, ph):
    return F(amp) * np.sin(P[0] * F(a) + P[1] * F(b) + P[2] * F(c) + F(ph) + F(1.6) * np.sin(P[0] * F(c * .33) - P[2] * F(a * .4 + 9) + P[1] * F(17) + F(ph)))


def dist(P, c): return ln(P[0] - F(c[0]), P[1] - F(c[1]), P[2] - F(c[2]))


def torso_sdf(P):
    x, y, z = P; ax = np.sqrt(x * x + F(1e-8)); m = (ax, y, z)
    t = ell(P, (0, -2.262, 1.590), (.185, .140, .130))
    t = smin(t, ell(P, (0, -2.318, 1.700), (.158, .128, .145)), .06)
    t = smin(t, ell(P, (0, -2.303, 1.885), (.168, .118, .165)), .07)
    t = smin(t, cap(m, (.040, -2.285, 2.040), (.165, -2.297, 1.998), .046, .058), .045)
    return t


def legs_sdf(P):
    d = None
    for s in (-1, 1):
        G = LEGS[s]
        e = smin(cap(P, G["hip"], G["kn"], .086, .062), cap(P, G["kn"], G["an"] + V(0, 0, .035), .062, .047), .030)
        dk, da = dist(P, G["kn"]), dist(P, G["an"] + V(0, 0, .05))
        e = e + cloth(P, .0060, 34 * s, 60, 38, 1.3 * s) * np.exp(-(dk / .12) ** 2) + cloth(P, .0055, 20, 50, 90, 2.2) * np.exp(-(da / .10) ** 2) \
            + cloth(P, .0022, 26 * s, 34, 40, .5)
        d = e if d is None else np.minimum(d, e)
    return d


def shoes_sdf(P):
    d = None
    for s in (-1, 1):
        G = LEGS[s]; f = unit(G["toe"] - G["an"] + V(0, 0, .030)); a, t = G["an"], G["toe"]
        e = smin(cap(P, a + V(0, .030, -.030), t, .040, .036), cap(P, a + V(0, 0, .040), a + V(0, 0, -.020), .046, .044), .030)
        sole = cap(P, a + V(0, .035, -.052), t + V(0, 0, -.026), .034, .038)
        e = smin(e, sole, .010)
        d = e if d is None else np.minimum(d, e)
    return d


def body_parts(P):
    x, y, z = P; ax = np.sqrt(x * x + F(1e-8)); m = (ax, y, z)
    t = torso_sdf(P)
    if not FULL: t = smin(t, cap(m, (.095, -2.300, 1.560), (.130, -2.700, 1.555), .085, .070), .05)
    fold = cloth(P, .0040, 14, 20, 62, .4) * np.exp(-((z - 1.72) / .10) ** 2) + cloth(P, .0022, 40, 25, -34, 2.)
    torso = t + fold
    sl = None
    for s in (-1, 1):
        A = ARMS[s]; w = A["wrist"] + (A["el"] - A["wrist"]) * .10
        a1 = cap(P, A["sh"], A["el"], .0610, .0500); a2 = cap(P, A["el"], w, .0500, .0355)
        e = smin(a1, a2, .030)
        de, dsh = dist(P, A["el"]), dist(P, A["sh"])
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
    # kokpitte bas yok: yakanin ici, kenarindan 1 cm asagida dolu bir ic gomlekle kapanir
    plug = np.maximum(rr - F(.0655), np.maximum(zc - F(.010) - F(.012) * (1 - (rr / F(.0655)) ** 2), F(1.99) - z)) if FULL else jacket + F(9)
    # yelek
    vneck = np.maximum(ax - np.maximum(z - F(1.880), 0) * F(.42) - F(.002), y + F(2.30))
    hole = ln((ax - F(.205)) * F(.95), (y + F(2.300)) * F(.80), (z - F(1.975)) * F(.80)) - F(.083)
    # renk siniri icin puruzsuz bolge uzakliklari (geometrik karsilastirma kenarda tirtik yapiyordu)
    vreg = np.maximum(np.maximum(-vneck, -hole), np.maximum(np.maximum(ax - F(.215), F(1.600) - z), np.maximum(z - F(2.085), F(-2.470) - y)))
    if FULL: vreg = np.maximum(vreg, F(.0725) - rr - np.maximum(F(2.03) - z, 0) * F(9))
    vest = torso - F(.0085)
    vest = smax(vest, -vneck, .004); vest = smax(vest, -hole, .004)
    vest = smax(vest, ax - F(.215), .004); vest = np.maximum(vest, F(1.600) - z); vest = np.maximum(vest, z - F(2.085))
    vest = np.maximum(vest, F(-2.470) - y)
    # emniyet kemeri: sol omuzdan sag kalcaya
    bd = (x * F(.80) - (z - F(1.835)) * F(.60)); belt = np.maximum(torso - F(.0125), np.abs(bd) - F(.024))
    breg = np.maximum(np.abs(bd) - F(.024), np.maximum(y + F(2.30), F(1.600 if FULL else 1.620) - z))
    belt = np.maximum(belt, breg)
    far = jacket * 0 + F(9)
    legs = np.minimum(legs_sdf(P), far) if FULL else far
    shoes = shoes_sdf(P) if FULL else far
    return dict(jacket=jacket, vest=vest, belt=belt, plug=plug, legs=legs, shoes=shoes, vreg=vreg, breg=breg, vtop=torso - F(.0085), btop=torso - F(.0125)), (x, ax, y, z)


def sleeves_sdf(P):
    d = None
    for s in (-1, 1):
        A = ARMS[s]; e = smin(cap(P, A["sh"], A["el"], .0610, .0500), cap(P, A["el"], A["wrist"], .0500, .0355), .030)
        d = e if d is None else np.minimum(d, e)
    return d


def cloth_sdf(P):
    b, _ = body_parts(P); d = np.minimum(np.minimum(b["jacket"], b["vest"]), b["belt"])
    if FULL: d = np.minimum(smin(np.minimum(d, b["plug"]), b["legs"], .012), b["shoes"])
    return d


def body_sdf(P):
    d = cloth_sdf(P)
    if not FULL:
        for s in (-1, 1): d = np.minimum(d, hand_sdf(P, s))
    return d


# ---------------------------------------------------------------- KEMIKLER + DIREKSIYON ANIMASYONU
# Tum kemikler koke dogrudan bagli (duz yapi). El kemigi direksiyonla ayni kati donusu yapar: simitten kopamaz.
TH_MAX = math.radians(125); NKEY = 51       # oyunun siniri: 0.54*1.6*2.4 rad = 119 derece
FTW = (.10, .45, .80)                       # on kol burulma paylari (bilek burulmasi kumasa yayilir)


def rot(axis, a):
    k = unit(np.asarray(axis, float)); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K
def swing(a, b):
    a, b = unit(a), unit(b); c = np.cross(a, b); n = np.linalg.norm(c)
    return np.eye(3) if n < 1e-9 else rot(c, math.atan2(n, a @ b))
def twist_of(R, ax):
    """R donusunun ax ekseni etrafindaki burulma acisi."""
    w = np.trace(R); q = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]) ; return 2 * math.atan2(q @ unit(ax), 1 + w)
def frame(d, n): d = unit(d); n = unit(n - d * (n @ d)); return np.stack([d, n, np.cross(d, n)], 1)


def pts_sdf(fn, pts):
    p = np.asarray(pts, dtype=F); return fn((p[:, 0], p[:, 1], p[:, 2]))


def solve_arm(s):
    """Her direksiyon acisi icin dirsek yonu + elin simit etrafindaki kucuk kaymasi (dinamik programlama ile puruzsuz)."""
    A = ARMS[s]; ths = np.linspace(-TH_MAX, TH_MAX, NKEY); mid = NKEY // 2
    psis = np.radians(np.arange(-60, 101, 5)); phis = np.radians(np.arange(-80, 81, 10))
    hand0 = unit(A["palm"] - A["wrist"]); u0 = unit(A["wrist"] - A["sh"])
    n0 = np.cross(A["el"] - A["sh"], A["wrist"] - A["el"]); F0 = frame(A["wrist"] - A["el"], n0)
    states = []; costs = []; twist = []
    for th in ths:
        Rw = rot(WN, th); st = []; co = []; probe = []
        for phi in phis:
            Rh = Rw @ rot(A["t"], phi); rim = WHEEL_C + Rw @ (A["rim"] - WHEEL_C)
            W = rim + Rh @ (A["wrist"] - A["rim"])
            dW = W - A["wrist"]; k = .16 * dW; k *= min(1, .045 / max(1e-6, np.linalg.norm(k)))
            S = A["sh"] + k; L = np.linalg.norm(W - S); lim = .985 * (UP_L + FORE_L)
            over = max(0, L - lim); S = S + unit(W - S) * over
            u = unit(W - S); e1 = V(s * .42, 0, -.91); e1 = unit(e1 - u * (e1 @ u)); e2 = np.cross(u, e1) * s
            for psi in psis:
                E = two_bone(S, W, e1 * math.cos(psi) + e2 * math.sin(psi), UP_L, FORE_L)
                f = unit(W - E); bend = math.acos(np.clip(f @ (Rh @ hand0), -1, 1)) - math.acos(np.clip(unit(A["wrist"] - A["el"]) @ hand0, -1, 1))
                Rf = frame(W - E, np.cross(E - S, W - E)) @ F0.T; tw = twist_of(Rh @ Rf.T, f); tw += 2 * math.pi * round((-th * .5 - tw) / (2 * math.pi))
                st.append((phi, psi, S, E, W, Rh, tw, bend, over))
                co.append(1.1 * bend ** 2 + 14 * max(0, bend - .75) ** 2 + .25 * tw ** 2 + 1.5 * max(0, abs(tw) - 1.9) ** 2 + .10 * psi ** 2 + .12 * phi ** 2 + 60 * max(0, over - .02))
                probe += [S + (E - S) * q for q in (.45, .6, .75, .9)] + [E + (W - E) * q for q in (0, .2, .4, .6, .8)]
        pr = np.array(probe); d = np.minimum(pts_sdf(torso_sdf, pr), pts_sdf(legs_sdf, pr)).reshape(len(st), 9)
        need = np.array([.050, .054, .052, .052, .054, .052, .048, .044, .040]); pen = np.maximum(0, need - d).max(1)
        co = np.array(co) + 4000 * pen ** 2 + 30 * pen
        states.append(st); costs.append(co); twist.append(np.array([q[6] for q in st]))
    nphi, npsi = len(phis), len(psis)
    ph = np.repeat(phis, npsi); ps = np.tile(psis, nphi)
    # orta kare = heykelin durusu (bind)
    i0 = int(np.argmin(ph ** 2 + ps ** 2)); costs[mid] = costs[mid] * 0 + 1e6; costs[mid][i0] = 0
    trans = 5 * ((ph[:, None] - ph[None]) ** 2 + (ps[:, None] - ps[None]) ** 2)
    best = costs[0]; back = []
    for i in range(1, NKEY):
        tot = best[:, None] + trans + 4 * (twist[i - 1][:, None] - twist[i][None]) ** 2; j = tot.argmin(0); back.append(j); best = tot[j, np.arange(len(ph))] + costs[i]
    k = int(best.argmin()); path = [k]
    for j in back[::-1]: k = int(j[k]); path.append(k)
    path = path[::-1]
    # izgara adimlarini yumusat, sonra kesin cozum
    sm = np.stack([ph[path], ps[path]], 1)
    for _ in range(14):
        q = sm.copy(); q[1:-1] = (sm[:-2] + 2 * sm[1:-1] + sm[2:]) / 4; q[mid] = 0; sm = q
    tws = []
    out = []; info = []
    piv = V(s * .030, -2.300, 2.020); up0 = A["el"] - A["sh"]; fo0 = A["wrist"] - A["el"]; U0 = frame(up0, n0)
    for i, th in enumerate(ths):
        phi, psi = sm[i]; Rw = rot(WN, th); Rh = Rw @ rot(A["t"], phi); rim = WHEEL_C + Rw @ (A["rim"] - WHEEL_C)
        W = rim + Rh @ (A["wrist"] - A["rim"]); k = .16 * (W - A["wrist"]); k *= min(1, .045 / max(1e-6, np.linalg.norm(k)))
        S = A["sh"] + k; over = max(0, np.linalg.norm(W - S) - .985 * (UP_L + FORE_L)); S = S + unit(W - S) * over
        u = unit(W - S); e1 = V(s * .42, 0, -.91); e1 = unit(e1 - u * (e1 @ u)); e2 = np.cross(u, e1) * s
        E = two_bone(S, W, e1 * math.cos(psi) + e2 * math.sin(psi), UP_L, FORE_L); n = np.cross(E - S, W - E)
        Rsw = swing(up0, E - S); Rup = frame(E - S, n) @ U0.T; tu = twist_of(Rup @ Rsw.T, E - S)
        Rf = frame(W - E, n) @ F0.T; tw = twist_of(Rh @ Rf.T, W - E)
        tw += TW_FIX.get((s, i), 0); tws.append(tw)
        fd = unit(W - E); T = {}
        T["clav"] = (piv, swing(A["sh"] - piv, S - piv)); T["upA"] = (S, rot(E - S, tu * .35) @ Rsw); T["upB"] = (S + (E - S) * .5, Rup)
        for nme, f in zip(("foA", "foB", "foC"), FTW): T[nme] = (E + (W - E) * f, rot(fd, tw * f) @ Rf)
        T["hand"] = (W, Rh); out.append(T)
        info.append((math.degrees(th), np.linalg.norm(S - A["sh"]), math.degrees(tw), math.degrees(math.acos(np.clip(fd @ (Rh @ unit(A["palm"] - A["wrist"])), -1, 1))), E))
    a = np.array([(i[1], abs(i[2]), i[3]) for i in info]); q = np.array([i[4] for i in info])
    # burulma acisi orta kareden iki yana kesintisiz olmali
    un = np.unwrap(np.array(tws)); un -= round(un[mid] / (2 * math.pi)) * 2 * math.pi
    if np.abs(un - tws).max() > 1e-6:
        for i in range(NKEY): TW_FIX[(s, i)] = TW_FIX.get((s, i), 0) + float(un[i] - tws[i])
        return solve_arm(s)
    if "--tablo" in sys.argv:
        for i in range(0, NKEY, 5): print("  %5.0f derece omuz %.1fcm burulma %4.0f bilek %3.0f kayma %4.0f dirsek yonu %4.0f  E %s" % (info[i][0], info[i][1] * 100, info[i][2], info[i][3], math.degrees(sm[i][0]), math.degrees(sm[i][1]), np.round(info[i][4], 2)))
    print(f"KOL {'sol' if s > 0 else 'sag'}: omuz kaymasi en cok {a[:,0].max()*100:.1f} cm, burulma {a[:,1].max():.0f}, bilek bukulmesi {a[:,2].min():.0f}-{a[:,2].max():.0f} derece, "
          f"dirsek adimi en cok {np.linalg.norm(np.diff(q, axis=0), axis=1).max()*1000:.0f} mm, dirsek x {q[:,0].min():.2f}..{q[:,0].max():.2f}")
    return ths, out


TW_FIX = {}
BONES = ("clav", "upA", "upB", "foA", "foB", "foC", "hand")


def bone_name(b, s): return b + ("_L" if s > 0 else "_R")


def skin_weights(v, is_hand):
    """Kose agirliklari: {kemik: (n,)}. is_hand: 0 kumas, +-1 el."""
    n = len(v); W = {"Root": np.ones(n)}
    for s in (-1, 1):
        A = ARMS[s]; up = A["el"] - A["sh"]; fo = A["wrist"] - A["el"]
        def seg(a, d):
            t = np.clip(((v - a) @ d) / (d @ d), 0, 1); return t, np.linalg.norm(v - a - t[:, None] * d, axis=1)
        tu, du = seg(A["sh"], up); tf, df = seg(A["el"], fo)
        tr = ((v - A["sh"]) @ unit(up)); tl = ((v - A["el"]) @ unit(fo))
        near = sstep(.150, .085, np.minimum(du, df)) * (v[:, 0] * s > .02)
        out = unit(unit(up) * .75 + V(s, 0, 0) * .65)
        arm = sstep(-.050, .060, (v - A["sh"]) @ out) * near
        arm = np.where(is_hand == s, 1., np.where(is_hand != 0, 0., arm))
        clav = sstep(.035, .150, v[:, 0] * s) * sstep(1.84, 1.97, v[:, 2]) * .85
        # dirsek gecisi: iki kemik arasi aci ortay duzlemi
        bis = unit(unit(up) + unit(fo)); e = sstep(-.045, .045, (v - A["el"]) @ bis)
        uB = sstep(.05, .75, tr / UP_L); w = {"upA": (1 - e) * (1 - uB), "upB": (1 - e) * uB}
        x = np.clip(tl / FORE_L, 0, 1); kn = (0, *FTW, 1.0)
        w["foA"] = e * np.clip((kn[2] - x) / (kn[2] - kn[1]), 0, 1); w["foC"] = e * np.where(x < kn[3], np.clip((x - kn[2]) / (kn[3] - kn[2]), 0, 1), np.clip((1.0 - x) / (1.0 - kn[3]), 0, 1))
        w["hand"] = e * np.clip((x - kn[3]) / (1.0 - kn[3]), 0, 1); w["foB"] = np.maximum(0, e - w["foA"] - w["foC"] - w["hand"])
        hs = is_hand == s                                     # el: bilekten itibaren tamamen el kemigi
        hx = sstep(-.030, .012, (v - A["wrist"]) @ unit(A["palm"] - A["wrist"]))
        for k in ("upA", "upB", "foA", "foB"): w[k] = np.where(hs, 0, w[k])
        w["foC"] = np.where(hs, 1 - hx, w["foC"]); w["hand"] = np.where(hs, hx, w["hand"])
        for k, q in w.items(): W[bone_name(k, s)] = q * arm
        W[bone_name("clav", s)] = clav * (1 - arm); W["Root"] = W["Root"] - arm - clav * (1 - arm)
    W["Root"] = np.maximum(0, W["Root"]); return W


def build_rig(meshes):
    """Iskelet + 'Steer' animasyonu (kare 0 tam sag -125, kare 50 tam sol +125 derece); agirliklari ve baglamayi kurar."""
    arm = bpy.data.armatures.new("Driver_Rig"); rig = bpy.data.objects.new("Driver_Rig", arm); bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
    root = arm.edit_bones.new("Root"); root.head = (0, -2.30, 1.60); root.tail = (0, -2.30, 1.68)
    sol = {s: solve_arm(s) for s in (-1, 1)}; mid = NKEY // 2
    for s in (-1, 1):
        for b in BONES:
            e = arm.edit_bones.new(bone_name(b, s)); p = sol[s][1][mid][b][0]; e.head = p; e.tail = p + V(0, 0, .06); e.parent = root
    bpy.ops.object.mode_set(mode='OBJECT')
    act = bpy.data.actions.new("Steer"); rig.animation_data_create(); rig.animation_data.action = act
    sc = bpy.context.scene; sc.render.fps = 30; sc.frame_start, sc.frame_end = 0, NKEY - 1
    prevq = {}
    for i in range(NKEY):
        for s in (-1, 1):
            for b in BONES:
                pb = rig.pose.bones[bone_name(b, s)]; pb.rotation_mode = 'QUATERNION'; p, R = sol[s][1][i][b]
                rest = pb.bone.matrix_local; M = Matrix.Translation(p) @ (Matrix(R.tolist()) @ rest.to_3x3()).to_4x4()
                bs = pb.parent.bone.matrix_local.inverted() @ rest; loc = bs.inverted() @ pb.parent.bone.matrix_local.inverted() @ M
                q = loc.to_quaternion()
                if i and q.dot(prevq[(s, b)]) < 0: q.negate()
                prevq[(s, b)] = q.copy(); pb.location = loc.to_translation(); pb.rotation_quaternion = q
                pb.keyframe_insert("location", frame=i); pb.keyframe_insert("rotation_quaternion", frame=i)
    for fc in fcurves(act):
        for k in fc.keyframe_points: k.interpolation = 'LINEAR'
    for ob, tag in meshes:
        me = ob.data; v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", v); v = v.reshape(-1, 3).astype(float)
        W = skin_weights(v, tag); names = list(W); M = np.stack([W[k] for k in names], 1)
        ed = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get("vertices", ed); ed = ed.reshape(-1, 2)
        soft = tag == 0
        for _ in range(3):
            acc = M.copy(); cnt = np.ones(len(v)); np.add.at(acc, ed[:, 0], M[ed[:, 1]]); np.add.at(acc, ed[:, 1], M[ed[:, 0]]); np.add.at(cnt, ed.ravel(), 1)
            M = np.where(soft[:, None], acc / cnt[:, None], M)
        drop = np.argsort(M, 1)[:, :-4]; np.put_along_axis(M, drop, 0, 1); M[M < .01] = 0; M /= M.sum(1, keepdims=True)
        for j, k in enumerate(names):
            g = ob.vertex_groups.new(name=k)
            for vi in np.nonzero(M[:, j])[0]: g.add([int(vi)], float(M[vi, j]), 'REPLACE')
        ob.parent = rig; m = ob.modifiers.new("Armature", 'ARMATURE'); m.object = rig
    sc.frame_set(mid)
    return rig


def fcurves(act):
    if hasattr(act, "fcurves") and len(getattr(act, "fcurves")): return list(act.fcurves)
    return [fc for l in act.layers for st in l.strips for cb in st.channelbags for fc in cb.fcurves]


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
    def tile(h): return np.tile(srgb(h), (n, 1)) * weave[:, None]
    c = tile("#22314A")
    pants = tile("#16181C")
    if FULL:
        c = np.where(((b["legs"] < np.minimum(b["jacket"], b["plug"]) + .0006) | (z < 1.600))[:, None], pants, c)
        c = np.where((b["shoes"] < b["legs"] + .0004)[:, None], tile("#241D18"), c)
        sole = np.zeros(n, bool)
        for s in (-1, 1):
            G = LEGS[s]; sole |= cap(P, G["an"] + V(0, .035, -.052), G["toe"] + V(0, 0, -.026), .034, .038) < .0015
        c = np.where((sole & (b["shoes"] < b["legs"]))[:, None], tile("#0E0D0C"), c)
        c = np.where((b["plug"] < b["jacket"] - .0002)[:, None], tile("#141C2A"), c)
        # on kapama cizgisi + dugmeler (yelek yakasinin icinde)
        c = mix(c, srgb("#18243A"), ((np.abs(x - .012) < .0012) & (y < -2.36) & (z > 1.86)) * 1.)
        for zb in (1.905, 1.965, 2.020): c = mix(c, srgb("#7C8796"), (np.sqrt(x ** 2 + (z - zb) ** 2) < .0052) * (y < -2.36) * 1.)
    else:
        c = np.where(((z < 1.60) & (y < -2.36))[:, None], pants, c)
    # manset: dikis cizgisi + dugme
    for s in (-1, 1):
        A = ARMS[s]; u = unit(A["el"] - A["wrist"]); q = (v - A["wrist"]) @ u - FORE_L * .10
        near = np.linalg.norm(v - A["wrist"], axis=1) < .10
        c = mix(c, srgb("#17233A"), near * (np.abs(q - .0245) < .0014) * 1.)
    h = np.minimum(hand_sdf(P, -1), hand_sdf(P, 1)) if not FULL else b["jacket"] * 0 + 9
    vest = (1 - sstep(-.0016, .0016, b["vreg"])) * (1 - sstep(.004, .007, b["vtop"] - np.minimum(np.minimum(sleeves_sdf(P), h), b["legs"]))) * (b["vtop"] < .010)
    vc = tile("#C9DC1E")
    refl = (np.abs(z - 1.715) < .0240) | (np.abs(ax - .098 + (z - 1.9) * .05) < .0215) & (z > 1.739)
    edge = (np.abs(np.abs(z - 1.715) - .0265) < .0028) | (np.abs(np.abs(ax - .098 + (z - 1.9) * .05) - .0240) < .0028) & (z > 1.742)
    vc = mix(vc, srgb("#8FA012"), edge * 1.); vc = mix(vc, srgb("#C4C9CE"), refl * 1.)
    vc = mix(vc, srgb("#3A3F20"), (ax < .0032) * (y < -2.33) * 1.)
    c = mix(c, vc, vest)
    belt = (1 - sstep(-.0014, .0014, b["breg"])) * (1 - sstep(.003, .006, b["btop"] - np.minimum(sleeves_sdf(P), h))) * (b["btop"] < .010)
    c = mix(c, tile("#17191C"), belt)
    if not FULL:
        skin = h < np.minimum(b["jacket"], b["vest"]) + .0002
        c = np.where(skin[:, None], hand_color(v), c)
    return c


def hand_color(v):
    """Eldivensiz el: ten rengi, kizarik bogum, tirnak, damar."""
    P = tuple(v[:, i].astype(F) for i in range(3)); n = len(v)
    sc = np.tile(srgb("#B98363"), (n, 1)) * (1 + .05 * noise(P, 400) + .035 * noise(P, 95))[:, None]
    for s in (-1, 1):
        A = ARMS[s]
        for (off, ln_, rad) in ((.030, 1.0, .0086), (.0105, 1.06, .0090), (-.0090, 1.0, .0086), (-.0275, .86, .0076)):
            c = A["rim"] + A["t"] * off
            for k, amp in ((0.35, .42), (2.0, .34), (3.6, .26)):          # bogumlar
                ph = math.radians(48 - ln_ * 215 * k / 5); q = c + (A["r"] * math.cos(ph) + WN * math.sin(ph)) * (RIM_T + rad * 2)
                sc = mix(sc, srgb("#A5644C"), amp * np.exp(-(((v - q) ** 2).sum(1)) / .0085 ** 2))
            ph = math.radians(48 - ln_ * 215 * .93); q = c + (A["r"] * math.cos(ph) + WN * math.sin(ph)) * (RIM_T + rad * 2.0)
            sc = mix(sc, srgb("#D9A992"), .85 * (((v - q) ** 2).sum(1) < (.0052 * rad / .0086) ** 2))
        th = A["rim"] + WN * .0375 + A["t"] * .062 - A["r"] * .003          # basparmak tirnagi
        sc = mix(sc, srgb("#D9A992"), .85 * (((v - th) ** 2).sum(1) < .0062 ** 2))
    return sc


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


def select(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]


def make(full, sc):
    """full=False: disaridan gorunen surucu (basli, bacaksiz). full=True: kokpit govdesi (bassiz, bacakli, ince elli)."""
    global FULL
    FULL = full; tagname = "Driver_Cockpit" if full else "Cab_Driver"
    parts = []          # (hi, low, uv yatay araligi, el etiketi)
    if full:
        p, t, q = extract(body_sdf, V(-.37, -3.16, 1.05), V(.37, -2.08, 2.12), .0060 if DRAFT else .0030)
        hi = to_mesh("hi_body", p, t, q, body_color(p)); parts.append([hi, decimated(hi, 5400, "low_body"), (0, .70), 0])
        for s in (-1, 1):
            c = ARMS[s]["rim"]; fn = lambda P, s=s: smax(hand_sdf(P, s), (P[1] - F(ARMS[s]["wrist"][1] + .034)), .004)
            p, t, q = extract(fn, c + V(-.085, -.075, -.115), c + V(.085, .150, .115), .0022 if DRAFT else .0011)
            hi = to_mesh("hi_hand", p, t, q, hand_color(p)); parts.append([hi, decimated(hi, 1250, "low_hand"), (.70, .85) if s < 0 else (.85, 1.), s])
    else:
        p, t, q = extract(head_sdf, HC + V(-.105, -.130, -.190), HC + V(.105, .130, .145), .0022 if DRAFT else .0011)
        hi = to_mesh("hi_head", p, t, q, head_color(p)); parts.append([hi, decimated(hi, 1500, "low_head"), (0, .5), 0])
        p, t, q = extract(body_sdf, V(-.36, -2.96, 1.46), V(.36, -2.08, 2.13), .0055 if DRAFT else .0030)
        hi = to_mesh("hi_body", p, t, q, body_color(p)); parts.append([hi, decimated(hi, 2100, "low_body"), (.5, 1), None])
        # boynun yaka altinda kalan ucu + koltugun icinde kalan sirt / oturma kismi low-poly'den atilir
        for ob, planes in ((parts[0][1], (((0, 0, 2.045), (0, 0, -1)),)),
                           (parts[1][1], (((0, 0, 1.575), (0, 0, -1)), ((0, -2.165, 0), (0, 1, 0)), ((0, -2.66, 1.70), (0, -.30, -.95))))):
            bm = bmesh.new(); bm.from_mesh(ob.data)
            for co, no in planes:
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
            bm.to_mesh(ob.data); bm.free()
    for hi, ob, (u0, u1), tag in parts:
        select([ob])
        while ob.data.uv_layers: ob.data.uv_layers.remove(ob.data.uv_layers[0])
        ob.data.uv_layers.new(name="UVMap")
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.006); bpy.ops.object.mode_set(mode='OBJECT')
        for l in ob.data.uv_layers[0].data: l.uv = (u0 + l.uv[0] * (u1 - u0), l.uv[1])
        while ob.data.color_attributes: ob.data.color_attributes.remove(ob.data.color_attributes[0])
        ob.data.polygons.foreach_set("use_smooth", [True] * len(ob.data.polygons)); ob.data.validate()
        v = np.empty(len(ob.data.vertices) * 3, np.float32); ob.data.vertices.foreach_get("co", v); v = v.reshape(-1, 3).astype(float)
        if tag is None:
            cl = pts_sdf(cloth_sdf, v); tg = np.zeros(len(v), int)
            for s in (-1, 1): tg[pts_sdf(lambda P: hand_sdf(P, s), v) < cl] = s
        else: tg = np.full(len(v), tag, int)
        at = ob.data.attributes.new("hand", 'INT', 'POINT'); at.data.foreach_set("value", tg.astype(np.int32))
    # pisirme (her parca kendi yuksek modelinden, tek dokuya)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 8 if DRAFT else 48; sc.cycles.device = 'CPU'
    hm = bpy.data.materials.new("hi"); hm.use_nodes = True; nt = hm.node_tree; nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial"); e = nt.nodes.new("ShaderNodeEmission"); vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Col"
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion"); ao.inputs["Distance"].default_value = .07; ao.samples = 8
    pw = nt.nodes.new("ShaderNodeMapRange"); pw.inputs["To Min"].default_value = .22
    mx = nt.nodes.new("ShaderNodeVectorMath"); mx.operation = 'SCALE'
    nt.links.new(ao.outputs["AO"], pw.inputs["Value"]); nt.links.new(vc.outputs["Color"], mx.inputs[0]); nt.links.new(pw.outputs[0], mx.inputs["Scale"])
    nt.links.new(mx.outputs[0], e.inputs["Color"]); nt.links.new(e.outputs[0], o.inputs["Surface"])
    lm = bpy.data.materials.new("CK_Driver" if full else "Mat_Driver_View"); lm.use_nodes = True; nt = lm.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs["Roughness"].default_value = .72; b.inputs["Metallic"].default_value = 0
    lm.use_backface_culling = True
    for hi, ob, _, _ in parts: hi.data.materials.append(hm); ob.data.materials.clear(); ob.data.materials.append(lm)
    size = 2048 if full else 1024; imgs = {}; pre = "driver_cockpit" if full else "driver"
    for kind, cs in (("color", 'sRGB'), ("normal", 'Non-Color')):
        im = bpy.data.images.new(pre + "_" + kind, size, size); im.colorspace_settings.name = cs; im.generated_color = (.5, .5, 1, 1) if kind == "normal" else (.05, .05, .06, 1)
        nd = nt.nodes.new("ShaderNodeTexImage"); nd.image = im; nt.nodes.active = nd; imgs[kind] = (im, nd)
        for hi, ob, _, _ in parts:
            bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); ob.select_set(True); bpy.context.view_layer.objects.active = ob
            for h2, o2, _, _ in parts: h2.hide_render = h2 is not hi
            bpy.ops.object.bake(type='EMIT' if kind == "color" else 'NORMAL', use_selected_to_active=True, cage_extrusion=.006, max_ray_distance=.016, margin=6, use_clear=False)
        im.filepath_raw = os.path.join(OUT, f"{pre}_{kind}.jpg"); im.file_format = 'JPEG'
        if full and kind == "normal": im.scale(1024, 1024)
        im.save(quality=88 if full else 90)
    for kind, (im, nd) in imgs.items():
        j = bpy.data.images.load(os.path.join(OUT, f"{pre}_{kind}.jpg")); j.colorspace_settings.name = im.colorspace_settings.name; nd.image = j
    nt.links.new(imgs["color"][1].outputs["Color"], b.inputs["Base Color"])
    nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(imgs["normal"][1].outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs[0], b.inputs["Normal"])
    for hi, *_ in parts: bpy.data.objects.remove(hi, do_unlink=True)
    for im, _ in imgs.values(): bpy.data.images.remove(im)
    select([p[1] for p in parts]); bpy.ops.object.join(); low = bpy.context.view_layer.objects.active; low.name = low.data.name = tagname
    n = len(low.data.vertices); tg = np.empty(n, np.int32); low.data.attributes["hand"].data.foreach_get("value", tg); low.data.attributes.remove(low.data.attributes["hand"])
    rig = build_rig([(low, tg)])
    print(tagname, "UCGEN", sum(len(p.vertices) - 2 for p in low.data.polygons), "KOSE", n)
    return rig, low


def export_glb(path, objs):
    select(objs)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_normals=True,
                              export_texcoords=True, export_skins=True, export_animations=True, export_animation_mode='ACTIVE_ACTIONS', export_force_sampling=False,
                              export_frame_range=False, export_optimize_animation_size=False, export_image_format='AUTO', export_def_bones=False,
                              export_influence_nb=4, export_vertex_color='ACTIVE' if objs[-1].data.color_attributes else 'NONE')
    print("GLB", os.path.basename(path), os.path.getsize(path) // 1024, "KB")


def preview(rig, low, sc, full):
    w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.55, .62, .70, 1); sc.world = w
    ld = bpy.data.lights.new("s", 'SUN'); ld.energy = 2.6; lo = bpy.data.objects.new("s", ld); lo.rotation_euler = (-.75, .45, 0); sc.collection.objects.link(lo)
    bpy.ops.mesh.primitive_torus_add(location=WHEEL_C, rotation=(WHEEL_TILT - math.pi / 2, 0, 0), major_radius=RIM_R, minor_radius=RIM_T - .001, major_segments=48, minor_segments=10)
    tor = bpy.context.object
    cd = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cd); sc.collection.objects.link(co); sc.camera = co; cd.clip_start = .04
    sc.render.resolution_x, sc.render.resolution_y = 560, 480; sc.cycles.samples = 16; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'Standard'
    cams = {"goz": ((0, -2.36, 2.25), (0, -2.95, 1.62), 17), "yan": ((-1.5, -3.6, 2.5), (0, -2.55, 1.72), 45), "on": ((.35, -4.3, 2.3), (0, -2.45, 1.85), 60)}
    for nme, (loc, tgt, lens) in cams.items():
        if nme == "goz" and not full: continue
        co.location = loc; cd.lens = lens; co.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        for k, fr in (("sag", 1), ("duz", NKEY // 2), ("sol", NKEY - 2)):
            sc.frame_set(fr); sc.render.filepath = os.path.join(OUT, f"_p_{'k' if full else 'd'}_{nme}_{k}.png"); bpy.ops.render.render(write_still=True)
    sc.frame_set(NKEY // 2)
    for ob in (co, lo, tor): bpy.data.objects.remove(ob, do_unlink=True)


def main():
    for full, only in ((False, "--dis"), (True, "--kokpit")):
        if any(a in sys.argv for a in ("--dis", "--kokpit")) and only not in sys.argv: continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = bpy.context.scene
        rig, low = make(full, sc)
        if "--onizleme" in sys.argv: preview(rig, low, sc, full)
        if not full: export_glb(os.path.join(OUT, "cab_driver.glb"), [rig, low])      # kokpit surucusunu isikla birlikte build_cockpit.py aktarir
        bpy.ops.file.pack_all()
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "cockpit_driver.blend" if full else "cab_driver.blend"), compress=True)
    print("DRIVER OK")


if __name__ == "__main__":
    main()
