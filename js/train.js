/**
 * ============================================================
 * 5D. RAILWAY CORRIDOR (z = -48), IRON TRUSS STREAM BRIDGE (-48, -48),
 *     4 AUTOMATED LEVEL CROSSINGS & ANIMATED 4-CAR REGIONAL TRAIN
 * ============================================================
 */
const TrainWorld = (function () {
    const RAIL_Z = -48.0;
    const CROSSING_XS = [-96, 0, 48, 96];
    const WEST_PORTAL_X = TUNNEL_PORTAL_W;     // Bati tunel agzi (gercek dag yamacinda)
    const EAST_PORTAL_X = TUNNEL_PORTAL_E;     // Dogu tunel agzi (gercek dag yamacinda)
    const TUNNEL_LEN    =   52.0;     // Dag icine gomulu karanlik tunel derinligi
    const TRACK_MIN_X   = WEST_PORTAL_X - TUNNEL_LEN; // -194
    const TRACK_MAX_X   = EAST_PORTAL_X + TUNNEL_LEN; // +268
    const TRAIN_SPEED = 16.0;         // ~58 km/h realistic urban rail speed
    const TRAIN_HALF_FRONT = 22.5;    // nose offset in travel direction
    const TRAIN_HALF_BACK = 21.6;     // tail offset behind center

    let built = false;
    let trainGroup = null;
    let trainCollider = null;
    const crossings = [];

    const sim = {
        active: false,
        dir: 1,                       // +1 Eastbound, -1 Westbound
        x: -245,
        cooldown: 10.0,               // First train arrives ~10s after start
        hornPlayed: false,
        bellAccum: 0
    };

    function _makeCrossbuckTex() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, 128, 128);
        const drawBar = (ang) => {
            ctx.save();
            ctx.translate(64, 64);
            ctx.rotate(ang);
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(-56, -12, 112, 24);
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(-56, -12, 22, 24);
            ctx.fillRect(34, -12, 22, 24);
            ctx.strokeStyle = '#991b1b';
            ctx.lineWidth = 3;
            ctx.strokeRect(-56, -12, 112, 24);
            ctx.restore();
        };
        drawBar(Math.PI / 4);
        drawBar(-Math.PI / 4);
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding;
        return t;
    }

    function _mergeSimple(geos) {
        if (typeof _mergeLocalGeos === 'function') return _mergeLocalGeos(geos);
        let totalV = 0, totalI = 0;
        for (let i = 0; i < geos.length; i++) {
            const g = geos[i];
            totalV += g.attributes.position.count;
            totalI += g.index ? g.index.count : g.attributes.position.count;
        }
        const pos = new Float32Array(totalV * 3);
        const norm = new Float32Array(totalV * 3);
        const uv = new Float32Array(totalV * 2);
        const idx = new Uint32Array(totalI);
        let vOff = 0, iOff = 0;
        for (let i = 0; i < geos.length; i++) {
            const g = geos[i];
            const vc = g.attributes.position.count;
            pos.set(g.attributes.position.array, vOff * 3);
            norm.set(g.attributes.normal.array, vOff * 3);
            if (g.attributes.uv) uv.set(g.attributes.uv.array, vOff * 2);
            if (g.index) {
                const ia = g.index.array;
                for (let k = 0; k < ia.length; k++) idx[iOff + k] = ia[k] + vOff;
                iOff += ia.length;
            } else {
                for (let k = 0; k < vc; k++) idx[iOff + k] = vOff + k;
                iOff += vc;
            }
            vOff += vc;
            g.dispose();
        }
        const out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
        out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        out.setIndex(new THREE.BufferAttribute(idx, 1));
        return out;
    }

    const _gr = n => { const s = Math.sin(n * 127.1 + 74.7) * 43758.5453; return s - Math.floor(s); };

    // Cakil dokusu: ust uste binmis kose koseli gri taslar (renk + kabartma), kenarlari kesintisiz tekrar eder
    function _makeGravelTextures() {
        const N = 512, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
        const cc = mk(), cb = mk(), g = cc.getContext('2d'), h = cb.getContext('2d');
        g.fillStyle = '#4a4641'; g.fillRect(0, 0, N, N);
        h.fillStyle = '#101010'; h.fillRect(0, 0, N, N);
        for (let i = 0; i < 2300; i++) {
            const x = _gr(i) * N, y = _gr(i + 0.13) * N, r = 5 + _gr(i + 0.27) * 9, k = 5 + Math.floor(_gr(i + 0.31) * 3), rot = _gr(i + 0.43) * 6.28;
            const v = 84 + _gr(i + 0.57) * 66, warm = _gr(i + 0.61) * 14, lift = 90 + Math.floor(i / 2300 * 120 + _gr(i + 0.71) * 40);
            const pts = [];
            for (let j = 0; j < k; j++) { const a = rot + j / k * 6.28, q = r * (0.72 + _gr(i + j * 0.017 + 0.9) * 0.45); pts.push([Math.cos(a) * q, Math.sin(a) * q * 0.82]); }
            for (let ox = -N; ox <= N; ox += N) for (let oy = -N; oy <= N; oy += N) {
                const px = x + ox, py = y + oy;
                if (px < -16 || px > N + 16 || py < -16 || py > N + 16) continue;
                const poly = (ctx, dx, dy, s) => { ctx.beginPath(); pts.forEach(([a, b], j) => ctx[j ? 'lineTo' : 'moveTo'](px + dx + a * s, py + dy + b * s)); ctx.closePath(); ctx.fill(); };
                g.fillStyle = 'rgba(24,22,19,0.42)'; poly(g, 1.8, 2.2, 1.06);
                g.fillStyle = 'rgb(' + Math.round(v + warm) + ',' + Math.round(v + warm * 0.55) + ',' + Math.round(v) + ')'; poly(g, 0, 0, 1);
                g.fillStyle = 'rgba(255,252,244,0.16)'; poly(g, -r * 0.14, -r * 0.16, 0.62);
                h.fillStyle = 'rgb(' + lift + ',' + lift + ',' + lift + ')'; poly(h, 0, 0, 1);
                h.fillStyle = 'rgba(255,255,255,0.18)'; poly(h, -r * 0.1, -r * 0.1, 0.6);
            }
        }
        const tex = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
        const map = tex(cc);
        map.encoding = THREE.sRGBEncoding;
        return { map, bump: tex(cb) };
    }

    // Yatak kesiti: ortada pas/yag lekeli koyu serit, kenarlarda acik cakil, disa dogru egim
    function _buildBallastGeo(spans) {
        const prof = [[-2.75, -0.03, 0.72], [-1.85, 0.105, 1.0], [-1.15, 0.108, 0.98], [-0.78, 0.106, 0.66], [0, 0.104, 0.80], [0.78, 0.106, 0.66], [1.15, 0.108, 0.98], [1.85, 0.105, 1.0], [2.75, -0.03, 0.72]];
        const pos = [], uv = [], col = [], idx = [], TILE = 2.3;
        spans.forEach(([x0, x1]) => {
            const rows = [[x0, 0], [x0 + 0.45, 1]];
            for (let x = Math.max(x0 + 1.8, -170); x < Math.min(x1 - 1.6, 170); x += 1.5) rows.push([x, 1]);
            rows.push([x1 - 0.45, 1], [x1, 0]);
            rows.forEach(([x, up], r) => {
                const o = pos.length / 3;
                prof.forEach(([z0, y, c]) => {
                    // Etek kenari cetvelle cizilmis gibi durmasin: disa dogru duzensiz dokulme
                    const z = Math.abs(z0) > 2 ? z0 + Math.sign(z0) * (_gr(x + z0) - 0.45) * 0.55 : z0;
                    pos.push(x, up ? y : Math.min(y, 0.0), RAIL_Z + z);
                    uv.push(x / TILE, z / TILE);
                    const rust = Math.abs(z) < 1 ? 1 : 0;
                    col.push(c * (rust ? 1.04 : 1), c * (rust ? 0.93 : 0.99), c * (rust ? 0.84 : 0.96));
                });
                if (r) for (let i = 0; i < prof.length - 1; i++) { const p = o - prof.length + i, q = o + i; idx.push(p, p + 1, q, p + 1, q + 1, q); }
            });
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
    }

    function _buildTracksAndBridge() {
        const isCrossing = x => CROSSING_XS.some(cx => Math.abs(x - cx) < 6.1);
        const isStream = x => Math.abs(x + 48.0) < 6.0;

        // 1. Cakil yatak: ustu duz, kenarlari egimli tek serit + kenara dokulmus taslar (2 cizim)
        const gravel = _makeGravelTextures();
        const gravelSnow = { snowMap: Tex.snowParkGrass || null, snowColor: 0xdbe6f2, snowBlend: 0.85, snowRoughness: 0.94 };
        const ballastMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: gravel.map, bumpMap: gravel.bump, bumpScale: 0.035, vertexColors: true, roughness: 0.97, metalness: 0.0
        }), { label: 'railBallastMat (Tren Yolu Balastı)', ...gravelSnow });
        const ballastSpans = [
            [TRACK_MIN_X, -102.0],
            [-90.0, -54.2],
            [-41.8,  -6.0],
            [  6.0,  42.0],
            [ 54.0,  90.0],
            [102.0, TRACK_MAX_X]
        ];
        const ballastMesh = new THREE.Mesh(_buildBallastGeo(ballastSpans), ballastMat);
        ballastMesh.name = 'Rail_Ballast_Bed';
        ballastMesh.receiveShadow = true;
        scene.add(ballastMesh);

        const stoneMat = registerSnowMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }),
            { label: 'railStoneMat (Balast Taşları)', ...gravelSnow });
        const stoneAt = [];
        ballastSpans.forEach(([x0, x1], si) => {
            for (let x = Math.max(x0, -170) + 0.3, i = 0; x < Math.min(x1, 170) - 0.3; x += 0.30, i++) {
                const n = si * 1000 + i, side = _gr(n) < 0.5 ? -1 : 1;
                stoneAt.push([x + _gr(n + 0.1) * 0.4, side * (2.2 + Math.pow(_gr(n + 0.2), 1.6) * 0.95), n]);
            }
        });
        const stoneIM = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), stoneMat, stoneAt.length);
        const sd = new THREE.Object3D(), sc = new THREE.Color();
        stoneAt.forEach(([x, z, n], i) => {
            const s = 0.045 + _gr(n + 0.3) * 0.055;
            sd.position.set(x, Math.max(0.008, 0.10 - (Math.abs(z) - 1.80) * 0.15) + s * 0.25, RAIL_Z + z);
            sd.rotation.set(_gr(n + 0.4) * 6, _gr(n + 0.5) * 6, 0);
            sd.scale.set(s * 1.25, s * 0.75, s);
            sd.updateMatrix();
            stoneIM.setMatrixAt(i, sd.matrix);
            const g = 0.10 + _gr(n + 0.6) * 0.13;
            stoneIM.setColorAt(i, sc.setRGB(g * 1.03, g, g * 0.95));
        });
        stoneIM.name = 'Rail_Ballast_Stones';
        stoneIM.receiveShadow = true;
        scene.add(stoneIM);

        // 2. Wooden Sleepers / Ties (InstancedMesh -> 1 DC)
        const tieMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            color: new THREE.Color(0x66503c).convertSRGBToLinear(),
            roughness: 0.92
        }), {
            label: 'railTieMat (Traversler)',
            snowColor: 0xdce6f0, snowBlend: 0.52, snowRoughness: 0.94
        });
        const tieXs = [];
        for (let x = TRACK_MIN_X + 1; x <= TRACK_MAX_X - 1; x += 0.95) {
            if (isCrossing(x)) continue;
            tieXs.push(x);
        }
        const tieIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.065, 2.55), tieMat, tieXs.length);
        const dummy = new THREE.Object3D();
        for (let i = 0; i < tieXs.length; i++) {
            const tx = tieXs[i];
            const ty = isStream(tx) ? 0.065 : 0.11;
            dummy.position.set(tx, ty, RAIL_Z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            tieIM.setMatrixAt(i, dummy.matrix);
        }
        tieIM.instanceMatrix.needsUpdate = true;
        tieIM.receiveShadow = true;
        scene.add(tieIM);

        // 3. Twin Continuous Steel Rails (1 merged DC, gleaming metal above winter snow!)
        const railMat = new THREE.MeshStandardMaterial({
            color: 0x6c747e,
            metalness: 0.82,
            roughness: 0.30
        });
        const railParts = [];
        const totalLen = TRACK_MAX_X - TRACK_MIN_X;
        const midX = (TRACK_MIN_X + TRACK_MAX_X) * 0.5;
        [-0.78, 0.78].forEach(zOff => {
            const g = new THREE.BoxGeometry(totalLen, 0.075, 0.085);
            g.translate(midX, 0.128, RAIL_Z + zOff);
            railParts.push(g);
        });
        const railsMesh = new THREE.Mesh(_mergeSimple(railParts), railMat);
        railsMesh.name = 'Rail_Steel_Tracks';
        railsMesh.receiveShadow = true;
        scene.add(railsMesh);

        // 4. Level Crossing Infill Rubber/Concrete Deck Slabs at the 4 N-S Roads (1 merged DC)
        const crossDeckMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            color: 0x3b4048,
            roughness: 0.86,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2
        }), {
            label: 'crossingDeckMat (Hemzemin Geçit Tabliyesi)',
            snowColor: 0xc2d0de, snowBlend: 0.45, snowRoughness: 0.90
        });
        const deckParts = [];
        CROSSING_XS.forEach(cx => {
            const g = new THREE.BoxGeometry(12.2, 0.045, 2.75);
            g.translate(cx, 0.045, RAIL_Z);
            deckParts.push(g);
        });
        const crossDeckMesh = new THREE.Mesh(_mergeSimple(deckParts), crossDeckMat);
        crossDeckMesh.receiveShadow = true;
        scene.add(crossDeckMesh);

        // 5. Iron Truss Railway Bridge over Stream at (-48, -48) (2 merged DCs: steel + stone!)
        const trussMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            color: 0x3a4654,
            metalness: 0.68,
            roughness: 0.42
        }), {
            label: 'railBridgeSteelMat (Demir Tren Köprüsü)',
            snowColor: 0xd2dfec, snowBlend: 0.34, snowRoughness: 0.72
        });
        const abutMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: Tex.ashlar,
            color: 0xb4afa3,
            roughness: 0.90
        }), {
            label: 'railBridgeStoneMat (Tren Köprüsü Ayakları)',
            snowColor: 0xdbe6f2, snowBlend: 0.52, snowRoughness: 0.92
        });

        const steelParts = [];
        const stoneParts = [];
        const bx = -48.0;
        const span = 13.4;
        const trussH = 4.65;
        const addBox = (arr, w, h, d, x, y, z, rz = 0) => {
            const g = new THREE.BoxGeometry(w, h, d);
            if (rz) g.rotateZ(rz);
            g.translate(x, y, z);
            arr.push(g);
        };

        // Stone abutments anchored into riverbed (-1.92m) on both banks
        addBox(stoneParts, 1.35, 2.05, 5.4, bx - 6.05, -0.92, RAIL_Z);
        addBox(stoneParts, 1.35, 2.05, 5.4, bx + 6.05, -0.92, RAIL_Z);
        // Under-track longitudinal steel deck girders & crossbeams
        addBox(steelParts, span, 0.38, 0.28, bx, -0.15, RAIL_Z - 1.05);
        addBox(steelParts, span, 0.38, 0.28, bx, -0.15, RAIL_Z + 1.05);
        for (let sx = -5.6; sx <= 5.61; sx += 1.86) {
            addBox(steelParts, 0.20, 0.22, 4.9, bx + sx, -0.06, RAIL_Z);
        }
        // Warren steel trusses on North & South sides (z = RAIL_Z ± 2.45)
        const bays = 4;
        const bayW = span / bays;
        [-2.45, 2.45].forEach(zOff => {
            // Bottom & top chords
            addBox(steelParts, span + 0.3, 0.26, 0.26, bx, 0.14, RAIL_Z + zOff);
            addBox(steelParts, span - 1.4, 0.24, 0.24, bx, trussH, RAIL_Z + zOff);
            // Vertical & diagonal Warren truss struts
            for (let b = 0; b <= bays; b++) {
                const px = bx - span * 0.5 + b * bayW;
                if (b > 0 && b < bays) {
                    addBox(steelParts, 0.20, trussH - 0.15, 0.20, px, trussH * 0.5 + 0.05, RAIL_Z + zOff);
                }
            }
            for (let b = 0; b < bays; b++) {
                const x0 = bx - span * 0.5 + b * bayW;
                const x1 = x0 + bayW;
                const upRight = (b % 2 === 0);
                const y0 = upRight ? 0.14 : trussH;
                const y1 = upRight ? trussH : 0.14;
                const dx = x1 - x0, dy = y1 - y0;
                const len = Math.hypot(dx, dy);
                addBox(steelParts, len, 0.18, 0.18, (x0 + x1) * 0.5, (y0 + y1) * 0.5, RAIL_Z + zOff, Math.atan2(dy, dx));
            }
            // Side truss SAT collider (blocks vehicle from leaving rail bridge into stream!)
            addAABBCollider(bx, RAIL_Z + zOff, span, 0.42, 4.5, false, true);
        });
        // Overhead portal cross-bracing (y = 4.65m -> train height 4.05m clears cleanly!)
        for (let b = 1; b < bays; b++) {
            const px = bx - span * 0.5 + b * bayW;
            addBox(steelParts, 0.20, 0.20, 5.05, px, trussH, RAIL_Z);
        }

        const bridgeSteel = new THREE.Mesh(_mergeSimple(steelParts), trussMat);
        bridgeSteel.name = 'Rail_Iron_Bridge_Truss';
        bridgeSteel.castShadow = true;
        bridgeSteel.receiveShadow = true;
        scene.add(bridgeSteel);

        const bridgeStone = new THREE.Mesh(worldBoxUV(_mergeSimple(stoneParts), 1 / 2.4, 1 / 1.2), abutMat);
        bridgeStone.name = 'Rail_Iron_Bridge_Abutments';
        bridgeStone.receiveShadow = true;
        scene.add(bridgeStone);
    }

    function _buildTunnels() {
        const portalMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: Tex.ashlar, bumpMap: Tex.ashlarBump, bumpScale: 0.05,
            color: 0xa9a498,
            roughness: 0.90
        }), {
            label: 'railTunnelPortalMat (Tren Tüneli Portali)',
            snowColor: 0xd6e2ee, snowBlend: 0.45, snowRoughness: 0.92
        });
        const trimMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            color: 0x8d877a,
            roughness: 0.84
        }), {
            label: 'railTunnelTrimMat (Tünel Kemer Taşı)',
            snowColor: 0xcbd8e6, snowBlend: 0.36, snowRoughness: 0.90
        });
        const darkVoidMat = new THREE.MeshBasicMaterial({ color: 0x030507, side: THREE.DoubleSide });

        const openHalfW = 2.40;   // mtnMat shader cutout ile birebir ayni!
        const straightH = 2.65;
        const archRY    = 2.23;   // tepe noktasi y = 4.88m (tren 4.14m rahat gecer)
        const portalHalfW = 5.0;
        const portalTopY  = 7.35;
        const collarDepth = 4.2;  // dag yamacina gomulen derin beton govde

        // 1. Pürüzsüz yarım kemer oyuklu tek parca portal geometrisi (ExtrudeGeometry)
        const buildPortalWallGeo = () => {
            const s = new THREE.Shape();
            s.moveTo(-portalHalfW, 0);
            s.lineTo(-openHalfW, 0);
            s.lineTo(-openHalfW, straightH);
            const segs = 20;
            for (let i = 1; i <= segs; i++) {
                const a = Math.PI - (i / segs) * Math.PI;
                s.lineTo(Math.cos(a) * openHalfW, straightH + Math.sin(a) * archRY);
            }
            s.lineTo(openHalfW, 0);
            s.lineTo(portalHalfW, 0);
            s.lineTo(portalHalfW, portalTopY);
            s.lineTo(-portalHalfW, portalTopY);
            s.closePath();
            const g = new THREE.ExtrudeGeometry(s, { depth: collarDepth, bevelEnabled: false, curveSegments: 20 });
            g.translate(0, 0, -collarDepth * 0.5);
            g.rotateY(Math.PI / 2); // ekstrüzyon X ekseninde, genislik Z ekseninde
            return worldBoxUV(g, 1 / 2.4, 1 / 2.4);
        };

        // 2. Pürüzsüz tek parça kemer pervaz halkası (sıfır tırtık!)
        const buildArchRingGeo = () => {
            const rOutX = openHalfW + 0.42;
            const rOutY = archRY + 0.42;
            const inX = openHalfW - 0.05, inY = archRY - 0.05;      // govdenin ic yuzunden 5 cm iceride: ayni duzlemde titremez
            const s = new THREE.Shape();
            s.moveTo(-rOutX, 0);
            s.lineTo(-inX, 0);
            s.lineTo(-inX, straightH);
            const segs = 20;
            for (let i = 1; i <= segs; i++) {
                const a = Math.PI - (i / segs) * Math.PI;
                s.lineTo(Math.cos(a) * inX, straightH + Math.sin(a) * inY);
            }
            s.lineTo(inX, 0);
            s.lineTo(rOutX, 0);
            s.lineTo(rOutX, straightH);
            for (let i = 1; i <= segs; i++) {
                const a = (i / segs) * Math.PI;
                s.lineTo(Math.cos(a) * rOutX, straightH + Math.sin(a) * rOutY);
            }
            s.closePath();
            const depth = collarDepth + 0.34;
            const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 20 });
            g.translate(0, 0, -depth * 0.5);
            g.rotateY(Math.PI / 2);
            return g;
        };

        // 3. Yamaca dogal inen egimli kanat duvari (kapi gibi dik degil!)
        const buildWingGeo = (outDir) => {
            const s = new THREE.Shape();
            s.moveTo(0, 0);
            s.lineTo(3.4, 0);
            s.lineTo(3.4, 0.95);
            s.lineTo(0, 3.65);
            s.closePath();
            const g = new THREE.ExtrudeGeometry(s, { depth: 0.65, bevelEnabled: false });
            g.translate(0, 0, -0.325);
            if (outDir < 0) g.rotateY(Math.PI);
            return worldBoxUV(g, 1 / 2.4, 1 / 2.4);
        };

        // 4. Kemerli kapkaranlik ic tunel tupu (sadece portal arkasinda, dagin icine tamamen gomulu!)
        const buildDarkTubeGeo = (inDir) => {
            const segs = 16;
            const pts = [[-openHalfW, 0], [-openHalfW, straightH]];
            for (let i = 1; i < segs; i++) {
                const a = Math.PI - (i / segs) * Math.PI;
                pts.push([Math.cos(a) * openHalfW, straightH + Math.sin(a) * archRY]);
            }
            pts.push([openHalfW, straightH], [openHalfW, 0]);

            const cols = pts.length;
            const x0 = inDir * (collarDepth - 0.05);      // beton govdenin bittigi yerde baslar (ic yuzeyler ust uste binmez)
            const x1 = inDir * TUNNEL_LEN;
            const positions = [];
            const indices = [];
            for (let c = 0; c < cols; c++) {
                positions.push(x0, pts[c][1], pts[c][0]);
                positions.push(x1, pts[c][1], pts[c][0]);
            }
            for (let c = 0; c < cols - 1; c++) {
                const a = c * 2, b = a + 1, d = (c + 1) * 2, e = d + 1;
                indices.push(a, b, d, b, e, d);
            }
            // Arka kapak (karanlik dip)
            const backStart = positions.length / 3;
            positions.push(x1, 2.4, 0);
            for (let c = 0; c < cols; c++) positions.push(x1, pts[c][1], pts[c][0]);
            for (let c = 0; c < cols - 1; c++) {
                indices.push(backStart, backStart + 1 + c, backStart + 2 + c);
            }
            // Zemin: balastin iki yanindan disari bosluk gorunmesin
            const f = positions.length / 3;
            [[0, -1], [0, 1], [x1, -1], [x1, 1]].forEach(([fx, s]) => positions.push(fx, -0.02, s * openHalfW));
            indices.push(f, f + 1, f + 2, f + 1, f + 3, f + 2);
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            g.setIndex(indices);
            g.computeVertexNormals();
            return g;
        };

        const portalBaseGeo = buildPortalWallGeo();
        const ringBaseGeo = buildArchRingGeo();
        const capBaseGeo = new THREE.BoxGeometry(collarDepth + 0.50, 0.42, portalHalfW * 2 + 0.55);

        [
            { px: WEST_PORTAL_X, outDir:  1 },
            { px: EAST_PORTAL_X, outDir: -1 }
        ].forEach(({ px, outDir }) => {
            const inDir = -outDir;
            const cx = px + inDir * (collarDepth * 0.5);

            const pMesh = new THREE.Mesh(portalBaseGeo, portalMat);
            pMesh.position.set(cx, 0, RAIL_Z);
            pMesh.castShadow = true; pMesh.receiveShadow = true;
            scene.add(pMesh);

            const rMesh = new THREE.Mesh(ringBaseGeo, trimMat);
            rMesh.position.set(cx, 0, RAIL_Z);
            rMesh.castShadow = true; rMesh.receiveShadow = true;
            scene.add(rMesh);

            const cMesh = new THREE.Mesh(capBaseGeo, trimMat);
            cMesh.position.set(cx, portalTopY + 0.16, RAIL_Z);
            cMesh.castShadow = true; cMesh.receiveShadow = true;
            scene.add(cMesh);

            // Egimli yan kanat duvarlari
            const wGeo = buildWingGeo(outDir);
            [-1, 1].forEach(side => {
                const wMesh = new THREE.Mesh(wGeo, portalMat);
                wMesh.position.set(px + outDir * 0.05, 0, RAIL_Z + side * (openHalfW + 1.55));
                wMesh.rotation.y = side * outDir * -0.22;
                wMesh.castShadow = true; wMesh.receiveShadow = true;
                scene.add(wMesh);
            });

            // Dagin icine gomulu kemerli karanlik tunel tupu
            const tMesh = new THREE.Mesh(buildDarkTubeGeo(inDir), darkVoidMat);
            tMesh.position.set(px, 0, RAIL_Z);
            scene.add(tMesh);

            // Portal & tunel girisi carpisma kutusu (oyuncu karanlik bosluga giremez)
            addAABBCollider(cx, RAIL_Z, collarDepth, portalHalfW * 2, portalTopY, true, true);
        });
    }

    function _buildCrossings() {
        const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.38 });
        const housingMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.65 });
        const armMat = new THREE.MeshStandardMaterial({ map: Tex.redWhiteStrip || null, roughness: 0.45 });
        const crossTex = _makeCrossbuckTex();
        const crossMat = new THREE.MeshBasicMaterial({ map: crossTex, transparent: true, side: THREE.DoubleSide });

        const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.25, 8);
        const boxGeo = new THREE.BoxGeometry(0.46, 0.92, 0.46);
        const headGeo = new THREE.BoxGeometry(0.76, 0.34, 0.16);
        const lampGeo = new THREE.CircleGeometry(0.105, 10);
        const signGeo = new THREE.PlaneGeometry(0.92, 0.92);

        const southArmGeo = new THREE.BoxGeometry(11.6, 0.15, 0.11);
        southArmGeo.translate(-5.8, 0, 0); // pivots at +X right curb, reaches -X across both lanes!
        const northArmGeo = new THREE.BoxGeometry(11.6, 0.15, 0.11);
        northArmGeo.translate(5.8, 0, 0);  // pivots at -X right curb, reaches +X across both lanes!

        CROSSING_XS.forEach(cx => {
            const redMatA = new THREE.MeshBasicMaterial({ color: 0x3f1212 });
            const redMatB = new THREE.MeshBasicMaterial({ color: 0x3f1212 });

            const makePost = (px, pz, isSouth) => {
                const grp = new THREE.Group();
                grp.position.set(px, 0, pz);

                const base = new THREE.Mesh(boxGeo, housingMat);
                base.position.y = 0.66;
                base.castShadow = true;
                grp.add(base);

                const pole = new THREE.Mesh(postGeo, postMat);
                pole.position.set(0, 1.86, 0);
                pole.castShadow = true;
                grp.add(pole);

                // Signal head with twin alternating red warning lamps facing approaching traffic
                const faceZ = isSouth ? 0.14 : -0.14;
                const head = new THREE.Mesh(headGeo, housingMat);
                head.position.set(0, 2.55, isSouth ? 0.04 : -0.04);
                grp.add(head);

                const lampL = new THREE.Mesh(lampGeo, redMatA);
                lampL.position.set(-0.20, 2.55, faceZ);
                if (!isSouth) lampL.rotation.y = Math.PI;
                grp.add(lampL);

                const lampR = new THREE.Mesh(lampGeo, redMatB);
                lampR.position.set(0.20, 2.55, faceZ);
                if (!isSouth) lampR.rotation.y = Math.PI;
                grp.add(lampR);

                // St. Andrew's crossbuck warning sign (X)
                const sign = new THREE.Mesh(signGeo, crossMat);
                sign.position.set(0, 3.22, isSouth ? 0.12 : -0.12);
                if (!isSouth) sign.rotation.y = Math.PI;
                grp.add(sign);

                // Motorized red-white barrier arm
                const pivot = new THREE.Group();
                pivot.position.set(0, 1.15, 0);
                const arm = new THREE.Mesh(isSouth ? southArmGeo : northArmGeo, armMat);
                arm.castShadow = true;
                pivot.add(arm);
                // Counterweight block on sidewalk side
                const cw = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.24, 0.18), housingMat);
                cw.position.set(isSouth ? 0.45 : -0.45, 0, 0);
                pivot.add(cw);
                pivot.rotation.z = isSouth ? -1.48 : 1.48; // starts open (raised)
                grp.add(pivot);

                scene.add(grp);
                return pivot;
            };

            const southZ = RAIL_Z + 4.4; // -43.6 (blocks northbound -Z traffic)
            const northZ = RAIL_Z - 4.4; // -52.4 (blocks southbound +Z traffic)
            const southPivot = makePost(cx + 6.35, southZ, true);
            const northPivot = makePost(cx - 6.35, northZ, false);

            // Solid post colliders on sidewalks
            addCircleCollider(cx + 6.35, southZ, 0.35, 3.4, false, true);
            addCircleCollider(cx - 6.35, northZ, 0.35, 3.4, false, true);

            // Dynamic barrier colliders (inactive when open; smart-guarded when closing!)
            const southCol = addAABBCollider(cx, southZ, 11.8, 0.75, 2.2, false, false);
            const northCol = addAABBCollider(cx, northZ, 11.8, 0.75, 2.2, false, false);

            crossings.push({
                x: cx,
                southZ,
                northZ,
                southPivot,
                northPivot,
                southCol,
                northCol,
                redMatA,
                redMatB,
                warnActive: false,
                closeTarget: 0,
                closeAmt: 0 // 0 = open/up, 1 = closed/down
            });
        });
    }

    function _buildTrainModel() {
        trainGroup = new THREE.Group();
        trainGroup.name = 'Regional_Train_4Car';

        const navyMat = new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.36, metalness: 0.28, envMapIntensity: 1.1 });
        const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe9eef4, roughness: 0.40, metalness: 0.15, envMapIntensity: 1.0 });
        const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.20 });
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.78, metalness: 0.45 });
        const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42 });
        const glassMat = new THREE.MeshStandardMaterial({
            color: 0x1c2c3d,
            emissive: 0xffd58a,
            emissiveIntensity: 0.0,
            roughness: 0.18,
            metalness: 0.35
        });
        glassMat.userData.nightScale = 0.75;
        if (typeof nightWindowMats !== 'undefined') nightWindowMats.push(glassMat);

        const headLampMat = new THREE.MeshBasicMaterial({ color: 0xfff6d6 });
        const tailLampMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });

        const navyP = [], whiteP = [], redP = [], darkP = [], yellowP = [], glassP = [], headP = [], tailP = [];
        const pushBox = (arr, w, h, d, x, y, z) => {
            const g = new THREE.BoxGeometry(w, h, d);
            g.translate(x, y, z);
            arr.push(g);
        };
        const pushBogies = (cx, halfSpan) => {
            [-halfSpan, halfSpan].forEach(bx => {
                pushBox(darkP, 2.35, 0.46, 2.15, cx + bx, 0.56, 0);
                [-0.72, 0.72].forEach(wx => {
                    [-0.80, 0.80].forEach(wz => {
                        const wg = new THREE.CylinderGeometry(0.42, 0.42, 0.18, 10);
                        wg.rotateX(Math.PI / 2);
                        wg.translate(cx + bx + wx, 0.48, wz);
                        darkP.push(wg);
                    });
                });
            });
        };

        // 1. Front Locomotive (local X: +10.5 .. +22.5, length 12.0m, height ~4.05m)
        const lx = 16.5;
        pushBox(darkP, 11.8, 0.45, 2.78, lx, 0.96, 0);
        pushBox(navyP, 11.4, 1.35, 2.86, lx - 0.1, 1.82, 0);
        pushBox(whiteP, 11.2, 1.32, 2.84, lx - 0.1, 3.08, 0);
        pushBox(redP, 11.52, 0.34, 2.90, lx - 0.1, 2.38, 0);
        pushBox(darkP, 10.6, 0.24, 2.52, lx - 0.2, 3.84, 0); // roof shroud + AC
        pushBox(yellowP, 0.36, 0.70, 2.88, 22.30, 1.38, 0);  // bright safety front bumper/nose
        pushBox(glassP, 0.14, 0.92, 2.28, 22.14, 3.04, 0);   // wide front windshield
        // Cab side windows
        [-1.44, 1.44].forEach(sz => {
            pushBox(glassP, 1.85, 0.82, 0.08, 20.4, 3.02, sz);
            pushBox(darkP, 3.6, 0.65, 0.08, 15.6, 2.95, sz); // engine vents
        });
        // Glowing twin locomotive headlights + top roof marker
        [-0.86, 0.86].forEach(hz => pushBox(headP, 0.12, 0.28, 0.34, 22.46, 1.72, hz));
        pushBox(headP, 0.12, 0.22, 0.38, 22.18, 3.64, 0);
        // Roof pantograph frame
        pushBox(darkP, 1.8, 0.12, 1.6, 14.5, 4.02, 0);
        pushBogies(lx, 3.65);

        // 2. Three Regional Passenger Wagons (centered at X = +5.0, -5.8, -16.6)
        const wagonCenters = [5.0, -5.8, -16.6];
        wagonCenters.forEach((wx, wi) => {
            // Flexible black gangway coupler ahead of each car
            pushBox(darkP, 1.15, 2.2, 2.1, wx + 5.4, 2.25, 0);
            pushBox(darkP, 9.8, 0.42, 2.76, wx, 0.94, 0);
            pushBox(navyP, 9.8, 1.12, 2.84, wx, 1.68, 0);
            pushBox(whiteP, 9.8, 1.56, 2.84, wx, 2.98, 0);
            pushBox(redP, 9.88, 0.30, 2.88, wx, 2.18, 0);
            pushBox(darkP, 9.2, 0.22, 2.48, wx, 3.84, 0);
            // Side passenger windows (5 panes per side -> glow warm at night!)
            [-1.44, 1.44].forEach(sz => {
                for (let k = -2; k <= 2; k++) {
                    pushBox(glassP, 1.32, 0.86, 0.08, wx + k * 1.72, 2.96, sz);
                }
            });
            // Rear red tail lamps on last wagon
            if (wi === wagonCenters.length - 1) {
                [-0.88, 0.88].forEach(tz => pushBox(tailP, 0.12, 0.28, 0.30, wx - 4.92, 1.76, tz));
            }
            pushBogies(wx, 3.15);
        });

        const addMerged = (parts, mat, cast) => {
            if (!parts.length) return;
            const m = new THREE.Mesh(_mergeSimple(parts), mat);
            m.castShadow = !!cast;
            m.receiveShadow = true;
            trainGroup.add(m);
        };
        addMerged(navyP, navyMat, true);
        addMerged(whiteP, whiteMat, true);
        addMerged(redP, redMat, false);
        addMerged(darkP, darkMat, true);
        addMerged(yellowP, yellowMat, false);
        addMerged(glassP, glassMat, false);
        addMerged(headP, headLampMat, false);
        addMerged(tailP, tailLampMat, false);

        trainGroup.position.set(sim.x, 0.06, RAIL_Z);
        trainGroup.visible = false;
        scene.add(trainGroup);

        // Moving 2D SAT AABB collider for the 4-car train (active only while inside playable map!)
        trainCollider = addAABBCollider(sim.x, RAIL_Z, 44.0, 3.0, 4.1, true, false);
    }

    function build() {
        if (built || typeof scene === 'undefined' || !scene) return;
        _buildTracksAndBridge();
        _buildTunnels();
        _buildCrossings();
        _buildTrainModel();
        built = true;
    }

    function update(dt, elapsed) {
        if (!built || !trainGroup) return;

        // 1. Train Schedule & Motion
        if (!sim.active) {
            sim.cooldown -= dt;
            if (sim.cooldown <= 0) {
                sim.active = true;
                sim.dir = -sim.dir;
                // Tren tamamen karanlik tunel icinde dogar ve diger tunelin icinde kaybolur
                sim.x = sim.dir > 0 ? (WEST_PORTAL_X - 28.0) : (EAST_PORTAL_X + 28.0);
                sim.hornPlayed = false;
                trainGroup.rotation.y = sim.dir > 0 ? 0 : Math.PI;
                trainGroup.visible = true;
            }
        } else {
            sim.x += sim.dir * TRAIN_SPEED * dt;
            trainGroup.position.x = sim.x;

            // Play distant train horn once as locomotive approaches central avenue/bridge
            const noseX = sim.x + sim.dir * TRAIN_HALF_FRONT;
            if (!sim.hornPlayed && ((sim.dir > 0 && noseX > -115) || (sim.dir < 0 && noseX < 115))) {
                sim.hornPlayed = true;
                if (typeof audio !== 'undefined' && typeof audio.playTrainHorn === 'function' && typeof vehicle !== 'undefined') {
                    const dHorn = Math.hypot(noseX - vehicle.pos.x, RAIL_Z - vehicle.pos.z);
                    audio.playTrainHorn(dHorn);
                }
            }

            if ((sim.dir > 0 && sim.x > EAST_PORTAL_X + 28.0) || (sim.dir < 0 && sim.x < WEST_PORTAL_X - 28.0)) {
                sim.active = false;
                sim.cooldown = 32.0 + Math.random() * 14.0;
                trainGroup.visible = false;
            }
        }

        // Update moving train SAT collider
        if (trainCollider) {
            const inWorld = sim.active && sim.x > -138 && sim.x < 138;
            trainCollider.active = inWorld;
            if (inWorld) trainCollider.cx = sim.x + (sim.dir > 0 ? 0.45 : -0.45);
        }

        // 2. Per-Crossing Barrier, Flashing Red Lights & Safe SAT Collider Control
        const blinkA = (Math.floor(elapsed * 3.6) % 2) === 0;
        let nearestBellDist = 999;
        const hasVeh = typeof vehicle !== 'undefined' && vehicle;
        const vx = hasVeh ? vehicle.pos.x : 9999;
        const vz = hasVeh ? vehicle.pos.z : 9999;

        for (let i = 0; i < crossings.length; i++) {
            const c = crossings[i];
            let warn = false;
            let wantClose = 0;

            if (sim.active) {
                const noseX = sim.x + sim.dir * TRAIN_HALF_FRONT;
                const tailX = sim.x - sim.dir * TRAIN_HALF_BACK;
                const distAhead = sim.dir > 0 ? (c.x - noseX) : (noseX - c.x);
                const distPast  = sim.dir > 0 ? (tailX - c.x) : (c.x - tailX);
                if (distAhead <= 96.0 && distPast <= 12.0) {
                    warn = true;
                    // Barriers begin lowering ~1.2s after warning lights start flashing
                    if (distAhead <= 78.0) wantClose = 1;
                }
            }

            c.warnActive = warn;
            c.closeTarget = wantClose;

            // Smooth motorized barrier rotation (1.0 = closed horizontal, 0.0 = open vertical)
            const speed = wantClose > c.closeAmt ? 0.62 : 0.78;
            if (c.closeAmt < wantClose) c.closeAmt = Math.min(1.0, c.closeAmt + dt * speed);
            else if (c.closeAmt > wantClose) c.closeAmt = Math.max(0.0, c.closeAmt - dt * speed);

            const openFrac = 1.0 - c.closeAmt;
            c.southPivot.rotation.z = -1.48 * openFrac;
            c.northPivot.rotation.z =  1.48 * openFrac;

            // Alternating flashing red lights when active
            if (warn || c.closeAmt > 0.08) {
                c.redMatA.color.setHex(blinkA ? 0xff2626 : 0x3f1212);
                c.redMatB.color.setHex(blinkA ? 0x3f1212 : 0xff2626);
                const dBell = Math.hypot(c.x - vx, RAIL_Z - vz);
                if (dBell < nearestBellDist) nearestBellDist = dBell;
            } else {
                c.redMatA.color.setHex(0x3f1212);
                c.redMatB.color.setHex(0x3f1212);
            }

            // Smart barrier SAT colliders: NEVER trap the player truck if already on the tracks!
            const nearThisX = Math.abs(vx - c.x) < 7.2;
            const onTracks = nearThisX && vz > (c.northZ - 0.6) && vz < (c.southZ + 0.6);
            const blockClosed = c.closeAmt > 0.42;
            c.southCol.active = blockClosed && !onTracks;
            c.northCol.active = blockClosed && !onTracks;
        }

        // 3. Crossing Ding-Dong Bell & Passing Train Rumble Audio
        if (typeof audio !== 'undefined') {
            if (nearestBellDist < 56.0 && typeof audio.playCrossingBell === 'function') {
                sim.bellAccum += dt;
                if (sim.bellAccum >= 0.48) {
                    sim.bellAccum = 0;
                    audio.playCrossingBell(nearestBellDist, state.cameraMode === 3);
                }
            } else {
                sim.bellAccum = 0.45;
            }
            if (typeof audio.updateTrainRumble === 'function') {
                const dTrain = sim.active ? Math.hypot(Math.max(0, Math.abs(vx - sim.x) - 20.0), vz - RAIL_Z) : 999;
                audio.updateTrainRumble(sim.active && dTrain < 72.0, dTrain, TRAIN_SPEED);
            }
        }
    }

    // AI Traffic stop helper: stops cars cleanly BEFORE the closed barrier (never traps cars on the tracks!)
    // Gecit kapali mi ya da kapanmak uzere mi (js/traffic.js)
    function isCrossingClosing(x) {
        const c = built && crossings.find(k => k.x === x);
        return !!c && (c.warnActive || c.closeAmt > 0.08);
    }

    function getMapInfo() {
        return {
            active: sim.active,
            x: sim.x,
            z: RAIL_Z,
            crossings
        };
    }

    return { build, update, isCrossingClosing, getMapInfo };
})();