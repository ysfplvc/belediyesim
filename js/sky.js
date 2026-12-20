/**
 * ============================================================
 * 4. PROCEDURAL SKY DOME & DRIFTING CLOUDS
 * ============================================================
 */
function buildSkyAndClouds() {
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 32; skyCanvas.height = 256;
    const sctx = skyCanvas.getContext('2d');
    const grad = sctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#4c7fb0');
    grad.addColorStop(0.45, '#7fa8cc');
    grad.addColorStop(0.78, '#b8cfe0');
    grad.addColorStop(1.0, '#d2dde4');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 32, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    const skyDome = new THREE.Mesh(
        new THREE.SphereGeometry(280, 20, 14),
        new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    scene.add(skyDome);

    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xedf2f7, roughness: 0.96, metalness: 0.0 });
    for (let i = 0; i < 14; i++) {
        const cg = new THREE.Group();
        const puffs = 3 + (i % 3);
        for (let p = 0; p < puffs; p++) {
            const m = new THREE.Mesh(new THREE.SphereGeometry(4.5 + Math.random() * 3.5, 8, 6), cloudMat);
            m.position.set((p - 1) * 5.2, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 3.2);
            m.scale.set(1.3, 0.52, 0.95);
            cg.add(m);
        }
        cg.position.set(-140 + Math.random() * 280, 54 + Math.random() * 18, -140 + Math.random() * 280);
        scene.add(cg);
        clouds.push({ group: cg, speed: 0.65 + Math.random() * 0.75 });
    }
}
