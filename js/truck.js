/**
 * ============================================================
 * 6. SCULPTED TURKISH MUNICIPAL GARBAGE TRUCK (`Truck_Root`)
 *    ExtrudeGeometry Cab & Sloped Tailgate, Dual Rear Wheels,
 *    Dynamic Hydraulics, Zero Brand Logos / Plates
 * ============================================================
 */
function setupTruckMaterials() {
    truckMats.bodyGreen = new THREE.MeshPhysicalMaterial({
        color: 0x2CA83A, metalness: 0.06, roughness: 0.34, clearcoat: 0.32, clearcoatRoughness: 0.28
    });
    truckMats.bodyGreenDark = new THREE.MeshPhysicalMaterial({
        color: 0x238B30, metalness: 0.06, roughness: 0.38, clearcoat: 0.25, clearcoatRoughness: 0.32
    });
    truckMats.cabWhite = new THREE.MeshPhysicalMaterial({
        color: 0xE8ECEF, metalness: 0.05, roughness: 0.30, clearcoat: 0.35, clearcoatRoughness: 0.22
    });
    truckMats.chassisDark = new THREE.MeshStandardMaterial({
        color: 0x22262B, metalness: 0.35, roughness: 0.65
    });
    truckMats.rubber = new THREE.MeshStandardMaterial({
        color: 0x1B1D20, metalness: 0.05, roughness: 0.86
    });
    truckMats.tireTread = new THREE.MeshStandardMaterial({
        map: Tex.tireTread, metalness: 0.05, roughness: 0.88
    });
    truckMats.alu = new THREE.MeshStandardMaterial({
        color: 0xC2C6CB, metalness: 0.85, roughness: 0.36
    });
    truckMats.grateAlu = new THREE.MeshStandardMaterial({
        map: Tex.grate, metalness: 0.75, roughness: 0.42
    });
    truckMats.chrome = new THREE.MeshStandardMaterial({
        color: 0xE5E8EC, metalness: 1.0, roughness: 0.08
    });
    truckMats.glass = new THREE.MeshStandardMaterial({
        color: 0x18222B, metalness: 0.25, roughness: 0.08, transparent: true, opacity: 0.74
    });
    truckMats.interiorDark = new THREE.MeshStandardMaterial({
        color: 0x1c2026, roughness: 0.90
    });
    truckMats.safetyTape = new THREE.MeshStandardMaterial({
        map: Tex.safetyTape, roughness: 0.35, metalness: 0.1
    });
    truckMats.chevron = new THREE.MeshStandardMaterial({
        map: Tex.chevron, roughness: 0.4
    });
    truckMats.redWhiteStrip = new THREE.MeshStandardMaterial({
        map: Tex.redWhiteStrip, roughness: 0.4
    });
    truckMats.decalBlank = new THREE.MeshStandardMaterial({
        color: 0xe6ece7, roughness: 0.40, metalness: 0.04
    });
    truckMats.lightAmber = new THREE.MeshStandardMaterial({
        color: 0xFF8F00, emissive: 0xFF8F00, emissiveIntensity: 0.85, roughness: 0.25
    });
    truckMats.lightRed = new THREE.MeshStandardMaterial({
        color: 0xD91E18, emissive: 0xD91E18, emissiveIntensity: 0.45, roughness: 0.3
    });
    truckMats.lightWhite = new THREE.MeshStandardMaterial({
        color: 0xFFF4D6, emissive: 0xFFF4D6, emissiveIntensity: 0.9, roughness: 0.2
    });
    truckMats.cavityDark = new THREE.MeshStandardMaterial({
        color: 0x14171b, roughness: 0.95
    });
}

