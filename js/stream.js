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
    let foamMesh = null;
    let iceMesh = null;
    let waterTex = null;
    let waterBump = null;
    let foamTex = null;

    function _makeBedTex() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 512;
        const ctx = c.getContext('2d');
        // Left/right edges = cut stone quay wall; center = dark wet river pebbles
        const bg = ctx.createLinearGradient(0, 0, 512, 0);
        bg.addColorStop(0.00, '#8c8a84');
        bg.addColorStop(0.18, '#6d6b66');
        bg.addColorStop(0.30, '#3e423b');
        bg.addColorStop(0.50, '#2a3236');
        bg.addColorStop(0.70, '#3e423b');
        bg.addColorStop(0.82, '#6d6b66');
        bg.addColorStop(1.00, '#8c8a84');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 512, 512);

        // Masonry stone blocks on left & right embankments
        ctx.strokeStyle = 'rgba(32,34,36,0.45)';
        ctx.lineWidth = 2;
        for (let y = 0; y < 512; y += 24) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(118, y); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(394, y); ctx.lineTo(512, y); ctx.stroke();
        }
        // Wet river pebbles & mossy cobbles along bed
        for (let i = 0; i < 2400; i++) {
            const x = 95 + Math.random() * 322;
            const y = Math.random() * 512;
            const rx = 3 + Math.random() * 9, ry = 2 + Math.random() * 6;
            const v = 36 + Math.floor(Math.random() * 62);
            const moss = Math.random() < 0.16;
            ctx.fillStyle = moss
                ? `rgba(${v - 10},${v + 16},${v - 8},0.55)`
                : `rgba(${v + 10},${v + 6},${v},0.68)`;
            ctx.beginPath();
            ctx.ellipse(x, y, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
            ctx.fill();
        }
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(1, 68);
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 4;
        return t;
    }

    function _makeWaterTextures() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 512;
        const ctx = c.getContext('2d');
        // Clear blue-turquoise mountain stream (shallow translucent banks -> deep sapphire center)
        const g = ctx.createLinearGradient(0, 0, 256, 0);
        g.addColorStop(0.00, '#4ea3bd');
        g.addColorStop(0.14, '#247fa6');
        g.addColorStop(0.50, '#135782');
        g.addColorStop(0.86, '#247fa6');
        g.addColorStop(1.00, '#4ea3bd');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 512);

        const bc = document.createElement('canvas');
        bc.width = 256; bc.height = 512;
        const bctx = bc.getContext('2d');
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, 256, 512);

        // Directional current ripples & specular water wavelets
        for (let i = 0; i < 320; i++) {
            const x = 10 + Math.random() * 236;
            const y = Math.random() * 512;
            const len = 18 + Math.random() * 64;
            const w = 1.4 + Math.random() * 3.0;
            const bright = Math.random() < 0.34;
            ctx.strokeStyle = bright ? 'rgba(185,232,250,0.28)' : 'rgba(12,56,92,0.22)';
            ctx.lineWidth = w;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + (Math.random() - 0.5) * 10, y + len * 0.5, x + (Math.random() - 0.5) * 6, y + len);
            ctx.stroke();

            const bv = bright ? 196 : 68;
            bctx.strokeStyle = `rgba(${bv},${bv},${bv},0.55)`;
            bctx.lineWidth = w + 1.8;
            bctx.beginPath();
            bctx.moveTo(x, y);
            bctx.lineTo(x + (Math.random() - 0.5) * 8, y + len);
            bctx.stroke();
        }

        // Secondary flowing foam & shoreline whitewater layer
        const fc = document.createElement('canvas');
        fc.width = 256; fc.height = 512;
        const fctx = fc.getContext('2d');
        fctx.clearRect(0, 0, 256, 512);
        // Soft frothy edge along both stone banks
        const edgeL = fctx.createLinearGradient(0, 0, 28, 0);
        edgeL.addColorStop(0.0, 'rgba(235,248,255,0.52)');
        edgeL.addColorStop(1.0, 'rgba(235,248,255,0.0)');
        fctx.fillStyle = edgeL; fctx.fillRect(0, 0, 28, 512);
        const edgeR = fctx.createLinearGradient(256, 0, 228, 0);
        edgeR.addColorStop(0.0, 'rgba(235,248,255,0.52)');
        edgeR.addColorStop(1.0, 'rgba(235,248,255,0.0)');
        fctx.fillStyle = edgeR; fctx.fillRect(228, 0, 28, 512);
        // Flowing whitewater foam ribbons
        for (let i = 0; i < 110; i++) {
            const x = 18 + Math.random() * 220;
            const y = Math.random() * 512;
            const len = 14 + Math.random() * 44;
            fctx.strokeStyle = `rgba(238,248,255,${(0.16 + Math.random() * 0.28).toFixed(2)})`;
            fctx.lineWidth = 1.2 + Math.random() * 2.2;
            fctx.lineCap = 'round';
            fctx.beginPath();
            fctx.moveTo(x, y);
            fctx.lineTo(x + (Math.random() - 0.5) * 7, y + len);
            fctx.stroke();
        }

        const map = new THREE.CanvasTexture(c);
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.repeat.set(1, 44);
        map.encoding = THREE.sRGBEncoding;
        map.anisotropy = 8;

        const bump = new THREE.CanvasTexture(bc);
        bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
        bump.repeat.set(1, 44);
        bump.anisotropy = 8;

        const foam = new THREE.CanvasTexture(fc);
        foam.wrapS = foam.wrapT = THREE.RepeatWrapping;
        foam.repeat.set(1, 36);
        foam.encoding = THREE.sRGBEncoding;
        foam.anisotropy = 8;

        return { map, bump, foam };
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

    // Build deep 3D stone-walled riverbed (y = +0.24 down to -2.15m; dips under bridge decks so ZERO road lip!)
    function _buildChannelGeometry(zMin, zMax, segsZ) {
        const prof = [
            [-6.10,  0.22, 0.94],
            [-5.60,  0.22, 0.90],
            [-5.42, -0.64, 0.66],
            [-4.25, -1.42, 0.48],
            [-2.20, -2.05, 0.34],
            [ 0.00, -2.15, 0.28],
            [ 2.20, -2.05, 0.34],
            [ 4.25, -1.42, 0.48],
            [ 5.42, -0.64, 0.66],
            [ 5.60,  0.22, 0.90],
            [ 6.10,  0.22, 0.94]
        ];
        const cols = prof.length;
        const rows = segsZ + 1;
        const positions = new Float32Array(rows * cols * 3);
        const colors = new Float32Array(rows * cols * 3);
        const uvs = new Float32Array(rows * cols * 2);
        const indices = [];

        const isBridgeZ = wz => BRIDGE_ZS.some(bz => Math.abs(wz - bz) < 6.5);

        for (let r = 0; r < rows; r++) {
            const tz = r / segsZ;
            const wz = zMin + tz * (zMax - zMin);
            const underBridge = isBridgeZ(wz);
            for (let c = 0; c < cols; c++) {
                const idx = r * cols + c;
                const px = prof[c][0];
                let py = prof[c][1];
                // Drop upper stone lip cleanly beneath bridge road decks (fixes cross-road curb bar!)
                if (underBridge && py > -0.20) {
                    py = -0.22;
                } else if (py < -0.7) {
                    py += Math.sin(wz * 0.26 + px * 1.3) * 0.11 + Math.cos(wz * 0.58 - px * 0.85) * 0.06;
                }
                positions[idx * 3]     = STREAM_X + px;
                positions[idx * 3 + 1] = py;
                positions[idx * 3 + 2] = wz;

                const sh = prof[c][2] * (underBridge && py < 0 ? 0.72 : 1.0);
                colors[idx * 3]     = sh;
                colors[idx * 3 + 1] = sh * (py < -1.0 ? 0.98 : 1.0);
                colors[idx * 3 + 2] = sh * (py < -1.0 ? 0.95 : 1.0);

                uvs[idx * 2]     = c / (cols - 1);
                uvs[idx * 2 + 1] = tz;
            }
        }
        for (let r = 0; r < segsZ; r++) {
            for (let c = 0; c < cols - 1; c++) {
                const a = r * cols + c;
                const b = a + 1;
                const d = (r + 1) * cols + c;
                const e = d + 1;
                indices.push(a, d, b, b, d, e);
            }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
    }

    function build() {
        if (typeof scene === 'undefined' || !scene) return;
        const zMin = -340, zMax = 340;

        // 1. Deep 3D Stone-Walled Riverbed (1 DC)
        const bedMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: _makeBedTex(),
            vertexColors: true,
            roughness: 0.92,
            metalness: 0.03
        }), {
            label: 'streamBedMat (Dere Yatağı & Taş Duvar → Kışta Kırağılı)',
            snowColor: 0xc2d2e2, snowBlend: 0.34, snowRoughness: 0.92
        });
        const bedMesh = new THREE.Mesh(_buildChannelGeometry(zMin, zMax, 190), bedMat);
        bedMesh.name = 'Stream_Channel_Bed';
        bedMesh.receiveShadow = true;
        scene.add(bedMesh);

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
                x: STREAM_X + side * (3.55 + ((Math.abs(z * 13) % 10) * 0.12)),
                y: -0.78,
                z: z + Math.sin(z) * 1.2,
                sx: 1.05 + (Math.abs(z * 7) % 10) * 0.08,
                sy: 0.85 + (Math.abs(z * 3) % 10) * 0.05,
                sz: 1.05 + (Math.abs(z * 11) % 10) * 0.08
            });
            // Occasional mid-stream stepping boulder breaking the current
            if (Math.abs(Math.floor(z)) % 3 === 0) {
                boulderSpots.push({
                    x: STREAM_X + Math.sin(z * 0.73) * 1.9,
                    y: -0.86,
                    z: z + 1.8,
                    sx: 0.95 + (Math.abs(z * 5) % 10) * 0.06,
                    sy: 0.75,
                    sz: 0.90 + (Math.abs(z * 9) % 10) * 0.06
                });
            }
            // Deeper submerged cobble visible through translucent water
            boulderSpots.push({
                x: STREAM_X - side * (1.6 + ((Math.abs(z * 5) % 10) * 0.14)),
                y: -1.72,
                z: z - 1.2,
                sx: 0.85, sy: 0.52, sz: 0.90
            });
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

        // 3. Clear Flowing Mountain Stream (2 animated layers: glossy blue water + surface foam) + Winter Ice
        const wTexSet = _makeWaterTextures();
        waterTex = wTexSet.map;
        waterBump = wTexSet.bump;
        foamTex = wTexSet.foam;
        const surfGeo = new THREE.PlaneGeometry(10.8, zMax - zMin, 1, 1);
        surfGeo.rotateX(-Math.PI / 2);

        waterMesh = new THREE.Mesh(surfGeo, new THREE.MeshStandardMaterial({
            map: waterTex,
            bumpMap: waterBump,
            bumpScale: 0.075,
            color: 0xaadcf2,
            roughness: 0.09,
            metalness: 0.18,
            envMapIntensity: 1.75,
            transparent: true,
            opacity: 0.80,
            depthWrite: false
        }));
        waterMesh.name = 'Stream_Water_Surface';
        waterMesh.position.set(STREAM_X, -0.58, 0);
        waterMesh.receiveShadow = true;
        waterMesh.renderOrder = 2;
        scene.add(waterMesh);

        foamMesh = new THREE.Mesh(surfGeo, new THREE.MeshBasicMaterial({
            map: foamTex,
            color: 0xeaf6ff,
            transparent: true,
            opacity: 0.62,
            depthWrite: false
        }));
        foamMesh.name = 'Stream_Water_Foam';
        foamMesh.position.set(STREAM_X, -0.555, 0);
        foamMesh.renderOrder = 3;
        scene.add(foamMesh);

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
        iceMesh.position.set(STREAM_X, -0.56, 0);
        iceMesh.receiveShadow = true;
        iceMesh.visible = false;
        scene.add(iceMesh);

        // 4. 4 Architectural Arch Bridges (z = -96, 0, 48, 96) + Continuous Bank Guardrails (Merged: 2 DC!)
        const stoneMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: Tex.sidewalk || null,
            color: 0xa2a5aa,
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
            const stoneMesh = new THREE.Mesh(_mergeLocalGeos(stoneParts), stoneMat);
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
        if (foamMesh) foamMesh.visible = !isSnow;
        if (iceMesh) iceMesh.visible = !!isSnow;
    }

    function update(dt) {
        if (!waterMesh || !waterMesh.visible || !waterTex) return;
        waterTex.offset.y = (waterTex.offset.y - dt * 0.28) % 1.0;
        if (waterBump) waterBump.offset.y = (waterBump.offset.y - dt * 0.21) % 1.0;
        if (foamTex) foamTex.offset.y = (foamTex.offset.y - dt * 0.36) % 1.0;
    }

    return { build, syncWeather, update };
})();
