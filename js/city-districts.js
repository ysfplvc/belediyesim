// ===== FAZ 4: OZEL BLOKLAR =====
// Kenar mahalle mustakil evleri, okul, polis merkezi, hastane ve park halindeki hizmet araclari.
// Kurucular yalnizca parca biriktirir; finishCityDistricts() hepsini malzeme basina TEK mesh'te birlestirir.
// Cati, parapet, pervaz, korkuluk, agac, cali ve bank icin sehrin mevcut instanced listeleri kullanilir.
// Yerel eksen: +x dogu, +z guney. Her sey blok merkezinden en fazla 15.0 m icinde kalir.

const DISTRICT_Y0 = 0.24;                                  // kaldirim ustu
const _dLinCache = new Map();
const _dCol = new THREE.Color();

// Palet sRGB yazilir; kose renkleri dogrusal beklendigi icin cevrilir
function _dLin(hex) {
    if (!_dLinCache.has(hex)) _dLinCache.set(hex, _dCol.setHex(hex).convertSRGBToLinear().getHex());
    return _dLinCache.get(hex);
}
function _dRand(a, b, c) {
    const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
    return s - Math.floor(s);
}

// --- Yerlesim cercevesi: blok/ev merkezi + 90 derecelik donus ---
function _dFrame(x, z, ry) {
    const c = Math.round(Math.cos(ry || 0)), s = Math.round(Math.sin(ry || 0));
    return {
        x, z, ry: ry || 0, c, s, m: new THREE.Matrix4().makeRotationY(ry || 0).setPosition(x, 0, z),
        wx: (lx, lz) => x + lx * c + lz * s,
        wz: (lx, lz) => z - lx * s + lz * c,
        dims: (w, d) => (c === 0 ? [d, w] : [w, d])
    };
}
function _dParts(L) {
    if (!L.parts) L.parts = { solid: [], roof: [], win: [], sign: [], car: [], ground: [], grass: [] };
    return L.parts;
}

// --- Parca yardimcilari ---
function _dAdd(list, f, geo, hex) {
    geo.applyMatrix4(f.m);
    list.push({ geo, hex: _dLin(hex) });
}
function _dBox(list, f, x, y, z, w, h, d, hex, rx, ry) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    _dAdd(list, f, g, hex);
}
function _dCyl(list, f, x, y, z, r0, r1, h, seg, hex, axis) {
    const g = new THREE.CylinderGeometry(r0, r1, h, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    g.translate(x, y, z);
    _dAdd(list, f, g, hex);
}
const _D_FACE = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };
// Atlastan bir hucreyi duvara koyar; r = [u0, v0, u1, v1]
function _dPanel(list, f, face, x, y, z, w, h, r, tilt) {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + (r[2] - r[0]) * uv.getX(i), r[1] + (r[3] - r[1]) * uv.getY(i));
    if (tilt) g.rotateX(tilt);
    g.rotateY(_D_FACE[face]);
    g.translate(x, y, z);
    _dAdd(list, f, g, 0xffffff);
}
function _dFlat(list, f, x, y, z, w, d, r) {
    const g = new THREE.PlaneGeometry(w, d), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + (r[2] - r[0]) * uv.getX(i), r[1] + (r[3] - r[1]) * uv.getY(i));
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, z);
    _dAdd(list, f, g, 0xffffff);
}
function _dCollider(L, f, x, z, w, d, h, tall) {
    const s = f.dims(w, d);
    const c = addAABBCollider(f.wx(x, z), f.wz(x, z), s[0], s[1], h, !!tall, true);
    c.district = true;
    return c;
}
function _dTree(L, x, z, s) {
    L.treePositions.push({ x, z, s });
    const c = addCircleCollider(x, z, 0.5, 5, false, true);
    c.kind = 'tree'; c.district = true;
}

// --- Dokular ---
const _D_WIN = { house: 0, houseLit: 1, school: 2, schoolLit: 3, office: 4, officeLit: 5, door: 6, glassDoor: 7 };
function _dWinRect(i) {
    const cx = i % 4, cy = Math.floor(i / 4), p = 0.004;
    return [cx / 4 + p, 1 - (cy + 1) / 2 + p * 2, (cx + 1) / 4 - p, 1 - cy / 2 - p * 2];
}
function _dMakeWindowTex() {
    const mk = () => { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; return c; };
    const day = mk(), night = mk(), x = day.getContext('2d'), n = night.getContext('2d');
    n.fillStyle = '#000'; n.fillRect(0, 0, 1024, 512);
    const cell = (i, frame, panes, inset, kind, lit) => {
        const ox = (i % 4) * 256, oy = Math.floor(i / 4) * 256;
        x.fillStyle = frame; x.fillRect(ox, oy, 256, 256);
        panes.forEach(([px, py, pw, ph]) => {
            const X = ox + px, Y = oy + py;
            const g = x.createLinearGradient(X, Y, X + pw * 0.5, Y + ph);
            g.addColorStop(0, '#5d7488'); g.addColorStop(0.45, '#33475a'); g.addColorStop(1, '#1d2a38');
            x.fillStyle = g; x.fillRect(X, Y, pw, ph);
            if (kind === 'curtain') {                       // tul perde
                x.fillStyle = 'rgba(226,222,208,0.42)';
                x.fillRect(X, Y, pw * 0.30, ph); x.fillRect(X + pw * 0.78, Y, pw * 0.22, ph);
                x.fillStyle = 'rgba(120,116,104,0.30)';
                for (let k = 0; k < 4; k++) x.fillRect(X + k * pw * 0.075, Y, 2, ph);
            } else if (kind === 'blind') {                  // stor / jaluzi
                x.fillStyle = 'rgba(214,222,228,0.34)'; x.fillRect(X, Y, pw, ph * 0.32);
                x.fillStyle = 'rgba(60,72,84,0.35)';
                for (let k = 0; k < 6; k++) x.fillRect(X, Y + k * ph * 0.055, pw, 2);
            }
            x.fillStyle = 'rgba(255,255,255,0.10)';         // cam yansimasi
            x.beginPath(); x.moveTo(X + pw * 0.15, Y); x.lineTo(X + pw * 0.45, Y); x.lineTo(X + pw * 0.10, Y + ph); x.lineTo(X, Y + ph); x.lineTo(X, Y + ph * 0.5); x.closePath(); x.fill();
            x.fillStyle = 'rgba(0,0,0,0.38)'; x.fillRect(X, Y, pw, 6); x.fillRect(X, Y, 5, ph);
            if (lit) {
                const lg = n.createLinearGradient(0, Y, 0, Y + ph);
                lg.addColorStop(0, lit[0]); lg.addColorStop(1, lit[1]);
                n.fillStyle = lg; n.fillRect(X, Y, pw, ph);
                if (kind === 'curtain') { n.fillStyle = 'rgba(60,30,6,0.45)'; n.fillRect(X, Y, pw * 0.30, ph); n.fillRect(X + pw * 0.78, Y, pw * 0.22, ph); }
                if (kind === 'blind') { n.fillStyle = 'rgba(0,0,0,0.35)'; n.fillRect(X, Y, pw, ph * 0.32); }
            }
        });
    };
    const two = [[20, 20, 102, 216], [134, 20, 102, 216]];
    const three = [[14, 14, 70, 228], [93, 14, 70, 228], [172, 14, 70, 228]];
    const ribbon = [[8, 12, 116, 232], [132, 12, 116, 232]];
    cell(0, '#eceae4', two, 0, 'curtain');
    cell(1, '#eceae4', two, 0, 'curtain', ['#ffcf86', '#c98a3c']);
    cell(2, '#d9dcde', three, 0, 'blind');
    cell(3, '#d9dcde', three, 0, 'blind', ['#ffe9bd', '#d6b06c']);
    cell(4, '#67727d', ribbon, 0, 'blind');
    cell(5, '#67727d', ribbon, 0, 'blind', ['#eaf2ff', '#a9bcd0']);
    // Ahsap ev kapisi
    { const ox = 512, oy = 256;
        x.fillStyle = '#e6e1d6'; x.fillRect(ox, oy, 256, 256);
        x.fillStyle = '#6b3f22'; x.fillRect(ox + 24, oy + 12, 208, 244);
        x.fillStyle = 'rgba(0,0,0,0.28)'; [[44, 30, 76, 94], [136, 30, 76, 94], [44, 142, 76, 96], [136, 142, 76, 96]].forEach(r => x.fillRect(ox + r[0], oy + r[1], r[2], r[3]));
        x.fillStyle = '#7d4c2b'; [[50, 36, 66, 84], [142, 36, 66, 84], [50, 148, 66, 86], [142, 148, 66, 86]].forEach(r => x.fillRect(ox + r[0], oy + r[1], r[2], r[3]));
        x.fillStyle = '#d8c489'; x.fillRect(ox + 212, oy + 126, 12, 26); }
    cell(7, '#4b5661', [[12, 10, 54, 246], [74, 10, 50, 246], [132, 10, 50, 246], [190, 10, 54, 246]], 0, '', ['#fff0cf', '#cfa968']);
    x.fillStyle = '#dfe4e8'; x.fillRect(768 + 114, 256 + 120, 4, 50); x.fillRect(768 + 138, 256 + 120, 4, 50);
    const t = [day, night].map(c => { const k = new THREE.CanvasTexture(c); k.encoding = THREE.sRGBEncoding; k.anisotropy = 4; return k; });
    return { map: t[0], emi: t[1] };
}