function buildChassis() {
    const g = new THREE.Group();
    g.name = 'Chassis_Body';

    [-0.48, 0.48].forEach(rx => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 5.85), truckMats.chassisDark);
        rail.position.set(rx, 0.76, 0.65);
        rail.castShadow = true;
        g.add(rail);
    });
    [-2.0, -0.4, 1.3, 3.2].forEach(cz => {
        const cm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.20, 0.14), truckMats.chassisDark);
        cm.position.set(0, 0.76, cz);
        g.add(cm);
    });

    const frontAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.0, 10), truckMats.chassisDark);
    frontAxle.rotation.z = Math.PI / 2;
    frontAxle.position.set(0, 0.50, 2.35);
    g.add(frontAxle);

    const rearAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.1, 10), truckMats.chassisDark);
    rearAxle.rotation.z = Math.PI / 2;
    rearAxle.position.set(0, 0.50, -1.25);
    g.add(rearAxle);
    const diff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), truckMats.chassisDark);
    diff.position.set(0, 0.50, -1.25);
    g.add(diff);

    // Fuel Tank with Steel Straps
    const fuelTank = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 1.05), truckMats.chassisDark);
    fuelTank.position.set(-0.86, 0.68, 0.45);
    fuelTank.castShadow = true;
    g.add(fuelTank);
    [0.15, 0.75].forEach(sz => {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.51, 0.05), truckMats.alu);
        strap.position.set(-0.86, 0.68, sz);
        g.add(strap);
    });

    // Twin Compressed Air Tanks
    [0.54, 0.76].forEach(cy => {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.88, 10), truckMats.chassisDark);
        tank.rotation.x = Math.PI / 2;
        tank.position.set(0.80, cy, 0.15);
        g.add(tank);
    });

    const batBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.65), truckMats.chassisDark);
    batBox.position.set(0.84, 0.66, 1.05);
    g.add(batBox);

    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.95, 10), truckMats.alu);
    muffler.rotation.x = Math.PI / 2;
    muffler.position.set(-0.84, 0.64, 1.25);
    g.add(muffler);
    const tailpipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 8), truckMats.alu);
    tailpipe.rotation.z = Math.PI / 4;
    tailpipe.position.set(-0.98, 0.52, 0.85);
    g.add(tailpipe);

    // Dual Horizontal Brushed-Aluminum Side Underrun Cyclist Bars + Amber Reflectors
    [-1.18, 1.18].forEach(sx => {
        [0.44, 0.68].forEach(sy => {
            const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 1.95), truckMats.alu);
            bar.position.set(sx, sy, 0.55);
            g.add(bar);
        });
        [-0.1, 0.55, 1.2].forEach(rz => {
            const ref = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.14), truckMats.lightAmber);
            ref.position.set(sx + (sx > 0 ? 0.03 : -0.03), 0.56, rz);
            g.add(ref);
        });
    });

    // Curved Black Wheel-Arch Fenders & Plain Rubber Mudflaps
    [-1.08, 1.08].forEach(fx => {
        const fTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 1.16), truckMats.chassisDark);
        fTop.position.set(fx, 1.08, -1.25);
        g.add(fTop);
        const fFront = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.07), truckMats.chassisDark);
        fFront.position.set(fx, 0.80, -0.66);
        fFront.rotation.x = -0.22;
        g.add(fFront);
        const fRear = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.07), truckMats.chassisDark);
        fRear.position.set(fx, 0.80, -1.84);
        fRear.rotation.x = 0.22;
        g.add(fRear);
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.035), truckMats.rubber);
        flap.position.set(fx, 0.36, -1.92);
        g.add(flap);
    });

    return g;
}

