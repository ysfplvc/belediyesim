/**
 * ============================================================
 * 7B. KONTEYNER CEPLERI: kaldirimda yol hizasinda girinti + konteynerin izledigi yol
 *   - Her cep: hangi blogun hangi kenarinda (nx,nz = yola bakan yon) ve kenar boyunca nerede (a).
 *   - Konteynerin on yuzu yola sifirdir ve her zaman yola bakar (homeRotY tek kuraldan cikar).
 * ============================================================
 */
const BIN_BAY = Object.freeze({ half: 1.06, back: 16.86, front: 18.16, binAt: 17.56, floorY: 0.036, kerb: 0.12 });

const BIN_BAYS = [
    // blok x, blok z, yola bakan yon, kenar boyunca konum
    [24, 24, -1, 0, -6], [-24, -24, 1, 0, 2], [24, -24, 1, 0, 6], [72, 24, -1, 0, -2], [-72, -24, -1, 0, 2],
    [-24, 24, 0, -1, 0], [24, -24, 0, 1, -6], [-24, 24, 0, 1, 0], [24, 72, 0, -1, 0], [72, 24, 1, 0, -8],
    [72, -24, 1, 0, 2], [-72, 24, -1, 0, -4], [-72, -72, -1, 0, 4], [-24, -72, 0, -1, 4], [72, -72, 0, -1, -8]
].map(([bx, bz, nx, nz, a]) => {
    const B = BIN_BAY, tx = nz ? 1 : 0, tz = nx ? 1 : 0;
    const rect = (d0, d1, w) => {                             // blok merkezine gore dikdortgen
        const xs = nx ? [nx * d0, nx * d1] : [a - w, a + w], zs = nz ? [nz * d0, nz * d1] : [a - w, a + w];
        return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    };
    return {
        bx, bz, nx, nz, tx, tz, a, rect: rect(B.back, B.front + 0.12, B.half),
        cut: rect(B.back - B.kerb, 18, B.half + B.kerb),
        x: bx + nx * B.binAt + tx * a, z: bz + nz * B.binAt + tz * a, rotY: Math.atan2(nx, nz)
    };
});

// Nokta bir cebin icinde mi (pad: kenar payi)
function binBayAt(wx, wz, pad) {
    const p = pad || 0;
    for (let i = 0; i < BIN_BAYS.length; i++) {
        const b = BIN_BAYS[i], lx = wx - b.bx, lz = wz - b.bz, r = b.rect;
        if (lx > r.x0 - p && lx < r.x1 + p && lz > r.z0 - p && lz < r.z1 + p) return true;
    }
    return false;
}

// Yayalar cebin arkasindan hafif bir kavisle gecer: kaldirim kenarindan ne kadar iceri kaymali (0..1)
function binBayDetour(dist) {
    const u = Math.max(0, Math.min(1, (3.4 - Math.abs(dist)) / 2.0));
    return u * u * (3 - 2 * u);
}

