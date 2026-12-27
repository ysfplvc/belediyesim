/*
 * Tepe ikaz lambalari: aracin ustundeki her mercekte donen cift yonlu isik huzmesi + kameraya donunce parlayan hale.
 * PointLight yoktur, yere isik cizilmez. Yalnizca kullanilan aracta ve ikaz acikken cizilir (mercek basina 2 cizim).
 */
const RoofBeacons = (() => {
    const SPIN = 7.2;                                       // rad/sn: huzme kameradan saniyede ~2,3 kez gecer
    // [bagli oldugu parca (yoksa govde), x, y, z, renk (yoksa amber)] arac govdesi olculeriyle
    const HEADS = {
        garbage: [[null, -0.38, 3.085, 2.50], [null, 0.38, 3.085, 2.50], ['Beacon_Light', 0, 3.21, -2.66]],
        sweeper: [['Beacon_Light_Front', 0, 3.15, 0.14], ['Beacon_Light_Rear', 0, 3.13, -2.40]],
        snowplow: [[null, -0.50, 3.10, 2.98], [null, 0.50, 3.10, 2.98], [null, -0.95, 2.78, -2.83], [null, 0.95, 2.78, -2.83]],
        asphalt: [[null, -0.39, 3.06, 2.50], [null, 0.39, 3.06, 2.50], [null, -0.95, 2.69, -2.86], [null, 0.95, 2.69, -2.86]],
        bucket: [[null, -0.39, 3.06, 2.50], [null, 0.39, 3.06, 2.50], ['Bucket_Turret', 0.46, 2.75, -0.05]],
        fire: [[null, 0.80, 3.03, 2.35, 'blue'], [null, -0.80, 3.03, 2.35, 'red'], [null, 1.09, 2.12, -3.40, 'blue'], [null, -1.09, 2.12, -3.40, 'red']],
        tow: [[null, -0.50, 3.03, 2.45], [null, 0.50, 3.03, 2.45], [null, -0.95, 2.05, 1.14], [null, 0.95, 2.05, 1.14]]
    };
    const TINT = { amber: [1, 0.55, 0.08], blue: [0.10, 0.32, 1], red: [1, 0.07, 0.05] };
    const rigs = {};
    const beamGeos = {}, flareMats = {};
    let beamMat = null, clock = 0;
    const _p = new THREE.Vector3(), _m = new THREE.Matrix4();

    // Iki zit yonde yatay + dikey yelpaze; parlaklik kose renginde (merkez parlak, uc ve kenarlar siyah = gorunmez)
    function makeBeam(tint) {
        const R = [[0.05, 1.0], [0.45, 0.50], [1.2, 0.17], [2.6, 0]], pos = [], col = [], idx = [];
        for (const dir of [1, -1]) for (const [ax, spread] of [['h', 0.27], ['v', 0.15]]) {
            const b = pos.length / 3;
            R.forEach(([r, v]) => [-1, 0, 1].forEach(s => {
                const o = s * (0.05 + r * spread);
                pos.push(ax === 'h' ? o : 0, ax === 'v' ? o : 0, dir * r);
                const c = s === 0 ? v : 0;
                col.push(c * tint[0], c * tint[1], c * tint[2]);
            }));
            for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < 2; j++) {
                const a = b + i * 3 + j;
                idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
            }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        geo.setIndex(idx);
        return geo;
    }
    function makeMats() {
        const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
        beamMat = new THREE.MeshBasicMaterial({ ...add, vertexColors: true, side: THREE.DoubleSide });
        const hex = { amber: 0xffa31a, blue: 0x3f7dff, red: 0xff3a2a };
        for (const k in TINT) { beamGeos[k] = makeBeam(TINT[k]); flareMats[k] = new THREE.SpriteMaterial({ ...add, map: Tex.beaconFlare, color: hex[k] }); }
    }

    // Cop kamyonunun kabin ustu lambasi (modelde yalnizca arkada var): siyah taban + iki amber mercek
    function addCabBar(body, lens) {
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.055, 0.22), new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6 }));
        base.position.set(0, 2.985, 2.50);
        const g = new THREE.CylinderGeometry(0.072, 0.088, 0.115, 14);
        base.name = 'Cab_Beacon_Base';
        body.add(base);
        [-0.38, 0.38].forEach(x => {
            const l = new THREE.Mesh(g, lens);
            l.position.set(x, 3.068, 2.50);
            l.name = 'Cab_Beacon_Lens';
            body.add(l);
        });
    }

    /**
     * Mercek malzemesini ayirir: ayni malzemeyi paylasan yan reflektorler ve stop mercekleri ikazla yanmaz.
     * nodes bos ise malzeme zaten yalnizca tepe lambalarinda kullanilir.
     */
    function lensMats(body, matName, nodes) {
        const shared = _collectMatByName(body, matName);
        shared.forEach(m => { m.emissiveIntensity = 0; });
        if (!nodes) return shared;
        const lens = shared[0].clone();
        lens.name = 'Roof_Beacon_Lens';
        nodes.forEach(n => {
            const o = body.getObjectByName(n);
            if (o) o.traverse(c => { if (c.isMesh && shared.includes(c.material)) c.material = lens; });
        });
        return [lens];
    }

    function buildRig(key, body) {
        if (!beamMat) makeMats();
        body.updateMatrixWorld(true);
        return { body, heads: HEADS[key].map(([node, x, y, z, tint = 'amber'], i) => {
            const parent = (node && body.getObjectByName(node)) || body;
            const g = new THREE.Group();
            g.name = 'Roof_Beacon';
            _m.copy(parent.matrixWorld).invert().multiply(body.matrixWorld);
            g.position.set(x, y, z).applyMatrix4(_m);
            const beam = new THREE.Mesh(beamGeos[tint], beamMat), flare = new THREE.Sprite(flareMats[tint]);
            beam.rotation.y = i * 1.15;
            beam.renderOrder = 11; flare.renderOrder = 12;
            g.add(beam, flare);
            parent.add(g);
            return { g, beam, flare, dir: i % 2 ? -1 : 1 };
        }) };
    }

    function update(dt) {
        const key = state.activeVehicle, st = getVehicleStore(key);
        for (const k in rigs) if (k !== key || !state.beaconOn) rigs[k].heads.forEach(h => { h.g.visible = false; });
        if (!HEADS[key] || !st || !st.bodyGroup) return;
        let glow = 0;
        if (state.beaconOn) {
            if (!rigs[key] || rigs[key].body !== st.bodyGroup) rigs[key] = buildRig(key, st.bodyGroup);
            beamMat.opacity = [1.0, 0.85, 0.9][state.timeOfDay] || 1.0;
            rigs[key].heads.forEach(h => {
                h.g.visible = true;
                h.beam.rotation.y = (h.beam.rotation.y + h.dir * SPIN * dt) % (Math.PI * 2);
                // Huzme kameraya donukken hale buyur ve mercek parlar
                h.beam.getWorldDirection(_p);
                const wx = _p.x, wz = _p.z;
                h.g.getWorldPosition(_p);
                const dx = camera.position.x - _p.x, dz = camera.position.z - _p.z, d = Math.hypot(dx, dz) || 1;
                const face = Math.pow(Math.abs((wx * dx + wz * dz) / d), 8);
                h.flare.scale.setScalar(0.25 + (state.timeOfDay === 0 ? 1.35 : 1.05) * face);
                glow = Math.max(glow, face);
            });
        }
        clock += dt;
        if (st.beaconMats) st.beaconMats.forEach(m => {              // itfaiyede mavi ve kirmizi sirayla cakar
            const flash = key !== 'fire' ? 0.9 + 1.9 * glow : ((clock * 2.6 + (m.userData.odd ? 0.5 : 0)) % 1 < 0.5 ? 3.2 : 0.25);
            m.emissiveIntensity = state.beaconOn ? flash : 0;
        });
    }

    return { update, lensMats, addCabBar };
})();