function buildWheels() {
    const R = 0.50;

    function createMultiPartWheel(isDual) {
        const wg = new THREE.Group();
        const offsets = isDual ? [-0.175, 0.175] : [0];
        offsets.forEach(ox => {
            const tire = new THREE.Mesh(
                new THREE.CylinderGeometry(R, R, 0.29, 20),
                [truckMats.tireTread, truckMats.rubber, truckMats.rubber]
            );
            tire.rotation.z = Math.PI / 2;
            tire.position.x = ox;
            tire.castShadow = true;
            wg.add(tire);

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.31, 16), truckMats.alu);
            rim.rotation.z = Math.PI / 2;
            rim.position.x = ox;
            wg.add(rim);

            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 10), truckMats.chassisDark);
            hub.rotation.z = Math.PI / 2;
            hub.position.x = ox;
            wg.add(hub);
        });

        // 8 Lug Nuts on outer face
        const outerX = isDual ? 0.34 : 0.16;
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 6), truckMats.chrome);
            lug.rotation.z = Math.PI / 2;
            lug.position.set(outerX, Math.sin(a) * 0.18, Math.cos(a) * 0.18);
            wg.add(lug);
        }
        return wg;
    }

    steerPivotFL = new THREE.Group();
    steerPivotFL.name = 'SteerPivot_FL';
    steerPivotFL.position.set(1.06, R, 2.35);
    const wheelFL = createMultiPartWheel(false);
    wheelFL.name = 'Wheel_FL';
    steerPivotFL.add(wheelFL);
    rollingWheels.push(wheelFL);

    steerPivotFR = new THREE.Group();
    steerPivotFR.name = 'SteerPivot_FR';
    steerPivotFR.position.set(-1.06, R, 2.35);
    const wheelFR = createMultiPartWheel(false);
    wheelFR.name = 'Wheel_FR';
    wheelFR.rotation.y = Math.PI;
    steerPivotFR.add(wheelFR);
    rollingWheels.push(wheelFR);

    const wheelRL = createMultiPartWheel(true);
    wheelRL.name = 'Wheel_RL';
    wheelRL.position.set(0.98, R, -1.25);
    rollingWheels.push(wheelRL);

    const wheelRR = createMultiPartWheel(true);
    wheelRR.name = 'Wheel_RR';
    wheelRR.position.set(-0.98, R, -1.25);
    wheelRR.rotation.y = Math.PI;
    rollingWheels.push(wheelRR);

    return { steerPivotFL, steerPivotFR, wheelRL, wheelRR };
}