// Cebi olan bloklarin kaldirim ustu ve bordurleri (cep kadar bosluk birakilmis hali)
function buildBinBayPaving(sidewalkMat, curbStoneMat) {
    const B = BIN_BAY, tops = [], curbs = [], floors = [];
    const curb = (cx, cz, len, wid, alongZ, u0) => {
        const g = new THREE.BoxGeometry(len, 0.26, wid), p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal;
        for (let i = 0; i < p.count; i++) if (Math.abs(n.getX(i)) < 0.5) uv.setX(i, (u0 + p.getX(i) + 18.1) / 36.2);   // tas boyu her parcada ayni
        if (alongZ) g.rotateY(Math.PI / 2);
        g.translate(cx, 0.13, cz);
        curbs.push(g);
    };
    const blocks = new Map();
    BIN_BAYS.forEach(b => { const k = b.bx + '_' + b.bz; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(b); });
    blocks.forEach(list => {
        const { bx, bz } = list[0], cuts = list.map(b => b.cut);
        const lines = (a, b) => [...new Set([-18, 18, ...cuts.flatMap(c => [c[a], c[b]])])].sort((p, q) => p - q);
        const xs = lines('x0', 'x1'), zs = lines('z0', 'z1'), pos = [], nor = [], uv = [], idx = [];
        for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
            const mx = (xs[i] + xs[i + 1]) / 2, mz = (zs[j] + zs[j + 1]) / 2;
            if (cuts.some(c => mx > c.x0 && mx < c.x1 && mz > c.z0 && mz < c.z1)) continue;
            const o = pos.length / 3;
            [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].forEach(([a, b]) => {
                pos.push(bx + xs[a], 0.24, bz + zs[b]); nor.push(0, 1, 0); uv.push((xs[a] + 18) / 36, 1 - (zs[b] + 18) / 36);
            });
            idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        tops.push(g);
        [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([nx, nz]) => {                 // dis bordur: cep agizlarinda kesilir
            const gaps = list.filter(b => b.nx === nx && b.nz === nz).map(b => b.a).sort((p, q) => p - q);
            let s = -18.1;
            [...gaps, null].forEach(a => {
                const e = a === null ? 18.1 : a - B.half - B.kerb, mid = (s + e) / 2;
                curb(bx + nx * 18.02 + (nz ? mid : 0), bz + nz * 18.02 + (nx ? mid : 0), e - s, 0.28, !!nx, mid);
                if (a !== null) s = a + B.half + B.kerb;
            });
        });
        list.forEach(b => {                                                         // cebin uc kenari
            const at = (d, a) => [bx + b.nx * d + b.tx * a, bz + b.nz * d + b.tz * a];
            const [kx, kz] = at(B.back - B.kerb / 2, b.a);
            curb(kx, kz, 2 * (B.half + B.kerb), B.kerb, !!b.nx, 0);
            [-1, 1].forEach(s => { const [x, z] = at((B.back + 18.16) / 2, b.a + s * (B.half + B.kerb / 2)); curb(x, z, 18.16 - B.back, B.kerb, !b.nx, s * 3); });
            const f = new THREE.PlaneGeometry(2 * B.half, 18.24 - B.back);
            f.rotateX(-Math.PI / 2); f.rotateY(b.rotY);
            const [fx, fz] = at((B.back + 18.24) / 2, b.a);
            f.translate(fx, B.floorY - 0.004, fz);
            floors.push(f);
        });
    });
    [[tops, sidewalkMat], [curbs, curbStoneMat], [floors, registerSnowMaterial(new THREE.MeshStandardMaterial({ map: _makeBayFloorTex(), roughness: 0.93 }),
        { label: 'binBayMat (Konteyner cepleri)', snowColor: 0xe2ecf5, snowBlend: 0.6, snowRoughness: 0.92 })]].forEach(([list, mat]) => {
        const m = new THREE.Mesh(_mergeLocalGeos(list), mat);
        m.receiveShadow = true;
        scene.add(m);
    });
}

