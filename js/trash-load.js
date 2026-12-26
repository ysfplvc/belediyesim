/**
 * ============================================================
 * 9A. KASADAKI COP YIGINI: ust uste atilmis agzi bagli cop posetleri
 *   - Yalnizca gorunen yuzeyler posetle ortulur (arkaya inen yamac + ustu), icini tek buyuk karanlik poset doldurur.
 *   - Tek cizim (InstancedMesh). Doluluk arttikca yigin yukselir; bosaltirken posetler yamactan asagi akar.
 * ============================================================
 */
const TRASH_BAG_COLORS = [0x23262a, 0x292d31, 0x32373d, 0x3b4148, 0x2453a6, 0xc4c8c8, 0xb4bbbc, 0x2f6b4b];

// Agzi bagli cop poseti: basik govde, agza dogru toplanan kirisiklar, dugum ve iki kulak (detail: ucgen yogunlugu)
function makeTrashBagGeo(seed, detail) {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        const a = Math.atan2(v.z, v.x), up = Math.max(0, v.y);
        let r = 1 + 0.09 * Math.sin(a * 2 + seed) * (1 - up) + 0.07 * Math.sin(v.y * 5 + a * 3 + seed * 2.1);
        r *= 1 + 0.10 * Math.sin(a * 8 + seed) * Math.pow(up, 0.7);
        const neck = Math.max(0, (v.y - 0.72) / 0.28);
        const rad = Math.hypot(v.x, v.z) * r * (1 - 0.62 * neck);
        const y = Math.max(-0.60, v.y * 0.80 * r) + neck * neck * 0.30;
        p.setXYZ(i, Math.cos(a) * rad, y, Math.sin(a) * rad);
    }
    g.computeVertexNormals();
    smoothVertexNormals(g);
    const ear = s => { const e = new THREE.ConeGeometry(0.13, 0.42, 5, 1, true); e.rotateZ(Math.PI); e.translate(0, 0.17, 0); e.rotateZ(s * 0.75); e.translate(0, 1.04, 0); return e; };
    return _mergeColoredGeos([{ geo: g, hex: 0xffffff }, { geo: ear(1), hex: 0xe0e0e0 }, { geo: ear(-1), hex: 0xe0e0e0 }]);
}

// Ayni noktadaki koselerin normallerini ortalar (yumusak yuzey)
function smoothVertexNormals(g) {
    const p = g.attributes.position, n = g.attributes.normal, map = new Map();
    const key = i => Math.round(p.getX(i) * 500) + '_' + Math.round(p.getY(i) * 500) + '_' + Math.round(p.getZ(i) * 500);
    for (let i = 0; i < p.count; i++) {
        const k = key(i), v = map.get(k) || new THREE.Vector3();
        v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i);
        map.set(k, v);
    }
    map.forEach(v => v.normalize());
    for (let i = 0; i < p.count; i++) { const v = map.get(key(i)); n.setXYZ(i, v.x, v.y, v.z); }
    return g;
}

const TrashLoad = (() => {
    const FLOOR = 1.17, HALF_W = 1.03, FOOT_Z = -1.80, PLATE_Z = 1.06, ROW = 0.37, COLS = 4, MAX = 56;
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
    const rnd = n => { const s = Math.sin(n * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s); };
    let mesh = null, height = 0, flow = 0, plate = PLATE_Z;

    function build() {
        mesh = new THREE.InstancedMesh(makeTrashBagGeo(1.3, 2), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide }), MAX);
        mesh.name = 'Trash_Load';
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
        for (let i = 0; i < MAX; i++) {
            _c.setHex(i ? TRASH_BAG_COLORS[Math.floor(rnd(i + 0.5) * TRASH_BAG_COLORS.length)] : 0x15171a).convertSRGBToLinear();
            mesh.setColorAt(i, _c);
        }
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.visible = false;
        return mesh;
    }

    function put(i, x, y, z, s, tilt) {
        const k = s * (0.88 + rnd(i) * 0.24), lim = HALF_W - k * 0.98;
        _p.set(Math.max(-lim, Math.min(lim, x)), y, z);
        _e.set(tilt + (rnd(i + 0.2) - 0.5) * 0.9, rnd(i + 0.4) * 6.28, (rnd(i + 0.6) - 0.5) * 0.9);
        _s.set(k, k * (0.86 + rnd(i + 0.8) * 0.2), k);
        mesh.setMatrixAt(i, _m.compose(_p, _q.setFromEuler(_e), _s));
    }

    function layout() {
        const H = height, y0 = FLOOR + 0.20, top = FLOOR + H, crest = Math.min(FOOT_Z + 0.25 + H * 0.62, plate - 0.30);
        const len = Math.hypot(top - y0, crest - FOOT_Z), rows = Math.max(2, Math.ceil(len / ROW));
        let n = 1;
        for (let r = 0; r < rows; r++) for (let c = 0; c < COLS && n < MAX; c++, n++) {        // arkaya inen yamac
            const u = ((r + 0.5 + (c % 2) * 0.45 + rnd(n) * 0.2) / rows + flow) % 1;
            const fade = flow ? Math.min(1, u / 0.12, (1 - u) / 0.12) : 1;
            put(n, (c - (COLS - 1) / 2) * 0.50 + (rnd(n + 0.3) - 0.5) * 0.16, top + (y0 - top) * u, crest + (FOOT_Z - crest) * u, 0.37 * Math.max(0.01, fade), -0.45);
        }
        for (let z = crest + ROW * 0.9; z < plate - 0.15; z += ROW * 1.15) {                   // yiginin ustu
            for (let c = 0; c < COLS && n < MAX; c++, n++) put(n, (c - (COLS - 1) / 2) * 0.50 + (rnd(n + 0.3) - 0.5) * 0.18, top - 0.04 + rnd(n + 0.7) * 0.10, z + (c % 2) * 0.14, 0.38, 0);
        }
        // Ic dolgu: yamacin ve ustun hemen altinda kalan buyuk koyu kutle
        const back = Math.max(0.3, plate - FOOT_Z - 0.25);
        _p.set(0, FLOOR + H * 0.42, plate - back * 0.52); _e.set(0, 0, 0); _s.set(1.0, H * 0.62, back * 0.52);
        mesh.setMatrixAt(0, _m.compose(_p, _q.setFromEuler(_e), _s));
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
    }

    // ratio 0..1: kasanin dolulugu
    function set(ratio) {
        if (!mesh) return;
        mesh.visible = ratio > 0;
        height = 0.40 + 0.88 * Math.pow(Math.min(1, ratio), 0.8);
        flow = 0; plate = PLATE_Z;
        if (ratio > 0) layout();
    }
    // Itici plaka ilerlerken yigin kisalir, posetler yamactan asagi akar, sona dogru alcalir
    function push(ep, dt, ratio) {
        if (!mesh) return;
        flow += dt * 1.15;
        plate = PLATE_Z - ep * 2.62;
        height = (0.40 + 0.88 * Math.pow(Math.min(1, ratio), 0.8)) * Math.min(1, (1 - ep) / 0.45);
        mesh.visible = ep < 0.97;
        if (mesh.visible) layout();
    }
    return { build, set, push, get mesh() { return mesh; } };
})();