function buildCab() {
    const g = new THREE.Group();
    g.name = 'Cab_Body';

    // Sculpted Cab-Over Side Profile using ExtrudeGeometry with bevels
    // Shape in 2D (x = Z forward, y = Y up), then rotated around Y by -PI/2 so it extrudes along X
    const cabShape = new THREE.Shape();
    cabShape.moveTo(1.66, 0.90);
    cabShape.lineTo(3.52, 0.90);
    cabShape.quadraticCurveTo(3.64, 1.35, 3.58, 1.92); // Curved front nose
    cabShape.lineTo(3.38, 2.86);                       // Raked windshield slope
    cabShape.quadraticCurveTo(3.30, 3.04, 3.05, 3.06); // Chamfered roof crown
    cabShape.lineTo(1.74, 3.06);
    cabShape.quadraticCurveTo(1.66, 3.04, 1.66, 2.94);
    cabShape.closePath();

    const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
        depth: 2.22,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 2
    });
    // Center extrusion along Z before rotating -PI/2 around Y -> maps shape X to +Z and depth to X
    cabGeo.translate(0, 0, -1.11);
    cabGeo.rotateY(-Math.PI / 2);

    const cabShell = new THREE.Mesh(cabGeo, truckMats.cabWhite);
    cabShell.castShadow = true;
    cabShell.receiveShadow = true;
    g.add(cabShell);

    // Roof Sun Visor
    const visor = new THREE.Mesh(new THREE.BoxGeometry(2.20, 0.14, 0.28), truckMats.chassisDark);
    visor.position.set(0, 2.94, 3.46);
    visor.rotation.x = 0.28;
    g.add(visor);

    // Amber Cab Roof Clearance Markers
    [-0.86, 0, 0.86].forEach(mx => {
        const cm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.08), truckMats.lightAmber);
        cm.position.set(mx, 3.12, 3.22);
        g.add(cm);
    });

    // Dark Interior Silhouette visible behind tinted glass
    const dash = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.36, 0.45), truckMats.interiorDark);
    dash.position.set(0, 2.02, 3.20);
    g.add(dash);
    [-0.56, 0.56].forEach(sx => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.72, 0.36), truckMats.interiorDark);
        seat.position.set(sx, 2.24, 2.25);
        g.add(seat);
    });
    const sWheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 6, 12), truckMats.rubber);
    sWheel.position.set(0.56, 2.22, 2.96);
    sWheel.rotation.x = 0.45;
    g.add(sWheel);

    // Raked Windshield & Black Rubber Gasket
    const wsGasket = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.90, 0.05), truckMats.rubber);
    wsGasket.position.set(0, 2.40, 3.49);
    wsGasket.rotation.x = -0.21;
    g.add(wsGasket);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.80, 0.06), truckMats.glass);
    windshield.position.set(0, 2.40, 3.50);
    windshield.rotation.x = -0.21;
    g.add(windshield);

    // Dual Wipers
    [-0.46, 0.46].forEach(wx => {
        const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.025, 0.03), truckMats.rubber);
        wiper.position.set(wx, 2.04, 3.59);
        wiper.rotation.z = 0.14;
        g.add(wiper);
    });

    // Stepped Side Windows, Door Seams, Handles, Grated Entry Steps, Turn Signals & Multi-Mirror Assemblies
    [-1.19, 1.19].forEach(sx => {
        const dir = sx > 0 ? 1 : -1;
        const swGasket = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.80, 1.18), truckMats.rubber);
        swGasket.position.set(sx, 2.40, 2.62);
        g.add(swGasket);
        const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 1.08), truckMats.glass);
        sideWin.position.set(sx, 2.40, 2.62);
        g.add(sideWin);

        // Door Seam & Handle
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.85, 0.025), truckMats.chassisDark);
        seam.position.set(sx + dir * 0.01, 1.92, 2.02);
        g.add(seam);
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.22), truckMats.chassisDark);
        handle.position.set(sx + dir * 0.02, 1.66, 2.20);
        g.add(handle);

        // Recessed Cab Entry Step with Aluminum Grate
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.56), truckMats.grateAlu);
        step.position.set(sx - dir * 0.02, 0.72, 2.55);
        g.add(step);

        // Amber Side Turn Signal
        const sig = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.14), truckMats.lightAmber);
        sig.position.set(sx + dir * 0.02, 1.24, 3.05);
        g.add(sig);
        hazardLights.push(sig);

        // Tubular Mirror Arms + Main + Wide-Angle + Curb Mirror
        const armTop = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), truckMats.chassisDark);
        armTop.rotation.z = Math.PI / 2;
        armTop.position.set(sx + dir * 0.14, 2.66, 3.22);
        g.add(armTop);
        const armBot = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), truckMats.chassisDark);
        armBot.rotation.z = Math.PI / 2;
        armBot.position.set(sx + dir * 0.14, 2.18, 3.22);
        g.add(armBot);
        const mainMirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.22), truckMats.chassisDark);
        mainMirror.position.set(sx + dir * 0.20, 2.42, 3.26);
        g.add(mainMirror);
        const wideMirror = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.16), truckMats.chassisDark);
        wideMirror.position.set(sx + dir * 0.20, 2.08, 3.26);
        g.add(wideMirror);
    });
    // Right-side curb mirror
    const curbMirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.12), truckMats.chassisDark);
    curbMirror.position.set(-1.28, 2.88, 3.36);
    curbMirror.rotation.z = -0.35;
    g.add(curbMirror);

    // Recessed Dark Radiator Grille with Horizontal Slats (Brand-free)
    const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.64, 0.08), truckMats.chassisDark);
    grilleBg.position.set(0, 1.54, 3.59);
    g.add(grilleBg);
    for (let gy = 1.30; gy <= 1.78; gy += 0.10) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.035, 0.10), truckMats.rubber);
        slat.position.set(0, gy, 3.60);
        g.add(slat);
    }

    // Heavy Wrap-Around Front Bumper (Brandless, no plate number)
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.44, 0.36), truckMats.chassisDark);
    bumper.position.set(0, 0.74, 3.60);
    bumper.castShadow = true;
    g.add(bumper);

    // Recessed Headlights, Turn Signals & Lower Fog Lights
    [-0.86, 0.86].forEach(hx => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.20, 0.08), truckMats.lightWhite);
        hl.position.set(hx, 0.82, 3.77);
        g.add(hl);
        headlights.push(hl);

        const fog = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.07), truckMats.lightWhite);
        fog.position.set(hx * 0.78, 0.62, 3.77);
        g.add(fog);
        headlights.push(fog);

        const hz = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.08), truckMats.lightAmber.clone());
        hz.position.set(hx * 1.24, 0.82, 3.77);
        g.add(hz);
        hazardLights.push(hz);
    });

    return g;
}

