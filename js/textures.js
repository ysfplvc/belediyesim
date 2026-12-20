/**
 * ============================================================
 * 2. PROCEDURAL CANVAS TEXTURES (CITY, LANDFILL, TIRE TREADS)
 * ============================================================
 */
const Tex = {};
function buildTextures() {
    // 1. Matte Weathered Asphalt
    const rc = document.createElement('canvas');
    rc.width = 512; rc.height = 512;
    const rctx = rc.getContext('2d');
    rctx.fillStyle = '#363b42';
    rctx.fillRect(0, 0, 512, 512);
    rctx.fillStyle = 'rgba(20,23,27,0.22)';
    rctx.fillRect(92, 0, 58, 512);
    rctx.fillRect(362, 0, 58, 512);
    for (let i = 0; i < 9000; i++) {
        const v = 40 + Math.floor(Math.random() * 28);
        rctx.fillStyle = 'rgb(' + v + ',' + (v + 1) + ',' + (v + 3) + ')';
        rctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    rctx.fillStyle = '#d0d3cf';
    rctx.fillRect(250, 28, 12, 180);
    rctx.fillRect(250, 284, 12, 180);
    rctx.fillStyle = 'rgba(208,211,207,0.42)';
    rctx.fillRect(14, 0, 8, 512);
    rctx.fillRect(490, 0, 8, 512);
    Tex.road = new THREE.CanvasTexture(rc);
    Tex.road.wrapS = Tex.road.wrapT = THREE.RepeatWrapping;
    Tex.road.anisotropy = 4;

    // 2. Concrete Sidewalk Tiles
    const sc = document.createElement('canvas');
    sc.width = 256; sc.height = 256;
    const sctx = sc.getContext('2d');
    sctx.fillStyle = '#8b9094';
    sctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3600; i++) {
        const v = 126 + Math.floor(Math.random() * 24);
        sctx.fillStyle = 'rgb(' + v + ',' + v + ',' + (v - 2) + ')';
        sctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    sctx.strokeStyle = 'rgba(65,70,74,0.45)';
    sctx.lineWidth = 2;
    for (let g = 0; g <= 256; g += 64) {
        sctx.beginPath(); sctx.moveTo(g, 0); sctx.lineTo(g, 256); sctx.stroke();
        sctx.beginPath(); sctx.moveTo(0, g); sctx.lineTo(256, g); sctx.stroke();
    }
    Tex.sidewalk = new THREE.CanvasTexture(sc);
    Tex.sidewalk.wrapS = Tex.sidewalk.wrapT = THREE.RepeatWrapping;

    // 3. Natural Grass
    const gc = document.createElement('canvas');
    gc.width = 256; gc.height = 256;
    const gctx = gc.getContext('2d');
    gctx.fillStyle = '#4e673b';
    gctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6000; i++) {
        const r = 56 + Math.floor(Math.random() * 26);
        const g = 80 + Math.floor(Math.random() * 28);
        const b = 42 + Math.floor(Math.random() * 18);
        gctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
        gctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
    Tex.grass = new THREE.CanvasTexture(gc);
    Tex.grass.wrapS = Tex.grass.wrapT = THREE.RepeatWrapping;
    Tex.grass.repeat.set(36, 36);

    // 4. Tire-Track Dirt & Gravel for Landfill Pad
    const dc = document.createElement('canvas');
    dc.width = 512; dc.height = 512;
    const dctx = dc.getContext('2d');
    dctx.fillStyle = '#5e5042';
    dctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 10000; i++) {
        const v = 64 + Math.floor(Math.random() * 40);
        dctx.fillStyle = 'rgb(' + (v + 18) + ',' + (v + 6) + ',' + (v - 8) + ')';
        dctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
    }
    dctx.fillStyle = 'rgba(42,34,26,0.22)';
    dctx.fillRect(140, 0, 44, 512);
    dctx.fillRect(320, 0, 44, 512);
    Tex.dirt = new THREE.CanvasTexture(dc);
    Tex.dirt.wrapS = Tex.dirt.wrapT = THREE.RepeatWrapping;
    Tex.dirt.repeat.set(6, 6);

    // 5. Rugged Debris-Flecked Waste Mound Texture
    const mc = document.createElement('canvas');
    mc.width = 512; mc.height = 512;
    const mctx = mc.getContext('2d');
    mctx.fillStyle = '#4c4135';
    mctx.fillRect(0, 0, 512, 512);
    const debrisPalette = ['#38312a', '#5f5143', '#2d333b', '#6d6255', '#1f2937', '#7c6f60', '#3f4a3c', '#8a7965'];
    for (let i = 0; i < 4200; i++) {
        mctx.fillStyle = debrisPalette[Math.floor(Math.random() * debrisPalette.length)];
        mctx.fillRect(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 10, 3 + Math.random() * 8);
    }
    Tex.wasteMound = new THREE.CanvasTexture(mc);
    Tex.wasteMound.wrapS = Tex.wasteMound.wrapT = THREE.RepeatWrapping;
    Tex.wasteMound.repeat.set(3, 3);

    // 6. Tire Tread Texture
    const tc = document.createElement('canvas');
    tc.width = 128; tc.height = 128;
    const tctx = tc.getContext('2d');
    tctx.fillStyle = '#1b1d20';
    tctx.fillRect(0, 0, 128, 128);
    tctx.fillStyle = '#2a2d32';
    for (let y = 0; y < 128; y += 16) {
        tctx.fillRect(8, y + 2, 26, 10);
        tctx.fillRect(42, y + 6, 44, 10);
        tctx.fillRect(94, y + 2, 26, 10);
    }
    Tex.tireTread = new THREE.CanvasTexture(tc);
    Tex.tireTread.wrapS = Tex.tireTread.wrapT = THREE.RepeatWrapping;
    Tex.tireTread.repeat.set(1, 5);

    // 7. Hazard Stripes (Yellow/Black)
    const hc = document.createElement('canvas');
    hc.width = 128; hc.height = 32;
    const hctx = hc.getContext('2d');
    hctx.fillStyle = '#d49a1a';
    hctx.fillRect(0, 0, 128, 32);
    hctx.fillStyle = '#1b1d20';
    for (let x = -32; x < 160; x += 24) {
        hctx.beginPath();
        hctx.moveTo(x, 32); hctx.lineTo(x + 12, 32);
        hctx.lineTo(x + 28, 0); hctx.lineTo(x + 16, 0);
        hctx.closePath(); hctx.fill();
    }
    Tex.hazard = new THREE.CanvasTexture(hc);
    Tex.hazard.wrapS = Tex.hazard.wrapT = THREE.RepeatWrapping;

    // 8. Red/Yellow Rear Chevron Warning Plates
    const cc = document.createElement('canvas');
    cc.width = 128; cc.height = 32;
    const cctx = cc.getContext('2d');
    cctx.fillStyle = '#FBC02D';
    cctx.fillRect(0, 0, 128, 32);
    cctx.fillStyle = '#E53935';
    for (let x = -32; x < 160; x += 28) {
        cctx.beginPath();
        cctx.moveTo(x, 32); cctx.lineTo(x + 14, 32);
        cctx.lineTo(x + 30, 0); cctx.lineTo(x + 16, 0);
        cctx.closePath(); cctx.fill();
    }
    Tex.chevron = new THREE.CanvasTexture(cc);
    Tex.chevron.wrapS = Tex.chevron.wrapT = THREE.RepeatWrapping;

    // 9. Red/White Barrier & Lower Lifter Safety Strip
    const bc = document.createElement('canvas');
    bc.width = 128; bc.height = 32;
    const bctx = bc.getContext('2d');
    bctx.fillStyle = '#eceff1';
    bctx.fillRect(0, 0, 128, 32);
    bctx.fillStyle = '#d91e18';
    for (let x = 0; x < 128; x += 32) {
        bctx.fillRect(x, 0, 16, 32);
    }
    Tex.barrier = new THREE.CanvasTexture(bc);
    Tex.barrier.wrapS = Tex.barrier.wrapT = THREE.RepeatWrapping;
    Tex.barrier.repeat.set(4, 1);

    Tex.redWhiteStrip = new THREE.CanvasTexture(bc);
    Tex.redWhiteStrip.wrapS = Tex.redWhiteStrip.wrapT = THREE.RepeatWrapping;
    Tex.redWhiteStrip.repeat.set(3, 1);

    // 10. Yellow-Orange Reflective Side Safety Tape
    const stc = document.createElement('canvas');
    stc.width = 128; stc.height = 16;
    const stctx = stc.getContext('2d');
    stctx.fillStyle = '#F5A623';
    stctx.fillRect(0, 0, 128, 16);
    stctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let x = 0; x < 128; x += 16) {
        stctx.fillRect(x, 0, 4, 16);
    }
    Tex.safetyTape = new THREE.CanvasTexture(stc);
    Tex.safetyTape.wrapS = Tex.safetyTape.wrapT = THREE.RepeatWrapping;
    Tex.safetyTape.repeat.set(6, 1);

    // 11. Ribbed Aluminum Grate for Footboards & Cab Steps
    const grc = document.createElement('canvas');
    grc.width = 64; grc.height = 64;
    const grctx = grc.getContext('2d');
    grctx.fillStyle = '#b4b9bf';
    grctx.fillRect(0, 0, 64, 64);
    grctx.fillStyle = '#5c636b';
    for (let y = 4; y < 64; y += 8) {
        for (let x = 4; x < 64; x += 8) {
            grctx.fillRect(x, y, 4, 4);
        }
    }
    Tex.grate = new THREE.CanvasTexture(grc);
    Tex.grate.wrapS = Tex.grate.wrapT = THREE.RepeatWrapping;
    Tex.grate.repeat.set(2, 2);

    // 12. Landfill Signs
    function makeSignTex(title, subtitle, bg, border) {
        const yc = document.createElement('canvas');
        yc.width = 512; yc.height = 128;
        const yctx = yc.getContext('2d');
        yctx.fillStyle = bg || '#1d2630';
        yctx.fillRect(0, 0, 512, 128);
        yctx.strokeStyle = border || '#d49a1a';
        yctx.lineWidth = 8;
        yctx.strokeRect(6, 6, 500, 116);
        yctx.fillStyle = '#f8fafc';
        yctx.font = 'bold 34px sans-serif';
        yctx.textAlign = 'center';
        yctx.fillText(title, 256, subtitle ? 58 : 76);
        if (subtitle) {
            yctx.fillStyle = '#fbbf24';
            yctx.font = 'bold 22px sans-serif';
            yctx.fillText(subtitle, 256, 96);
        }
        return new THREE.CanvasTexture(yc);
    }
    Tex.gantrySign = makeSignTex('ATIK DEPOLAMA SAHASI', 'ATIK DÖKÜM VE TRANSFER MERKEZİ', '#1b242e', '#d49a1a');
    Tex.securitySign = makeSignTex('KANTAR / GÜVENLİK', '', '#1e293b', '#38bdf8');
    Tex.dumpBaySign = makeSignTex('BOŞALTMA ALANI', 'GERİ YANAŞIP BOŞALTINIZ', '#2b1e16', '#f59e0b');

    // 13. Turkish Neighborhood Building Facades
    const palettes = [
        { wall: '#b8a993', shopBg: '#323940', awning: '#8b2929', sign: 'FIRIN' },
        { wall: '#a86e54', shopBg: '#2e343a', awning: '#1f5e36', sign: 'MARKET' },
        { wall: '#7f878f', shopBg: '#31373d', awning: '#1f427d', sign: 'ECZANE' },
        { wall: '#c1b8a7', shopBg: '#3b332e', awning: '#874819', sign: 'KAFE' },
        { wall: '#b59c6b', shopBg: '#2f382f', awning: '#2d6a3e', sign: 'MANAV' }
    ];
    Tex.facades = palettes.map(pal => {
        const fc = document.createElement('canvas');
        fc.width = 256; fc.height = 512;
        const fctx = fc.getContext('2d');
        fctx.fillStyle = pal.wall;
        fctx.fillRect(0, 0, 256, 512);
        for (let i = 0; i < 1600; i++) {
            fctx.fillStyle = 'rgba(0,0,0,0.035)';
            fctx.fillRect(Math.random() * 256, Math.random() * 512, 3, 3);
        }
        fctx.fillStyle = pal.shopBg;
        fctx.fillRect(0, 400, 256, 112);
        fctx.fillStyle = pal.awning;
        fctx.fillRect(10, 406, 236, 30);
        fctx.fillStyle = '#f8fafc';
        fctx.font = 'bold 18px sans-serif';
        fctx.textAlign = 'center';
        fctx.fillText(pal.sign, 128, 427);
        fctx.fillStyle = '#202b36';
        fctx.fillRect(22, 444, 130, 62);
        fctx.fillStyle = '#18212a';
        fctx.fillRect(168, 444, 66, 62);
        for (let row = 0; row < 4; row++) {
            const y = 32 + row * 90;
            for (let col = 0; col < 3; col++) {
                const x = 22 + col * 78;
                fctx.fillStyle = '#d4d8dc';
                fctx.fillRect(x - 3, y - 3, 56, 60);
                fctx.fillStyle = '#2c3d4d';
                fctx.fillRect(x, y, 50, 54);
                fctx.fillStyle = 'rgba(205,225,240,0.22)';
                fctx.fillRect(x + 4, y + 4, 20, 46);
            }
        }
        return new THREE.CanvasTexture(fc);
    });
}