// Cep zemini: puruzlu beton + asinmis sari cerceve
function _makeBayFloorTex() {
    const c = document.createElement('canvas'), W = 256, H = 168;
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#80837f'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) {
        const v = 96 + Math.floor(_bayRand(i) * 70);
        g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v - 4) + ',0.35)';
        g.fillRect(_bayRand(i + 0.3) * W, _bayRand(i + 0.7) * H, 1.6, 1.6);
    }
    g.strokeStyle = 'rgba(214,168,32,0.85)'; g.lineWidth = 9; g.strokeRect(13, 13, W - 26, H - 26);
    for (let i = 0; i < 240; i++) {
        g.fillStyle = 'rgba(120,122,118,0.6)';
        g.fillRect(_bayRand(i + 0.1) * W, _bayRand(i + 0.5) * H, 1 + _bayRand(i) * 5, 1 + _bayRand(i + 0.9) * 3);
    }
    const st = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 110);
    st.addColorStop(0, 'rgba(38,36,32,0.38)'); st.addColorStop(1, 'rgba(38,36,32,0)');
    g.fillStyle = st; g.fillRect(0, 0, W, H);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
}
function _bayRand(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

// Gorevlinin / konteynerin bastigi zemin: kaldirim ustu ya da yol hizasi
function walkGroundY(wx, wz) {
    for (let i = 0; i < _SUSP_BLOCKS.length; i++) {
        if (Math.abs(wx - _SUSP_BLOCKS[i]) > 18.12) continue;
        for (let j = 0; j < _SUSP_BLOCKS.length; j++) {
            if (Math.abs(wz - _SUSP_BLOCKS[j]) <= 18.12) return binBayAt(wx, wz) ? 0.04 : 0.24;
        }
    }
    return 0.05;
}

// ------------------------------------------------------------
// Konteynerin cepten kamyonun arka kaldiricisina izledigi yol: konum + yon birlikte planlanir.
// Yon, yolun egiminden sureklilikle cikar; donuste ayni yol tersten izlenir. Bu yuzden hicbir anda ani donus olmaz.
// ------------------------------------------------------------
const BinRoute = (() => {
    const DS = 0.05, V_MAX = 2.9, W_MAX = 3.1;
    const rectDist = p => Math.hypot(Math.max(0, Math.abs(p.x) - 1.35), Math.max(0, p.z - 4.0, -4.15 - p.z));

    function corners(bin, end) {
        const L = worldToTruckLocalXZ, home = L(bin.homePos), A = L(end);
        const fx = Math.sin(bin.homeRotY), fz = Math.cos(bin.homeRotY);
        let out = 1.5, p1;
        for (; ; out -= 0.1) {                                     // cepten duz cikis: kamyona degmeyecek kadar
            p1 = L({ x: bin.homePos.x + fx * out, z: bin.homePos.z + fz * out });
            if (out < 0.4 || rectDist(p1) >= 0.84) break;
        }
        const pts = [home, p1], turnZ = A.z - 2.0, side = p1.x >= 0 ? 1 : -1;
        if (p1.z > A.z - 1.3) {                                    // kamyonun yaninda / onunde: yan seritten arkaya
            const lane = side * Math.max(side < 0 ? 2.40 : 2.2, Math.min(3.0, Math.abs(p1.x)))   /* sagda basamakta bekleyen gorevli var */;
            if (Math.abs(p1.x - lane) > 0.3) pts.push({ x: lane, z: p1.z });
            pts.push({ x: lane, z: turnZ });
        }
        pts.push({ x: 0, z: turnZ }, A);
        return pts.filter((p, i) => i < 2 || i === pts.length - 1 || Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 0.3);
    }

    function plan(bin, end, endHeading) {
        const c = corners(bin, end), fine = [c[0]];
        for (let i = 1; i < c.length - 1; i++) {                   // koseleri yumusat
            const a = c[i - 1], b = c[i], d = c[i + 1];
            const d1 = Math.hypot(b.x - a.x, b.z - a.z) || 1, d2 = Math.hypot(d.x - b.x, d.z - b.z) || 1, r = Math.min(1.0, d1 * 0.48, d2 * 0.48);
            const p = { x: b.x + (a.x - b.x) / d1 * r, z: b.z + (a.z - b.z) / d1 * r }, q = { x: b.x + (d.x - b.x) / d2 * r, z: b.z + (d.z - b.z) / d2 * r };
            for (let k = 0; k <= 10; k++) {
                const t = k / 10, u = 1 - t;
                fine.push({ x: u * u * p.x + 2 * u * t * b.x + t * t * q.x, z: u * u * p.z + 2 * u * t * b.z + t * t * q.z });
            }
        }
        fine.push(c[c.length - 1]);
        const w = fine.map(p => truckLocalToWorldXZ(p.x, p.z)), cum = [0];
        for (let i = 1; i < w.length; i++) cum.push(cum[i - 1] + Math.hypot(w[i].x - w[i - 1].x, w[i].z - w[i - 1].z));
        const len = cum[cum.length - 1], n = Math.max(2, Math.round(len / DS)) + 1, X = [], Z = [];
        for (let i = 0, j = 0; i < n; i++) {
            const s = i / (n - 1) * len;
            while (j < w.length - 2 && cum[j + 1] < s) j++;
            const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
            X.push(w[j].x + (w[j + 1].x - w[j].x) * t); Z.push(w[j].z + (w[j + 1].z - w[j].z) * t);
        }
        let H = [bin.homeRotY];
        const near = (h, ref) => ref + Math.atan2(Math.sin(h - ref), Math.cos(h - ref));
        for (let i = 1; i < n; i++) H.push(near(Math.atan2(X[i] - X[i - 1], Z[i] - Z[i - 1]), H[i - 1]));
        H[n - 1] = near(endHeading, H[n - 1]);
        for (let pass = 0; pass < 2; pass++) {                      // pencere uclarda daralir: bas ve son yon aynen korunur
            const S = [0];
            H.forEach((h, i) => S.push(S[i] + h));
            H = H.map((h, i) => { const r = Math.min(10, i, n - 1 - i); return (S[i + r + 1] - S[i - r]) / (2 * r + 1); });
        }
        const ds = len / (n - 1), V = H.map((h, i) => {
            const rate = Math.abs(H[Math.min(n - 1, i + 1)] - H[Math.max(0, i - 1)]) / (2 * ds);
            return Math.min(V_MAX, W_MAX / Math.max(0.01, rate));
        });
        return { X, Z, H, V, n, len, ds };
    }
    function at(R, s, out) {
        const f = Math.max(0, Math.min(R.n - 1.0001, s / R.ds)), i = Math.floor(f), t = f - i, m = A => A[i] + (A[i + 1] - A[i]) * t;
        out.x = m(R.X); out.z = m(R.Z); out.h = m(R.H); out.v = m(R.V);
        return out;
    }
    // Rota, kamyonun verilen yanindaki basamagin onunden geciyor mu? Gecisin bittigi mesafe (yoksa -1)
    function clearsStepAt(R, side) {
        let last = -1;
        for (let i = 0; i < R.n; i++) {
            const l = worldToTruckLocalXZ({ x: R.X[i], z: R.Z[i] });
            if (l.x * side > 0.9 && l.z > -6.2) last = i;
        }
        return last < 0 ? -1 : last * R.ds;
    }
    return { plan, at, clearsStepAt };
})();