function buildCompactorBody() {
    const g = new THREE.Group();
    g.name = 'Compactor_Body';

    const bodyLen = 3.55;
    const bodyZ = -0.325;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.14, bodyLen), truckMats.bodyGreen);
    floor.position.set(0, 1.03, bodyZ);
    floor.castShadow = true;
    floor.receiveShadow = true;
    g.add(floor);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.14, bodyLen), truckMats.bodyGreen);
    roof.position.set(0, 3.10, bodyZ);
    roof.castShadow = true;
    g.add(roof);

    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(2.42, 2.06, 0.14), truckMats.bodyGreen);
    frontWall.position.set(0, 2.06, 1.38);
    frontWall.castShadow = true;
    g.add(frontWall);

    [-1.14, 1.14].forEach(wx => {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.06, bodyLen), truckMats.bodyGreen);
        sideWall.position.set(wx, 2.06, bodyZ);
        sideWall.castShadow = true;
        sideWall.receiveShadow = true;
        g.add(sideWall);

        [-2.04, 1.38].forEach(rz => {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.22, 0.16), truckMats.bodyGreenDark);
            rib.position.set(wx, 2.06, rz);
            g.add(rib);
        });

        const tape = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, bodyLen - 0.1), truckMats.safetyTape);
        tape.position.set(wx + (wx > 0 ? 0.08 : -0.08), 1.14, bodyZ);
        g.add(tape);

        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.025, 1.24, 2.55), truckMats.decalBlank);
        panel.name = wx > 0 ? 'Decal_Panel_L' : 'Decal_Panel_R';
        panel.position.set(wx + (wx > 0 ? 0.075 : -0.075), 2.14, bodyZ);
        g.add(panel);
    });

    // Horizontal Spare Wheel Rack behind Cab Roof
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.26, 14), truckMats.rubber);
    spareTire.position.set(0, 3.24, 1.12);
    g.add(spareTire);

    trashInsideVolume = new THREE.Group();
    trashInsideVolume.name = 'Trash_Inside_Volume';
    g.add(trashInsideVolume);

    packedTrashMesh = new THREE.Mesh(
        new THREE.BoxGeometry(2.04, 1.72, 3.15),
        new THREE.MeshStandardMaterial({ map: Tex.wasteMound, roughness: 0.98 })
    );
    packedTrashMesh.position.set(0, 1.92, -0.35);
    packedTrashMesh.scale.set(1, 0.05, 1);
    packedTrashMesh.visible = false;
    trashInsideVolume.add(packedTrashMesh);

    ejectorPlate = new THREE.Mesh(
        new THREE.BoxGeometry(2.08, 1.88, 0.16),
        truckMats.bodyGreenDark
    );
    ejectorPlate.name = 'Ejector_Plate';
    ejectorPlate.position.set(0, 2.04, 1.18);
    trashInsideVolume.add(ejectorPlate);

    return g;
}

function createDynamicHydraulicCylinder(name) {
    const grp = new THREE.Group();
    grp.name = name;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1, 10), truckMats.chassisDark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 0.35;
    barrel.scale.y = 0.70;
    grp.add(barrel);

    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1, 10), truckMats.chrome);
    rod.rotation.x = Math.PI / 2;
    grp.add(rod);

    grp.userData.rod = rod;
    return grp;
}

