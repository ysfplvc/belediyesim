/**
 * ============================================================
 * 2. PROCEDURAL PBR CANVAS TEXTURES (DIFFUSE, BUMP, ROUGH,
 *    NIGHT EMISSIVE WINDOWS, RECYCLING DECAL, LIVE DASHBOARD)
 * ============================================================
 */
const Tex = {};

function makeNoiseBump(size, base, amp, streakX = 0) {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = `rgb(${base},${base},${base})`;
    ctx.fillRect(0, 0, size, size);
    const count = size * size * 0.08;
    for (let i = 0; i < count; i++) {
        const v = Math.max(0, Math.min(255, base + Math.floor((Math.random() - 0.5) * 2 * amp)));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.random() * size, Math.random() * size, streakX ? 4 : 2, 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}

function makeRecyclingDecalTex() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f2f7f3';
    ctx.fillRect(0, 0, 512, 256);

    // Subtle green inner border
    ctx.strokeStyle = '#2CA83A';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, 484, 228);

    // Side accent stripes
    ctx.fillStyle = '#2CA83A';
    ctx.fillRect(36, 118, 96, 20);
    ctx.fillRect(380, 118, 96, 20);
    ctx.fillStyle = 'rgba(44,168,58,0.28)';
    ctx.fillRect(36, 102, 96, 6);
    ctx.fillRect(36, 148, 96, 6);
    ctx.fillRect(380, 102, 96, 6);
    ctx.fillRect(380, 148, 96, 6);

    // Soft circular ring
    ctx.beginPath();
    ctx.arc(256, 128, 92, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(44,168,58,0.24)';
    ctx.lineWidth = 5;
    ctx.stroke();

    // 3-arrow Mobius recycling symbol
    ctx.save();
    ctx.translate(256, 130);
    for (let k = 0; k < 3; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI * 2) / 3);
        // Dark folded tail
        ctx.fillStyle = '#1b6f26';
        ctx.beginPath();
        ctx.moveTo(-64, 42);
        ctx.lineTo(-42, 42);
        ctx.lineTo(-30, 18);
        ctx.lineTo(-52, 18);
        ctx.closePath();
        ctx.fill();
        // Main bright green shaft + arrowhead
        ctx.fillStyle = '#2CA83A';
        ctx.beginPath();
        ctx.moveTo(-58, 54);
        ctx.lineTo(-2, 54);
        ctx.lineTo(-2, 66);
        ctx.lineTo(30, 44);
        ctx.lineTo(-2, 22);
        ctx.lineTo(-2, 34);
        ctx.lineTo(-48, 34);
        ctx.closePath();
        ctx.fill();
        // Crisp crease line
        ctx.strokeStyle = '#f2f7f3';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-56, 42);
        ctx.lineTo(-40, 42);
        ctx.stroke();
        ctx.restore();
    }
    ctx.restore();

    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
}

function buildDashboardTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    Tex.dashCanvas = c;
    Tex.dashCtx = c.getContext('2d');
    Tex.dashTex = new THREE.CanvasTexture(c);
    Tex.dashTex.encoding = THREE.sRGBEncoding;
    updateDashboardTexture(0, 0, 'D', false);
}

function updateDashboardTexture(kmh, rpmNorm, gear, lightsOn) {
    const ctx = Tex.dashCtx;
    if (!ctx) return;
    const w = 512, h = 160;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Subtle bezel line
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Left RPM gauge
    const drawGauge = (cx, cy, r, frac, color, label, valText) => {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22);
        ctx.stroke();

        ctx.strokeStyle = color;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * Math.max(0, Math.min(1, frac))));
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 28px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(valText, cx, cy + 8);
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(label, cx, cy + 30);
    };

    drawGauge(96, 86, 56, rpmNorm, rpmNorm > 0.8 ? '#f97316' : '#38bdf8', 'DEVİR x1000', (rpmNorm * 3.0).toFixed(1));
    drawGauge(416, 86, 56, kmh / 50, '#22c55e', 'KM/S', String(Math.round(kmh)));

    // Center Gear & Indicators
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(198, 28, 116, 104);
    ctx.fillStyle = gear === 'D' ? '#22c55e' : '#f59e0b';
    ctx.font = 'bold 58px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(gear, 256, 86);

    ctx.fillStyle = lightsOn ? '#38bdf8' : '#334155';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(lightsOn ? 'FAR AÇIK' : 'FAR KAPALI', 256, 114);

    if (Tex.dashTex) Tex.dashTex.needsUpdate = true;
}

