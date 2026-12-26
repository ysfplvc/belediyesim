/**
 * ============================================================
 * 5C. DEEP 3D STREAM CHANNEL (x = -48), 4 ARCH BRIDGES,
 *     CONTINUOUS GUARDRAILS & ANIMATED WATER / WINTER ICE
 * ============================================================
 */
const StreamWorld = (function () {
    const STREAM_X = -48.0;
    const BRIDGE_ZS = [-96, 0, 48, 96];
    let waterMesh = null;
    let iceMesh = null;

    let waterUniforms = null;
    let windUniform = { value: 0 };

    // Kivrimli kiyi: su kenarinin eksene uzakligi (side -1 bati, +1 dogu)
    function _shoreW(z, side) {
        const w = 4.18
            + 0.52 * Math.sin(z * 0.105 + (side > 0 ? 0.6 : 2.9))
            + 0.34 * Math.sin(z * 0.270 + (side > 0 ? 2.2 : 0.4))
            + 0.10 * Math.sin(z * 0.83 + side);
        return w + (5.15 - w) * _bridgeNear(z);                 // kopru altinda su ayaklara kadar acilir
    }
    function _bridgeNear(z) {
        let d = Math.abs(z + 48.0) - 2.0;
        for (let i = 0; i < BRIDGE_ZS.length; i++) d = Math.min(d, Math.abs(z - BRIDGE_ZS[i]) - 6.0);
        const t = Math.max(0, Math.min(1, 1 - d / 5.0));
        return t * t * (3 - 2 * t);
    }
    function _mergeLocalGeosColored(list) {
        const out = _mergeLocalGeos(list.map(g => g.clone()));
        const col = new Float32Array(out.attributes.position.count * 3);
        let o = 0;
        list.forEach(g => { col.set(g.attributes.color.array, o); o += g.attributes.color.array.length; });
        out.setAttribute('color', new THREE.BufferAttribute(col, 3));
        return out;
    }
    const WATER_Y = -0.58;
    const _bedNoise = (x, z) => Math.sin(z * 0.9 + x * 1.7) * 0.05 + Math.cos(z * 1.9 - x * 1.1) * 0.03;
    // Yatak yuksekligi: kiyida cakil/ot seridi, ortada ~1.3 m su
    function _bedY(dx, z) {
        const side = dx < 0 ? -1 : 1, ax = Math.abs(dx), w = _shoreW(z, side);
        if (ax >= w) {
            const t = Math.min(1, (ax - w) / Math.max(0.3, 5.5 - w));
            return WATER_Y + (0.34 * Math.pow(t, 0.75)) * (1 - 0.85 * _bridgeNear(z)) + _bedNoise(dx, z) * 0.6 * t;
        }
        const t = 1 - ax / w;
        return WATER_Y - 1.28 * (1 - Math.pow(1 - t, 1.7)) + _bedNoise(dx, z) * Math.min(1, t * 6);
    }

    // z satirlari: sehirde sik, ufukta seyrek
    function _rowsZ(zMin, zMax) {
        const out = [];
        for (let z = zMin; z < -160; z += 9) out.push(z);
        for (let z = -160; z < 160; z += 1.6) out.push(z);
        for (let z = 160; z <= zMax + 0.01; z += 9) out.push(z);
        return out;
    }

    // cols(z) -> [{x, y, c:[r,g,b], a}] ; seritleri tek geometride birlestirir
    function _stripGeo(rows, cols, uvOf) {
        const pos = [], col = [], uv = [], dep = [], idx = [];
        let n = 0;
        rows.forEach((z, r) => {
            const L = cols(z);
            n = L.length;
            L.forEach(p => {
                pos.push(STREAM_X + p.x, p.y, z);
                if (p.c) col.push(p.c[0], p.c[1], p.c[2]);
                if (p.a !== undefined) dep.push(p.a);
                const t = uvOf(p, z);
                uv.push(t[0], t[1]);
            });
            if (!r) return;
            for (let c = 0; c < n - 1; c++) {
                const a = (r - 1) * n + c, d = r * n + c;
                idx.push(a, d, a + 1, a + 1, d, d + 1);
            }
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        if (dep.length) g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
    }

    // Kiyi ve yatak: ot > kuru cakil > islak cakil > koyu dip (renk kose renginden, tane dokudan)
    function _buildBedGeometry(rows) {
        const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        const GRASS = [0.30, 0.40, 0.16], DRY = [0.70, 0.64, 0.53], WET = [0.36, 0.33, 0.27], DEEP = [0.13, 0.19, 0.17];
        const fr = [1, 0.72, 0.45, 0.2, 0];                                    // kiyi seridi (duvardan suya)
        const inner = [0.93, 0.8, 0.6, 0.32];
        return _stripGeo(rows, z => {
            const L = [];
            const put = dx => {
                const y = _bedY(dx, z), h = y - WATER_Y;
                const patch = 0.5 + 0.5 * Math.sin(z * 0.41 + dx * 0.9) * Math.sin(z * 0.17 + 1.3);
                let c;
                if (h > 0) c = h < 0.07 ? lerp3(WET, DRY, h / 0.07) : lerp3(DRY, GRASS, Math.min(1, (h - 0.07) / 0.14) * (0.45 + 0.55 * patch) * (1 - _bridgeNear(z)));
                else c = lerp3(WET, DEEP, Math.min(1, -h / 0.9));
                const sh = 1 - 0.55 * _bridgeNear(z);
                L.push({ x: dx, y, c: [c[0] * sh, c[1] * sh, c[2] * sh] });
            };
            const wl = _shoreW(z, -1), wr = _shoreW(z, 1);
            fr.forEach(f => put(-(wl + (5.56 - wl) * f)));
            inner.forEach(f => put(-wl * f));
            put(0);
            inner.slice().reverse().forEach(f => put(wr * f));
            fr.slice().reverse().forEach(f => put(wr + (5.56 - wr) * f));
            return L;
        }, (p, z) => [p.x / 3.2, z / 3.2]);
    }

    // Rihtim duvari (kesme tas); kopru altinda ust dudak yol tabliyesinin altina iner
    function _buildWallGeometry(rows, side) {
        return _stripGeo(rows, z => {
            const top = BRIDGE_ZS.some(b => Math.abs(z - b) < 6.5) ? -0.22 : 0.22;
            const L = [{ x: 6.10, y: top, v: 0 }, { x: 5.60, y: top, v: 0.5 }, { x: 5.60, y: top, v: 0.5 }, { x: 5.44, y: -1.0, v: 1.7 }];
            L.forEach(p => { p.c = p.y < -0.5 ? [0.42, 0.44, 0.38] : [0.95, 0.94, 0.90]; p.x *= side; });
            return side > 0 ? L.reverse() : L;
        }, (p, z) => [z / 2.4, p.v / 1.2]);
    }

    function _makePebbleTex() {
        const N = 512, c = document.createElement('canvas');
        c.width = c.height = N;
        const x = c.getContext('2d');
        x.fillStyle = '#a7a39b'; x.fillRect(0, 0, N, N);
        for (let i = 0; i < 1500; i++) {
            const r = 3 + Math.pow(Math.random(), 2.4) * 15, px = Math.random() * N, py = Math.random() * N, rot = Math.random() * 3.14, k = 0.62 + Math.random() * 0.3;
            const v = 150 + Math.random() * 95, warm = Math.random() * 16;
            for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {        // kenarlarda dikissiz
                if (px + ox < -20 || px + ox > N + 20 || py + oy < -20 || py + oy > N + 20) continue;
                x.fillStyle = 'rgba(38,36,32,0.42)';
                x.beginPath(); x.ellipse(px + ox + 1.6, py + oy + 2.2, r, r * k, rot, 0, 6.3); x.fill();
                x.fillStyle = `rgb(${v | 0},${(v - warm * 0.5) | 0},${(v - warm) | 0})`;
                x.beginPath(); x.ellipse(px + ox, py + oy, r, r * k, rot, 0, 6.3); x.fill();
                x.fillStyle = 'rgba(255,255,255,0.16)';
                x.beginPath(); x.ellipse(px + ox - r * 0.25, py + oy - r * 0.25, r * 0.5, r * k * 0.4, rot, 0, 6.3); x.fill();
            }
        }
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 4;
        return t;
    }

    // Dikissiz dalga dokusu: RG = yuzey egimi, B = kopuk gozenekleri
    function _makeRippleTex() {
        const N = 256, data = new Uint8Array(N * N * 4), TAU = Math.PI * 2, waves = [];
        for (let i = 0; i < 26; i++) {
            const kx = Math.round((Math.random() - 0.5) * 16), ky = Math.round((Math.random() - 0.5) * 16) || 1;
            waves.push([kx, ky, Math.random() * TAU, 1 / Math.pow(Math.hypot(kx, ky), 0.85)]);
        }
        const cells = [];
        for (let i = 0; i < 70; i++) cells.push([Math.random() * N, Math.random() * N]);
        const G = 8, S = N / G, grid = Array.from({ length: G * G }, () => []);
        cells.forEach(p => grid[Math.floor(p[1] / S) * G + Math.floor(p[0] / S)].push(p));
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
            let gx = 0, gy = 0;
            for (const w of waves) {
                const c = Math.cos(TAU * (w[0] * i + w[1] * j) / N + w[2]) * w[3];
                gx += c * w[0]; gy += c * w[1];
            }
            let d1 = 1e9, d2 = 1e9;
            const ci = Math.floor(i / S), cj = Math.floor(j / S);
            for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
                for (const p of grid[((cj + b + G) % G) * G + (ci + a + G) % G]) {
                    let dx = Math.abs(p[0] - i), dy = Math.abs(p[1] - j);
                    dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy);
                    const d = dx * dx + dy * dy;
                    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
                }
            }
            const edge = 1 - Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) / 11);
            const o = (j * N + i) * 4;
            data[o] = Math.max(0, Math.min(255, 128 + gx * 9)); data[o + 1] = Math.max(0, Math.min(255, 128 + gy * 9)); data[o + 2] = edge * 255; data[o + 3] = 255;
        }
        const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.anisotropy = 4;
        t.needsUpdate = true;
        return t;
    }

    // Suyu yaran kayalarin cevresindeki ve ardindaki kopuk (akis +z yonunde); x: -5.4..5.4, z: -160..160
    function _makeFoamMask(rocks) {
        const W = 128, H = 2048, c = document.createElement('canvas');
        c.width = W; c.height = H;
        const x = c.getContext('2d'), sx = W / 10.8, sz = H / 320;
        x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
        x.globalCompositeOperation = 'lighter';
        rocks.forEach(b => {
            const px = (b.x - STREAM_X + 5.4) * sx, pz = (b.z + 160) * sz, r = 0.62 * b.sx;
            x.save(); x.translate(px, pz); x.scale(sx, sz);
            let g = x.createRadialGradient(0, -0.1, r * 0.6, 0, -0.1, r * 1.45);
            g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
            x.fillStyle = g; x.beginPath(); x.arc(0, -0.1, r * 1.5, 0, 6.3); x.fill();
            g = x.createLinearGradient(0, 0, 0, r * 5.5);
            g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
            x.fillStyle = g;
            x.beginPath(); x.moveTo(-r * 0.9, 0); x.lineTo(r * 0.9, 0); x.lineTo(r * 0.45, r * 5.5); x.lineTo(-r * 0.45, r * 5.5); x.fill();
            x.restore();
        });
        const t = new THREE.CanvasTexture(c);
        t.flipY = false;
        return t;
    }

    // Su: derinlige gore renk ve saydamlik, akan dalgalar, kiyida ve kayalarda kopuk, bakis acisina gore gokyuzu yansimasi
    function _makeWaterMaterial(rocks) {
        waterUniforms = { uT: { value: 0 }, uRip: { value: _makeRippleTex() }, uMask: { value: _makeFoamMask(rocks) } };
        const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.0, envMapIntensity: 0.75, transparent: true, depthWrite: false });
        m.customProgramCacheKey = () => 'stream_water_v2';
        m.onBeforeCompile = s => {
            Object.assign(s.uniforms, waterUniforms, { uRainAmount: winterShaderUniforms.uRainAmount });
            s.vertexShader = s.vertexShader
                .replace('#include <common>', '#include <common>\nattribute float aDepth;\nvarying float vDepth;\nvarying vec3 vWatP;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDepth = aDepth;\nvWatP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
            s.fragmentShader = s.fragmentShader
                .replace('#include <common>', `#include <common>
                    uniform float uT;
                    uniform float uRainAmount;
                    uniform sampler2D uRip;
                    uniform sampler2D uMask;
                    varying float vDepth;
                    varying vec3 vWatP;
                    vec2 gRip;
                    float gFoam;`)
                .replace('#include <color_fragment>', `
                    vec2 _p = vWatP.xz;
                    float _far = clamp(length(vViewPosition) / 90.0, 0.0, 1.0);
                    vec3 _a = texture2D(uRip, _p * vec2(0.21, 0.105) + vec2(0.004, -0.085) * uT).xyz;
                    vec3 _b = texture2D(uRip, _p.yx * vec2(0.17, 0.31) + vec2(-0.13, 0.021) * uT).xyz;
                    gRip = ((_a.xy - 0.5) + (_b.yx - 0.5)) * mix(1.0, 0.45, _far) * (1.0 + 0.8 * uRainAmount);
                    float _deep = smoothstep(0.05, 1.05, vDepth);
                    vec3 _col = mix(vec3(0.095, 0.150, 0.105), vec3(0.012, 0.055, 0.052), _deep);
                    vec2 _mu = vec2((_p.x + 53.4) / 10.8, (_p.y + 160.0) / 320.0);
                    float _mask = (abs(_p.y) < 160.0) ? texture2D(uMask, _mu).r : 0.0;
                    float _cell = smoothstep(0.42, 0.95, texture2D(uRip, _p * vec2(0.62, 0.40) + vec2(0.0, -0.29) * uT + gRip * 0.16).z);
                    float _edge = (1.0 - smoothstep(0.0, 0.16, vDepth + (_b.z - 0.5) * 0.08 + 0.025 * sin(uT * 1.3 + _p.y * 1.7)));
                    float _patch = smoothstep(0.06, 0.34, gRip.x + gRip.y);      // kopuk obek obek gorunur, ag gibi yayilmaz
                    gFoam = clamp(_edge * (0.10 + 0.45 * _cell * _patch) + _mask * (0.12 + 0.75 * _cell * (0.35 + 0.65 * _patch)), 0.0, 0.80);
                    diffuseColor.rgb = mix(_col, vec3(0.80, 0.86, 0.87), gFoam);
                    diffuseColor.a = max(mix(0.30, 0.90, _deep), gFoam) * smoothstep(-0.02, 0.05, vDepth);
                `)
                .replace('#include <normal_fragment_maps>', `
                    vec3 _wn = normalize(vec3(-gRip.x * 0.30, 1.0, -gRip.y * 0.30));
                    normal = normalize((viewMatrix * vec4(_wn, 0.0)).xyz);
                `)
                .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.85, gFoam);')
                .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `
                    float _fr = 0.02 + 0.98 * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 5.0);
                    #if !defined( USE_ENVMAP ) && defined( USE_FOG )
                        outgoingLight = mix(outgoingLight, fogColor, _fr * 0.75);
                    #endif
                    gl_FragColor = vec4( outgoingLight, clamp(diffuseColor.a + _fr * 0.7 * smoothstep(0.0, 0.1, vDepth), 0.0, 1.0) );
                `);
        };
        return m;
    }

    // Kiyi bitkileri: ot obekleri, sazlar ve calilar (her tur tek cizim)
    function _buildBankPlants() {
        let seed = 11;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        const tufts = [], reeds = [], bushes = [];
        for (let z = -158; z < 158; z += 0.62) {
            if (_bridgeNear(z) > 0.12) continue;
            for (const side of [-1, 1]) {
                const w = _shoreW(z, side), room = 5.35 - w;
                const clump = 0.5 + 0.5 * Math.sin(z * 0.33 + side * 1.7) * Math.sin(z * 0.121 + side);
                if (room > 0.45 && rnd() < 0.30 + 0.45 * clump) {
                    const dx = w + 0.28 + rnd() * (room - 0.28);
                    tufts.push([side * dx, z + rnd() * 0.5, 0.45 + rnd() * 0.45]);
                }
                if (clump > 0.60 && rnd() < 0.62) reeds.push([side * (w - 0.30 + rnd() * 0.60), z + rnd() * 0.6, 0.75 + rnd() * 0.45]);
                if (room > 1.0 && rnd() < 0.055) bushes.push([side * (5.0 - rnd() * 0.25), z, 0.42 + rnd() * 0.25]);
            }
        }
        const d = new THREE.Object3D(), tint = new THREE.Color();
        const plant = (list, map, snowMap, w, h, label, col, sway = 0) => {
            const geo = new THREE.PlaneGeometry(w, h);
            geo.translate(0, h * 0.46, 0);
            const nr = geo.attributes.normal;                                  // isik yukaridan gelsin: iki yuz de ayni parlaklikta
            for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
            const mat = registerSnowMaterial(new THREE.MeshStandardMaterial({ map, alphaTest: 0.40, side: THREE.DoubleSide, roughness: 0.92 }),
                { label, snowMap, snowColor: 0xf2f7fc, snowBlend: 0.55, snowRoughness: 0.95 });
            if (sway > 0) {
                mat.customProgramCacheKey = () => 'stream_reed_wind_' + sway.toFixed(2);
                mat.onBeforeCompile = sh => {
                    sh.uniforms.uWindT = windUniform;
                    sh.vertexShader = sh.vertexShader
                        .replace('#include <common>', '#include <common>\nuniform float uWindT;')
                        .replace('#include <begin_vertex>', `
                            #include <begin_vertex>
                            float _tip = clamp(uv.y, 0.0, 1.0);
                            vec4 _wBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                            float _ph = uWindT * 2.1 + _wBase.z * 0.32 + _wBase.x * 0.5;
                            transformed.x += sin(_ph) * ${sway.toFixed(3)} * _tip * _tip;
                            transformed.z += cos(_ph * 0.8) * ${(sway * 0.6).toFixed(3)} * _tip * _tip;
                        `);
                };
            }
            const im = new THREE.InstancedMesh(geo, mat, list.length * 2);
            list.forEach(([dx, z, s], i) => {
                const yaw = rnd() * 3.14, sh = col[3] * (0.85 + rnd() * 0.3);
                tint.setRGB(col[0] * sh, col[1] * sh, col[2] * sh);
                for (let k = 0; k < 2; k++) {
                    d.position.set(STREAM_X + dx, Math.max(WATER_Y - 0.12, _bedY(dx, z)) - 0.02, z);
                    d.rotation.set(0, yaw + k * 1.57, 0);
                    d.scale.set(s, s * (0.9 + (i % 4) * 0.07), s);
                    d.updateMatrix();
                    im.setMatrixAt(i * 2 + k, d.matrix);
                    im.setColorAt(i * 2 + k, tint);
                }
            });
            im.receiveShadow = true;
            scene.add(im);
        };
        plant(tufts, Tex.grassTuft, Tex.grassTuftSnow, 0.95, 0.72, 'streamTuftMat (Dere Kıyısı Otları)', [1.0, 1.05, 0.80, 1.05], 0.05);
        plant(reeds, Tex.reeds, Tex.reedsSnow, 0.95, 1.55, 'streamReedMat (Sazlar)', [1, 1, 1, 1], 0.16);
        plant(bushes, Tex.bushCluster, Tex.bushSnow, 1.95, 1.38, 'streamBushMat (Dere Çalıları)', [1, 1, 0.9, 1], 0.0);
    }

    function _makeIceTex() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 512;
        const ctx = c.getContext('2d');
        const g = ctx.createLinearGradient(0, 0, 256, 0);
        g.addColorStop(0.0, '#d8e7f4');
        g.addColorStop(0.18, '#a6c8e2');
        g.addColorStop(0.50, '#72a2c7');
        g.addColorStop(0.82, '#a6c8e2');
        g.addColorStop(1.0, '#d8e7f4');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 512);

        for (let i = 0; i < 95; i++) {
            const x = Math.random() * 256, y = Math.random() * 512, r = 10 + Math.random() * 32;
            const fg = ctx.createRadialGradient(x, y, 2, x, y, r);
            fg.addColorStop(0, 'rgba(240,248,255,0.46)');
            fg.addColorStop(1, 'rgba(240,248,255,0)');
            ctx.fillStyle = fg;
            ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(242,250,255,0.68)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 42; i++) {
            let x = 18 + Math.random() * 220, y = Math.random() * 512;
            ctx.beginPath(); ctx.moveTo(x, y);
            for (let s = 0; s < 5; s++) {
                x += (Math.random() - 0.5) * 42;
                y += (Math.random() - 0.5) * 42;
                ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(1, 42);
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 4;
        return t;
    }

    function build() {
        if (typeof scene === 'undefined' || !scene) return;
        const zMin = -340, zMax = 340;

        const rows = _rowsZ(zMin, zMax);

        // 1. Yatak + kiyi (cakil) ve rihtim duvarlari (kesme tas)
        const bedMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: _makePebbleTex(), vertexColors: true, roughness: 0.90, metalness: 0.0
        }), {
            label: 'streamBedMat (Dere Yatağı & Çakıl Kıyı → Karlı)',
            snowMap: Tex.snowParkGrass || null, snowVertexColors: false,
            snowColor: 0xe6eef6, snowBlend: 0.8, snowRoughness: 0.95
        });
        const bedMesh = new THREE.Mesh(_buildBedGeometry(rows), bedMat);
        bedMesh.name = 'Stream_Channel_Bed';
        bedMesh.receiveShadow = true;
        scene.add(bedMesh);

        const wallMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: Tex.ashlar, bumpMap: Tex.ashlarBump, bumpScale: 0.05, vertexColors: true, color: 0xb9b4a8, roughness: 0.90
        }), {
            label: 'streamWallMat (Rıhtım Duvarı → Kırağılı)',
            snowColor: 0xd2deea, snowBlend: 0.45, snowRoughness: 0.92
        });
        const wallMesh = new THREE.Mesh(_mergeLocalGeosColored([_buildWallGeometry(rows, -1), _buildWallGeometry(rows, 1)]), wallMat);
        wallMesh.name = 'Stream_Quay_Walls';
        wallMesh.receiveShadow = true;
        scene.add(wallMesh);

        // 2. River Boulders (both submerged riverbed stones AND emergent wet rocks breaking the water!)
        const rockGeo = new THREE.IcosahedronGeometry(0.62, 1);
        const rp = rockGeo.attributes.position;
        for (let i = 0; i < rp.count; i++) {
            const vx = rp.getX(i), vy = rp.getY(i), vz = rp.getZ(i);
            const w = 0.80 + 0.28 * Math.sin(vx * 3.7 + vz * 2.9 + vy * 2.1);
            rp.setXYZ(i, vx * w, vy * w * 0.68, vz * w);
        }
        rockGeo.computeVertexNormals();
        const rockMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: Tex.mountainRock || null,
            color: 0x6f7276,
            roughness: 0.78,
            metalness: 0.06
        }), {
            label: 'streamRockMat (Dere Kayaları)',
            snowColor: 0xd0deec, snowBlend: 0.48, snowRoughness: 0.90
        });
        const boulderSpots = [];
        const isUnderAnyBridge = z => BRIDGE_ZS.some(bz => Math.abs(z - bz) < 7.0) || Math.abs(z + 48) < 4.5;
        for (let z = -150; z <= 150; z += 4.6) {
            if (isUnderAnyBridge(z)) continue;
            const side = (Math.floor(z * 1.7) % 2 === 0) ? 1 : -1;
            // Emergent shoreline boulder poking just above waterline (y = -0.58)
            boulderSpots.push({
                x: STREAM_X + side * (_shoreW(z, side) - 0.45 - ((Math.abs(z * 13) % 10) * 0.05)),
                y: -0.74,
                wet: true,
                z: z + Math.sin(z) * 1.2,
                sx: 1.05 + (Math.abs(z * 7) % 10) * 0.08,
                sy: 0.85 + (Math.abs(z * 3) % 10) * 0.05,
                sz: 1.05 + (Math.abs(z * 11) % 10) * 0.08
            });
            // Occasional mid-stream stepping boulder breaking the current
            if (Math.abs(Math.floor(z)) % 3 === 0) {
                boulderSpots.push({
                    x: STREAM_X + Math.sin(z * 0.73) * 1.9,
                    y: -0.80,
                    wet: true,
                    z: z + 1.8,
                    sx: 0.95 + (Math.abs(z * 5) % 10) * 0.06,
                    sy: 0.75,
                    sz: 0.90 + (Math.abs(z * 9) % 10) * 0.06
                });
            }
            // Deeper submerged cobble visible through translucent water
            boulderSpots.push({
                x: STREAM_X - side * (1.6 + ((Math.abs(z * 5) % 10) * 0.14)),
                y: -1.50,
                z: z - 1.2,
                sx: 0.85, sy: 0.52, sz: 0.90
            });
        }
        // Kuru kiyiya serpilmis kucuk taslar
        for (let z = -156; z <= 156; z += 1.9) {
            if (_bridgeNear(z) > 0.3) continue;
            const side = Math.sin(z * 12.9) > 0 ? 1 : -1, w = _shoreW(z, side), dx = w + 0.05 + Math.abs(Math.sin(z * 7.7)) * Math.max(0.1, 4.9 - w);
            const s = 0.16 + Math.abs(Math.sin(z * 3.3)) * 0.30;
            boulderSpots.push({ x: STREAM_X + side * dx, y: _bedY(side * dx, z) + s * 0.12, z, sx: s * 1.2, sy: s, sz: s });
        }
        const rockIM = new THREE.InstancedMesh(rockGeo, rockMat, boulderSpots.length);
        const dummy = new THREE.Object3D();
        boulderSpots.forEach((b, i) => {
            dummy.position.set(b.x, b.y, b.z);
            dummy.rotation.set((i % 3) * 0.14, (i * 1.7) % 6.28, (i % 2) * 0.12);
            dummy.scale.set(b.sx, b.sy, b.sz);
            dummy.updateMatrix();
            rockIM.setMatrixAt(i, dummy.matrix);
        });
        rockIM.instanceMatrix.needsUpdate = true;
        rockIM.receiveShadow = true;
        scene.add(rockIM);

        // 3. Akan su (tek yuzey) + kis buzu; ikisi de kivrimli kiyi cizgisini izler
        const surfGeo = _stripGeo(rows, z => {
            const wl = _shoreW(z, -1) + 0.22, wr = _shoreW(z, 1) + 0.22;
            return [-wl, -wl * 0.9, -wl * 0.75, -wl * 0.45, 0, wr * 0.45, wr * 0.75, wr * 0.9, wr].map(x => ({ x, y: 0, a: WATER_Y - _bedY(x, z) }));
        }, (p, z) => [(p.x + 5.4) / 10.8, (z - zMin) / (zMax - zMin)]);
        waterMesh = new THREE.Mesh(surfGeo, _makeWaterMaterial(boulderSpots.filter(b => b.wet)));
        waterMesh.name = 'Stream_Water_Surface';
        waterMesh.position.y = WATER_Y;
        waterMesh.receiveShadow = true;
        waterMesh.renderOrder = 2;
        scene.add(waterMesh);

        _buildBankPlants();

        iceMesh = new THREE.Mesh(surfGeo, new THREE.MeshStandardMaterial({
            map: _makeIceTex(),
            bumpMap: Tex.snowBump || null,
            bumpScale: 0.09,
            color: 0xdcecf8,
            roughness: 0.22,
            metalness: 0.08,
            envMapIntensity: 1.38,
            transparent: true,
            opacity: 0.86
        }));
        iceMesh.name = 'Stream_Winter_Ice';
        iceMesh.position.y = WATER_Y + 0.02;
        iceMesh.receiveShadow = true;
        iceMesh.visible = false;
        scene.add(iceMesh);

        // 4. 4 Architectural Arch Bridges (z = -96, 0, 48, 96) + Continuous Bank Guardrails (Merged: 2 DC!)
        const stoneMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: Tex.ashlar,
            color: 0xc4bfb3,
            roughness: 0.88,
            metalness: 0.04
        }), {
            label: 'streamStoneMat (Köprü Kemerleri & Rıhtım Duvarı)',
            snowColor: 0xdfe9f3, snowBlend: 0.56, snowRoughness: 0.92
        });
        const railMat = new THREE.MeshStandardMaterial({
            color: 0x2c3540,
            metalness: 0.72,
            roughness: 0.36
        });

        const stoneParts = [];
        const railParts = [];
        const addStone = (w, h, d, x, y, z, rz = 0) => {
            const g = new THREE.BoxGeometry(w, h, d);
            if (rz) g.rotateZ(rz);
            g.translate(x, y, z);
            stoneParts.push(g);
        };
        const addRail = (w, h, d, x, y, z) => {
            const g = new THREE.BoxGeometry(w, h, d);
            g.translate(x, y, z);
            railParts.push(g);
        };

        const archSegs = 8;
        BRIDGE_ZS.forEach(bz => {
            // Solid bridge deck belly (top at y = 0.02, flush under E-W road at y = 0.036)
            addStone(12.8, 0.36, 12.6, STREAM_X, -0.16, bz);
            // Stone abutments anchored into deep riverbed
            addStone(1.1, 2.05, 13.0, STREAM_X - 5.75, -0.95, bz);
            addStone(1.1, 2.05, 13.0, STREAM_X + 5.75, -0.95, bz);

            [-6.12, 6.12].forEach(zOff => {
                addStone(12.6, 0.34, 0.42, STREAM_X, 0.21, bz + zOff);
                addRail(12.4, 0.075, 0.08, STREAM_X, 1.06, bz + zOff);
                addRail(12.4, 0.055, 0.06, STREAM_X, 0.68, bz + zOff);
                for (let px = -5.8; px <= 5.81; px += 1.93) {
                    addRail(0.085, 0.72, 0.085, STREAM_X + px, 0.72, bz + zOff);
                }
                for (let s = 0; s < archSegs; s++) {
                    const t0 = s / archSegs, t1 = (s + 1) / archSegs;
                    const a0 = Math.PI * (0.14 + 0.72 * t0);
                    const a1 = Math.PI * (0.14 + 0.72 * t1);
                    const x0 = Math.cos(a0) * 5.25, y0 = -1.45 + Math.sin(a0) * 1.22;
                    const x1 = Math.cos(a1) * 5.25, y1 = -1.45 + Math.sin(a1) * 1.22;
                    const len = Math.hypot(x1 - x0, y1 - y0) + 0.08;
                    const ang = Math.atan2(y1 - y0, x1 - x0);
                    addStone(len, 0.28, 0.44, STREAM_X + (x0 + x1) * 0.5, (y0 + y1) * 0.5, bz + zOff, ang);
                }
                addAABBCollider(STREAM_X, bz + zOff, 12.2, 0.52, 1.2, false, true);
            });
        });

        // Sehir ici + kuzey/guney nehir uclari: kesintisiz tas rihtim, metal korkuluk ve carpisma korumasi
        const citySegments = [
            { z0: -160.0, z1: -102.2 }, // Kuzey nehir ucu korkulugu (kopruden vadiye kadar)
            { z0:  -90.0, z1:  -50.6 },
            { z0:  -45.4, z1:   -6.0 },
            { z0:    6.0, z1:   42.0 },
            { z0:   54.0, z1:   90.0 },
            { z0:  102.2, z1:  160.0 }  // Guney nehir ucu korkulugu (kopruden vadiye kadar)
        ];
        citySegments.forEach(seg => {
            const len = seg.z1 - seg.z0;
            const cz = (seg.z0 + seg.z1) * 0.5;
            [-5.92, 5.92].forEach(xOff => {
                const bx = STREAM_X + xOff;
                addStone(0.46, 0.34, len, bx, 0.22, cz);
                addRail(0.075, 0.075, len, bx, 1.06, cz);
                addRail(0.055, 0.055, len, bx, 0.68, cz);
                const postCount = Math.max(2, Math.round(len / 3.0));
                for (let p = 0; p <= postCount; p++) {
                    const pz = seg.z0 + (p / postCount) * len;
                    addRail(0.08, 0.72, 0.08, bx, 0.72, pz);
                }
                addAABBCollider(bx, cz, 0.65, len, 1.2, false, true);
            });
        });

        if (stoneParts.length && typeof _mergeLocalGeos === 'function') {
            const stoneMesh = new THREE.Mesh(worldBoxUV(_mergeLocalGeos(stoneParts), 1 / 2.4, 1 / 1.2), stoneMat);
            stoneMesh.name = 'Stream_Bridges_QuayStone';
            stoneMesh.castShadow = true;
            stoneMesh.receiveShadow = true;
            scene.add(stoneMesh);
        }
        if (railParts.length && typeof _mergeLocalGeos === 'function') {
            const railMesh = new THREE.Mesh(_mergeLocalGeos(railParts), railMat);
            railMesh.name = 'Stream_Guardrails';
            railMesh.castShadow = true;
            if (typeof detailShadowMeshes !== 'undefined') detailShadowMeshes.push(railMesh);
            scene.add(railMesh);
        }

        syncWeather(typeof state !== 'undefined' && state.weather === 2);
    }

    function syncWeather(isSnow) {
        if (waterMesh) waterMesh.visible = !isSnow;
        if (iceMesh) iceMesh.visible = !!isSnow;
    }

    function update(dt) {
        windUniform.value = (windUniform.value + dt) % 2000;
        if (waterMesh && waterMesh.visible) waterUniforms.uT.value = (waterUniforms.uT.value + dt) % 2000;
    }

    return { build, syncWeather, update };
})();
