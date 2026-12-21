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
let cockpitInteriorMats = [];
let dashBounceLight = null;
let rearMirrorRT = null, rearMirrorCamera = null;
let leftMirrorRT = null, leftMirrorCamera = null;
let rightMirrorRT = null, rightMirrorCamera = null;

function buildCockpitInterior() {
    cockpitInteriorGroup = new THREE.Group();
    cockpitInteriorGroup.name = 'Cab_Interior';
    cockpitInteriorGroup.visible = false;
    cockpitInteriorMats = [];

    // Neutral cool-anthracite commercial truck palette powered by procedural matcaps
    // -> ZERO amber roof-beacon or brown horizon light bleed through the solid cab roof!
    const makeSoftMatcap = (hiHex, midHex, loHex, specAlpha) => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(112, 82, 8, 128, 128, 134);
        g.addColorStop(0.0, hiHex);
        g.addColorStop(0.42, midHex);
        g.addColorStop(0.86, loHex);
        g.addColorStop(1.0, loHex);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);
        if (specAlpha > 0) {
            const sg = ctx.createRadialGradient(104, 66, 2, 108, 72, 54);
            sg.addColorStop(0.0, `rgba(220,235,255,${specAlpha})`);
            sg.addColorStop(1.0, 'rgba(220,235,255,0)');
            ctx.fillStyle = sg;
            ctx.fillRect(0, 0, 256, 256);
        }
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding;
        return t;
    };
    const polymerCap = makeSoftMatcap('#d4dce8', '#98a3b4', '#4e5868', 0.16);
    const satinCap = makeSoftMatcap('#e2e8f2', '#a6b1c2', '#566072', 0.30);
    const metalCap = makeSoftMatcap('#f2f6fc', '#b4becd', '#586272', 0.56);

    const dashMat = new THREE.MeshMatcapMaterial({
        matcap: polymerCap, map: Tex.dashLeather, bumpMap: Tex.dashBump, bumpScale: 0.009,
        color: 0x5c6676
    });
    const trimMat = new THREE.MeshMatcapMaterial({
        matcap: satinCap, color: 0x5c6676
    });
    const darkTrimMat = new THREE.MeshMatcapMaterial({
        matcap: polymerCap, color: 0x454e5c
    });
    const pianoBlackMat = new THREE.MeshMatcapMaterial({
        matcap: metalCap, color: 0x1a1f27
    });
    const gunmetalMat = new THREE.MeshMatcapMaterial({
        matcap: satinCap, color: 0x6d7888
    });
    const headlinerMat = new THREE.MeshMatcapMaterial({
        matcap: polymerCap, map: Tex.headlinerTex, color: 0x768294
    });
    const gasketMat = new THREE.MeshMatcapMaterial({
        matcap: polymerCap, color: 0x2a303a
    });
    const brushedAluMat = new THREE.MeshMatcapMaterial({
        matcap: metalCap, color: 0xaab4c4
    });
    const glassTintMat = new THREE.MeshBasicMaterial({
        color: 0x9bb8d0, transparent: true, opacity: 0.032, depthWrite: false
    });
    cockpitInteriorMats.push(
        { mat: dashMat, isMatcap: true, dayTint: 0x5c6676, duskTint: 0x5f554f, nightTint: 0x3b4454 },
        { mat: trimMat, isMatcap: true, dayTint: 0x5c6676, duskTint: 0x615954, nightTint: 0x3b4454 },
        { mat: darkTrimMat, isMatcap: true, dayTint: 0x454e5c, duskTint: 0x4b4440, nightTint: 0x2c3340 },
        { mat: headlinerMat, isMatcap: true, dayTint: 0x768294, duskTint: 0x72655d, nightTint: 0x485263 },
        { mat: gunmetalMat, isMatcap: true, dayTint: 0x6d7888, duskTint: 0x6c625c, nightTint: 0x454e5e }
    );

    // Kept for API compatibility with camera-ui.js (intensity stays harmless when interior uses matcaps!)
    dashBounceLight = new THREE.PointLight(0xdceeff, 0.0, 2.8, 2);
    dashBounceLight.position.set(0.18, 2.58, 2.48);
    cockpitInteriorGroup.add(dashBounceLight);

    // =========================================================================
    // 1. FULLY SEALED, THICK CAB SHELL (ZERO asphalt/road line bleed anywhere!)
    // =========================================================================
    const floorPan = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 2.2), darkTrimMat);
    floorPan.position.set(0, 1.02, 2.22);
    cockpitInteriorGroup.add(floorPan);
    const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.12, 0.16), darkTrimMat);
    bulkhead.position.set(0, 1.56, 3.22);
    cockpitInteriorGroup.add(bulkhead);
    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.40, 0.14), darkTrimMat);
    rearWall.position.set(0, 2.20, 1.18);
    cockpitInteriorGroup.add(rearWall);
    // Tucked lower side door panels (clean slim inner profile, no chunky blocks peeking into corners!)
    [-1, 1].forEach(dir => {
        const doorLow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.06, 2.15), trimMat);
        doorLow.position.set(dir * 1.35, 1.52, 2.22);
        cockpitInteriorGroup.add(doorLow);
        const doorSill = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 1.95), darkTrimMat);
        doorSill.position.set(dir * 1.33, 1.92, 2.28);
        cockpitInteriorGroup.add(doorSill);
    });

    // =========================================================================
    // 2. ETS 2-STYLE LOW, WIDE, FLAT SCULPTED DASHBOARD (65%+ OPEN ROAD VIEW!)
    //    Low horizontal deck + cluster framed right inside steering wheel arch!
    // =========================================================================
    const dashShape = new THREE.Shape();
    dashShape.moveTo(2.90, 1.06);
    dashShape.lineTo(3.24, 1.06);
    dashShape.lineTo(3.24, 1.945);
    dashShape.lineTo(2.90, 1.945);
    dashShape.quadraticCurveTo(2.82, 1.94, 2.81, 1.86);
    dashShape.lineTo(2.79, 1.66);
    dashShape.quadraticCurveTo(2.79, 1.56, 2.90, 1.52);
    dashShape.closePath();
    const dashGeo = new THREE.ExtrudeGeometry(dashShape, {
        depth: 2.74, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.016, bevelSegments: 4
    });
    dashGeo.translate(0, 0, -1.37);
    dashGeo.rotateY(-Math.PI / 2);
    const mainDash = new THREE.Mesh(dashGeo, dashMat);
    cockpitInteriorGroup.add(mainDash);

    // Subtle full-width brushed aluminum hairline contour
    const dashTrimLine = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.011, 0.016), brushedAluMat);
    dashTrimLine.position.set(0.0, 1.882, 2.778);
    cockpitInteriorGroup.add(dashTrimLine);

    // Compact low curved binnacle arch (hugs cluster behind steering wheel -> ZERO road tower!)
    const browShape = new THREE.Shape();
    browShape.moveTo(-0.29, 1.925);
    browShape.lineTo(-0.275, 2.045);
    browShape.quadraticCurveTo(-0.255, 2.118, -0.15, 2.122);
    browShape.lineTo(0.15, 2.122);
    browShape.quadraticCurveTo(0.255, 2.118, 0.275, 2.045);
    browShape.lineTo(0.29, 1.925);
    browShape.lineTo(0.245, 1.925);
    browShape.lineTo(0.238, 2.036);
    browShape.quadraticCurveTo(0.228, 2.088, 0.14, 2.092);
    browShape.lineTo(-0.14, 2.092);
    browShape.quadraticCurveTo(-0.228, 2.088, -0.238, 2.036);
    browShape.lineTo(-0.245, 1.925);
    browShape.closePath();
    const browGeo = new THREE.ExtrudeGeometry(browShape, {
        depth: 0.22, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.010, bevelSegments: 4
    });
    const clusterBrow = new THREE.Mesh(browGeo, trimMat);
    clusterBrow.position.set(0.32, 0, 2.86);
    cockpitInteriorGroup.add(clusterBrow);
    const clusterBack = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.18, 0.10), darkTrimMat);
    clusterBack.position.set(0.32, 2.01, 3.01);
    cockpitInteriorGroup.add(clusterBack);

    // Subtle recessed passenger dash tray mat
    const passTray = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.016, 0.16), darkTrimMat);
    passTray.position.set(-0.88, 1.964, 2.94);
    cockpitInteriorGroup.add(passTray);

    // DASH PROPS: 1) Cardboard Coffee Cup on passenger dash tray
    const cupGrp = new THREE.Group();
    cupGrp.position.set(-0.86, 1.972, 2.92);
    const cupMat = new THREE.MeshMatcapMaterial({ matcap: polymerCap, color: 0xe8dcc8 });
    const sleeveMat = new THREE.MeshMatcapMaterial({ matcap: polymerCap, color: 0x8b5a2b });
    const lidMat = new THREE.MeshMatcapMaterial({ matcap: satinCap, color: 0xf1f5f9 });
    const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.027, 0.105, 16), cupMat);
    cupBody.position.y = 0.052; cupGrp.add(cupBody);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.0345, 0.0305, 0.048, 16), sleeveMat);
    sleeve.position.y = 0.052; cupGrp.add(sleeve);
    const cupLid = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.038, 0.014, 16), lidMat);
    cupLid.position.y = 0.108; cupGrp.add(cupLid);
    const cupRim = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.008, 16), lidMat);
    cupRim.position.y = 0.118; cupGrp.add(cupRim);
    cockpitInteriorGroup.add(cupGrp);

    // DASH PROPS: 2) Dash Suction Mount + Smartphone with live mini route screen!
    const phoneGrp = new THREE.Group();
    phoneGrp.position.set(-0.04, 1.960, 2.86);
    phoneGrp.rotation.y = -0.18;
    const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.014, 12), gasketMat);
    phoneGrp.add(pBase);
    const pStem = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.072, 0.014), gasketMat);
    pStem.position.set(0, 0.038, 0.006); pStem.rotation.x = 0.16; phoneGrp.add(pStem);
    const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.132, 0.011), pianoBlackMat);
    pBody.position.set(0, 0.098, 0.004); pBody.rotation.x = -0.12; phoneGrp.add(pBody);
    const pClampL = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.030, 0.018), gunmetalMat);
    pClampL.position.set(-0.037, 0.090, 0.002); phoneGrp.add(pClampL);
    const pClampR = pClampL.clone(); pClampR.position.x = 0.037; phoneGrp.add(pClampR);
    const pScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.060, 0.120),
        new THREE.MeshBasicMaterial({ map: Tex.phoneTex })
    );
    pScreen.position.set(0, 0.098, -0.0085);
    pScreen.rotation.y = Math.PI;
    pScreen.rotation.x = -0.12;
    phoneGrp.add(pScreen);
    cockpitInteriorGroup.add(phoneGrp);

    // Sleek recessed AC/Heater vents flush in dash face
    const addVent = (vx, vy, vz, ry = 0, vw = 0.155, vh = 0.064) => {
        const vg = new THREE.Group();
        vg.position.set(vx, vy, vz);
        vg.rotation.y = ry;
        const recess = new THREE.Mesh(new THREE.BoxGeometry(vw, vh, 0.024), gasketMat);
        vg.add(recess);
        const topTrim = new THREE.Mesh(new THREE.BoxGeometry(vw + 0.010, 0.008, 0.028), brushedAluMat);
        topTrim.position.set(0, vh * 0.5 + 0.002, 0.0);
        vg.add(topTrim);
        for (let i = -1; i <= 1; i++) {
            const slat = new THREE.Mesh(new THREE.BoxGeometry(vw - 0.020, 0.006, 0.026), gunmetalMat);
            slat.position.set(0, i * (vh * 0.24), -0.002);
            vg.add(slat);
        }
        cockpitInteriorGroup.add(vg);
    };
    addVent(0.90, 1.81, 2.775, 0.08);
    addVent(-0.96, 1.81, 2.775, -0.08);

    // =========================================================================
    // 3. RECESSED ETS 2 INSTRUMENT CLUSTER (framed cleanly inside wheel arch!)
    // =========================================================================
    const clusterFrame = new THREE.Mesh(new THREE.BoxGeometry(0.470, 0.140, 0.018), pianoBlackMat);
    clusterFrame.position.set(0.32, 2.008, 2.944);
    clusterFrame.rotation.x = -0.07;
    cockpitInteriorGroup.add(clusterFrame);

    const clusterScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.452, 0.126),
        new THREE.MeshBasicMaterial({ map: Tex.dashTex })
    );
    clusterScreen.position.set(0.32, 2.008, 2.928);
    clusterScreen.rotation.y = Math.PI;
    clusterScreen.rotation.x = -0.07;
    cockpitInteriorGroup.add(clusterScreen);

    // =========================================================================
    // 4. LOW-PROFILE RECLINED CENTER FASCIA (wide open right windshield!)
    // =========================================================================
    const consoleGrp = new THREE.Group();
    consoleGrp.position.set(-0.32, 1.970, 2.752);
    consoleGrp.rotation.order = 'YXZ';
    consoleGrp.rotation.y = -0.16;
    consoleGrp.rotation.x = -0.20;

    const fasShape = new THREE.Shape();
    const fw = 0.245, fhBot = -0.105, fhTop = 0.095;
    fasShape.moveTo(-fw + 0.022, fhBot);
    fasShape.lineTo(fw - 0.022, fhBot);
    fasShape.quadraticCurveTo(fw, fhBot, fw, fhBot + 0.022);
    fasShape.lineTo(fw - 0.016, fhTop - 0.022);
    fasShape.quadraticCurveTo(fw - 0.018, fhTop, fw - 0.040, fhTop);
    fasShape.lineTo(-fw + 0.040, fhTop);
    fasShape.quadraticCurveTo(-fw + 0.018, fhTop, -fw + 0.016, fhTop - 0.022);
    fasShape.lineTo(-fw, fhBot + 0.022);
    fasShape.quadraticCurveTo(-fw, fhBot, -fw + 0.022, fhBot);
    fasShape.closePath();
    const fasGeo = new THREE.ExtrudeGeometry(fasShape, {
        depth: 0.16, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.010, bevelSegments: 4
    });
    const conShell = new THREE.Mesh(fasGeo, trimMat);
    conShell.position.set(0, 0, -0.004);
    consoleGrp.add(conShell);

    const navBezel = new THREE.Mesh(new THREE.BoxGeometry(0.365, 0.138, 0.016), pianoBlackMat);
    navBezel.position.set(-0.012, 0.016, -0.016);
    consoleGrp.add(navBezel);
    const navScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.342, 0.122),
        new THREE.MeshBasicMaterial({ map: Tex.gpsTex })
    );
    navScreen.position.set(-0.012, 0.016, -0.026);
    navScreen.rotation.y = Math.PI;
    consoleGrp.add(navScreen);

    const volKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.016, 16), brushedAluMat);
    volKnob.rotation.x = Math.PI / 2;
    volKnob.position.set(0.188, 0.016, -0.022);
    consoleGrp.add(volKnob);

    cockpitSwitchMats.hazard = new THREE.MeshBasicMaterial({ color: 0x7f1d1d });
    cockpitSwitchMats.beacon = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    cockpitSwitchMats.lights = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const ptoMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    [
        { x: -0.12, mat: cockpitSwitchMats.hazard },
        { x: -0.04, mat: cockpitSwitchMats.lights },
        { x:  0.04, mat: cockpitSwitchMats.beacon },
        { x:  0.12, mat: ptoMat }
    ].forEach(sw => {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.022, 0.012), gasketMat);
        housing.position.set(sw.x, -0.068, -0.016);
        consoleGrp.add(housing);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.010), sw.mat);
        cap.position.set(sw.x, -0.068, -0.022);
        consoleGrp.add(cap);
    });

    [-0.09, 0.0, 0.09].forEach(kx => {
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.014, 16), brushedAluMat);
        dial.rotation.x = Math.PI / 2;
        dial.position.set(kx, -0.095, -0.018);
        consoleGrp.add(dial);
        const dCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.016, 12), pianoBlackMat);
        dCap.rotation.x = Math.PI / 2;
        dCap.position.set(kx, -0.095, -0.020);
        consoleGrp.add(dCap);
    });
    cockpitInteriorGroup.add(consoleGrp);

    // Sleek Heavy-Truck Air Parking Brake Valve
    const brakeValveBase = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.042, 0.082), darkTrimMat);
    brakeValveBase.position.set(-0.64, 1.835, 2.79);
    cockpitInteriorGroup.add(brakeValveBase);
    const brakeStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.042, 10), gunmetalMat);
    brakeStem.rotation.x = -0.50;
    brakeStem.position.set(-0.64, 1.855, 2.74);
    cockpitInteriorGroup.add(brakeStem);
    const brakeKnob = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.020, 0.018), new THREE.MeshMatcapMaterial({ matcap: satinCap, color: 0xef4444 }));
    brakeKnob.rotation.x = -0.50;
    brakeKnob.position.set(-0.64, 1.868, 2.72);
    cockpitInteriorGroup.add(brakeKnob);

    // =========================================================================
    // 5. ERGONOMIC 4-SPOKE COMMERCIAL TRUCK STEERING WHEEL (ETS 2 positioning!)
    // =========================================================================
    const colBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.076, 0.30, 16), gasketMat);
    colBoot.position.set(0.32, 1.92, 2.82);
    colBoot.rotation.x = -1.01;
    cockpitInteriorGroup.add(colBoot);

    const colShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.058, 0.14, 16), darkTrimMat);
    colShroud.position.set(0.32, 1.975, 2.725);
    colShroud.rotation.x = -1.01;
    cockpitInteriorGroup.add(colShroud);

    [-1, 1].forEach(dir => {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.165, 10), darkTrimMat);
        stalk.rotation.z = Math.PI / 2 - dir * 0.16;
        stalk.position.set(0.32 + dir * 0.115, 2.00, 2.735);
        cockpitInteriorGroup.add(stalk);
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.010, 0.042, 10), trimMat);
        knob.rotation.z = Math.PI / 2 - dir * 0.16;
        knob.position.set(0.32 + dir * 0.198, 2.014, 2.735);
        cockpitInteriorGroup.add(knob);
    });

    const cockpitWheel = new THREE.Group();
    cockpitWheel.name = 'Steering_Wheel';
    cockpitWheel.position.set(0.32, 2.015, 2.66);
    cockpitWheel.rotation.x = 0.56;

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.0165, 24, 56), gasketMat);
    cockpitWheel.add(rim);
    [-1, 1].forEach(side => {
        const grip = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.0192, 14, 12, 0.44), darkTrimMat);
        grip.rotation.z = side > 0 ? -0.22 : Math.PI - 0.22;
        cockpitWheel.add(grip);
    });
    const topBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.146, 0.0185, 12, 10, 0.14),
        new THREE.MeshMatcapMaterial({ matcap: satinCap, color: 0xf59e0b })
    );
    topBand.rotation.z = Math.PI / 2 - 0.07;
    cockpitWheel.add(topBand);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.060, 0.042, 28), darkTrimMat);
    hub.rotation.x = Math.PI / 2;
    cockpitWheel.add(hub);
    const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0035, 10, 28), brushedAluMat);
    hubRing.position.z = -0.022;
    cockpitWheel.add(hubRing);

    [-1, 1].forEach(dir => {
        const hSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.100, 0.031, 0.020), darkTrimMat);
        hSpoke.position.set(dir * 0.090, -0.004, 0.002);
        cockpitWheel.add(hSpoke);
        const btnPad = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.020, 0.024), gunmetalMat);
        btnPad.position.set(dir * 0.090, -0.004, -0.001);
        cockpitWheel.add(btnPad);

        const vSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.104, 0.020), gunmetalMat);
        vSpoke.rotation.z = dir * 0.56;
        vSpoke.position.set(dir * 0.050, -0.080, 0.003);
        cockpitWheel.add(vSpoke);
    });
    cockpitInteriorGroup.add(cockpitWheel);
    steeringWheel = cockpitWheel;

    // =========================================================================
    // 6. EXTRA-TALL PANORAMIC WINDSHIELD, WIDE A-PILLARS, SLIM HEADER & WIPERS
    // =========================================================================
    const gBot = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.032, 0.04), gasketMat);
    gBot.position.set(0, 1.955, 3.165); cockpitInteriorGroup.add(gBot);
    const gTop = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.034, 0.04), gasketMat);
    gTop.position.set(0, 3.165, 3.07); cockpitInteriorGroup.add(gTop);
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(2.40, 1.22), glassTintMat);
    glassPane.position.set(0, 2.56, 3.12);
    glassPane.rotation.y = Math.PI;
    glassPane.rotation.x = 0.08;
    cockpitInteriorGroup.add(glassPane);

    [-1, 1].forEach(dir => {
        const gSide = new THREE.Mesh(new THREE.BoxGeometry(0.028, 1.24, 0.04), gasketMat);
        gSide.position.set(dir * 1.18, 2.56, 3.12);
        gSide.rotation.x = -0.085;
        cockpitInteriorGroup.add(gSide);

        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.072, 1.32, 0.090), darkTrimMat);
        pillar.position.set(dir * 1.22, 2.55, 3.09);
        pillar.rotation.order = 'YXZ';
        pillar.rotation.x = -0.085;
        pillar.rotation.z = -dir * 0.04;
        cockpitInteriorGroup.add(pillar);

        const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.05), headlinerMat);
        sideRail.position.set(dir * 1.26, 3.20, 2.15);
        cockpitInteriorGroup.add(sideRail);
    });
    const rGrab = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 10), gunmetalMat);
    rGrab.position.set(-1.155, 2.48, 3.045);
    rGrab.rotation.x = -0.085;
    cockpitInteriorGroup.add(rGrab);
    [2.32, 2.64].forEach(gy => {
        const brk = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.020, 0.030), darkTrimMat);
        brk.position.set(-1.182, gy, 3.065);
        cockpitInteriorGroup.add(brk);
    });

    // High slim headliner, overhead console & sun visors (keeps upper windshield airy!)
    const headliner = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.24, 2.25), headlinerMat);
    headliner.position.set(0, 3.30, 2.18);
    cockpitInteriorGroup.add(headliner);
    const overConsole = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.052, 0.28), darkTrimMat);
    overConsole.position.set(0, 3.165, 2.94);
    cockpitInteriorGroup.add(overConsole);
    const domeLight = new THREE.Mesh(
        new THREE.BoxGeometry(0.13, 0.014, 0.055),
        new THREE.MeshBasicMaterial({ color: 0xffe9c2 })
    );
    domeLight.position.set(0, 3.136, 2.86);
    cockpitInteriorGroup.add(domeLight);
    [-0.64, 0.64].forEach(vx => {
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.044, 0.026), trimMat);
        visor.position.set(vx, 3.145, 3.00);
        visor.rotation.x = 0.20;
        cockpitInteriorGroup.add(visor);
    });

    // 2 Realistic Windshield Wipers resting flush along new lower windshield edge
    cockpitWipers = [];
    [-0.42, 0.44].forEach(wx => {
        const piv = new THREE.Group();
        piv.position.set(wx - 0.24, 1.985, 3.135);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.013, 0.014), gasketMat);
        arm.position.set(0.14, 0.014, 0);
        arm.rotation.z = 0.06;
        piv.add(arm);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.017, 0.016), gasketMat);
        blade.position.set(0.28, 0.025, 0.002);
        blade.rotation.z = 0.02;
        piv.add(blade);
        cockpitInteriorGroup.add(piv);
        cockpitWipers.push(piv);
    });

    // =========================================================================
    // 7. OVERHEAD DIGITAL BACKUP CAMERA MONITOR (`Backup_Monitor`)
    //    + EXTERIOR TWIN-ARM LIVE SIDE MIRRORS (OUTSIDE A-PILLARS!)
    // =========================================================================
    try {
        rearMirrorRT = new THREE.WebGLRenderTarget(320, 160);
        rearMirrorCamera = new THREE.PerspectiveCamera(58, 2.0, 0.5, 220);

        const monGrp = new THREE.Group();
        monGrp.name = 'Backup_Monitor';
        monGrp.position.set(0, 3.01, 2.91);
        // Sturdy mounting stem into overhead console
        const monStem = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.04), darkTrimMat);
        monStem.position.set(0, 0.115, 0.02); monGrp.add(monStem);
        // Glare shield bezel
        const monBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.185, 0.038), darkTrimMat);
        monGrp.add(monBody);
        const monHood = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.014, 0.075), gasketMat);
        monHood.position.set(0, 0.095, -0.024); monGrp.add(monHood);
        // Live rear camera feed
        const monScreen = new THREE.Mesh(
            new THREE.PlaneGeometry(0.328, 0.148),
            new THREE.MeshBasicMaterial({ map: rearMirrorRT.texture })
        );
        monScreen.position.set(0, 0.008, -0.021);
        monScreen.rotation.y = Math.PI;
        monGrp.add(monScreen);
        // Subtle "ARKA KAMERA • CANLI" header strip
        if (Tex.backupOverlay) {
            const ov = new THREE.Mesh(
                new THREE.PlaneGeometry(0.328, 0.030),
                new THREE.MeshBasicMaterial({ map: Tex.backupOverlay, transparent: true, depthWrite: false })
            );
            ov.position.set(0, 0.067, -0.023);
            ov.rotation.y = Math.PI;
            monGrp.add(ov);
        }
        // Tiny green power LED + bottom micro buttons
        const pwrLed = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
        pwrLed.position.set(-0.148, -0.078, -0.022); monGrp.add(pwrLed);
        [-0.04, 0, 0.04].forEach(bx => {
            const btn = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.006), brushedAluMat);
            btn.position.set(bx, -0.078, -0.021); monGrp.add(btn);
        });
        cockpitInteriorGroup.add(monGrp);

        // Live Exterior Left & Right Commercial Truck Mirrors (OUTSIDE A-pillars on twin tubular arms!)
        leftMirrorRT = new THREE.WebGLRenderTarget(192, 160);
        leftMirrorCamera = new THREE.PerspectiveCamera(46, 192 / 160, 0.5, 220);
        rightMirrorRT = new THREE.WebGLRenderTarget(192, 160);
        rightMirrorCamera = new THREE.PerspectiveCamera(46, 192 / 160, 0.5, 220);

        [
            { dir: 1, rt: leftMirrorRT },
            { dir: -1, rt: rightMirrorRT }
        ].forEach(({ dir, rt }) => {
            // Twin tubular dark-steel exterior mirror brackets attached outside A-pillars!
            [2.68, 2.26].forEach(ay => {
                const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), darkTrimMat);
                arm.rotation.z = Math.PI / 2;
                arm.position.set(dir * 1.26, ay, 3.12);
                cockpitInteriorGroup.add(arm);
            });
            const vPost = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.44, 8), darkTrimMat);
            vPost.position.set(dir * 1.36, 2.47, 3.12);
            cockpitInteriorGroup.add(vPost);

            // Thin-bezel main vertical truck mirror housing OUTSIDE A-pillar
            const mGrp = new THREE.Group();
            mGrp.position.set(dir * 1.36, 2.50, 3.10);
            mGrp.rotation.y = dir * 0.22;
            const mBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.30, 0.048), gasketMat);
            mGrp.add(mBody);
            const mGlass = new THREE.Mesh(
                new THREE.PlaneGeometry(0.158, 0.276),
                new THREE.MeshBasicMaterial({ map: rt.texture })
            );
            mGlass.position.z = -0.026;
            mGlass.rotation.y = Math.PI;
            mGrp.add(mGlass);
            cockpitInteriorGroup.add(mGrp);

            // Lower blind-spot wide-angle mirror housing
            const wGrp = new THREE.Group();
            wGrp.position.set(dir * 1.36, 2.24, 3.10);
            wGrp.rotation.y = dir * 0.22;
            const wBody = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.115, 0.044), gasketMat);
            wGrp.add(wBody);
            const wGlass = new THREE.Mesh(
                new THREE.PlaneGeometry(0.148, 0.094),
                new THREE.MeshBasicMaterial({ map: rt.texture })
            );
            wGlass.position.z = -0.024;
            wGlass.rotation.y = Math.PI;
            wGrp.add(wGlass);
            cockpitInteriorGroup.add(wGrp);
        });
    } catch (e) {
        rearMirrorRT = null; rearMirrorCamera = null;
        leftMirrorRT = null; leftMirrorCamera = null;
        rightMirrorRT = null; rightMirrorCamera = null;
    }

    truckSuspensionGroup.add(cockpitInteriorGroup);
}