function buildTextures() {
    // 1. Matte Weathered Asphalt + Bump
    const rc = document.createElement('canvas');
    rc.width = 512; rc.height = 512;
    const rctx = rc.getContext('2d');
    rctx.fillStyle = '#363c44';
    rctx.fillRect(0, 0, 512, 512);
    rctx.fillStyle = 'rgba(18,22,26,0.24)';
    rctx.fillRect(92, 0, 58, 512);
    rctx.fillRect(362, 0, 58, 512);
    for (let i = 0; i < 9500; i++) {
        const v = 40 + Math.floor(Math.random() * 28);
        rctx.fillStyle = 'rgb(' + v + ',' + (v + 1) + ',' + (v + 3) + ')';
        rctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    rctx.fillStyle = '#d4d7d2';
    rctx.fillRect(250, 28, 12, 180);
    rctx.fillRect(250, 284, 12, 180);
    rctx.fillStyle = 'rgba(212,215,210,0.45)';
    rctx.fillRect(14, 0, 8, 512);
    rctx.fillRect(490, 0, 8, 512);
    Tex.road = new THREE.CanvasTexture(rc);
    Tex.road.wrapS = Tex.road.wrapT = THREE.RepeatWrapping;
    Tex.road.anisotropy = 8;
    Tex.roadBump = makeNoiseBump(256, 128, 42);

    // 2. Concrete Sidewalk Tiles + Bump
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
    sctx.strokeStyle = 'rgba(65,70,74,0.48)';
    sctx.lineWidth = 2;
    for (let g = 0; g <= 256; g += 64) {
        sctx.beginPath(); sctx.moveTo(g, 0); sctx.lineTo(g, 256); sctx.stroke();
        sctx.beginPath(); sctx.moveTo(0, g); sctx.lineTo(256, g); sctx.stroke();
    }
    Tex.sidewalk = new THREE.CanvasTexture(sc);
    Tex.sidewalk.wrapS = Tex.sidewalk.wrapT = THREE.RepeatWrapping;
    Tex.sidewalkBump = makeNoiseBump(256, 128, 28);

    // 3. Natural Grass + Bump
    const gc = document.createElement('canvas');
    gc.width = 256; gc.height = 256;
    const gctx = gc.getContext('2d');
    gctx.fillStyle = '#4e673b';
    gctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6500; i++) {
        const r = 56 + Math.floor(Math.random() * 26);
        const g = 80 + Math.floor(Math.random() * 28);
        const b = 42 + Math.floor(Math.random() * 18);
        gctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
        gctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
    Tex.grass = new THREE.CanvasTexture(gc);
    Tex.grass.wrapS = Tex.grass.wrapT = THREE.RepeatWrapping;
    Tex.grass.repeat.set(56, 56);
    Tex.grassBump = makeNoiseBump(128, 128, 35);
    Tex.grassBump.repeat.set(56, 56);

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
    Tex.dirt.repeat.set(8, 8);

    // 5. Rugged Debris-Flecked Waste Mound Texture
    const mc = document.createElement('canvas');
    mc.width = 512; mc.height = 512;
    const mctx = mc.getContext('2d');
    mctx.fillStyle = '#4c4135';
    mctx.fillRect(0, 0, 512, 512);
    const debrisPalette = ['#38312a', '#5f5143', '#2d333b', '#6d6255', '#1f2937', '#7c6f60', '#3f4a3c', '#8a7965'];
    for (let i = 0; i < 4800; i++) {
        mctx.fillStyle = debrisPalette[Math.floor(Math.random() * debrisPalette.length)];
        mctx.fillRect(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 10, 3 + Math.random() * 8);
    }
    Tex.wasteMound = new THREE.CanvasTexture(mc);
    Tex.wasteMound.wrapS = Tex.wasteMound.wrapT = THREE.RepeatWrapping;
    Tex.wasteMound.repeat.set(3, 3);
    Tex.wasteBump = makeNoiseBump(256, 128, 80);
    Tex.wasteBump.repeat.set(3, 3);

    // 6. Tire Tread Texture + Bump
    const tc = document.createElement('canvas');
    tc.width = 128; tc.height = 128;
    const tctx = tc.getContext('2d');
    tctx.fillStyle = '#1b1d20';
    tctx.fillRect(0, 0, 128, 128);
    tctx.fillStyle = '#2d3138';
    for (let y = 0; y < 128; y += 16) {
        tctx.fillRect(8, y + 2, 26, 10);
        tctx.fillRect(42, y + 6, 44, 10);
        tctx.fillRect(94, y + 2, 26, 10);
    }
    Tex.tireTread = new THREE.CanvasTexture(tc);
    Tex.tireTread.wrapS = Tex.tireTread.wrapT = THREE.RepeatWrapping;
    Tex.tireTread.repeat.set(1, 5);
    Tex.tireBump = new THREE.CanvasTexture(tc);
    Tex.tireBump.wrapS = Tex.tireBump.wrapT = THREE.RepeatWrapping;
    Tex.tireBump.repeat.set(1, 5);

    // 7. Hazard Stripes (Yellow/Black)
    const hc = document.createElement('canvas');
    hc.width = 128; hc.height = 32;
    const hctx = hc.getContext('2d');
    hctx.fillStyle = '#F5A623';
    hctx.fillRect(0, 0, 128, 32);
    hctx.fillStyle = '#1e2024';
    for (let x = -32; x < 160; x += 24) {
        hctx.beginPath(); hctx.moveTo(x, 32); hctx.lineTo(x + 12, 32); hctx.lineTo(x + 26, 0); hctx.lineTo(x + 14, 0); hctx.closePath(); hctx.fill();
    }
    Tex.hazard = new THREE.CanvasTexture(hc);
    Tex.hazard.wrapS = Tex.hazard.wrapT = THREE.RepeatWrapping;
    Tex.hazard.repeat.set(4, 1);

    // 8. Rear Chevron Warning Plate (Red/Yellow)
    const cc = document.createElement('canvas');
    cc.width = 128; cc.height = 48;
    const cctx = cc.getContext('2d');
    cctx.fillStyle = '#E53935';
    cctx.fillRect(0, 0, 128, 48);
    cctx.fillStyle = '#FBC02D';
    for (let x = -32; x < 160; x += 28) {
        cctx.beginPath(); cctx.moveTo(x, 48); cctx.lineTo(x + 14, 48); cctx.lineTo(x + 34, 0); cctx.lineTo(x + 20, 0); cctx.closePath(); cctx.fill();
    }
    Tex.chevron = new THREE.CanvasTexture(cc);

    // 9. Bottom Lifter Red-White Reflector Strip
    const bc = document.createElement('canvas');
    bc.width = 256; bc.height = 32;
    const bctx = bc.getContext('2d');
    bctx.fillStyle = '#f1f5f9';
    bctx.fillRect(0, 0, 256, 32);
    bctx.fillStyle = '#D91E18';
    for (let x = 0; x < 256; x += 32) {
        bctx.fillRect(x, 0, 16, 32);
    }
    Tex.redWhiteStrip = new THREE.CanvasTexture(bc);

    // 10. Anti-slip Aluminum Diamond Tread
    const stc = document.createElement('canvas');
    stc.width = 128; stc.height = 64;
    const stctx = stc.getContext('2d');
    stctx.fillStyle = '#9aa1a8';
    stctx.fillRect(0, 0, 128, 64);
    stctx.fillStyle = '#cbd2d9';
    for (let y = 6; y < 64; y += 12) {
        for (let x = 6; x < 128; x += 16) {
            stctx.fillRect(x, y, 7, 3);
        }
    }
    Tex.stepGrate = new THREE.CanvasTexture(stc);

    // 11. Sidewalk Yellow Grid Slot
    const grc = document.createElement('canvas');
    grc.width = 128; grc.height = 128;
    const grctx = grc.getContext('2d');
    grctx.fillStyle = 'rgba(0,0,0,0)';
    grctx.clearRect(0, 0, 128, 128);
    grctx.strokeStyle = '#eab308';
    grctx.lineWidth = 8;
    grctx.strokeRect(8, 8, 112, 112);
    grctx.fillStyle = 'rgba(234,179,8,0.16)';
    grctx.fillRect(12, 12, 104, 104);
    Tex.binZone = new THREE.CanvasTexture(grc);

    // 12. Recycling Decal Panel & Live Cockpit Dashboard
    Tex.decalRecycle = makeRecyclingDecalTex();
    buildDashboardTexture();

    // 13. Crisp Signage Generator
    function makeSignTex(title, subtitle, bg, border) {
        const yc = document.createElement('canvas');
        yc.width = 512; yc.height = 160;
        const yctx = yc.getContext('2d');
        yctx.fillStyle = bg;
        yctx.fillRect(0, 0, 512, 160);
        yctx.strokeStyle = border;
        yctx.lineWidth = 10;
        yctx.strokeRect(10, 10, 492, 140);
        yctx.fillStyle = '#ffffff';
        yctx.font = 'bold 46px sans-serif';
        yctx.textAlign = 'center';
        yctx.textBaseline = 'middle';
        yctx.fillText(title, 256, 62);
        if (subtitle) {
            yctx.fillStyle = border;
            yctx.font = 'bold 26px sans-serif';
            yctx.fillText(subtitle, 256, 118);
        }
        return new THREE.CanvasTexture(yc);
    }
    Tex.yardSign = makeSignTex('ATIK DEPOLAMA SAHASI', 'DÖKÜM VE AKTARMA TESİSİ', '#1e293b', '#f59e0b');
    Tex.gateSign = makeSignTex('KONTROLLÜ GİRİŞ', 'KANTAR • YAVAŞLAYIN', '#7f1d1d', '#fde047');

    // 14. Building Facades (Daytime + Warm Glowing Night Emissive Maps!)
    const palettes = [
        { wall: '#c7bba8', trim: '#a69a88', frame: '#e2ded6' },
        { wall: '#bfa08c', trim: '#9e816e', frame: '#ddd3ca' },
        { wall: '#b0bcc5', trim: '#8f9ba4', frame: '#dae1e6' },
        { wall: '#c8c4b4', trim: '#a7a394', frame: '#e1dfd5' },
        { wall: '#b7a99a', trim: '#96897b', frame: '#dad1c6' },
        { wall: '#c2b0a3', trim: '#a08f82', frame: '#e2d7cf' }
    ];
    Tex.facades = [];
    Tex.facadesNight = [];
    palettes.forEach(p => {
        const fc = document.createElement('canvas');
        fc.width = 256; fc.height = 512;
        const fctx = fc.getContext('2d');

        const nc = document.createElement('canvas');
        nc.width = 256; nc.height = 512;
        const nctx = nc.getContext('2d');
        nctx.fillStyle = '#000000';
        nctx.fillRect(0, 0, 256, 512);

        fctx.fillStyle = p.wall;
        fctx.fillRect(0, 0, 256, 512);
        for (let i = 0; i < 1600; i++) {
            fctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)';
            fctx.fillRect(Math.random() * 256, Math.random() * 512, 4, 4);
        }
        for (let row = 0; row < 5; row++) {
            const y = 32 + row * 90;
            for (let col = 0; col < 3; col++) {
                const x = 22 + col * 78;
                fctx.fillStyle = p.frame;
                fctx.fillRect(x - 4, y - 4, 58, 60);
                fctx.fillStyle = '#334556';
                fctx.fillRect(x, y, 50, 52);
                fctx.fillStyle = 'rgba(180,210,230,0.14)';
                fctx.fillRect(x, y, 22, 52);
                fctx.fillStyle = p.frame;
                fctx.fillRect(x + 23, y, 4, 52);
                fctx.fillStyle = p.trim;
                fctx.fillRect(x - 6, y + 54, 62, 7);

                // Warm lit apartment window ~45% chance for night mode!
                if (Math.random() < 0.48) {
                    const warm = Math.random() > 0.35 ? '#ffd48a' : '#ffe8b8';
                    nctx.fillStyle = warm;
                    nctx.fillRect(x + 2, y + 2, 20, 48);
                    nctx.fillRect(x + 28, y + 2, 20, 48);
                }
            }
        }
        Tex.facades.push(new THREE.CanvasTexture(fc));
        Tex.facadesNight.push(new THREE.CanvasTexture(nc));
    });
}
