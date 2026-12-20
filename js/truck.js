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
        map: Tex.stepGrate, metalness: 0.78, roughness: 0.40
    });
    truckMats.chrome = new THREE.MeshStandardMaterial({
        color: 0xE5E8EC, metalness: 1.0, roughness: 0.08
    });
    truckMats.glass = new THREE.MeshStandardMaterial({
        color: 0x18222B, metalness: 0.25, roughness: 0.08, transparent: true, opacity: 0.42
    });
    truckMats.interiorDark = new THREE.MeshStandardMaterial({
        color: 0x1c2026, roughness: 0.90
    });
    truckMats.safetyTape = new THREE.MeshStandardMaterial({
        map: Tex.hazard, roughness: 0.35, metalness: 0.1
    });
    truckMats.chevron = new THREE.MeshStandardMaterial({
        map: Tex.chevron, roughness: 0.4
    });
    truckMats.redWhiteStrip = new THREE.MeshStandardMaterial({
        map: Tex.redWhiteStrip, roughness: 0.4
    });
    truckMats.decalBlank = new THREE.MeshStandardMaterial({
        map: Tex.decalRecycle, roughness: 0.38, metalness: 0.04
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
    cabShell.name = 'Cab_Shell_Outer';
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

    // Detailed Cockpit Interior (Dashboard, Live Digital Gauges, Seats & Rotating Steering_Wheel)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.38, 0.48), truckMats.interiorDark);
    dash.position.set(0, 1.98, 3.16);
    g.add(dash);
    const dashHood = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.28), truckMats.chassisDark);
    dashHood.position.set(0.56, 2.20, 3.20);
    g.add(dashHood);
    // Live speedometer / RPM / gear canvas display facing driver (-Z in truck local)
    const gaugeScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.56, 0.175),
        new THREE.MeshBasicMaterial({ map: Tex.dashTex })
    );
    gaugeScreen.position.set(0.56, 2.18, 3.04);
    gaugeScreen.rotation.y = Math.PI;
    gaugeScreen.rotation.x = 0.22;
    g.add(gaugeScreen);
    [-0.56, 0.56].forEach(sx => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.72, 0.36), truckMats.interiorDark);
        seat.position.set(sx, 2.22, 2.24);
        g.add(seat);
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.48), truckMats.interiorDark);
        cushion.position.set(sx, 1.88, 2.42);
        g.add(cushion);
    });
    // Rotating Steering_Wheel on driver side (+X = 0.56)
    const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.42, 10), truckMats.chassisDark);
    steerCol.position.set(0.56, 2.08, 2.98);
    steerCol.rotation.x = -0.85;
    g.add(steerCol);
    steeringWheel = new THREE.Group();
    steeringWheel.name = 'Steering_Wheel';
    steeringWheel.position.set(0.56, 2.22, 2.86);
    steeringWheel.rotation.x = 0.52;
    const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.024, 10, 20), truckMats.rubber);
    steeringWheel.add(swRim);
    const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), truckMats.chassisDark);
    swHub.rotation.x = Math.PI / 2;
    steeringWheel.add(swHub);
    for (let s = 0; s < 3; s++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, 0.025), truckMats.chassisDark);
        spoke.rotation.z = s * (Math.PI * 2 / 3);
        spoke.position.set(Math.sin(s * Math.PI * 2 / 3) * 0.09, -Math.cos(s * Math.PI * 2 / 3) * 0.09, 0);
        steeringWheel.add(spoke);
    }
    g.add(steeringWheel);

    // Raked Windshield & Black Rubber Gasket
    const wsGasket = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.90, 0.05), truckMats.rubber);
    wsGasket.name = 'Windshield_Gasket';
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

    // Recessed Headlights, Turn Signals, Lower Fog Lights + Real SpotLights & Volumetric Cones
    const coneMat = new THREE.MeshBasicMaterial({
        color: 0xfff3c4, transparent: true, opacity: 0.042,
        depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    });
    [-0.86, 0.86].forEach(hx => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.20, 0.08), truckMats.lightWhite);
        hl.position.set(hx, 0.82, 3.77);
        g.add(hl);
        headlights.push(hl);

        const fog = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.07), truckMats.lightWhite);
        fog.position.set(hx * 0.78, 0.62, 3.77);
        g.add(fog);
        headlights.push(fog);

        // Real SpotLight illuminating road & buildings ahead
        const spot = new THREE.SpotLight(0xfff1cc, 2.2, 42, Math.PI * 0.22, 0.55, 1.4);
        spot.position.set(hx, 0.85, 3.82);
        const spotTgt = new THREE.Object3D();
        spotTgt.position.set(hx * 0.7, -0.4, 22.0);
        g.add(spotTgt);
        spot.target = spotTgt;
        g.add(spot);
        headlightSpots.push(spot);

        // Soft volumetric beam cone
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 16, 14, 1, true), coneMat);
        cone.rotation.x = -Math.PI / 2 - 0.07;
        cone.position.set(hx, 0.58, 11.7);
        g.add(cone);
        headlightCones.push(cone);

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

        const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 1.24), truckMats.decalBlank);
        panel.name = wx > 0 ? 'Decal_Panel_L' : 'Decal_Panel_R';
        panel.position.set(wx + (wx > 0 ? 0.076 : -0.076), 2.14, bodyZ);
        panel.rotation.y = wx > 0 ? Math.PI / 2 : -Math.PI / 2;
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
    // Rotating amber PointLight reflecting on nearby buildings & road!
    beaconPointLight = new THREE.PointLight(0xff8c00, 1.4, 18, 2);
    beaconPointLight.position.set(0, 0.25, -0.35);
    beaconInnerBeam.add(beaconPointLight);
    // Red brake glow behind truck
    brakePointLight = new THREE.PointLight(0xff2222, 0, 10, 2);
    brakePointLight.position.set(0, -0.6, -2.2);
    beaconLight.add(brakePointLight);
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

    // Soft Ground Contact Shadow (gives heavy grounded weight on the asphalt!)
    const csCanvas = document.createElement('canvas');
    csCanvas.width = 128; csCanvas.height = 256;
    const csCtx = csCanvas.getContext('2d');
    const csGrad = csCtx.createRadialGradient(64, 128, 18, 64, 128, 118);
    csGrad.addColorStop(0.0, 'rgba(6, 10, 16, 0.72)');
    csGrad.addColorStop(0.55, 'rgba(6, 10, 16, 0.36)');
    csGrad.addColorStop(1.0, 'rgba(6, 10, 16, 0.0)');
    csCtx.fillStyle = csGrad;
    csCtx.fillRect(0, 0, 128, 256);
    const csTex = new THREE.CanvasTexture(csCanvas);
    const csGeo = new THREE.PlaneGeometry(3.4, 8.8);
    csGeo.rotateX(-Math.PI / 2);
    contactShadowMesh = new THREE.Mesh(
        csGeo,
        new THREE.MeshBasicMaterial({ map: csTex, transparent: true, depthWrite: false, opacity: 0.85 })
    );
    contactShadowMesh.position.set(0, 0.072, -0.1);
    truckRoot.add(contactShadowMesh);

    scene.add(truckRoot);

    buildCockpitInterior();
    buildArticulatedWorkers();
}