function updateTailgateHydraulics() {
    if (state.usingBlenderGarbage) return;
    if (!hydraulicTailgateL || !hydraulicTailgateR || !tailgateHinge) return;
    [
        { cyl: hydraulicTailgateL, side: 1 },
        { cyl: hydraulicTailgateR, side: -1 }
    ].forEach(item => {
        const basePos = new THREE.Vector3(item.side * 1.18, 2.22, -1.62);
        const targetLocal = new THREE.Vector3(item.side * 1.18, -0.45, -0.48);
        targetLocal.applyEuler(tailgateHinge.rotation).add(tailgateHinge.position);

        item.cyl.position.copy(basePos);
        item.cyl.lookAt(truckSuspensionGroup.localToWorld(targetLocal.clone()));
        const dist = basePos.distanceTo(targetLocal);
        const rod = item.cyl.userData.rod;
        rod.scale.y = Math.max(0.2, dist);
        rod.position.z = dist * 0.5;
    });
}

function buildTailgateAndLifter() {
    tailgateHinge = new THREE.Group();
    tailgateHinge.name = 'Tailgate_Hinge';
    tailgateHinge.position.set(0, 3.12, -2.10);

    tailgateBody = new THREE.Group();
    tailgateBody.name = 'Tailgate_Body';
    tailgateHinge.add(tailgateBody);

    // Sloped Trapezoidal Thick Side Walls via ExtrudeGeometry
    const wallShape = new THREE.Shape();
    wallShape.moveTo(0, 0);
    wallShape.lineTo(-1.32, -0.28);
    wallShape.lineTo(-1.46, -2.16);
    wallShape.lineTo(0, -2.16);
    wallShape.closePath();

    const sideWallGeo = new THREE.ExtrudeGeometry(wallShape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 1
    });
    sideWallGeo.translate(0, 0, -0.07);
    sideWallGeo.rotateY(-Math.PI / 2);

    [-1.14, 1.14].forEach(wx => {
        const sw = new THREE.Mesh(sideWallGeo, truckMats.bodyGreen);
        sw.position.set(wx, 0, 0);
        sw.castShadow = true;
        tailgateBody.add(sw);

        const hose = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.028, 6, 10, Math.PI), truckMats.rubber);
        hose.rotation.y = Math.PI / 2;
        hose.position.set(wx * 0.72, 0.04, 0.02);
        tailgateBody.add(hose);
    });

    const topSlope = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.16, 1.44), truckMats.bodyGreen);
    topSlope.position.set(0, -0.14, -0.68);
    topSlope.rotation.x = 0.21;
    topSlope.castShadow = true;
    tailgateBody.add(topSlope);

    // Deep Hollow Hopper Basin Floor & Lower Rear Lip
    const hopperFloor = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.16, 1.48), truckMats.cavityDark);
    hopperFloor.position.set(0, -2.10, -0.72);
    tailgateBody.add(hopperFloor);

    const rearLip = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.56, 0.16), truckMats.bodyGreen);
    rearLip.position.set(0, -1.86, -1.42);
    rearLip.castShadow = true;
    tailgateBody.add(rearLip);

    // Compactor_SlidePlate + Compactor_SweepBlade
    compactorSlidePlate = new THREE.Group();
    compactorSlidePlate.name = 'Compactor_SlidePlate';
    compactorSlidePlate.position.set(0, -0.68, -0.75);
    tailgateBody.add(compactorSlidePlate);

    const slideMesh = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.62, 0.14), truckMats.bodyGreenDark);
    slideMesh.rotation.x = 0.22;
    compactorSlidePlate.add(slideMesh);

    [-0.78, 0.78].forEach(px => {
        const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), truckMats.chrome);
        piston.position.set(px, 0.45, 0.12);
        piston.rotation.x = 0.22;
        compactorSlidePlate.add(piston);
    });

    compactorSweepBlade = new THREE.Group();
    compactorSweepBlade.name = 'Compactor_SweepBlade';
    compactorSweepBlade.position.set(0, -0.28, -0.06);
    compactorSlidePlate.add(compactorSweepBlade);

    const bladeMesh = new THREE.Mesh(new THREE.BoxGeometry(2.00, 0.44, 0.10), truckMats.bodyGreen);
    bladeMesh.position.set(0, -0.20, 0);
    compactorSweepBlade.add(bladeMesh);

    // Lifter_Pivot -> Container_Lifter_Arms
    lifterPivot = new THREE.Group();
    lifterPivot.name = 'Lifter_Pivot';
    lifterPivot.position.set(0, -2.14, -1.46);
    tailgateBody.add(lifterPivot);

    containerLifterArms = new THREE.Group();
    containerLifterArms.name = 'Container_Lifter_Arms';
    lifterPivot.add(containerLifterArms);

    const liftPlate = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.36, 0.10), truckMats.bodyGreenDark);
    liftPlate.position.set(0, 0.06, -0.08);
    containerLifterArms.add(liftPlate);

    const rwStrip = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.11, 0.04), truckMats.redWhiteStrip);
    rwStrip.position.set(0, -0.14, -0.12);
    containerLifterArms.add(rwStrip);

    [-0.68, 0.68].forEach(ax => {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.72), truckMats.bodyGreen);
        arm.position.set(ax, 0.02, -0.38);
        containerLifterArms.add(arm);

        const hook = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.10), truckMats.chassisDark);
        hook.position.set(ax, 0.12, -0.68);
        containerLifterArms.add(hook);

        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.48, 8), truckMats.chassisDark);
        cyl.position.set(ax * 1.18, -1.96, -1.46);
        tailgateBody.add(cyl);

        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.48, 8), truckMats.chrome);
        rod.position.set(ax * 1.18, -1.78, -1.46);
        rod.scale.y = 0.3;
        tailgateBody.add(rod);
        lifterPistons.push(rod);
    });

    binAttachPoint = new THREE.Group();
    binAttachPoint.position.set(0, -0.58, -0.56);
    containerLifterArms.add(binAttachPoint);

    // Footboard_L, Footboard_R + GrabRail_L, GrabRail_R
    [-1.34, 1.34].forEach(fx => {
        const isLeft = fx > 0;
        const fb = new THREE.Group();
        fb.name = isLeft ? 'Footboard_L' : 'Footboard_R';
        fb.position.set(fx, -2.30, -0.96);

        const fbFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.78), truckMats.bodyGreenDark);
        fb.add(fbFrame);
        const fbGrate = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.03, 0.70), truckMats.grateAlu);
        fbGrate.position.y = 0.045;
        fb.add(fbGrate);
        tailgateBody.add(fb);

        const rail = new THREE.Group();
        rail.name = isLeft ? 'GrabRail_L' : 'GrabRail_R';
        const vBar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.48, 8), truckMats.bodyGreen);
        vBar.position.set(isLeft ? 1.24 : -1.24, -1.40, -1.32);
        rail.add(vBar);
        const topElbow = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.24, 8), truckMats.bodyGreen);
        topElbow.rotation.z = Math.PI / 2;
        topElbow.position.set(isLeft ? 1.14 : -1.14, -0.68, -1.32);
        rail.add(topElbow);
        tailgateBody.add(rail);
    });

    // Control_Box_R (Right outer side of tailgate)
    controlBoxR = new THREE.Group();
    controlBoxR.name = 'Control_Box_R';
    controlBoxR.position.set(-1.26, -1.38, -1.08);
    controlBoxR.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.26), truckMats.chassisDark));
    const btnG = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.04, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    btnG.rotation.z = Math.PI / 2; btnG.position.set(-0.09, 0.08, -0.05); controlBoxR.add(btnG);
    const btnR = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.04, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    btnR.rotation.z = Math.PI / 2; btnR.position.set(-0.09, 0.08, 0.05); controlBoxR.add(btnR);
    const btnB = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 8), truckMats.rubber);
    btnB.rotation.z = Math.PI / 2; btnB.position.set(-0.09, 0.0, 0.0); controlBoxR.add(btnB);
    [-0.04, 0.04].forEach(lz => {
        const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), truckMats.chrome);
        lever.rotation.z = 0.65;
        lever.position.set(-0.11, -0.08, lz);
        controlBoxR.add(lever);
    });
    tailgateBody.add(controlBoxR);

    // Beacon_Light + Rear-view Camera
    beaconLight = new THREE.Group();
    beaconLight.name = 'Beacon_Light';
    beaconLight.position.set(0, 0.12, -1.32);
    beaconLight.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 10), truckMats.chassisDark));
    const bDome = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.18, 12), truckMats.lightAmber);
    bDome.position.y = 0.12;
    beaconLight.add(bDome);
    beaconInnerBeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.16), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    beaconInnerBeam.position.y = 0.12;
    beaconLight.add(beaconInnerBeam);
    const camHousing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.11), truckMats.chassisDark);
    camHousing.position.set(0.24, 0.02, -0.04);
    beaconLight.add(camHousing);
    tailgateBody.add(beaconLight);

    // Taillight_L, Taillight_R
    [-0.98, 0.98].forEach(tx => {
        const tl = new THREE.Group();
        tl.name = tx > 0 ? 'Taillight_L' : 'Taillight_R';
        tl.position.set(tx, -0.44, -1.46);
        tl.add(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.48, 0.08), truckMats.chassisDark));

        const brakeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), new THREE.MeshBasicMaterial({ color: 0x7f1d1d }));
        brakeL.position.set(0, 0.13, -0.03);
        tl.add(brakeL);
        brakeLights.push(brakeL);

        const indL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.05), new THREE.MeshBasicMaterial({ color: 0x78350f }));
        indL.position.set(0, -0.01, -0.03);
        tl.add(indL);
        hazardLights.push(indL);

        const revL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.05), new THREE.MeshBasicMaterial({ color: 0x475569 }));
        revL.position.set(0, -0.14, -0.03);
        tl.add(revL);
        reverseLights.push(revL);

        tailgateBody.add(tl);
    });

    // Rear_Warnings (Chevron Plates + Blank License Plate Holder)
    const rearWarn = new THREE.Group();
    rearWarn.name = 'Rear_Warnings';
    [-0.58, 0.58].forEach(cx => {
        const chev = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.03), truckMats.chevron);
        chev.position.set(cx, -0.32, -1.46);
        rearWarn.add(chev);
    });
    const plateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.03), truckMats.chassisDark);
    plateFrame.position.set(0, -0.32, -1.46);
    rearWarn.add(plateFrame);
    const blankPlate = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.12, 0.035), truckMats.decalBlank);
    blankPlate.position.set(0, -0.32, -1.465);
    rearWarn.add(blankPlate);
    [-1.16, 1.16].forEach(rx => {
        const vRef = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.95, 0.03), truckMats.lightRed);
        vRef.position.set(rx, -1.25, -1.46);
        rearWarn.add(vRef);
    });
    tailgateBody.add(rearWarn);

    return tailgateHinge;
}