// Tabela atlasi 1024 x 1024 (piksel dikdortgenleri)
const _D_SIGN = {
    okul: [0, 0, 512, 128], servis: [512, 0, 512, 128],
    polis: [0, 128, 1024, 160], hastane: [0, 288, 1024, 176],
    acil: [0, 464, 512, 144], polisArac: [512, 464, 320, 96], tel155: [832, 464, 192, 96],
    ambulans: [0, 608, 512, 112], ambTers: [512, 608, 512, 112],
    bayrak: [0, 720, 384, 256], yildiz: [384, 720, 128, 128], arti: [512, 720, 128, 128],
    kirmizi: [640, 720, 64, 64], mavi: [704, 720, 64, 64], beyaz: [768, 720, 64, 64], sari: [832, 720, 64, 64],
    pota: [640, 784, 192, 128], dama: [384, 848, 256, 32]
};
function _dSignRect(k) {
    const r = _D_SIGN[k], p = 1.5;
    return [(r[0] + p) / 1024, 1 - (r[1] + r[3] - p) / 1024, (r[0] + r[2] - p) / 1024, 1 - (r[1] + p) / 1024];
}
function _dMakeSignTex() {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 1024, 1024);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const plate = (k, bg, fg, text, size, border) => {
        const [X, Y, W, H] = _D_SIGN[k];
        x.fillStyle = bg; x.fillRect(X, Y, W, H);
        if (border) { x.strokeStyle = border; x.lineWidth = 7; x.strokeRect(X + 9, Y + 9, W - 18, H - 18); }
        x.fillStyle = fg; x.font = `bold ${size}px Arial, sans-serif`;
        x.fillText(text, X + W / 2, Y + H / 2 + size * 0.05, W - 40);
    };
    plate('okul', '#8a5a0c', '#fff6dc', 'OKUL', 100, '#f2c24a');
    plate('servis', '#f4b400', '#14213d', 'OKUL TAŞITI', 76, '#14213d');
    plate('polis', '#0b1f4f', '#ffffff', 'POLİS MERKEZİ', 112, '#6fb4ff');
    plate('hastane', '#0b5c94', '#ffffff', 'HASTANE', 136, '#8fd0f5');
    plate('acil', '#c4161c', '#ffffff', 'ACİL', 116, '#ffffff');
    plate('polisArac', '#12337a', '#ffffff', 'POLİS', 84);
    plate('tel155', '#ffffff', '#12337a', '155', 78);
    plate('ambulans', '#ffffff', '#c4161c', 'AMBULANS  112', 66);
    { const [X, Y, W, H] = _D_SIGN.ambTers;                  // on kaput: dikiz aynasinda duz okunan ters yazi
        x.save(); x.translate(X + W, Y); x.scale(-1, 1);
        x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
        x.fillStyle = '#c4161c'; x.font = 'bold 80px Arial, sans-serif'; x.fillText('AMBULANS', W / 2, H / 2 + 4, W - 30); x.restore(); }
    { const [X, Y, , H] = _D_SIGN.bayrak, g = H;              // Turk bayragi: resmi oranlar (G = yukseklik)
        x.fillStyle = '#e30a17'; x.fillRect(X, Y, 384, H);
        const cy = Y + H / 2;
        x.fillStyle = '#ffffff'; x.beginPath(); x.arc(X + g * 0.5, cy, g * 0.25, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#e30a17'; x.beginPath(); x.arc(X + g * 0.5625, cy, g * 0.2, 0, Math.PI * 2); x.fill();
        const sx = X + g * (0.5625 - 0.2 + 1 / 3 + 0.125), r = g * 0.125;
        x.fillStyle = '#ffffff'; x.beginPath();
        for (let i = 0; i < 5; i++) { const a = Math.PI + i * Math.PI * 4 / 5; x[i ? 'lineTo' : 'moveTo'](sx + Math.cos(a) * r, cy + Math.sin(a) * r); }
        x.closePath(); x.fill(); }
    { const [X, Y, W] = _D_SIGN.yildiz;                       // emniyet yildizi
        x.fillStyle = '#12337a'; x.fillRect(X, Y, W, W);
        x.fillStyle = '#ffd34d'; x.beginPath();
        for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 - Math.PI / 2, r = i % 2 ? 26 : 54; x[i ? 'lineTo' : 'moveTo'](X + 64 + Math.cos(a) * r, Y + 64 + Math.sin(a) * r); }
        x.closePath(); x.fill(); x.fillStyle = '#c4161c'; x.beginPath(); x.arc(X + 64, Y + 64, 18, 0, 7); x.fill(); }
    { const [X, Y] = _D_SIGN.arti;
        x.fillStyle = '#ffffff'; x.fillRect(X, Y, 128, 128); x.fillStyle = '#c4161c';
        x.fillRect(X + 46, Y + 14, 36, 100); x.fillRect(X + 14, Y + 46, 100, 36); }
    [['kirmizi', '#ff2a20'], ['mavi', '#2a6bff'], ['beyaz', '#fff1cf'], ['sari', '#ffb52e']].forEach(([k, h]) => { const r = _D_SIGN[k]; x.fillStyle = h; x.fillRect(...r); });
    { const [X, Y, W, H] = _D_SIGN.pota;
        x.fillStyle = '#f4f6f8'; x.fillRect(X, Y, W, H); x.strokeStyle = '#d23a1e'; x.lineWidth = 8;
        x.strokeRect(X + 6, Y + 6, W - 12, H - 12); x.strokeRect(X + 66, Y + 54, 60, 46); }
    { const [X, Y, W] = _D_SIGN.dama; for (let i = 0; i < W / 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#ffffff' : '#12337a'; x.fillRect(X + i * 16, Y + j * 16, 16, 16); } }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
}

// Zemin atlasi: dort ceyrek (okul, polis, hastane 30 x 30 m; helikopter pisti)
const _D_GROUND = { okul: [0, 0.5, 0.5, 1], polis: [0.5, 0.5, 1, 1], hastane: [0, 0, 0.5, 0.5], pist: [0.5, 0, 1, 0.5] };
function _dMakeGroundTex() {
    const S = 2048, Q = 1024, k = Q / 30, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d');
    const start = (qx, qy, base) => {
        x.save(); x.beginPath(); x.rect(qx, qy, Q, Q); x.clip(); x.translate(qx + Q / 2, qy + Q / 2);
        x.fillStyle = base; x.fillRect(-Q / 2, -Q / 2, Q, Q);
        for (let i = 0; i < 5200; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.07)'; const s = 1 + Math.random() * 3; x.fillRect((Math.random() - 0.5) * Q, (Math.random() - 0.5) * Q, s, s); }
    };
    const rect = (x0, z0, w, d, col) => { x.fillStyle = col; x.fillRect(x0 * k, z0 * k, w * k, d * k); };
    const line = (x0, z0, w, d, col, lw) => { x.strokeStyle = col; x.lineWidth = (lw || 0.1) * k; x.strokeRect(x0 * k, z0 * k, w * k, d * k); };
    const pave = (x0, z0, w, d, a, b, s) => {
        for (let i = 0; i * s < w; i++) for (let j = 0; j * s < d; j++) rect(x0 + i * s, z0 + j * s, Math.min(s, w - i * s) - 0.04, Math.min(s, d - j * s) - 0.04, Math.random() < 0.5 ? a : b);
    };
    const text = (t, X, Z, size, col, rot) => { x.save(); x.translate(X * k, Z * k); x.rotate(rot || 0); x.fillStyle = col; x.font = `bold ${size * k}px Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 0); x.restore(); };

    // Okul: tas avlu, basketbol sahasi, seksek, servis cebi
    start(0, 0, '#77756f');
    pave(-15, -15, 30, 30, '#8f8b82', '#98948a', 1.0);
    rect(-4.9, -13, 15, 8.6, '#2f6b52'); rect(-4.1, -12.4, 13.4, 7.4, '#b4643c');
    line(-4.1, -12.4, 13.4, 7.4, '#f3f1ea');
    x.beginPath(); x.moveTo(2.6 * k, -12.4 * k); x.lineTo(2.6 * k, -5 * k); x.stroke();
    x.beginPath(); x.arc(2.6 * k, -8.7 * k, 1.2 * k, 0, 7); x.stroke();
    [[-4.1, 1], [9.3, -1]].forEach(([ex, s]) => {
        line(s > 0 ? ex : ex - 3.4, -10.1, 3.4, 2.8, '#f3f1ea');
        x.beginPath(); x.arc((ex + s * 0.8) * k, -8.7 * k, 3.4 * k, s > 0 ? -Math.PI / 2 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI * 1.5); x.stroke();
    });
    rect(11, -12.2, 4, 8.4, '#3d4147'); line(11.15, -12, 2.75, 8, '#f2b705', 0.12);
    text('OKUL TAŞITI', 14.35, -8, 0.55, '#f2b705', Math.PI / 2);
    pave(8.2, -0.2, 6.8, 3.4, '#b9b2a2', '#c2bbaa', 0.5); pave(1.4, -0.2, 6.8, 3.6, '#b9b2a2', '#c2bbaa', 0.5);
    for (let i = 0; i < 7; i++) line(-4.2 + i * 0.7, 1.2, 0.7, 0.7, i % 2 ? '#f2c94c' : '#e8eef2', 0.06);
    x.restore();

    // Polis merkezi: arac avlusu, park cepleri, giris yolu
    start(Q, 0, '#4a4e54');
    pave(-15, -15, 30, 17, '#8f9499', '#989da2', 0.9);
    pave(-5.4, 0, 4.8, 15, '#a9adb1', '#b3b7bb', 0.6);
    [4.6, 8, 11.4].forEach(px => rect(px - 0.06, 2.6, 0.12, 6.6, '#eef2f5')); rect(4.6, 2.55, 6.8, 0.12, '#eef2f5');
    text('POLİS', 6.3, 10.1, 0.95, '#dfe9f7'); text('POLİS', 9.7, 10.1, 0.95, '#dfe9f7');
    rect(4.9, 13.4, 6.2, 0.35, '#eef2f5');
    x.restore();

    // Hastane: ambulans seridi, yaya yolu, hasta indirme
    start(0, Q, '#8d9195');
    pave(-15, -15, 30, 30, '#a4a8ab', '#adb1b4', 0.9);
    rect(-15, -2.4, 13.4, 6.6, '#43474d'); line(-14.9, -2.2, 13.1, 6.2, '#d9242b', 0.16);
    text('ACİL', -12.9, 1, 1.5, '#ffffff', Math.PI / 2); text('112', -4, 3.4, 0.9, '#ffffff');
    pave(3.4, 3, 8.6, 12, '#c9c4b6', '#d2cdbf', 0.6);
    rect(3.4, 9.4, 8.6, 0.25, '#7fb7da');
    x.restore();

    // Helikopter pisti
    start(Q, Q, '#4c5259');
    x.strokeStyle = '#f5f7f8'; x.lineWidth = 34; x.strokeRect(-Q / 2 + 40, -Q / 2 + 40, Q - 80, Q - 80);
    x.strokeStyle = '#f2c313'; x.lineWidth = 40; x.beginPath(); x.arc(0, 0, 370, 0, 7); x.stroke();
    x.fillStyle = '#f5f7f8'; x.fillRect(-170, -220, 84, 440); x.fillRect(86, -220, 84, 440); x.fillRect(-170, -42, 340, 84);
    x.restore();
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
}
function _dMakeTileTex() {                                   // 1.2 x 1.2 m kiremit (gri; rengi kose renginden gelir)
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    for (let r = 0; r < 4; r++) for (let q = 0; q < 5; q++) {
        const X = q * 51.2, Y = r * 64, v = 205 + Math.floor(Math.random() * 40);
        const g = x.createLinearGradient(X, 0, X + 51.2, 0);
        g.addColorStop(0, `rgb(${v * 0.45 | 0},${v * 0.45 | 0},${v * 0.45 | 0})`); g.addColorStop(0.35, `rgb(${v},${v},${v})`);
        g.addColorStop(0.7, `rgb(${v * 0.9 | 0},${v * 0.9 | 0},${v * 0.9 | 0})`); g.addColorStop(1, `rgb(${v * 0.5 | 0},${v * 0.5 | 0},${v * 0.5 | 0})`);
        x.fillStyle = g; x.fillRect(X, Y, 52, 64);
        const s = x.createLinearGradient(0, Y, 0, Y + 64);
        s.addColorStop(0, 'rgba(0,0,0,0.55)'); s.addColorStop(0.2, 'rgba(0,0,0,0)'); s.addColorStop(0.9, 'rgba(255,255,255,0.10)'); s.addColorStop(1, 'rgba(0,0,0,0.30)');
        x.fillStyle = s; x.fillRect(X, Y, 52, 64);
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
}
function _dMakePlasterTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'); x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { x.fillStyle = Math.random() < 0.55 ? 'rgba(90,86,78,0.07)' : 'rgba(255,255,255,0.35)'; const s = 1 + Math.random() * 4; x.fillRect(Math.random() * 256, Math.random() * 256, s, s * 0.7); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
}

// --- Bina ve cevre parcalari ---
// Duz catili kutle: govde + subasman; cati, parapet, temel golgesi, carpisma ve kar sapkasi ortak listelerden
function _dMass(L, f, x, z, w, d, h, hex, plinth) {
    const P = _dParts(L), X = f.wx(x, z), Z = f.wz(x, z);
    _dBox(P.solid, f, x, DISTRICT_Y0 + h / 2, z, w, h, d, hex);
    _dBox(P.solid, f, x, DISTRICT_Y0 + 0.35, z, w + 0.16, 0.7, d + 0.16, plinth || 0x6f6a62);
    L.roofDeckTransforms.push({ x: X, y: h + 0.30, z: Z, sx: w - 0.1, sz: d - 0.1 });
    L.parapetTransforms.push(
        { x: X, y: h + 0.56, z: Z - d / 2, sx: w + 0.35, sz: 0.36 }, { x: X, y: h + 0.56, z: Z + d / 2, sx: w + 0.35, sz: 0.36 },
        { x: X - w / 2, y: h + 0.56, z: Z, sx: 0.36, sz: d + 0.35 }, { x: X + w / 2, y: h + 0.56, z: Z, sx: 0.36, sz: d + 0.35 });
    L.extraRoofCaps.push({ x: X, y: h + 0.455, z: Z, w: w - 0.05, h: 0.25, d: d - 0.05 });
    L.bldgFootprints.push({ x: X, z: Z, w, d });
    _dCollider(L, f, x, z, w + 0.3, d + 0.3, h, true);
}
// Bir cephede esit aralikli pencere sirasi. lit: yanma orani, skip(px) true ise atlanir
function _dWinRow(L, f, face, at, from, to, n, y, w, h, cell, lit, sill, skip) {
    const P = _dParts(L), step = (to - from) / n, alongX = face === 'N' || face === 'S';
    const out = (face === 'S' || face === 'E') ? 0.03 : -0.03;
    for (let i = 0; i < n; i++) {
        const a = from + step * (i + 0.5);
        if (skip && skip(a)) continue;
        const x = alongX ? a : at + out, z = alongX ? at + out : a;
        const on = _dRand(f.x + x * 1.7, f.z + z * 1.3, y) < lit;
        _dPanel(P.win, f, face, x, y, z, w, h, _dWinRect(cell + (on ? 1 : 0)));
        if (sill) {
            const e = (out > 0 ? 0.09 : -0.09), sx = alongX ? a : at + e, sz = alongX ? at + e : a;
            const along = (Math.abs(f.c) === 1) === alongX;
            L.sillTransforms.push({ x: f.wx(sx, sz), y: y - h / 2 - 0.07, z: f.wz(sx, sz), ry: along ? 0 : Math.PI / 2, sx: w + 0.16 });
        }
    }
}
// Blok cevresinde alcak duvar + celik korkuluk; gaps: { N: [[a0, a1], ...], ... } acikliklar
function _dFence(L, f, gaps, wallHex, copingHex) {
    const P = _dParts(L), R = 14.8;
    ['N', 'S', 'W', 'E'].forEach(side => {
        const alongX = side === 'N' || side === 'S', at = (side === 'S' || side === 'E') ? R : -R;
        const cuts = (gaps[side] || []).slice().sort((a, b) => a[0] - b[0]);
        let a = -R - 0.12;
        cuts.concat([[R + 0.12, R + 0.12]]).forEach(([c0, c1]) => {
            const len = c0 - a, mid = (a + c0) / 2;
            if (len > 0.4) {
                const px = alongX ? mid : at, pz = alongX ? at : mid;
                _dBox(P.solid, f, px, DISTRICT_Y0 + 0.28, pz, alongX ? len : 0.22, 0.56, alongX ? 0.22 : len, wallHex);
                _dBox(P.solid, f, px, DISTRICT_Y0 + 0.59, pz, alongX ? len + 0.06 : 0.32, 0.07, alongX ? 0.32 : len + 0.06, copingHex);
                const X = f.x + px, Z = f.z + pz;
                [0.86, 1.10].forEach(y => L.railingBoxTransforms.push({ x: X, y: DISTRICT_Y0 + y, z: Z, sx: alongX ? len : 0.04, sy: 0.045, sz: alongX ? 0.04 : len }));
                const n = Math.max(1, Math.round(len / 2.6));
                for (let i = 0; i <= n; i++) {
                    const b = -len / 2 + 0.06 + (len - 0.12) * i / n;
                    L.railingBoxTransforms.push({ x: X + (alongX ? b : 0), y: DISTRICT_Y0 + 0.87, z: Z + (alongX ? 0 : b), sx: 0.06, sy: 0.52, sz: 0.06 });
                }
                _dCollider(L, f, px, pz, alongX ? len : 0.3, alongX ? 0.3 : len, 1.35, false);
            }
            a = c1;
        });
    });
}
function _dFlagPole(L, f, x, z, h) {
    const P = _dParts(L);
    _dBox(P.solid, f, x, DISTRICT_Y0 + 0.16, z, 0.8, 0.32, 0.8, 0xb8b2a6);
    _dCyl(P.solid, f, x, DISTRICT_Y0 + h / 2, z, 0.045, 0.075, h, 8, 0xd4d8dc);
    _dCyl(P.solid, f, x, DISTRICT_Y0 + h + 0.06, z, 0.10, 0.10, 0.12, 8, 0xd9b445);
    _dPanel(P.sign, f, 'S', x + 1.28, DISTRICT_Y0 + h - 0.95, z, 2.4, 1.6, _dSignRect('bayrak'));
    _dCollider(L, f, x, z, 0.8, 0.8, 4, false);
}
function _dGrass(L, f, x, z, w, d) {
    const g = new THREE.PlaneGeometry(w, d), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 30, uv.getY(i) * d / 30);
    g.rotateX(-Math.PI / 2); g.translate(x, 0.292, z);
    g.applyMatrix4(f.m);
    _dParts(L).grass.push(g);
}

// --- Park halindeki araclar (on yuz yerel +z) ---
function _dProfile(P, f, pts, width, bevel, hex, taper) {
    const sh = new THREE.Shape(); pts.forEach((p, i) => sh[i ? 'lineTo' : 'moveTo'](p[0], p[1])); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1 });
    g.translate(0, 0, -(width - bevel * 2) / 2);
    g.rotateY(-Math.PI / 2);                                 // profil x -> arac z
    if (taper) {
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const t = Math.max(0, (p.getY(i) - taper[0]) / (taper[1] - taper[0])); p.setX(i, p.getX(i) * (1 - taper[2] * t)); }
        g.computeVertexNormals();
    }
    _dAdd(P, f, g, hex);
}
function _dWheels(L, f, zs, x, r) {
    const P = _dParts(L);
    zs.forEach(z => [-1, 1].forEach(s => {
        _dCyl(P.solid, f, s * x, DISTRICT_Y0 + 0.04 + r, z, r, r, 0.22, 18, 0x17181a, 'x');
        _dCyl(P.car, f, s * (x + 0.105), DISTRICT_Y0 + 0.04 + r, z, r * 0.62, r * 0.62, 0.03, 14, 0xb9c0c6, 'x');
        _dCyl(P.solid, f, s * (x + 0.12), DISTRICT_Y0 + 0.04 + r, z, r * 0.2, r * 0.2, 0.03, 8, 0x3a3f45, 'x');
    }));
}
function _dVehicleFrame(f, x, z, ry) { return _dFrame(f.wx(x, z), f.wz(x, z), f.ry + ry); }
function _dVehicleDone(L, v, w, l, h) {
    const s = v.dims(w, l);
    L.bldgFootprints.push({ x: v.x, z: v.z, w: s[0] - 1.7, d: s[1] - 1.7 });    // temas golgesi (liste +2.6 m ekler)
    _dCollider(L, v, 0, 0, w, l, h, false);
}
// Minibus: okul servisi ve ambulans
function _dVan(L, f, x, z, ry, o) {
    const P = _dParts(L), v = _dVehicleFrame(f, x, z, ry), y = DISTRICT_Y0, W = 2.0, H = 2.62, GL = 0x18222c;
    _dProfile(P.car, v, [[-2.85, y + 0.42], [2.78, y + 0.42], [2.86, y + 0.70], [2.80, y + 1.16], [2.12, y + 1.42], [1.36, y + H - 0.14], [1.10, y + H], [-2.72, y + H], [-2.85, y + H - 0.16]], W, 0.05, o.body);
    _dBox(P.solid, v, 0, y + 0.42, 0, W - 0.08, 0.26, 5.5, 0x1c1f23);                       // sasi
    _dBox(P.solid, v, 0, y + 0.55, 2.84, W - 0.04, 0.32, 0.16, 0x24282d);                   // on tampon
    _dBox(P.solid, v, 0, y + 0.55, -2.88, W - 0.04, 0.26, 0.14, 0x24282d);
    const wind = Math.atan2(2.12 - 1.36, H - 0.14 - 1.42);
    { const g = new THREE.PlaneGeometry(W - 0.26, 1.12); g.rotateX(-wind); g.translate(0, y + 2.0, 1.81); _dAdd(P.car, v, g, GL); }
    _dBox(P.solid, v, 0, y + 0.92, 2.90, 1.0, 0.24, 0.05, 0x15181b);                        // izgara
    [-1, 1].forEach(s => {
        const e = s * (W / 2 + 0.004), face = s > 0 ? 'E' : 'W';
        _dBox(P.car, v, e, y + 1.78, 1.02, 0.012, 0.66, 0.82, GL);                          // surucu cami
        if (o.windows) for (let i = 0; i < 3; i++) _dBox(P.car, v, e, y + 1.82, 0.02 - i * 1.0, 0.012, 0.66, 0.92, GL);
        else _dBox(P.car, v, e, y + 1.86, -0.62, 0.012, 0.50, 1.1, 0x8fa3b2);
        o.stripes.forEach(([sy, sh, hex]) => _dBox(P.car, v, e, y + sy, -0.25, 0.010, sh, 4.9, hex));
        _dPanel(P.sign, v, face, s * (W / 2 + 0.016), y + o.textY, -0.95, o.textW, o.textH, _dSignRect(o.text));
        _dBox(P.solid, v, s * (W / 2 + 0.17), y + 1.56, 1.72, 0.22, 0.34, 0.10, 0x1a1d20);  // ayna
        _dBox(P.car, v, s * 0.74, y + 0.94, 2.88, 0.36, 0.24, 0.08, 0xdfe8f0);              // far
        _dBox(P.car, v, s * 0.90, y + 1.20, -2.90, 0.14, 0.50, 0.04, 0xa3161a);             // stop
        _dBox(P.solid, v, e, y + 1.12, 0.52, 0.02, 0.05, 0.16, 0x1a1d20);
    });
    _dBox(P.car, v, 0, y + 1.86, -2.912, W - 0.5, 0.62, 0.012, GL);
    _dBox(P.solid, v, 0, y + 1.2, -2.907, 0.02, 1.4, 0.012, 0x33383e);
    _dWheels(L, v, [1.86, -1.80], W / 2 - 0.10, 0.36);
    o.roof(v, y + H);
    _dVehicleDone(L, v, W + 0.15, 5.9, H);
}
function _dPoliceCar(L, f, x, z, ry) {
    const P = _dParts(L), v = _dVehicleFrame(f, x, z, ry), y = DISTRICT_Y0, W = 1.8, GL = 0x141c25;
    _dProfile(P.car, v, [[-2.24, y + 0.32], [2.22, y + 0.32], [2.28, y + 0.62], [2.16, y + 0.82], [1.10, y + 0.98], [-1.62, y + 1.02], [-2.20, y + 0.98], [-2.28, y + 0.66]], W, 0.06, 0xf2f4f6);
    _dProfile(P.car, v, [[1.12, y + 0.94], [0.34, y + 1.44], [-0.92, y + 1.46], [-1.70, y + 0.98]], W - 0.10, 0.04, GL, [y + 0.98, y + 1.46, 0.20]);
    _dProfile(P.car, v, [[0.30, y + 1.44], [0.22, y + 1.50], [-0.86, y + 1.51], [-1.0, y + 1.44]], W - 0.42, 0.05, 0xf2f4f6);
    [-1, 1].forEach(s => {
        const face = s > 0 ? 'E' : 'W', e = s * (W / 2 + 0.005);
        [[-0.32, 0.09]].forEach(([pz, pw]) => { const g = new THREE.BoxGeometry(0.02, 0.50, pw); g.rotateZ(s * 0.33); g.translate(s * 0.785, y + 1.22, pz); _dAdd(P.car, v, g, 0xf2f4f6); });
        _dBox(P.car, v, e, y + 0.70, 0, 0.010, 0.30, 4.1, 0x12337a);
        _dPanel(P.sign, v, face, s * (W / 2 + 0.014), y + 0.70, 0.25, 1.05, 0.30, _dSignRect('polisArac'));
        _dPanel(P.sign, v, face, s * (W / 2 + 0.014), y + 0.49, -0.1, 2.6, 0.10, _dSignRect('dama'));
        _dBox(P.car, v, s * 0.62, y + 0.68, 2.31, 0.42, 0.15, 0.08, 0xaebccb);
        _dBox(P.car, v, s * 0.62, y + 0.80, -2.31, 0.42, 0.15, 0.06, 0xa3161a);
        _dBox(P.solid, v, s * (W / 2 + 0.10), y + 1.02, 0.78, 0.20, 0.13, 0.10, 0x1a1d20);
        _dBox(P.solid, v, e, y + 0.88, -0.05, 0.016, 0.03, 0.14, 0x1a1d20);
        _dBox(P.solid, v, e, y + 0.88, -0.95, 0.016, 0.03, 0.14, 0x1a1d20);
        const lamp = s > 0 ? 'mavi' : 'kirmizi';                                            // tepe lambasi
        _dPanel(P.sign, v, 'S', s * 0.32, y + 1.62, -0.20, 0.52, 0.12, _dSignRect(lamp));
        _dPanel(P.sign, v, 'N', s * 0.32, y + 1.62, -0.46, 0.52, 0.12, _dSignRect(lamp));
        _dFlat(P.sign, v, s * 0.32, y + 1.681, -0.33, 0.52, 0.26, _dSignRect(lamp));
        _dPanel(P.sign, v, face, s * 0.58, y + 1.62, -0.33, 0.26, 0.12, _dSignRect(lamp));
    });
    _dBox(P.solid, v, 0, y + 1.535, -0.33, 1.2, 0.05, 0.24, 0x1a1d20);
    _dBox(P.solid, v, 0, y + 0.40, 2.24, W - 0.1, 0.20, 0.14, 0x1c1f23);
    _dBox(P.solid, v, 0, y + 0.40, -2.24, W - 0.1, 0.20, 0.14, 0x1c1f23);
    _dBox(P.solid, v, 0, y + 0.68, 2.32, 0.7, 0.13, 0.06, 0x15181b);
    { const [px, pz] = [0, 1.62], g = new THREE.PlaneGeometry(0.62, 0.62), r = _dSignRect('yildiz'), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + (r[2] - r[0]) * uv.getX(i), r[1] + (r[3] - r[1]) * uv.getY(i));
        g.rotateX(-Math.PI / 2 + 0.15); g.translate(px, y + 0.985, pz); _dAdd(P.sign, v, g, 0xffffff); }
    _dWheels(L, v, [1.38, -1.36], W / 2 - 0.10, 0.32);
    _dVehicleDone(L, v, W + 0.1, 4.6, 1.5);
}

// --- A) KENAR MAHALLE: blok basina 4 mustakil ev ---
const _D_WALLS = [0xd9c394, 0xd9b04e, 0xcf8f72, 0x989186, 0xcdb994, 0xc9a566];
const _D_ROOFS = [0xa65238, 0x94472f, 0x4a525c, 0xad6147, 0x565e67];

function _dRoofSlab(P, f, ridgeX, len, d, yWall, rise, eave, hex) {           // besik cati: iki egik levha
    const run = d / 2, ang = Math.atan2(rise, run), slope = (run + eave) / Math.cos(ang), T = 0.14;
    [-1, 1].forEach(s => {
        const g = new THREE.BoxGeometry(len, T, slope), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
            const top = i >= 8 && i < 12;
            uv.setXY(i, top ? uv.getX(i) * len / 1.2 : 0.3, top ? (s > 0 ? uv.getY(i) : 1 - uv.getY(i)) * slope / 1.2 : 0.4);
        }
        g.rotateX(s * ang);
        const mid = (run + eave) / 2;
        g.translate(0, yWall + rise - mid * Math.tan(ang) + T / 2 / Math.cos(ang), s * mid);
        if (!ridgeX) g.rotateY(Math.PI / 2);
        _dAdd(P.roof, f, g, hex);
    });
    const c = new THREE.CylinderGeometry(0.13, 0.13, len + 0.04, 6); c.rotateZ(Math.PI / 2); c.translate(0, yWall + rise + 0.13, 0);
    for (let i = 0; i < c.attributes.uv.count; i++) c.attributes.uv.setXY(i, 0.3, 0.4);
    if (!ridgeX) c.rotateY(Math.PI / 2);
    _dAdd(P.roof, f, c, hex);
}
function _dHipRoof(P, f, w, d, yWall, rise, eave, hex) {                       // kirma cati: dort yuz
    const s = rise / (d / 2), ye = yWall - eave * s + 0.12, X = w / 2 + eave, Z = d / 2 + eave, r = Math.max(0, (w - d) / 2), yr = yWall + rise + 0.12;
    const A = [-X, ye, -Z], B = [X, ye, -Z], C = [X, ye, Z], D = [-X, ye, Z], E = [-r, yr, 0], F = [r, yr, 0];
    const pos = [], uv = [], sl = Math.hypot(Z, yr - ye);
    const tri = (a, b, c, ax) => [a, b, c].forEach(p => { pos.push(...p); uv.push((ax ? p[0] : p[2]) / 1.2, (p[1] === yr ? sl : 0) / 1.2); });
    tri(D, C, F, 1); tri(D, F, E, 1); tri(B, A, E, 1); tri(B, E, F, 1); tri(C, B, F, 0); tri(A, D, E, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    _dAdd(P.roof, f, g, hex);
    _dBox(P.solid, f, 0, ye - 0.07, 0, X * 2, 0.14, Z * 2, 0xe9e5dc);          // sacak alni
}
function _dHouse(L, f, type, wall, roof, seed) {
    const P = _dParts(L), y = DISTRICT_Y0;
    const T = [
        { w: 8.4, d: 7.2, h: 3.2, fl: 1, rise: 1.9, hip: false, ridgeX: true },
        { w: 8.0, d: 7.0, h: 5.9, fl: 2, rise: 1.7, hip: true },
        { w: 7.0, d: 7.4, h: 5.7, fl: 2, rise: 2.0, hip: false, ridgeX: false },
        { w: 8.8, d: 7.4, h: 3.3, fl: 1, rise: 1.8, hip: true }
    ][type];
    const F = T.d / 2, yw = y + T.h, trim = 0xf3efe6;
    _dBox(P.solid, f, 0, y + T.h / 2, 0, T.w, T.h, T.d, wall);
    _dBox(P.solid, f, 0, y + 0.24, 0, T.w + 0.14, 0.48, T.d + 0.14, 0x8a8178);
    if (T.fl === 2) _dBox(P.solid, f, 0, y + 3.0, 0, T.w + 0.10, 0.16, T.d + 0.10, trim);
    if (T.hip) _dHipRoof(P, f, T.w, T.d, yw, T.rise, 0.55, roof);
    else {
        const span = T.ridgeX ? T.d : T.w, len = T.ridgeX ? T.w : T.d;
        _dRoofSlab(P, f, T.ridgeX, len + 0.9, span, yw, T.rise, 0.55, roof);
        [-1, 1].forEach(s => {                                                  // ucgen alinlik
            const e = s * len / 2, a = span / 2, p = s > 0 ? [[-a, yw], [a, yw], [0, yw + T.rise]] : [[a, yw], [-a, yw], [0, yw + T.rise]];
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap(q => [q[0], q[1], e]), 3));
            g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
            g.computeVertexNormals();
            if (T.ridgeX) g.rotateY(Math.PI / 2);
            _dAdd(P.solid, f, g, wall);
        });
    }
    // Baca
    const cx = -T.w * 0.24, cz = T.ridgeX === false ? -0.8 : -1.1;
    _dBox(P.solid, f, cx, yw + T.rise * 0.5 + 0.55, cz, 0.62, T.rise + 1.1, 0.62, 0x9a5a42);
    _dBox(P.solid, f, cx, yw + T.rise + 1.14, cz, 0.80, 0.12, 0.80, 0x6d6a66);
    // Giris: basamaklar, kapi, kucuk kiremitli sundurma
    const dx = type === 2 ? 1.6 : 0;
    _dBox(P.solid, f, dx, y + 0.20, F + 0.70, 2.3, 0.40, 1.4, 0xb7b0a3);
    _dBox(P.solid, f, dx, y + 0.10, F + 1.58, 2.3, 0.20, 0.36, 0xb7b0a3);
    _dPanel(P.win, f, 'S', dx, y + 1.48, F + 0.03, 1.15, 2.16, _dWinRect(_D_WIN.door));
    [-0.98, 0.98].forEach(px => _dBox(P.solid, f, dx + px, y + 1.55, F + 1.22, 0.12, 2.32, 0.12, trim));
    if (type === 1) {                                                          // sundurma yerine balkon
        _dBox(P.solid, f, dx, y + 2.78, F + 0.72, 2.7, 0.18, 1.44, trim);
        _dBox(P.solid, f, dx, y + 3.72, F + 1.38, 2.7, 0.07, 0.07, 0x39414a);
        [-1.32, 1.32].forEach(px => _dBox(P.solid, f, dx + px, y + 3.72, F + 0.72, 0.07, 0.07, 1.4, 0x39414a));
        for (let i = 0; i <= 8; i++) _dBox(P.solid, f, dx - 1.32 + i * 0.33, y + 3.28, F + 1.38, 0.04, 0.86, 0.04, 0x39414a);
        _dPanel(P.win, f, 'S', dx, y + 3.95, F + 0.03, 1.3, 2.0, _dWinRect(_D_WIN.house + (_dRand(seed, 3, 1) < 0.5 ? 1 : 0)));
    } else {
        const g = new THREE.BoxGeometry(2.7, 0.10, 1.65), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) { const top = i >= 8 && i < 12; uv.setXY(i, top ? uv.getX(i) * 2.25 : 0.3, top ? uv.getY(i) * 1.37 : 0.4); }
        g.rotateX(0.30); g.translate(dx, y + 2.86, F + 0.76);
        _dAdd(P.roof, f, g, roof);
    }
    // Pencereler
    for (let k = 0; k < T.fl; k++) {
        const wy = y + 1.72 + k * 2.9;
        [-1, 1].forEach(s => { const a = s * T.w * 0.34; if (Math.abs(a - dx) > 1.5) _dWinRow(L, f, 'S', F, a - 0.5, a + 0.5, 1, wy, 1.35, 1.3, _D_WIN.house, 0.55, true); });
        if (type === 2) _dWinRow(L, f, 'S', F, -2.2, -1.0, 1, wy, 1.5, 1.3, _D_WIN.house, 0.55, true);
        if (type === 2 && k === 1) _dWinRow(L, f, 'S', F, 1.0, 2.2, 1, wy, 1.5, 1.3, _D_WIN.house, 0.55, true);
        _dWinRow(L, f, 'N', -F, -T.w * 0.42, T.w * 0.42, 2, wy, 1.3, 1.25, _D_WIN.house, 0.4, true);
        _dWinRow(L, f, 'E', T.w / 2, -F * 0.85, F * 0.85, 2, wy, 1.2, 1.25, _D_WIN.house, 0.4, true);
        _dWinRow(L, f, 'W', -T.w / 2, -F * 0.85, F * 0.85, 2, wy, 1.2, 1.25, _D_WIN.house, 0.4, true);
    }
    _dCollider(L, f, 0, 0, T.w + 0.2, T.d + 0.2, T.h + T.rise, true);
    _dCollider(L, f, dx, F + 0.85, 2.4, 1.5, 2.9, false);
    const s = f.dims(T.w, T.d);
    L.bldgFootprints.push({ x: f.x, z: f.z, w: s[0], d: s[1] });
    return { dx, front: F + 1.76 };
}

function buildSuburbBlock(bx, bz, bi, bj, outLists) {
    const L = outLists, P = _dParts(L), b = _dFrame(bx, bz, 0), gaps = { N: [], S: [], W: [], E: [] };
    _dGrass(L, b, 0, 0, 30, 30);
    const railN = bz === -24, railS = bz === -72;            // z = -48 demiryoluna bakan kenar
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
        const id = bi * 5 + bj * 7 + i;
        let face = sz < 0 ? 'N' : 'S';
        if ((face === 'N' && railN) || (face === 'S' && railS)) { if (sx < 0) face = 'W'; else if (bi === 3) face = 'E'; }
        const ry = _D_FACE[face], alongX = face === 'N' || face === 'S';
        const f = _dFrame(bx + sx * (alongX ? 7.5 : 7.3), bz + sz * (alongX ? 7.3 : 7.5), ry);
        const h = _dHouse(L, f, (id + (id >> 2)) % 4, _D_WALLS[id % _D_WALLS.length], _D_ROOFS[(id * 3 + bj) % _D_ROOFS.length], id);
        const end = 14.92 - 7.3;                             // bahce kapisina tas yol
        _dBox(P.solid, f, h.dx, 0.285, (h.front + end) / 2, 1.3, 0.05, end - h.front, 0xb3aa98);
        const gate = alongX ? f.wx(h.dx, 0) - bx : f.wz(h.dx, 0) - bz;
        gaps[face].push([gate - 0.8, gate + 0.8]);
    });
    _dFence(L, b, gaps, [0xe4d9c2, 0xcfc6b8, 0xd8cdb6, 0xc9b9a0][(bi + bj) % 4], 0xa39a8c);
    // Bahceleri ayiran calilar, agaclar
    for (let k = -13; k <= 13; k += 2.6) {
        L.bushPositions.push({ x: bx + (_dRand(k, bz, 1) - 0.5) * 0.3, y: 0.27, z: bz + k, s: 0.62 + _dRand(k, bx, 2) * 0.2 });
        if (Math.abs(k) > 1) L.bushPositions.push({ x: bx + k, y: 0.27, z: bz + (_dRand(k, bz, 3) - 0.5) * 0.3, s: 0.62 + _dRand(k, bx, 4) * 0.2 });
    }
    [[1.6, -12.8], [-1.6, 12.8], [-13, 1.4], [13, -1.4]].forEach(([x, z], i) => _dTree(L, bx + x, bz + z, 0.72 + i * 0.05));
}

// --- B) OKUL ---
function buildSchoolBlock(bx, bz, outLists) {
    const L = outLists, P = _dParts(L), f = _dFrame(bx, bz, 0), y = DISTRICT_Y0, H = 10.6;
    const CREAM = 0xdcc084, MUST = 0xb06f1c;
    _dFlat(P.ground, f, 0, 0.275, 0, 30, 30, _D_GROUND.okul);
    _dMass(L, f, 0, 9.6, 27, 8.4, H, CREAM);                 // ana kanat (guney)
    _dMass(L, f, -9.5, -1.6, 8, 14, H, CREAM);               // bati kanadi: L plan
    const N = 5.4, floors = [1.95, 5.35, 8.75];
    floors.forEach((fy, k) => {
        const wy = y + fy, S = _D_WIN.school;
        _dWinRow(L, f, 'N', N, -5.0, 13.2, 7, wy, 2.0, 1.75, S, 0.35, true, a => k === 0 && a > 0.6 && a < 7.4);
        _dWinRow(L, f, 'S', 13.8, -13.2, 13.2, 10, wy, 2.0, 1.75, S, 0.35, true);
        _dWinRow(L, f, 'E', 13.5, 5.9, 13.3, 3, wy, 1.8, 1.75, S, 0.35, true);
        _dWinRow(L, f, 'E', -5.5, -8.3, 5.1, 5, wy, 2.0, 1.75, S, 0.35, true);
        _dWinRow(L, f, 'W', -13.5, -8.3, 13.5, 8, wy, 2.0, 1.75, S, 0.35, true);
        _dWinRow(L, f, 'N', -8.6, -13.2, -5.8, 3, wy, 1.7, 1.75, S, 0.35, true);
        if (k) {                                             // kat silmeleri
            _dBox(P.solid, f, 0, y + k * 3.4 + 0.24, 9.6, 27.14, 0.30, 8.54, MUST);
            _dBox(P.solid, f, -9.5, y + k * 3.4 + 0.24, -1.6, 8.14, 0.30, 14.14, MUST);
        }
    });
    for (let i = 0; i <= 7; i++) if (i !== 0) _dBox(P.solid, f, -5 + i * 2.6, y + H / 2 + 0.3, N - 0.07, 0.34, H - 0.7, 0.16, MUST);
    for (let i = 0; i <= 10; i++) _dBox(P.solid, f, -13.2 + i * 2.64, y + H / 2 + 0.3, 13.87, 0.34, H - 0.7, 0.16, MUST);
    // Giris: basamaklar, cam kapi, sacak ve OKUL tabelasi
    [[0.45, 2.0], [0.30, 2.5], [0.15, 3.0]].forEach(([h, d]) => _dBox(P.solid, f, 4.05, y + h / 2, N - d / 2, 6.0, h, d, 0xbdb5a6));
    _dPanel(P.win, f, 'N', 4.05, y + 1.75, N - 0.17, 3.6, 2.6, _dWinRect(_D_WIN.glassDoor));
    _dBox(P.solid, f, 4.05, y + 1.75, N - 0.07, 4.0, 2.8, 0.16, 0x5a4a2c);
    _dBox(P.solid, f, 4.05, y + 3.35, N - 1.1, 6.4, 0.26, 2.3, 0x7a4f14);
    [1.2, 6.9].forEach(px => _dCyl(P.solid, f, px, y + 1.85, N - 1.95, 0.14, 0.14, 2.8, 10, 0xe9e2d2));
    _dBox(P.solid, f, 4.05, y + 4.12, N - 1.9, 5.2, 1.34, 0.14, 0x5f3d0c);
    _dPanel(P.sign, f, 'N', 4.05, y + 4.12, N - 1.985, 5.0, 1.25, _dSignRect('okul'));
    _dBox(P.solid, f, -5.43, y + 9.95, -5.2, 0.12, 0.98, 3.8, 0x5f3d0c);     // avluya bakan ikinci tabela
    _dPanel(P.sign, f, 'E', -5.355, y + 9.95, -5.2, 3.6, 0.90, _dSignRect('okul'));
    _dCollider(L, f, 4.05, N - 1.5, 6.4, 3.0, 3.6, false);
    // Basketbol potalari
    [[-4.85, 1], [10.05, -1]].forEach(([px, s]) => {
        _dCyl(P.solid, f, px, y + 1.7, -8.7, 0.08, 0.10, 3.4, 8, 0x2f5f9a);
        _dBox(P.solid, f, px + s * 0.4, y + 3.3, -8.7, 0.9, 0.09, 0.09, 0x2f5f9a);
        _dBox(P.solid, f, px + s * 0.84, y + 3.45, -8.7, 0.05, 1.06, 1.76, 0xe8ecef);
        _dPanel(P.sign, f, s > 0 ? 'E' : 'W', px + s * 0.875, y + 3.45, -8.7, 1.7, 1.0, _dSignRect('pota'));
        const r = new THREE.TorusGeometry(0.23, 0.02, 5, 14); r.rotateX(Math.PI / 2); r.translate(px + s * 1.13, y + 3.08, -8.7);
        _dAdd(P.solid, f, r, 0xd6521f);
        _dCollider(L, f, px, -8.7, 0.3, 0.3, 3.4, false);
    });
    _dFlagPole(L, f, 9.6, 3.6, 8.4);
    _dFence(L, f, { E: [[-12.3, -3.7], [-0.2, 3.2]] }, 0xd9c79c, 0x9c9284);
    _dTree(L, bx - 9.5, bz - 11.9, 0.82);
    _dTree(L, bx + 12.6, bz - 2.2, 0.66);
    L.benchPositions.push({ x: bx - 2.6, z: bz + 4.0, rotY: Math.PI }, { x: bx - 4.4, z: bz - 1.6, rotY: Math.PI / 2 });
    [-11.8, -7.2].forEach(px => L.bushPositions.push({ x: bx + px, y: 0.27, z: bz - 11.6, s: 0.7 }));
    // Okul servisi (yola bakan cepte, kuzeye donuk)
    _dVan(L, f, 12.5, -8, Math.PI, {
        body: 0xf2b20c, windows: true, stripes: [[1.33, 0.18, 0x17285c], [0.78, 0.10, 0x17285c]],
        text: 'servis', textW: 1.5, textH: 0.34, textY: 1.03,
        roof: (v, ry) => {
            _dBox(P.solid, v, 0, ry + 0.20, 0.72, 1.5, 0.36, 0.14, 0x17285c);
            _dPanel(P.sign, v, 'S', 0, ry + 0.20, 0.795, 1.44, 0.34, _dSignRect('servis'));
            _dPanel(P.sign, v, 'N', 0, ry + 0.20, 0.645, 1.44, 0.34, _dSignRect('servis'));
        }
    });
    lampLightDefs.push({ x: bx + 4, y: 3.2, z: bz + 2.6, color: 0xffdca6, dayInt: 0, duskInt: 0.6, nightInt: 1.3, distance: 16, decay: 1.8 });
}

// --- C) POLIS MERKEZI ---
function buildPoliceBlock(bx, bz, outLists) {
    const L = outLists, P = _dParts(L), f = _dFrame(bx, bz, 0), y = DISTRICT_Y0, H = 10.8, S = -1.5;
    const STONE = 0xc2c7cb, NAVY = 0x14285a;
    _dFlat(P.ground, f, 0, 0.275, 0, 30, 30, _D_GROUND.polis);
    _dMass(L, f, 0, -7.5, 25, 12, H, STONE, 0x4d535a);
    [1.95, 5.5, 9.0].forEach((fy, k) => {
        const O = _D_WIN.office, wy = y + fy;
        _dWinRow(L, f, 'S', S, -12.1, 12.1, 9, wy, 2.35, 1.6, O, 0.5, false, a => k < 2 && a > -8.4 && a < 2.4);
        _dWinRow(L, f, 'N', -13.5, -12.1, 12.1, 9, wy, 2.35, 1.6, O, 0.35, false);
        _dWinRow(L, f, 'E', 12.5, -13.1, -1.9, 4, wy, 2.35, 1.6, O, 0.5, false);
        _dWinRow(L, f, 'W', -12.5, -13.1, -1.9, 4, wy, 2.35, 1.6, O, 0.35, false);
    });
    [3.72, 7.25].forEach(by => _dBox(P.solid, f, 0, y + by, -7.5, 25.16, 0.86, 12.16, NAVY));
    // Cikintili giris kutlesi, sundurma ve isikli tabela
    _dBox(P.solid, f, -3, y + 3.35, S + 0.7, 10, 6.7, 1.6, 0xe4e6e8);
    _dBox(P.solid, f, -3, y + 6.75, S + 0.7, 10.3, 0.22, 1.9, NAVY);
    _dBox(P.solid, f, -3, y + 3.28, S + 2.5, 7.0, 0.26, 2.4, NAVY);
    [-6.1, 0.1].forEach(px => _dBox(P.solid, f, px, y + 1.6, S + 3.4, 0.26, 3.2, 0.26, 0xb9bec3));
    [[0.30, 2.6], [0.15, 3.1]].forEach(([h, d]) => _dBox(P.solid, f, -3, y + h / 2, S + 1.5 + d / 2, 7.0, h, d, 0xa9adb1));
    _dPanel(P.win, f, 'S', -3, y + 1.62, S + 1.53, 3.8, 2.6, _dWinRect(_D_WIN.glassDoor));
    [-6.6, 0.6].forEach(px => _dPanel(P.win, f, 'S', px, y + 1.8, S + 1.53, 1.5, 1.5, _dWinRect(_D_WIN.officeLit)));
    _dBox(P.solid, f, -3, y + 5.0, S + 1.56, 9.0, 1.44, 0.16, 0x0b1738);
    _dPanel(P.sign, f, 'S', -3, y + 5.0, S + 1.65, 8.8, 1.32, _dSignRect('polis'));
    _dBox(P.solid, f, 12.62, y + 7.25, -7.5, 0.14, 0.98, 6.2, 0x0b1738);     // x = 0 bulvarina bakan tabela
    _dPanel(P.sign, f, 'E', 12.70, y + 7.25, -7.5, 6.0, 0.88, _dSignRect('polis'));
    [-5.2, -0.8].forEach(px => _dFlat(P.sign, f, px, y + 3.0, S + 2.6, 0.6, 0.6, _dSignRect('beyaz')));
    [-4.6, -1.4].forEach(px => _dPanel(P.sign, f, 'S', px, y + 3.28, S + 3.712, 0.7, 0.14, _dSignRect('beyaz')));
    _dCollider(L, f, -3, S + 1.7, 10.2, 3.9, 5, false);
    _dFlagPole(L, f, -9.8, 3.0, 8.4);
    // Nizamiye: kulube + kol bariyer
    _dBox(P.solid, f, 2.9, y + 0.08, 12.2, 2.5, 0.16, 2.5, 0xa9adb1);
    _dBox(P.solid, f, 2.9, y + 1.32, 12.2, 1.9, 2.4, 1.9, 0xe4e6e8);
    _dBox(P.solid, f, 2.9, y + 2.62, 12.2, 2.4, 0.18, 2.4, NAVY);
    [['S', 2.9, 13.18], ['E', 3.88, 12.2], ['W', 1.92, 12.2]].forEach(([s, px, pz]) => _dPanel(P.win, f, s, px, y + 1.72, pz, 1.4, 1.0, _dWinRect(_D_WIN.officeLit)));
    _dCollider(L, f, 2.9, 12.2, 2.3, 2.3, 2.7, false);
    _dBox(P.solid, f, 4.75, y + 0.55, 13.6, 0.40, 1.1, 0.40, 0xd08a06);
    for (let i = 0; i < 9; i++) _dBox(P.solid, f, 5.3 + i * 0.7, y + 0.95, 13.6, 0.7, 0.13, 0.10, i % 2 ? 0xf3f3f0 : 0xc4161c);
    _dBox(P.solid, f, 11.45, y + 0.46, 13.6, 0.14, 0.92, 0.14, 0x3a4148);
    _dCollider(L, f, 8.1, 13.6, 7.0, 0.4, 1.2, false);
    _dFence(L, f, { S: [[-5.5, -0.5], [4.4, 11.7]] }, 0xc3c7ca, 0x4d535a);
    _dGrass(L, f, -10.1, 8.6, 8.8, 11.8);
    _dGrass(L, f, 13.2, 6.2, 2.8, 16.4);
    _dTree(L, bx - 10.6, bz + 11.2, 0.8);
    _dTree(L, bx - 7.6, bz + 6.6, 0.68);
    [0.5, 4.5, 8.5, 12.5].forEach(z => L.bushPositions.push({ x: bx + 13.2, y: 0.27, z: bz + z, s: 0.7 }));
    [-13, -11.3, -8.4].forEach(x => L.bushPositions.push({ x: bx + x, y: 0.27, z: bz + 13.6, s: 0.65 }));
    L.acBoxTransforms.push({ x: bx - 6, y: H + 0.92, z: bz - 10 }, { x: bx + 7, y: H + 0.92, z: bz - 9 });
    _dPoliceCar(L, f, 9.7, 5.8, 0);
    lampLightDefs.push({ x: bx - 3, y: 3.1, z: bz + 1.6, color: 0xdfe9ff, dayInt: 0, duskInt: 0.8, nightInt: 1.6, distance: 20, decay: 1.8 });
}

// --- D) HASTANE ---
function buildHospitalBlock(bx, bz, outLists) {
    const L = outLists, P = _dParts(L), f = _dFrame(bx, bz, 0), y = DISTRICT_Y0, H = 14.6, S = -2.5;
    const WHITE = 0xdce4e9, BLUE = 0x6fa9cd;
    _dFlat(P.ground, f, 0, 0.275, 0, 30, 30, _D_GROUND.hastane);
    _dMass(L, f, 0.5, -8, 26, 11, H, WHITE, 0x5f7f94);
    _dMass(L, f, 7.7, 0.2, 11.4, 5.4, 4.2, WHITE, 0x5f7f94); // poliklinik girisi
    [1.95, 5.5, 9.0, 12.5].forEach((fy, k) => {
        const O = _D_WIN.office, wy = y + fy;
        _dWinRow(L, f, 'S', S, -12.2, 13.2, 10, wy, 2.5, 1.6, O, 0.6, false, a => (k === 0 && (a > 1.6 || a < -2.4)) || (a > 1.0 && a < 3.0) || (k === 1 && a > 1.6));
        _dWinRow(L, f, 'N', -13.5, -12.2, 13.2, 10, wy, 2.5, 1.6, O, 0.5, false);
        _dWinRow(L, f, 'E', 13.5, -13.2, -2.8, 4, wy, 2.45, 1.6, O, 0.5, false);
        if (k !== 2) _dWinRow(L, f, 'W', -12.5, -13.2, -2.8, 4, wy, 2.45, 1.6, O, 0.5, false);
        if (k) _dBox(P.solid, f, 0.5, y + fy - 1.12, -8, 26.12, 0.5, 11.12, BLUE);
    });
    _dWinRow(L, f, 'S', S, 3.4, 13.2, 4, y + 6.05, 2.1, 0.95, _D_WIN.office, 0.6, false);
    _dBox(P.solid, f, 2.0, y + H / 2 + 0.5, S + 0.35, 2.5, H + 1.0, 0.9, BLUE);             // merdiven kulesi
    for (let i = 0; i < 3; i++) _dPanel(P.win, f, 'S', 2.0, y + 6.2 + i * 3.4, S + 0.83, 1.3, 2.4, _dWinRect(_D_WIN.officeLit));
    // Poliklinik cephesi
    _dPanel(P.win, f, 'S', 7.7, y + 1.62, 2.94, 4.2, 2.7, _dWinRect(_D_WIN.glassDoor));
    [3.8, 11.6].forEach(px => _dPanel(P.win, f, 'S', px, y + 1.8, 2.94, 2.5, 1.9, _dWinRect(_D_WIN.officeLit)));
    _dWinRow(L, f, 'E', 13.4, -2.2, 2.7, 2, y + 1.8, 2.1, 1.7, _D_WIN.office, 0.5, false);
    _dBox(P.solid, f, 7.7, y + 3.12, 3.7, 6.2, 0.18, 1.7, BLUE);
    _dBox(P.solid, f, 7.7, y + 3.72, 2.98, 6.3, 0.92, 0.14, 0xd7dde1);
    _dPanel(P.sign, f, 'S', 7.7, y + 3.72, 3.06, 5.1, 0.86, _dSignRect('hastane'));
    // Cati tabelasi (guney) ve bati cephesi tabelasi
    _dBox(P.solid, f, -5.4, y + H + 1.75, S - 0.1, 9.8, 1.80, 0.20, 0xd7dde1);
    [-9.2, -5.4, -1.6].forEach(px => _dBox(P.solid, f, px, y + H + 0.6, S - 0.3, 0.14, 1.6, 0.14, 0x5a646d));
    _dPanel(P.sign, f, 'S', -5.4, y + H + 1.75, S + 0.02, 9.5, 1.63, _dSignRect('hastane'));
    _dBox(P.solid, f, -12.58, y + 9.0, -8, 0.14, 1.5, 7.9, 0xd7dde1);
    _dPanel(P.sign, f, 'W', -12.67, y + 9.0, -8, 7.7, 1.32, _dSignRect('hastane'));
    _dPanel(P.sign, f, 'W', -12.56, y + 9.0, -3.45, 1.1, 1.1, _dSignRect('arti'));
    // Ambulans sundurmasi + ACIL
    _dBox(P.solid, f, -7.5, y + 4.15, 0.9, 10.4, 0.50, 6.8, 0xe4e8eb);
    _dBox(P.solid, f, -7.5, y + 4.15, 0.9, 10.5, 0.16, 6.9, 0xc4161c);
    L.extraRoofCaps.push({ x: bx - 7.5, y: y + 4.47, z: bz + 0.9, w: 10.2, h: 0.16, d: 6.5 });
    [[-12.2, 3.9], [-2.8, 3.9]].forEach(([px, pz]) => { _dBox(P.solid, f, px, y + 1.95, pz, 0.42, 3.9, 0.42, 0xcfd6da); _dCollider(L, f, px, pz, 0.6, 0.6, 4, false); });
    _dBox(P.solid, f, -7.5, y + 5.15, 4.18, 5.2, 1.46, 0.14, 0x8c0f14);
    _dPanel(P.sign, f, 'S', -7.5, y + 5.15, 4.26, 5.0, 1.36, _dSignRect('acil'));
    _dBox(P.solid, f, -12.58, y + 5.15, 0.9, 0.14, 1.46, 5.2, 0x8c0f14);
    _dPanel(P.sign, f, 'W', -12.66, y + 5.15, 0.9, 5.0, 1.36, _dSignRect('acil'));
    _dPanel(P.win, f, 'S', -7.5, y + 1.62, S + 0.03, 4.0, 2.7, _dWinRect(_D_WIN.glassDoor));
    [-11, -4].forEach(px => _dPanel(P.win, f, 'S', px, y + 1.9, S + 0.03, 2.2, 1.6, _dWinRect(_D_WIN.officeLit)));
    [-10, -5].forEach(px => { const g = new THREE.PlaneGeometry(1.6, 0.4), r = _dSignRect('beyaz'); for (let i = 0; i < 4; i++) g.attributes.uv.setXY(i, r[0] + 0.01, r[1] + 0.01); g.rotateX(Math.PI / 2); g.translate(px, y + 3.89, 1.2); _dAdd(P.sign, f, g, 0xffffff); });
    // Helikopter pisti (kar temizlenmis: cati ortusunun ustunde kalir)
    _dBox(P.solid, f, 7.4, y + H + 0.42, -8, 9.0, 0.70, 9.0, 0x6b737a);
    _dFlat(P.ground, f, 7.4, y + H + 0.785, -8, 8.8, 8.8, _D_GROUND.pist);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => _dBox(P.solid, f, 7.4 + sx * 4.35, y + H + 0.85, -8 + sz * 4.35, 0.18, 0.16, 0.18, 0xffb52e));
    L.acBoxTransforms.push({ x: bx - 8, y: H + 0.92, z: bz - 10.4 }, { x: bx - 4.6, y: H + 0.92, z: bz - 10.4 });
    // Cevre: bati araci girisi, guney yaya girisi
    _dFence(L, f, { W: [[-2.4, 4.4]], S: [[3.2, 12.2]] }, 0xdfe4e7, 0x7b98aa);
    _dGrass(L, f, -5.9, 9.6, 17.4, 9.6);
    _dTree(L, bx - 11, bz + 10.6, 0.82);
    _dTree(L, bx - 4.4, bz + 11.4, 0.74);
    _dTree(L, bx + 0.6, bz + 8.0, 0.68);
    for (let k = 0; k < 5; k++) L.bushPositions.push({ x: bx - 12.4 + k * 2.9, y: 0.27, z: bz + 6.0, s: 0.66 });
    L.benchPositions.push({ x: bx + 13.2, z: bz + 8, rotY: -Math.PI / 2 }, { x: bx + 13.2, z: bz + 11.4, rotY: -Math.PI / 2 });
    // Ambulans: sundurma altinda, batiya (cikisa) donuk
    _dVan(L, f, -7.4, 1.0, -Math.PI / 2, {
        body: 0xf6f8f9, windows: false, stripes: [[0.80, 0.22, 0xc4161c], [1.40, 0.08, 0x1f4fa8]],
        text: 'ambulans', textW: 1.9, textH: 0.34, textY: 1.13,
        roof: (v, ry) => {
            _dBox(P.solid, v, 0, ry + 0.04, 0.85, 1.6, 0.08, 0.34, 0x2a2f35);
            _dPanel(P.sign, v, 'S', 0, ry + 0.16, 1.02, 1.5, 0.17, _dSignRect('mavi'));
            _dPanel(P.sign, v, 'N', 0, ry + 0.16, 0.70, 1.5, 0.17, _dSignRect('mavi'));
            [['E', 0.75], ['W', -0.75]].forEach(([s, px]) => _dPanel(P.sign, v, s, px, ry + 0.16, 0.86, 0.32, 0.17, _dSignRect('mavi')));
            _dFlat(P.sign, v, 0, ry + 0.246, 0.86, 1.5, 0.32, _dSignRect('mavi'));
            _dPanel(P.sign, v, 'S', 0, ry - 1.258, 2.49, 1.3, 0.28, _dSignRect('ambTers'), -1.206);
        }
    });
    lampLightDefs.push({ x: bx - 7.5, y: 3.7, z: bz + 2.6, color: 0xffeedd, dayInt: 0, duskInt: 0.8, nightInt: 1.7, distance: 20, decay: 1.8 });
}

// --- Birlestirme: butun bloklar icin malzeme basina tek mesh (toplam 7 cizim) ---
function _dMergeUV(parts) {                                  // _mergeColoredGeos + uv
    const uvs = parts.map(p => p.geo.attributes.uv ? p.geo.attributes.uv.array : new Float32Array(p.geo.attributes.position.count * 2));
    const g = _mergeColoredGeos(parts), uv = new Float32Array(g.attributes.position.count * 2);
    let o = 0;
    uvs.forEach(a => { uv.set(a, o); o += a.length; });
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
}
// Yukari bakan yuzeylerde kar (duvarlar renkli kalir)
function _dSnowTop(mat, amount, vehicle) {
    mat.onBeforeCompile = sh => {
        sh.uniforms.uWinterAmount = winterShaderUniforms.uWinterAmount;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDUp;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDUp = normalize(mat3(modelMatrix) * objectNormal).y;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDUp;\nuniform float uWinterAmount;')
            .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.81, 0.88), smoothstep(0.35, 0.8, vDUp) * uWinterAmount * ${amount.toFixed(2)}${vehicle ? ' * smoothstep(0.03, 0.07, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)))' : ''});`); // aracta camlar ve lastikler acik kalir
    };
    mat.customProgramCacheKey = () => 'district_snowtop_' + amount.toFixed(2) + (vehicle ? 'v' : '');
    return mat;
}