let cockpitInteriorGroup = null;
let cockpitWipers = [];
let cockpitSwitchMats = {};
let rearMirrorRT = null, rearMirrorCamera = null;
let leftMirrorRT = null, leftMirrorCamera = null;
let rightMirrorRT = null, rightMirrorCamera = null;
function buildCockpitInterior() {
    cockpitInteriorGroup = new THREE.Group();
    cockpitInteriorGroup.name = 'Cockpit_Interior_Group';
    cockpitInteriorGroup.visible = false;

    const dashMat = new THREE.MeshStandardMaterial({
        map: Tex.dashLeather, color: 0x9aa3af, roughness: 0.78, metalness: 0.08, envMapIntensity: 0.28
    });
    const trimMat = new THREE.MeshStandardMaterial({
        color: 0x262c35, roughness: 0.54, metalness: 0.22, envMapIntensity: 0.32
    });
    const pillarMat = new THREE.MeshStandardMaterial({
        color: 0x161a20, roughness: 0.88, metalness: 0.05, envMapIntensity: 0.16
    });
    const accentWoodMat = new THREE.MeshStandardMaterial({
        color: 0x724928, roughness: 0.38, metalness: 0.14, envMapIntensity: 0.40
    });
    const brushedAluMat = new THREE.MeshStandardMaterial({
        color: 0xb5bdc8, roughness: 0.26, metalness: 0.85, envMapIntensity: 0.70
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8e0e8, metalness: 0.92, roughness: 0.14 });

    // 1. FULL-BLEED EDGE-TO-EDGE DASHBOARD (never floats in mid-air at left/right screen edges!)
    const mainDash = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.72, 0.82), dashMat);
    mainDash.position.set(0, 1.66, 3.04);
    cockpitInteriorGroup.add(mainDash);

    const dashTop = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.06, 0.92), dashMat);
    dashTop.position.set(0, 2.02, 3.08);
    cockpitInteriorGroup.add(dashTop);

    // Lower windshield rubber cowl lip sealing glass smoothly across full width
    const cowlBar = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.05, 0.16), pillarMat);
    cowlBar.position.set(0, 2.055, 3.44);
    cockpitInteriorGroup.add(cowlBar);

    // Warm Whitepass-style wood/bronze & satin-aluminum horizontal accent strip across dash
    const woodStrip = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.036, 0.028), accentWoodMat);
    woodStrip.position.set(0, 1.98, 2.625);
    cockpitInteriorGroup.add(woodStrip);
    const aluLine = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.008, 0.032), brushedAluMat);
    aluLine.position.set(0, 1.958, 2.622);
    cockpitInteriorGroup.add(aluLine);

    // Left & right side door sill panels sloping back toward camera (wraps cab cleanly around viewer!)
    [-1, 1].forEach(dir => {
        const sill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 1.8), trimMat);
        sill.position.set(dir * 1.18, 1.86, 2.38);
        sill.rotation.y = dir * 0.12;
        cockpitInteriorGroup.add(sill);
        const sillAccent = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.014, 1.6), accentWoodMat);
        sillAccent.position.set(dir * 1.09, 2.01, 2.38);
        sillAccent.rotation.y = dir * 0.12;
        cockpitInteriorGroup.add(sillAccent);
    });

    // Sculpted far-left & far-right louvered AC vents + left grab handle
    [-0.78, 0.80].forEach(vx => {
        const vBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.05), pillarMat);
        vBox.position.set(vx, 1.91, 2.615);
        cockpitInteriorGroup.add(vBox);
        const vRim = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.125, 0.018), brushedAluMat);
        vRim.position.set(vx, 1.91, 2.625);
        cockpitInteriorGroup.add(vRim);
        for (let sl = -0.03; sl <= 0.031; sl += 0.03) {
            const slat = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.009, 0.025), brushedAluMat);
            slat.position.set(vx, 1.91 + sl, 2.596);
            cockpitInteriorGroup.add(slat);
        }
    });

    // 2. SCULPTED DUAL-ANALOG INSTRUMENT BINNACLE (Driver side: +X = 0.34)
    const gaugeGrp = new THREE.Group();
    gaugeGrp.position.set(0.34, 2.13, 2.94);
    gaugeGrp.rotation.x = -0.14;
    const clusterHood = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.14), pillarMat);
    clusterHood.position.set(0, 0.01, 0.08);
    gaugeGrp.add(clusterHood);
    const hoodLip = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.026, 0.12), trimMat);
    hoodLip.position.set(0, 0.125, 0.03);
    gaugeGrp.add(hoodLip);
    const gaugeScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.56, 0.195),
        new THREE.MeshBasicMaterial({ map: Tex.dashTex })
    );
    gaugeScreen.position.set(0, 0.0, 0.006);
    gaugeScreen.rotation.y = Math.PI;
    gaugeGrp.add(gaugeScreen);
    cockpitInteriorGroup.add(gaugeGrp);

    // 3. SLEEK CENTER INFOTAINMENT / LIVE MINI-GPS CONSOLE (Right of wheel: X = -0.34)
    const gpsGrp = new THREE.Group();
    gpsGrp.position.set(-0.34, 2.09, 2.86);
    gpsGrp.rotation.order = 'YXZ';
    gpsGrp.rotation.y = -0.16;
    gpsGrp.rotation.x = -0.18;
    const centerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.30, 0.09), trimMat);
    centerPanel.position.set(0, -0.02, 0.055);
    gpsGrp.add(centerPanel);
    const gpsBezel = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.245, 0.025), pillarMat);
    gpsBezel.position.set(0, 0.01, 0.004);
    gpsGrp.add(gpsBezel);
    const gpsTrim = new THREE.Mesh(new THREE.BoxGeometry(0.392, 0.255, 0.010), brushedAluMat);
    gpsTrim.position.set(0, 0.01, 0.010);
    gpsGrp.add(gpsTrim);
    const gpsScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.34, 0.21),
        new THREE.MeshBasicMaterial({ map: Tex.gpsTex })
    );
    gpsScreen.position.set(0, 0.01, -0.012);
    gpsScreen.rotation.y = Math.PI;
    gpsGrp.add(gpsScreen);
    [-0.22, 0.22].forEach(vx => {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.16, 0.024), pillarMat);
        vent.position.set(vx, 0.01, 0.002);
        gpsGrp.add(vent);
        for (let sl = -0.05; sl <= 0.051; sl += 0.033) {
            const slat = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.008, 0.028), brushedAluMat);
            slat.position.set(vx, 0.01 + sl, 0.001);
            gpsGrp.add(slat);
        }
    });
    cockpitSwitchMats.hazard = new THREE.MeshBasicMaterial({ color: 0x7f1d1d });
    cockpitSwitchMats.beacon = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    cockpitSwitchMats.lights = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const hazSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.028, 0.022), cockpitSwitchMats.hazard);
    hazSwitch.position.set(-0.10, -0.135, 0.001); gpsGrp.add(hazSwitch);
    const beaconSw = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.028, 0.022), cockpitSwitchMats.beacon);
    beaconSw.position.set(0.0, -0.135, 0.001); gpsGrp.add(beaconSw);
    const lightSw = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.028, 0.022), cockpitSwitchMats.lights);
    lightSw.position.set(0.10, -0.135, 0.001); gpsGrp.add(lightSw);
    cockpitInteriorGroup.add(gpsGrp);

    // 4. REFINED WHITEPASS-STYLE STEERING WHEEL & COLUMN (+X = 0.34)
    const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.44, 14), pillarMat);
    colMesh.position.set(0.34, 1.98, 2.78);
    colMesh.rotation.x = -0.92;
    cockpitInteriorGroup.add(colMesh);
    [-1, 1].forEach(dir => {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.010, 0.19, 8), pillarMat);
        stalk.rotation.z = Math.PI / 2 - dir * 0.22;
        stalk.position.set(0.34 + dir * 0.14, 2.06, 2.72);
        cockpitInteriorGroup.add(stalk);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), brushedAluMat);
        tip.position.set(0.34 + dir * 0.225, 2.08, 2.72);
        cockpitInteriorGroup.add(tip);
    });

    const cockpitWheel = new THREE.Group();
    cockpitWheel.name = 'Cockpit_Steering_Wheel';
    cockpitWheel.position.set(0.34, 2.02, 2.66);
    cockpitWheel.rotation.x = 0.56;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.021, 14, 36), pillarMat);
    cockpitWheel.add(rim);
    const topBand = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.023, 10, 8, 0.16), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 }));
    topBand.rotation.z = Math.PI / 2 - 0.08;
    cockpitWheel.add(topBand);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.044, 20), trimMat);
    hub.rotation.x = Math.PI / 2;
    cockpitWheel.add(hub);
    const hornRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.004, 8, 20), chromeMat);
    hornRing.position.z = -0.024;
    cockpitWheel.add(hornRing);
    const centerDot = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.050, 12), new THREE.MeshStandardMaterial({ color: 0x2ca83a, roughness: 0.35 }));
    centerDot.rotation.x = Math.PI / 2;
    cockpitWheel.add(centerDot);
    [0, 2.08, -2.08].forEach((ang, si) => {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.17, 0.020), si === 0 ? brushedAluMat : trimMat);
        sp.rotation.z = ang;
        sp.position.set(Math.sin(ang) * 0.088, -Math.cos(ang) * 0.088, 0);
        cockpitWheel.add(sp);
    });
    cockpitInteriorGroup.add(cockpitWheel);
    steeringWheel = cockpitWheel;

    // 5. WIDE PANORAMIC WINDSHIELD FRAME (Slim angled outer pillars + full-bleed roof headliner!)
    [-1, 1].forEach(dir => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.056, 1.32, 0.08), pillarMat);
        pillar.position.set(dir * 1.12, 2.58, 3.04);
        pillar.rotation.order = 'YXZ';
        pillar.rotation.x = -0.10;
        pillar.rotation.z = -dir * 0.14; // subtle outward automotive sweep at bottom!
        cockpitInteriorGroup.add(pillar);
    });
    // Full-width dark roof headliner extending past both left/right edges (ZERO sky leak above!)
    const headliner = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.42, 0.36), pillarMat);
    headliner.position.set(0, 3.23, 3.06);
    cockpitInteriorGroup.add(headliner);
    const visorL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.03), trimMat);
    visorL.position.set(0.38, 3.00, 3.04);
    visorL.rotation.x = 0.22;
    cockpitInteriorGroup.add(visorL);

    cockpitWipers = [];
    [-0.42, 0.46].forEach(wx => {
        const piv = new THREE.Group();
        piv.position.set(wx - 0.22, 2.07, 3.38);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.016, 0.016), pillarMat);
        blade.position.x = 0.26;
        piv.add(blade);
        cockpitInteriorGroup.add(piv);
        cockpitWipers.push(piv);
    });

    // 6. THREE LIVE RENDER-TO-TEXTURE MIRRORS (Overhead Wide Rear-View + Left + Right Landscape Side Mirrors!)
    // Overhead wide rear-view mirror
    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.118, 0.042), pillarMat);
    mirrorHousing.position.set(0.0, 2.91, 2.96);
    mirrorHousing.rotation.x = 0.08;
    cockpitInteriorGroup.add(mirrorHousing);
    const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.18, 6), pillarMat);
    mirrorStem.position.set(0.0, 3.02, 3.02);
    cockpitInteriorGroup.add(mirrorStem);
    try {
        rearMirrorRT = new THREE.WebGLRenderTarget(256, 128);
        rearMirrorCamera = new THREE.PerspectiveCamera(50, 2.0, 0.5, 220);
        const mirrorGlass = new THREE.Mesh(
            new THREE.PlaneGeometry(0.42, 0.094),
            new THREE.MeshBasicMaterial({ map: rearMirrorRT.texture })
        );
        mirrorGlass.position.set(0.0, 2.91, 2.936);
        mirrorGlass.rotation.y = Math.PI;
        mirrorGlass.rotation.x = -0.08;
        cockpitInteriorGroup.add(mirrorGlass);

        // Live Left & Right Landscape Side Mirrors (mounted sleekly beside bottom A-pillars, Whitepass style!)
        leftMirrorRT = new THREE.WebGLRenderTarget(160, 96);
        leftMirrorCamera = new THREE.PerspectiveCamera(48, 160 / 96, 0.4, 200);
        rightMirrorRT = new THREE.WebGLRenderTarget(160, 96);
        rightMirrorCamera = new THREE.PerspectiveCamera(48, 160 / 96, 0.4, 200);

        [
            { dir: 1, rt: leftMirrorRT },
            { dir: -1, rt: rightMirrorRT }
        ].forEach(({ dir, rt }) => {
            const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 0.24, 8), pillarMat);
            arm.rotation.z = Math.PI / 2 - dir * 0.22;
            arm.position.set(dir * 1.04, 2.15, 3.00);
            cockpitInteriorGroup.add(arm);

            const mBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.135, 0.036), pillarMat);
            mBody.position.set(dir * 0.96, 2.24, 2.99);
            mBody.rotation.y = dir * 0.18;
            cockpitInteriorGroup.add(mBody);

            const mRim = new THREE.Mesh(new THREE.BoxGeometry(0.248, 0.142, 0.018), trimMat);
            mRim.position.set(dir * 0.96, 2.24, 2.998);
            mRim.rotation.y = dir * 0.18;
            cockpitInteriorGroup.add(mRim);

            const mGlass = new THREE.Mesh(
                new THREE.PlaneGeometry(0.215, 0.112),
                new THREE.MeshBasicMaterial({ map: rt.texture })
            );
            mGlass.position.set(dir * 0.96 - dir * 0.004, 2.24, 2.968);
            mGlass.rotation.y = Math.PI + dir * 0.18;
            cockpitInteriorGroup.add(mGlass);
        });
    } catch (e) {
        rearMirrorRT = null; rearMirrorCamera = null;
        leftMirrorRT = null; leftMirrorCamera = null;
        rightMirrorRT = null; rightMirrorCamera = null;
    }

    truckSuspensionGroup.add(cockpitInteriorGroup);
}