function buildTruckHierarchy() {
    setupTruckMaterials();

    truckRoot = new THREE.Group();
    truckRoot.name = 'Truck_Root';

    truckSuspensionGroup = new THREE.Group();
    truckRoot.add(truckSuspensionGroup);

    chassisBody = buildChassis();
    cabBody = buildCab();
    compactorBody = buildCompactorBody();
    const tailgate = buildTailgateAndLifter();

    truckSuspensionGroup.add(chassisBody);
    truckSuspensionGroup.add(cabBody);
    truckSuspensionGroup.add(compactorBody);
    truckSuspensionGroup.add(tailgate);

    hydraulicTailgateL = createDynamicHydraulicCylinder('Hydraulic_Tailgate_L');
    hydraulicTailgateR = createDynamicHydraulicCylinder('Hydraulic_Tailgate_R');
    truckSuspensionGroup.add(hydraulicTailgateL);
    truckSuspensionGroup.add(hydraulicTailgateR);
    updateTailgateHydraulics();

    const wObj = buildWheels();
    truckRoot.add(wObj.steerPivotFL);
    truckRoot.add(wObj.steerPivotFR);
    truckRoot.add(wObj.wheelRL);
    truckRoot.add(wObj.wheelRR);

    truckRoot.position.copy(vehicle.pos);
    truckRoot.rotation.y = vehicle.heading;
    scene.add(truckRoot);

    buildArticulatedWorkers();
}