function finishCityDistricts(outLists) {
    const P = outLists.parts;
    if (!P) return null;
    const meshes = [];
    const add = (name, geo, mat, cast) => {
        const m = new THREE.Mesh(geo, mat);
        m.name = 'District_' + name;
        m.receiveShadow = true;
        if (cast) { m.castShadow = true; if (cast === 'detail') detailShadowMeshes.push(m); }
        scene.add(m); meshes.push(m);
        return m;
    };
    const solidGeo = worldBoxUV(_dMergeUV(P.solid), 1 / 3, 1 / 3);
    add('Walls', solidGeo, _dSnowTop(new THREE.MeshStandardMaterial({ vertexColors: true, map: _dMakePlasterTex(), roughness: 0.86 }), 0.92), true);

    const roofSnow = Tex.snowParkGrass.clone();
    roofSnow.repeat.set(0.25, 0.25); roofSnow.needsUpdate = true;
    add('TileRoofs', _dMergeUV(P.roof), registerSnowMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, map: _dMakeTileTex(), roughness: 0.84 }), {
        label: 'districtRoofMat (Müstakil Ev Çatıları → Karlı)', snowMap: roofSnow, snowVertexColors: false,
        snowColor: 0xdce7f2, snowBlend: 0.9, snowRoughness: 1.0
    }), true);

    const wt = _dMakeWindowTex();
    const winMat = new THREE.MeshStandardMaterial({ map: wt.map, emissive: 0xffffff, emissiveMap: wt.emi, emissiveIntensity: 0, roughness: 0.22, metalness: 0.25, envMapIntensity: 1.2 });
    winMat.userData.nightScale = 0.62;
    nightWindowMats.push(winMat);
    add('Windows', _mergeLocalGeos(P.win.map(p => p.geo)), winMat, false);

    const st = _dMakeSignTex();
    const signMat = new THREE.MeshStandardMaterial({ map: st, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 0, roughness: 0.5, side: THREE.DoubleSide });
    signMat.userData.nightScale = 0.55;
    nightWindowMats.push(signMat);
    add('Signs', _mergeLocalGeos(P.sign.map(p => p.geo)), signMat, false);

    add('Vehicles', _mergeColoredGeos(P.car), _dSnowTop(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.22, envMapIntensity: 1.2 }), 0.85, true), 'detail');
    add('Ground', _mergeLocalGeos(P.ground.map(p => p.geo)), new THREE.MeshStandardMaterial({ map: _dMakeGroundTex(), roughness: 0.92 }), false);
    add('Lawns', _mergeLocalGeos(P.grass), outLists.parkGrassMat, false);
    delete outLists.parts;
    return meshes;
}
