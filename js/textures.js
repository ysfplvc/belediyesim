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
    c.width = 1024; c.height = 320;
    Tex.dashCanvas = c;
    Tex.dashCtx = c.getContext('2d');
    Tex.dashTex = new THREE.CanvasTexture(c);
    Tex.dashTex.encoding = THREE.sRGBEncoding;
    Tex.dashTex.anisotropy = 4;
    updateDashboardTexture(0, 0, 'D', false);

    // High-res modern wide Center Multimedia / NAV Touchscreen CanvasTexture (512x320)
    const gc = document.createElement('canvas');
    gc.width = 512; gc.height = 320;
    Tex.gpsCanvas = gc;
    Tex.gpsCtx = gc.getContext('2d');
    Tex.gpsTex = new THREE.CanvasTexture(gc);
    Tex.gpsTex.encoding = THREE.sRGBEncoding;
    Tex.gpsTex.anisotropy = 4;

    // Subtle crisp overlay badge for Overhead Backup Monitor
    const bc = document.createElement('canvas');
    bc.width = 512; bc.height = 48;
    const bctx = bc.getContext('2d');
    bctx.clearRect(0, 0, 512, 48);
    bctx.fillStyle = 'rgba(10,14,20,0.62)';
    bctx.fillRect(0, 0, 512, 48);
    bctx.fillStyle = '#22c55e';
    bctx.beginPath(); bctx.arc(24, 24, 7, 0, Math.PI * 2); bctx.fill();
    bctx.fillStyle = '#e2e8f0';
    bctx.font = 'bold 21px ui-monospace, monospace';
    bctx.textAlign = 'left'; bctx.textBaseline = 'middle';
    bctx.fillText('ARKA KAMERA • CANLI', 42, 25);
    bctx.fillStyle = '#94a3b8';
    bctx.font = 'bold 17px ui-monospace, monospace';
    bctx.textAlign = 'right';
    bctx.fillText('REC', 488, 25);
    Tex.backupOverlay = new THREE.CanvasTexture(bc);
    Tex.backupOverlay.encoding = THREE.sRGBEncoding;
}

function updateDashboardTexture(kmh, rpmNorm, gear, lightsOn) {
    const ctx = Tex.dashCtx;
    if (!ctx) return;
    const w = 1024, h = 320;
    const isNight = (typeof state !== 'undefined' && state.timeOfDay === 2);
    const isDusk = (typeof state !== 'undefined' && state.timeOfDay === 1);
    const hazardsOn = (typeof state !== 'undefined' && !!state.hazardsOn);
    const beaconOn = (typeof state !== 'undefined' && !!state.beaconOn);
    const turnSig = (typeof state !== 'undefined' && state.turnSignal) || 0;
    const fuelVal = (typeof state !== 'undefined' && typeof state.fuel === 'number') ? state.fuel : 100;
    const blinkOn = (Math.floor(performance.now() / 360) % 2) === 0;
    const leftArrowOn = blinkOn && (hazardsOn || turnSig === -1);
    const rightArrowOn = blinkOn && (hazardsOn || turnSig === 1);

    // Deep anti-glare LCD instrument backing
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#070c12');
    bg.addColorStop(1, '#101822');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Crisp subtle top/bottom brushed silver accent hairlines
    ctx.fillStyle = isNight ? 'rgba(148,186,225,0.28)' : 'rgba(154,164,178,0.35)';
    ctx.fillRect(0, 0, w, 3);
    ctx.fillRect(0, h - 3, w, 3);

    const drawDial = (cx, cy, r, frac, maxLabel, unit, accentCol, barLeft, barVal, barCol, barTxt) => {
        // Recessed aluminum ring frame
        ctx.fillStyle = '#060a0f';
        ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#6f7c8c';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, r + 3, 0, Math.PI * 2); ctx.stroke();

        const startA = Math.PI * 0.76;
        const endA = Math.PI * 2.24;
        ctx.strokeStyle = '#1c2633';
        ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(cx, cy, r - 10, startA, endA); ctx.stroke();
        ctx.strokeStyle = accentCol;
        ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(cx, cy, r - 10, startA, startA + (endA - startA) * Math.max(0, Math.min(1, frac))); ctx.stroke();

        // Radial ticks + crisp numerals
        const total = 12;
        for (let i = 0; i <= total; i++) {
            const t = i / total;
            const a = startA + t * (endA - startA);
            const major = i % 2 === 0;
            const isRed = i >= 10;
            ctx.strokeStyle = isRed ? '#ef4444' : (major ? '#e8eef5' : '#64748b');
            ctx.lineWidth = major ? 4 : 2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * (r - (major ? 26 : 19)), cy + Math.sin(a) * (r - (major ? 26 : 19)));
            ctx.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
            ctx.stroke();

            if (major) {
                const nVal = Math.round(t * maxLabel);
                ctx.fillStyle = isRed ? '#fca5a5' : (isNight ? '#dbeafe' : '#cbd5e1');
                ctx.font = 'bold 17px ui-monospace, monospace';
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(String(nVal), cx + Math.cos(a) * (r - 42), cy + Math.sin(a) * (r - 42));
            }
        }

        // Readout label inside lower dial
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(unit, cx, cy + 54);

        // Crisp glowing needle
        const nAng = startA + Math.max(0, Math.min(1, frac)) * (endA - startA);
        ctx.strokeStyle = isDusk ? '#fbbf24' : '#f97316';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(nAng) * 18, cy - Math.sin(nAng) * 18);
        ctx.lineTo(cx + Math.cos(nAng) * (r - 22), cy + Math.sin(nAng) * (r - 22));
        ctx.stroke();

        ctx.fillStyle = '#1f2937';
        ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#9aa4b2'; ctx.lineWidth = 3; ctx.stroke();

        // Corner mini bar gauge (Temp / Fuel & Air Pressure)
        const bx = barLeft ? 28 : w - 158;
        const by = h - 38;
        ctx.fillStyle = '#16202d';
        ctx.fillRect(bx, by, 130, 14);
        ctx.fillStyle = barCol;
        ctx.fillRect(bx + 2, by + 2, Math.round(126 * barVal), 10);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 14px ui-monospace, monospace';
        ctx.textAlign = barLeft ? 'left' : 'right';
        ctx.fillText(barTxt, barLeft ? bx : bx + 130, by - 9);
    };

    // Left: Analog RPM Dial (0..3.0 x1000) + Engine Temp bar
    drawDial(212, 156, 128, rpmNorm, 30, 'DEVİR x100', rpmNorm > 0.8 ? '#f97316' : '#38bdf8', true, 0.56, '#f59e0b', 'ISI 88°C');
    // Right: Analog Speed Dial (0..60 km/sa) + Live Fuel gauge!
    const fuelCol = fuelVal < 20 ? '#ef4444' : (fuelVal < 40 ? '#f59e0b' : '#22c55e');
    drawDial(812, 156, 128, kmh / 60, 60, 'KM / SA', '#22c55e', false, Math.max(0.02, fuelVal / 100), fuelCol, 'YAKIT ' + Math.round(fuelVal) + '%');

    // Blinking green left/right turn signal arrows (top corners of center LCD!)
    const drawArrow = (ax, ay, dir, active) => {
        ctx.fillStyle = active ? '#22c55e' : '#182433';
        ctx.beginPath();
        ctx.moveTo(ax + dir * 20, ay);
        ctx.lineTo(ax - dir * 4, ay - 15);
        ctx.lineTo(ax - dir * 4, ay - 6);
        ctx.lineTo(ax - dir * 20, ay - 6);
        ctx.lineTo(ax - dir * 20, ay + 6);
        ctx.lineTo(ax - dir * 4, ay + 6);
        ctx.lineTo(ax - dir * 4, ay + 15);
        ctx.closePath();
        ctx.fill();
    };
    drawArrow(422, 54, -1, leftArrowOn);
    drawArrow(602, 54,  1, rightArrowOn);

    // Center Digital Info Display (gear D/R, live km/s, active icons FAR / İKAZ / DÖRTLÜ)
    ctx.fillStyle = '#0e1722';
    ctx.fillRect(386, 26, 252, 268);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(386, 26, 252, 268);

    // Big crisp gear badge
    ctx.fillStyle = gear === 'D' ? '#22c55e' : '#f59e0b';
    ctx.font = 'bold 116px ui-monospace, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(gear, 512, 108);

    // Crisp digital speed right below gear
    ctx.fillStyle = isNight ? '#e0f2fe' : '#f8fafc';
    ctx.font = 'bold 54px ui-monospace, monospace';
    ctx.fillText(String(Math.round(kmh)), 488, 198);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 19px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('km/s', 536, 204);

    // Divider line
    ctx.fillStyle = '#1f2d3f';
    ctx.fillRect(408, 234, 208, 2);

    // Active status indicator pills (FAR / İKAZ / DÖRTLÜ)
    const drawPill = (px, text, on, onCol) => {
        ctx.fillStyle = on ? onCol : '#182230';
        ctx.fillRect(px, 248, 66, 30);
        ctx.fillStyle = on ? '#071018' : '#526277';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, px + 33, 264);
    };
    drawPill(404, 'FAR', lightsOn, '#38bdf8');
    drawPill(479, 'İKAZ', beaconOn, '#f59e0b');
    drawPill(554, 'DÖRTLÜ', hazardsOn, '#ef4444');

    if (Tex.dashTex) Tex.dashTex.needsUpdate = true;
}

function makeAwningTex(stripeA, stripeB) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    for (let x = 0; x < 256; x += 32) {
        ctx.fillStyle = (x / 32) % 2 === 0 ? stripeA : stripeB;
        ctx.fillRect(x, 0, 32, 128);
    }
    // Subtle fabric shade gradient + front scalloped edge shadow
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(0,0,0,0.22)');
    g.addColorStop(0.8, 'rgba(255,255,255,0.04)');
    g.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
}

function makeDashLeatherTex() {
    // Clean neutral anthracite micro-grain automotive polymer (NO yellow dashed road lines!)
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    // Bright neutral micro-grain texture (final anthracite tone controlled by matcap * material tint -> no double-darkening!)
    ctx.fillStyle = '#bcc6d4';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 18000; i++) {
        const v = 160 + Math.floor(Math.random() * 58);
        ctx.fillStyle = `rgb(${v},${v + 5},${v + 11})`;
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 2, 2);
    }
    // Very faint cool-grey matte weave shading
    for (let y = 0; y < 512; y += 6) {
        ctx.fillStyle = y % 12 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
        ctx.fillRect(0, y, 512, 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 2);
    t.encoding = THREE.sRGBEncoding;

    // Matching subtle grain bump/roughness map
    Tex.dashBump = makeNoiseBump(256, 128, 30);
    Tex.dashBump.repeat.set(3, 2);

    // Neutral bright woven fabric headliner texture (tinted to smoke-grey by matcap material!)
    const hc = document.createElement('canvas');
    hc.width = 256; hc.height = 256;
    const hctx = hc.getContext('2d');
    hctx.fillStyle = '#ccd4df';
    hctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 4) {
        hctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)';
        hctx.fillRect(0, y, 256, 2);
    }
    for (let i = 0; i < 6500; i++) {
        const v = 180 + Math.floor(Math.random() * 48);
        hctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
        hctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    Tex.headlinerTex = new THREE.CanvasTexture(hc);
    Tex.headlinerTex.wrapS = Tex.headlinerTex.wrapT = THREE.RepeatWrapping;
    Tex.headlinerTex.repeat.set(4, 2);
    Tex.headlinerTex.encoding = THREE.sRGBEncoding;

    return t;
}

function makePedSignTex() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(64, 18); ctx.lineTo(106, 98); ctx.lineTo(22, 98); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.arc(64, 48, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(60, 56, 8, 18);
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(62, 74); ctx.lineTo(52, 92); ctx.moveTo(66, 74); ctx.lineTo(76, 92); ctx.stroke();
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
}

function makeContactShadowTex() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(6, 10, 14, 0.58)');
    g.addColorStop(0.50, 'rgba(6, 10, 14, 0.34)');
    g.addColorStop(0.82, 'rgba(6, 10, 14, 0.10)');
    g.addColorStop(1.0, 'rgba(6, 10, 14, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
}

function makeBarkTextures() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 512;
    const ctx = c.getContext('2d');
    const bc = document.createElement('canvas');
    bc.width = 256; bc.height = 512;
    const bctx = bc.getContext('2d');

    ctx.fillStyle = '#624b37';
    ctx.fillRect(0, 0, 256, 512);
    bctx.fillStyle = '#787878';
    bctx.fillRect(0, 0, 256, 512);

    // Deep vertical furrowed ridges
    for (let i = 0; i < 65; i++) {
        const x = Math.random() * 256;
        const w = 4 + Math.random() * 14;
        const dark = Math.random() > 0.45;
        ctx.strokeStyle = dark ? 'rgba(54,39,26,0.62)' : 'rgba(132,106,82,0.46)';
        ctx.lineWidth = w;
        bctx.strokeStyle = dark ? 'rgba(30,30,30,0.72)' : 'rgba(210,210,210,0.5)';
        bctx.lineWidth = w;
        ctx.beginPath(); bctx.beginPath();
        ctx.moveTo(x, 0); bctx.moveTo(x, 0);
        let cx = x;
        for (let y = 0; y <= 512; y += 64) {
            cx += (Math.random() - 0.5) * 10;
            ctx.lineTo(cx, y); bctx.lineTo(cx, y);
        }
        ctx.stroke(); bctx.stroke();
    }
    // Fine bark grain & subtle lichen
    for (let i = 0; i < 1600; i++) {
        const v = 50 + Math.floor(Math.random() * 48);
        ctx.fillStyle = Math.random() > 0.06
            ? `rgba(${v + 18},${v},${v - 14},0.28)`
            : 'rgba(84,104,64,0.28)';
        ctx.fillRect(Math.random() * 256, Math.random() * 512, 2 + Math.random() * 3, 6 + Math.random() * 14);
    }
    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.encoding = THREE.sRGBEncoding;
    const bump = new THREE.CanvasTexture(bc);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    return { map, bump };
}

function makePineBranchCardTex() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    // Draw woody branching stems fanning radially from bottom center
    const twigs = [];
    for (let s = 0; s < 11; s++) {
        const t = (s / 10) * 2 - 1; // -1..1
        const len = 185 + (1 - Math.abs(t)) * 215 + Math.random() * 40;
        const ang = -Math.PI / 2 + t * 0.92 + (Math.random() - 0.5) * 0.14;
        const ex = 256 + Math.cos(ang) * len;
        const ey = 468 + Math.sin(ang) * len;
        twigs.push({ x0: 256, y0: 468, cx: 256 + Math.cos(ang) * len * 0.48 + (Math.random() - 0.5) * 26, cy: 468 + Math.sin(ang) * len * 0.45, x1: ex, y1: ey, ang });
    }

    // Back-layer dark needles first for rich internal depth
    const drawNeedles = (layer) => {
        twigs.forEach(tw => {
            const steps = layer === 0 ? 34 : 26;
            for (let i = 1; i <= steps; i++) {
                const u = i / steps;
                const inv = 1 - u;
                const px = inv * inv * tw.x0 + 2 * inv * u * tw.cx + u * u * tw.x1;
                const py = inv * inv * tw.y0 + 2 * inv * u * tw.cy + u * u * tw.y1;
                const nCount = layer === 0 ? 6 : 5;
                for (let n = 0; n < nCount; n++) {
                    const side = n % 2 === 0 ? 1 : -1;
                    const spread = (0.35 + Math.random() * 0.72) * side;
                    const nAng = tw.ang + spread;
                    const nLen = (32 + Math.random() * 28) * (1.0 - u * 0.25);
                    if (layer === 0) {
                        const r = 34 + Math.floor(u * 26 + Math.random() * 16);
                        const g = 70 + Math.floor(u * 38 + Math.random() * 18);
                        const b = 38 + Math.floor(u * 18 + Math.random() * 12);
                        ctx.strokeStyle = `rgba(${r},${g},${b},0.97)`;
                        ctx.lineWidth = 6.2;
                    } else {
                        const r = 62 + Math.floor(u * 42 + Math.random() * 22);
                        const g = 108 + Math.floor(u * 48 + Math.random() * 22);
                        const b = 52 + Math.floor(u * 24 + Math.random() * 14);
                        ctx.strokeStyle = `rgba(${r},${g},${b},0.96)`;
                        ctx.lineWidth = 4.2;
                    }
                    ctx.beginPath();
                    ctx.moveTo(px, py);
                    ctx.lineTo(px + Math.cos(nAng) * nLen, py + Math.sin(nAng) * nLen);
                    ctx.stroke();
                }
            }
        });
    };

    ctx.lineCap = 'round';
    drawNeedles(0);

    // Woody stems tucked inside needles
    ctx.strokeStyle = '#3d2c1e';
    ctx.lineWidth = 7;
    twigs.forEach(tw => {
        ctx.beginPath();
        ctx.moveTo(tw.x0, tw.y0);
        ctx.quadraticCurveTo(tw.cx, tw.cy, tw.x1, tw.y1);
        ctx.stroke();
    });

    drawNeedles(1);

    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
}

function makeLeafClusterCardTex() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    // Subtle interior woody branchlets
    ctx.strokeStyle = '#473625';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
        ctx.beginPath();
        ctx.moveTo(256, 256);
        ctx.quadraticCurveTo(
            256 + Math.cos(ang + 0.2) * 85,
            256 + Math.sin(ang + 0.2) * 85,
            256 + Math.cos(ang) * 165,
            256 + Math.sin(ang) * 165
        );
        ctx.stroke();
    }

    // 185 layered individual broadleaf leaves (dark core -> sunlit warm tips, airy natural gaps!)
    for (let i = 0; i < 185; i++) {
        const layer = i / 185; // 0 = shaded underside, 1 = sunlit crown highlights
        const rad = Math.sqrt(Math.random()) * (196 - (1 - layer) * 18);
        const theta = Math.random() * Math.PI * 2;
        const lx = 256 + Math.cos(theta) * rad + (Math.random() - 0.5) * 16;
        const ly = 256 + Math.sin(theta) * rad + (Math.random() - 0.5) * 16;
        const lw = 18 + Math.random() * 19;
        const lh = 9 + Math.random() * 11;
        const rot = theta + (Math.random() - 0.5) * 1.6;

        const r = Math.floor(32 + layer * 62 + Math.random() * 24);
        const g = Math.floor(62 + layer * 78 + Math.random() * 26);
        const b = Math.floor(26 + layer * 30 + Math.random() * 16);

        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.fillStyle = `rgba(${r},${g},${b},0.97)`;
        ctx.beginPath();
        ctx.moveTo(-lw, 0);
        ctx.quadraticCurveTo(0, -lh * 1.25, lw, 0);
        ctx.quadraticCurveTo(0, lh * 1.25, -lw, 0);
        ctx.fill();
        // Faint central leaf vein on outer sunlit leaves
        if (layer > 0.45) {
            ctx.strokeStyle = `rgba(${Math.min(255, r + 35)},${Math.min(255, g + 35)},${Math.min(255, b + 20)},0.45)`;
            ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(-lw * 0.7, 0); ctx.lineTo(lw * 0.75, 0); ctx.stroke();
        }
        ctx.restore();
    }

    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
}

function makeBushCardTex() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    for (let i = 0; i < 110; i++) {
        const layer = i / 110;
        const radX = (Math.random() - 0.5) * 185;
        const radY = (1 - Math.sqrt(Math.random())) * 170;
        const lx = 128 + radX * (0.45 + 0.55 * (radY / 170));
        const ly = 238 - radY;
        const r = Math.floor(30 + layer * 54 + Math.random() * 20);
        const g = Math.floor(54 + layer * 68 + Math.random() * 24);
        const b = Math.floor(24 + layer * 22 + Math.random() * 14);
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate((Math.random() - 0.5) * 2.4);
        ctx.fillStyle = `rgba(${r},${g},${b},0.98)`;
        ctx.beginPath();
        ctx.ellipse(0, 0, 12 + Math.random() * 12, 6 + Math.random() * 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
}

function makeGrassTuftCardTex() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    ctx.lineCap = 'round';

    for (let i = 0; i < 34; i++) {
        const bx = 56 + Math.random() * 144;
        const h = 85 + Math.random() * 145;
        const bend = (bx - 128) * 0.65 + (Math.random() - 0.5) * 58;
        const isDry = Math.random() > 0.72;
        const grad = ctx.createLinearGradient(bx, 250, bx + bend, 250 - h);
        grad.addColorStop(0.0, 'rgba(34, 48, 22, 0.98)');
        grad.addColorStop(0.55, isDry ? 'rgba(92, 96, 48, 0.96)' : 'rgba(66, 94, 40, 0.96)');
        grad.addColorStop(1.0, isDry ? 'rgba(138, 128, 72, 0.94)' : 'rgba(104, 128, 58, 0.94)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 4.5 + Math.random() * 4.5;
        ctx.beginPath();
        ctx.moveTo(bx, 252);
        ctx.quadraticCurveTo(bx + bend * 0.35, 250 - h * 0.55, bx + bend, 250 - h);
        ctx.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
}

function makeMountainRockTextures() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    const bc = document.createElement('canvas');
    bc.width = 512; bc.height = 512;
    const bctx = bc.getContext('2d');

    // Neutral light rock base so vertex colors (forest / rock / peak) multiply naturally!
    ctx.fillStyle = '#d4d0ca';
    ctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 512, 512);

    // Layered geological strata bands
    for (let y = 0; y < 512; y += 14 + Math.random() * 18) {
        const shade = 165 + Math.floor(Math.random() * 65);
        const h = 8 + Math.random() * 18;
        ctx.fillStyle = `rgba(${shade},${shade - 3},${shade - 8},0.32)`;
        ctx.fillRect(0, y, 512, h);
        const bVal = 70 + Math.floor(Math.random() * 125);
        bctx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.48)`;
        bctx.fillRect(0, y, 512, h);
    }

    // Angular rock cracks & fractures
    for (let i = 0; i < 120; i++) {
        let x = Math.random() * 512, y = Math.random() * 512;
        ctx.strokeStyle = 'rgba(70,66,62,0.34)';
        ctx.lineWidth = 1.5 + Math.random() * 2.5;
        bctx.strokeStyle = 'rgba(20,20,20,0.65)';
        bctx.lineWidth = 2 + Math.random() * 3;
        ctx.beginPath(); bctx.beginPath();
        ctx.moveTo(x, y); bctx.moveTo(x, y);
        for (let s = 0; s < 5; s++) {
            x += (Math.random() - 0.35) * 48;
            y += (Math.random() - 0.5) * 28;
            ctx.lineTo(x, y); bctx.lineTo(x, y);
        }
        ctx.stroke(); bctx.stroke();
    }

    // Fine scree & granite speckle
    for (let i = 0; i < 9000; i++) {
        const v = 135 + Math.floor(Math.random() * 95);
        ctx.fillStyle = `rgba(${v},${v - 2},${v - 5},0.22)`;
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
        const bv = 55 + Math.floor(Math.random() * 145);
        bctx.fillStyle = `rgba(${bv},${bv},${bv},0.24)`;
        bctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
    }

    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(22, 22);
    map.encoding = THREE.sRGBEncoding;
    map.anisotropy = 4;
    const bump = new THREE.CanvasTexture(bc);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(22, 22);
    return { map, bump };
}

function buildTextures() {
    // 1. High-Res Weathered Municipal Asphalt (1024x1024) + Roughness + Bump
    const rc = document.createElement('canvas');
    rc.width = 1024; rc.height = 1024;
    const rctx = rc.getContext('2d');
    const rrc = document.createElement('canvas');
    rrc.width = 512; rrc.height = 512;
    const rrctx = rrc.getContext('2d');
    const rbc = document.createElement('canvas');
    rbc.width = 512; rbc.height = 512;
    const rbctx = rbc.getContext('2d');

    rctx.fillStyle = '#626870';
    rctx.fillRect(0, 0, 1024, 1024);
    rrctx.fillStyle = '#e6e6e6'; // high matte roughness baseline (~0.90)
    rrctx.fillRect(0, 0, 512, 512);
    rbctx.fillStyle = '#808080';
    rbctx.fillRect(0, 0, 512, 512);

    // Subtle darker asphalt patch repairs
    const patchSpots = [
        { x: 140, y: 180, w: 190, h: 240 },
        { x: 640, y: 610, w: 220, h: 210 },
        { x: 260, y: 760, w: 160, h: 150 }
    ];
    patchSpots.forEach(p => {
        rctx.fillStyle = 'rgba(62,67,74,0.38)';
        rctx.fillRect(p.x, p.y, p.w, p.h);
        rctx.strokeStyle = 'rgba(38,42,48,0.52)';
        rctx.lineWidth = 5;
        rctx.strokeRect(p.x, p.y, p.w, p.h);
        rrctx.fillStyle = 'rgba(182,182,182,0.60)';
        rrctx.fillRect(p.x * 0.5, p.y * 0.5, p.w * 0.5, p.h * 0.5);
    });

    // Polished longitudinal tire wear tracks (slightly darker + noticeably smoother roughness!)
    const trackXs = [155, 295, 680, 820];
    trackXs.forEach(tx => {
        const tg = rctx.createLinearGradient(tx - 54, 0, tx + 54, 0);
        tg.addColorStop(0, 'rgba(42,46,52,0)');
        tg.addColorStop(0.5, 'rgba(42,46,52,0.30)');
        tg.addColorStop(1, 'rgba(42,46,52,0)');
        rctx.fillStyle = tg;
        rctx.fillRect(tx - 54, 0, 108, 1024);

        const rg = rrctx.createLinearGradient(tx * 0.5 - 27, 0, tx * 0.5 + 27, 0);
        rg.addColorStop(0, 'rgba(155,155,155,0)');
        rg.addColorStop(0.5, 'rgba(155,155,155,0.75)');
        rg.addColorStop(1, 'rgba(155,155,155,0)');
        rrctx.fillStyle = rg;
        rrctx.fillRect(tx * 0.5 - 27, 0, 54, 512);
    });

    // Subtle curb/gutter grime on road edges
    const leftGrime = rctx.createLinearGradient(0, 0, 110, 0);
    leftGrime.addColorStop(0, 'rgba(54,52,46,0.46)');
    leftGrime.addColorStop(1, 'rgba(54,52,46,0)');
    rctx.fillStyle = leftGrime;
    rctx.fillRect(0, 0, 110, 1024);
    const rightGrime = rctx.createLinearGradient(1024, 0, 914, 0);
    rightGrime.addColorStop(0, 'rgba(54,52,46,0.46)');
    rightGrime.addColorStop(1, 'rgba(54,52,46,0)');
    rctx.fillStyle = rightGrime;
    rctx.fillRect(914, 0, 110, 1024);

    // Rich sunlit asphalt aggregate stone speckle
    for (let i = 0; i < 32000; i++) {
        const v = 76 + Math.floor(Math.random() * 44);
        rctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
        rctx.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
    }
    for (let i = 0; i < 14000; i++) {
        const bv = 86 + Math.floor(Math.random() * 88);
        rbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        rbctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }

    // Fine dark tar seal cracks
    rctx.strokeStyle = 'rgba(18,20,24,0.68)';
    rctx.lineWidth = 3;
    rbctx.strokeStyle = 'rgba(35,35,35,0.75)';
    rbctx.lineWidth = 2;
    for (let c = 0; c < 12; c++) {
        let cx = 60 + Math.random() * 900, cy = Math.random() * 1024;
        rctx.beginPath(); rbctx.beginPath();
        rctx.moveTo(cx, cy); rbctx.moveTo(cx * 0.5, cy * 0.5);
        for (let s = 0; s < 5; s++) {
            cx += (Math.random() - 0.5) * 85;
            cy += (Math.random() - 0.35) * 95;
            rctx.lineTo(cx, cy); rbctx.lineTo(cx * 0.5, cy * 0.5);
        }
        rctx.stroke(); rbctx.stroke();
    }

    // Crisp weathered lane markings (tile = 14m long -> ~3.5m dash)
    rctx.fillStyle = 'rgba(222,224,218,0.88)';
    rctx.fillRect(502, 70, 20, 320);
    rctx.fillRect(502, 580, 20, 320);
    rctx.fillStyle = 'rgba(214,216,210,0.48)';
    rctx.fillRect(36, 0, 14, 1024);
    rctx.fillRect(974, 0, 14, 1024);
    // Faint tire chipping across painted lines
    for (let i = 0; i < 180; i++) {
        rctx.fillStyle = 'rgba(98,104,112,0.42)';
        rctx.fillRect(498 + Math.random() * 28, Math.random() * 1024, 4, 6);
    }

    Tex.road = new THREE.CanvasTexture(rc);
    Tex.road.wrapS = Tex.road.wrapT = THREE.RepeatWrapping;
    Tex.road.encoding = THREE.sRGBEncoding;
    Tex.road.anisotropy = 8;
    Tex.roadRough = new THREE.CanvasTexture(rrc);
    Tex.roadRough.wrapS = Tex.roadRough.wrapT = THREE.RepeatWrapping;
    Tex.roadRough.anisotropy = 4;
    Tex.roadBump = new THREE.CanvasTexture(rbc);
    Tex.roadBump.wrapS = Tex.roadBump.wrapT = THREE.RepeatWrapping;
    Tex.roadBump.anisotropy = 4;

    // Matching plain sRGB asphalt texture for intersections (zero blue-grey slab mismatch!)
    const ic = document.createElement('canvas');
    ic.width = 512; ic.height = 512;
    const ictx = ic.getContext('2d');
    ictx.fillStyle = '#5f656d';
    ictx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 12000; i++) {
        const v = 74 + Math.floor(Math.random() * 44);
        ictx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
        ictx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    ictx.strokeStyle = 'rgba(26,30,36,0.34)';
    ictx.lineWidth = 2;
    for (let c = 0; c < 4; c++) {
        let cx = Math.random() * 512, cy = Math.random() * 512;
        ictx.beginPath(); ictx.moveTo(cx, cy);
        for (let s = 0; s < 4; s++) { cx += (Math.random() - 0.5) * 90; cy += (Math.random() - 0.5) * 90; ictx.lineTo(cx, cy); }
        ictx.stroke();
    }
    Tex.interAsphalt = new THREE.CanvasTexture(ic);
    Tex.interAsphalt.wrapS = Tex.interAsphalt.wrapT = THREE.RepeatWrapping;
    Tex.interAsphalt.encoding = THREE.sRGBEncoding;
    Tex.interAsphalt.anisotropy = 8;

    // 2. High-Detail Concrete Paver Sidewalk (512x512) + Roughness + Bump
    const sc = document.createElement('canvas');
    sc.width = 512; sc.height = 512;
    const sctx = sc.getContext('2d');
    const src = document.createElement('canvas');
    src.width = 512; src.height = 512;
    const srctx = src.getContext('2d');
    const sbc = document.createElement('canvas');
    sbc.width = 512; sbc.height = 512;
    const sbctx = sbc.getContext('2d');

    const tile = 64; // 8x8 tiles per repeat
    for (let gy = 0; gy < 8; gy++) {
        for (let gx = 0; gx < 8; gx++) {
            const x = gx * tile, y = gy * tile;
            const tone = 132 + Math.floor((Math.random() - 0.5) * 20);
            const warm = Math.floor((Math.random() - 0.5) * 8);
            sctx.fillStyle = `rgb(${tone + warm},${tone},${tone - 3 - Math.floor(warm * 0.4)})`;
            sctx.fillRect(x, y, tile, tile);

            const rt = 205 + Math.floor((Math.random() - 0.5) * 32);
            srctx.fillStyle = `rgb(${rt},${rt},${rt})`;
            srctx.fillRect(x, y, tile, tile);

            sbctx.fillStyle = '#c8c8c8';
            sbctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
        }
    }
    for (let i = 0; i < 12000; i++) {
        const v = 115 + Math.floor(Math.random() * 44);
        sctx.fillStyle = Math.random() > 0.03 ? `rgba(${v},${v},${v - 2},0.35)` : 'rgba(66,78,52,0.22)';
        sctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    sctx.strokeStyle = 'rgba(54,58,62,0.62)';
    sctx.lineWidth = 3;
    sbctx.strokeStyle = '#303030';
    sbctx.lineWidth = 4;
    for (let g = 0; g <= 512; g += tile) {
        sctx.beginPath(); sctx.moveTo(g, 0); sctx.lineTo(g, 512); sctx.stroke();
        sctx.beginPath(); sctx.moveTo(0, g); sctx.lineTo(512, g); sctx.stroke();
        sbctx.beginPath(); sbctx.moveTo(g, 0); sbctx.lineTo(g, 512); sbctx.stroke();
        sbctx.beginPath(); sbctx.moveTo(0, g); sbctx.lineTo(512, g); sbctx.stroke();
    }
    Tex.sidewalk = new THREE.CanvasTexture(sc);
    Tex.sidewalk.wrapS = Tex.sidewalk.wrapT = THREE.RepeatWrapping;
    Tex.sidewalk.encoding = THREE.sRGBEncoding;
    Tex.sidewalk.anisotropy = 8;
    Tex.sidewalkRough = new THREE.CanvasTexture(src);
    Tex.sidewalkRough.wrapS = Tex.sidewalkRough.wrapT = THREE.RepeatWrapping;
    Tex.sidewalkBump = new THREE.CanvasTexture(sbc);
    Tex.sidewalkBump.wrapS = Tex.sidewalkBump.wrapT = THREE.RepeatWrapping;

    // 2B. Stone Curb Strip & Cast-Iron Storm Drain Grate
    const curc = document.createElement('canvas');
    curc.width = 512; curc.height = 64;
    const cuCtx = curc.getContext('2d');
    for (let x = 0; x < 512; x += 64) {
        const v = 136 + Math.floor((Math.random() - 0.5) * 24);
        cuCtx.fillStyle = `rgb(${v},${v},${v - 2})`;
        cuCtx.fillRect(x, 0, 62, 64);
        cuCtx.fillStyle = 'rgba(42,40,36,0.65)';
        cuCtx.fillRect(x + 62, 0, 2, 64);
        // Subtle lower curb grime
        const cg = cuCtx.createLinearGradient(0, 32, 0, 64);
        cg.addColorStop(0, 'rgba(30,28,24,0)');
        cg.addColorStop(1, 'rgba(30,28,24,0.42)');
        cuCtx.fillStyle = cg;
        cuCtx.fillRect(x, 32, 62, 32);
    }
    Tex.curb = new THREE.CanvasTexture(curc);
    Tex.curb.wrapS = Tex.curb.wrapT = THREE.RepeatWrapping;
    Tex.curb.repeat.set(6, 1);
    Tex.curb.encoding = THREE.sRGBEncoding;

    const dgc = document.createElement('canvas');
    dgc.width = 128; dgc.height = 128;
    const dgctx = dgc.getContext('2d');
    dgctx.fillStyle = '#090b0d';
    dgctx.fillRect(0, 0, 128, 128);
    dgctx.strokeStyle = '#333940';
    dgctx.lineWidth = 14;
    dgctx.strokeRect(7, 7, 114, 114);
    dgctx.fillStyle = '#2c3138';
    dgctx.fillRect(0, 58, 128, 12);
    for (let sx = 20; sx < 110; sx += 18) {
        dgctx.fillRect(sx, 10, 8, 108);
    }
    Tex.drainGrate = new THREE.CanvasTexture(dgc);
    Tex.drainGrate.encoding = THREE.sRGBEncoding;

    // 3. Natural Meadow Grass (512x512 painterly blades + varied dry/lush clumps) + Bump
    const gc = document.createElement('canvas');
    gc.width = 512; gc.height = 512;
    const gctx = gc.getContext('2d');
    gctx.fillStyle = '#5c7742';
    gctx.fillRect(0, 0, 512, 512);
    // Soft broad meadow tonal patches
    for (let i = 0; i < 48; i++) {
        const px = Math.random() * 512, py = Math.random() * 512, pr = 36 + Math.random() * 78;
        const dry = Math.random() > 0.6;
        const mg = gctx.createRadialGradient(px, py, 4, px, py, pr);
        mg.addColorStop(0, dry ? 'rgba(104,102,54,0.28)' : 'rgba(54,82,36,0.32)');
        mg.addColorStop(1, 'rgba(74,98,53,0)');
        gctx.fillStyle = mg;
        gctx.beginPath(); gctx.arc(px, py, pr, 0, Math.PI * 2); gctx.fill();
    }
    // Fine directional grass blade strokes
    gctx.lineWidth = 2;
    for (let i = 0; i < 11000; i++) {
        const gx = Math.random() * 512, gy = Math.random() * 512;
        const dry = Math.random() > 0.78;
        const r = dry ? (100 + Math.floor(Math.random() * 34)) : (52 + Math.floor(Math.random() * 32));
        const g = dry ? (102 + Math.floor(Math.random() * 26)) : (76 + Math.floor(Math.random() * 36));
        const b = 34 + Math.floor(Math.random() * 22);
        gctx.strokeStyle = `rgba(${r},${g},${b},0.65)`;
        gctx.beginPath();
        gctx.moveTo(gx, gy);
        gctx.lineTo(gx + (Math.random() - 0.5) * 5, gy - 4 - Math.random() * 7);
        gctx.stroke();
    }
    Tex.grass = new THREE.CanvasTexture(gc);
    Tex.grass.wrapS = Tex.grass.wrapT = THREE.RepeatWrapping;
    Tex.grass.repeat.set(36, 36);
    Tex.grass.encoding = THREE.sRGBEncoding;
    Tex.grass.anisotropy = 4;
    Tex.grassBump = makeNoiseBump(256, 128, 42);
    Tex.grassBump.repeat.set(36, 36);

    // 3B. Alpha-Cutout Foliage, Bark, Ground Clutter, Mountain Strata & Shared Contact Shadow
    const barkSet = makeBarkTextures();
    Tex.bark = barkSet.map;
    Tex.barkBump = barkSet.bump;
    Tex.pineBranch = makePineBranchCardTex();
    Tex.leafCluster = makeLeafClusterCardTex();
    Tex.bushCluster = makeBushCardTex();
    Tex.grassTuft = makeGrassTuftCardTex();
    const mtnSet = makeMountainRockTextures();
    Tex.mountainRock = mtnSet.map;
    Tex.mountainBump = mtnSet.bump;
    Tex.contactShadow = makeContactShadowTex();

    // 4. Tire-Track Dirt & Gravel for Landfill Pad
    const dc = document.createElement('canvas');
    dc.width = 512; dc.height = 512;
    const dctx = dc.getContext('2d');
    dctx.fillStyle = '#5e5042';
    dctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 12000; i++) {
        const v = 64 + Math.floor(Math.random() * 44);
        dctx.fillStyle = 'rgb(' + (v + 18) + ',' + (v + 6) + ',' + (v - 8) + ')';
        dctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
    }
    dctx.fillStyle = 'rgba(42,34,26,0.22)';
    dctx.fillRect(140, 0, 44, 512);
    dctx.fillRect(320, 0, 44, 512);
    Tex.dirt = new THREE.CanvasTexture(dc);
    Tex.dirt.wrapS = Tex.dirt.wrapT = THREE.RepeatWrapping;
    Tex.dirt.repeat.set(8, 8);
    Tex.dirt.encoding = THREE.sRGBEncoding;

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
    Tex.wasteMound.encoding = THREE.sRGBEncoding;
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
        yctx.font = 'bold 42px sans-serif';
        yctx.textAlign = 'center';
        yctx.textBaseline = 'middle';
        yctx.fillText(title, 256, 62, 468);
        if (subtitle) {
            yctx.fillStyle = border;
            yctx.font = 'bold 25px sans-serif';
            yctx.fillText(subtitle, 256, 118, 468);
        }
        return new THREE.CanvasTexture(yc);
    }
    Tex.yardSign = makeSignTex('ATIK DEPOLAMA SAHASI', 'DÖKÜM VE AKTARMA TESİSİ', '#1e293b', '#f59e0b');
    Tex.gateSign = makeSignTex('KONTROLLÜ GİRİŞ', 'KANTAR • YAVAŞLAYIN', '#7f1d1d', '#fde047');
    Tex.fuelSign = makeSignTex('AKARYAKIT', 'DİZEL • 7/24 AÇIK', '#991b1b', '#fbbf24');
    Tex.depotSign = makeSignTex('BELEDİYE PARK ALANI', 'ARAÇ DEĞİŞİM MERKEZİ', '#1e3a8a', '#38bdf8');

    // Crisp dashboard smartphone display texture (live-look route & clock)
    const phC = document.createElement('canvas');
    phC.width = 192; phC.height = 384;
    const ph = phC.getContext('2d');
    const phGrad = ph.createLinearGradient(0, 0, 0, 384);
    phGrad.addColorStop(0, '#0c1a2e'); phGrad.addColorStop(1, '#0a111a');
    ph.fillStyle = phGrad; ph.fillRect(0, 0, 192, 384);
    ph.fillStyle = '#38bdf8'; ph.font = 'bold 14px ui-monospace, monospace';
    ph.fillText('10:42', 14, 24);
    ph.textAlign = 'right'; ph.fillStyle = '#22c55e'; ph.fillText('5G ▌▌▌', 178, 24);
    // Mini route map preview
    ph.fillStyle = '#132236'; ph.fillRect(14, 44, 164, 244);
    ph.strokeStyle = '#2d4563'; ph.lineWidth = 6;
    [56, 96, 136].forEach(rx => { ph.beginPath(); ph.moveTo(rx, 44); ph.lineTo(rx, 288); ph.stroke(); });
    [104, 168, 232].forEach(ry => { ph.beginPath(); ph.moveTo(14, ry); ph.lineTo(178, ry); ph.stroke(); });
    ph.strokeStyle = '#22c55e'; ph.lineWidth = 5; ph.beginPath();
    ph.moveTo(96, 250); ph.lineTo(96, 168); ph.lineTo(136, 168); ph.lineTo(136, 104); ph.stroke();
    ph.fillStyle = '#fbbf24'; ph.beginPath(); ph.arc(136, 104, 8, 0, Math.PI * 2); ph.fill();
    ph.fillStyle = '#38bdf8'; ph.beginPath(); ph.arc(96, 250, 7, 0, Math.PI * 2); ph.fill();
    // Bottom phone nav card
    ph.fillStyle = '#162538'; ph.fillRect(14, 304, 164, 62);
    ph.fillStyle = '#f8fafc'; ph.textAlign = 'center'; ph.font = 'bold 18px sans-serif';
    ph.fillText('ROTA AKTİF', 96, 330);
    ph.fillStyle = '#22c55e'; ph.font = 'bold 13px ui-monospace, monospace';
    ph.fillText('⛽ AKARYAKIT • 🅿️ PARK', 96, 353);
    Tex.phoneTex = new THREE.CanvasTexture(phC);
    Tex.phoneTex.encoding = THREE.sRGBEncoding;

    // Crisp fine snowflake sprite texture (delicate crystal falloff, no fuzzy cotton ball halo)
    const snC = document.createElement('canvas');
    snC.width = 32; snC.height = 32;
    const snCtx = snC.getContext('2d');
    const snG = snCtx.createRadialGradient(16, 16, 0.5, 16, 16, 12);
    snG.addColorStop(0, 'rgba(255,255,255,0.96)');
    snG.addColorStop(0.32, 'rgba(235,244,252,0.72)');
    snG.addColorStop(0.70, 'rgba(218,232,248,0.16)');
    snG.addColorStop(1, 'rgba(255,255,255,0)');
    snCtx.fillStyle = snG; snCtx.fillRect(0, 0, 32, 32);
    Tex.snowFlake = new THREE.CanvasTexture(snC);

    // Realistic winter road overlay texture:
    // CLEAR wet salted asphalt in the middle + granular snow drifts hugging shoulders & faint center ridge!
    const srC = document.createElement('canvas');
    srC.width = 512; srC.height = 512;
    const sr = srC.getContext('2d');
    sr.clearRect(0, 0, 512, 512);
    // Light frosted dusting across lanes (keeps underlying asphalt cracks & lane lines clearly readable!)
    sr.fillStyle = 'rgba(214,224,234,0.22)';
    sr.fillRect(0, 0, 512, 512);
    // Thick granular wind-drifted snow shoulders along left & right curb edges
    const leftEdge = sr.createLinearGradient(0, 0, 128, 0);
    leftEdge.addColorStop(0.0, 'rgba(232,240,248,0.94)');
    leftEdge.addColorStop(0.50, 'rgba(224,234,244,0.78)');
    leftEdge.addColorStop(0.82, 'rgba(216,228,240,0.28)');
    leftEdge.addColorStop(1.0, 'rgba(216,228,240,0.0)');
    sr.fillStyle = leftEdge; sr.fillRect(0, 0, 128, 512);
    const rightEdge = sr.createLinearGradient(512, 0, 384, 0);
    rightEdge.addColorStop(0.0, 'rgba(232,240,248,0.94)');
    rightEdge.addColorStop(0.50, 'rgba(224,234,244,0.78)');
    rightEdge.addColorStop(0.82, 'rgba(216,228,240,0.28)');
    rightEdge.addColorStop(1.0, 'rgba(216,228,240,0.0)');
    sr.fillStyle = rightEdge; sr.fillRect(384, 0, 128, 512);
    // Subtle slushy narrow ridge down the centerline (between opposite traffic lanes)
    const midRidge = sr.createLinearGradient(224, 0, 288, 0);
    midRidge.addColorStop(0.0, 'rgba(220,230,240,0.0)');
    midRidge.addColorStop(0.5, 'rgba(222,232,242,0.52)');
    midRidge.addColorStop(1.0, 'rgba(220,230,240,0.0)');
    sr.fillStyle = midRidge; sr.fillRect(224, 0, 64, 512);
    // Organic patchy snow crystals & wet dark slush speckle (breaks up any flat stripe!)
    for (let i = 0; i < 6500; i++) {
        const sx = Math.random() * 512;
        const sy = Math.random() * 512;
        const edgeDist = Math.min(sx, 512 - sx);
        if (edgeDist < 115) {
            sr.fillStyle = Math.random() < 0.72 ? 'rgba(244,248,252,0.34)' : 'rgba(128,142,158,0.22)';
            sr.fillRect(sx, sy, 2 + Math.random() * 6, 3 + Math.random() * 8);
        } else if (Math.abs(sx - 256) < 38) {
            sr.fillStyle = 'rgba(235,242,248,0.22)';
            sr.fillRect(sx, sy, 2 + Math.random() * 5, 3 + Math.random() * 9);
        } else if (Math.random() < 0.35) {
            sr.fillStyle = Math.random() < 0.5 ? 'rgba(228,236,244,0.18)' : 'rgba(28,36,46,0.14)';
            sr.fillRect(sx, sy, 2 + Math.random() * 4, 2 + Math.random() * 6);
        }
    }
    Tex.snowRoad = new THREE.CanvasTexture(srC);
    Tex.snowRoad.wrapS = Tex.snowRoad.wrapT = THREE.RepeatWrapping;
    Tex.snowRoad.repeat.set(1, 14);
    Tex.snowRoad.anisotropy = 4;
    Tex.snowRoad.encoding = THREE.sRGBEncoding;

    // Allison-style heavy truck push-button gear keypad texture (R / N / D / MODE)
    const kpC = document.createElement('canvas');
    kpC.width = 192; kpC.height = 384;
    const kp = kpC.getContext('2d');
    kp.fillStyle = '#1b2028'; kp.fillRect(0, 0, 192, 384);
    kp.strokeStyle = '#64748b'; kp.lineWidth = 6; kp.strokeRect(6, 6, 180, 372);
    kp.fillStyle = '#09111a'; kp.fillRect(28, 22, 136, 52);
    kp.fillStyle = '#22c55e'; kp.font = 'bold 34px ui-monospace, monospace'; kp.textAlign = 'center'; kp.textBaseline = 'middle';
    kp.fillText('D  D', 96, 49);
    [['R', 102, '#991b1b'], ['N', 164, '#334155'], ['D', 226, '#15803d'], ['M', 288, '#1e3a8a']].forEach(([lbl, yy, bg]) => {
        kp.fillStyle = bg; kp.fillRect(34, yy, 124, 46);
        kp.strokeStyle = '#94a3b8'; kp.lineWidth = 2; kp.strokeRect(34, yy, 124, 46);
        kp.fillStyle = '#f8fafc'; kp.font = 'bold 28px sans-serif'; kp.fillText(lbl, 96, yy + 24);
    });
    Tex.allisonKeypad = new THREE.CanvasTexture(kpC);
    Tex.allisonKeypad.encoding = THREE.sRGBEncoding;

    // 14. Upgraded High-Detail Architectural Facades (512x1024 + Bump + Night Emissive!)
    Tex.awnings = [
        makeAwningTex('#991b1b', '#f5efe6'),
        makeAwningTex('#166534', '#f5efe6'),
        makeAwningTex('#1e3a8a', '#f5efe6'),
        makeAwningTex('#b45309', '#f5efe6')
    ];
    Tex.dashLeather = makeDashLeatherTex();
    Tex.pedSign = makePedSignTex();
    Tex.roofGravel = makeNoiseBump(256, 112, 34);
    Tex.roofGravel.repeat.set(3, 3);

    const fbc = document.createElement('canvas');
    fbc.width = 512; fbc.height = 1024;
    const fbctx = fbc.getContext('2d');
    fbctx.fillStyle = '#b4b4b4';
    fbctx.fillRect(0, 0, 512, 1024);
    for (let row = 0; row < 5; row++) {
        const y = 64 + row * 180;
        // Subtle floor cornice band
        fbctx.fillStyle = '#d4d4d4';
        fbctx.fillRect(0, y - 24, 512, 10);
        for (let col = 0; col < 3; col++) {
            const x = 44 + col * 156;
            fbctx.fillStyle = '#404040'; // recessed window frame depth
            fbctx.fillRect(x, y, 100, 104);
            fbctx.fillStyle = '#e5e5e5'; // projecting stone sill
            fbctx.fillRect(x - 14, y + 106, 128, 16);
        }
    }
    Tex.facadeBump = new THREE.CanvasTexture(fbc);

    const palettes = [
        { wall: '#cbbda8', trim: '#9c8f7c', plinth: '#7c7468', frame: '#e5e0d8' },
        { wall: '#c4a28b', trim: '#967864', plinth: '#6f6258', frame: '#e0d6cd' },
        { wall: '#b0bec8', trim: '#84939e', plinth: '#626c74', frame: '#dce3e8' },
        { wall: '#ccc6b4', trim: '#9d9887', plinth: '#767367', frame: '#e4e1d7' },
        { wall: '#baab9a', trim: '#8e8071', plinth: '#6a6258', frame: '#ddd4c9' },
        { wall: '#c6b1a2', trim: '#978477', plinth: '#70635b', frame: '#e5d9d0' }
    ];
    Tex.facades = [];
    Tex.facadesNight = [];
    palettes.forEach(p => {
        const fc = document.createElement('canvas');
        fc.width = 512; fc.height = 1024;
        const fctx = fc.getContext('2d');

        const nc = document.createElement('canvas');
        nc.width = 512; nc.height = 1024;
        const nctx = nc.getContext('2d');
        nctx.fillStyle = '#000000';
        nctx.fillRect(0, 0, 512, 1024);

        fctx.fillStyle = p.wall;
        fctx.fillRect(0, 0, 512, 1024);

        // Ground-floor stone plinth base
        fctx.fillStyle = p.plinth;
        fctx.fillRect(0, 880, 512, 144);
        fctx.fillStyle = p.trim;
        fctx.fillRect(0, 872, 512, 10);

        // Top eave AO shading gradient
        const topAo = fctx.createLinearGradient(0, 0, 0, 48);
        topAo.addColorStop(0, 'rgba(30,28,24,0.28)');
        topAo.addColorStop(1, 'rgba(30,28,24,0)');
        fctx.fillStyle = topAo;
        fctx.fillRect(0, 0, 512, 48);

        // Fine masonry / plaster grain
        for (let i = 0; i < 6500; i++) {
            fctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
            fctx.fillRect(Math.random() * 512, Math.random() * 1024, 5, 5);
        }

        for (let row = 0; row < 5; row++) {
            const y = 64 + row * 180;
            // Subtle horizontal floor band & drip shadow
            fctx.fillStyle = p.trim;
            fctx.fillRect(0, y - 24, 512, 6);
            fctx.fillStyle = 'rgba(0,0,0,0.10)';
            fctx.fillRect(0, y - 18, 512, 6);

            for (let col = 0; col < 3; col++) {
                const x = 44 + col * 156;
                // Outer frame bevel & recessed drop shadow
                fctx.fillStyle = p.frame;
                fctx.fillRect(x - 8, y - 8, 116, 120);
                fctx.fillStyle = 'rgba(0,0,0,0.22)';
                fctx.fillRect(x - 2, y - 2, 104, 108);

                // Dark reflective glass pane
                const gg = fctx.createLinearGradient(x, y, x + 100, y + 104);
                gg.addColorStop(0, '#2a3d4f');
                gg.addColorStop(0.5, '#3b5165');
                gg.addColorStop(1, '#243545');
                fctx.fillStyle = gg;
                fctx.fillRect(x, y, 100, 104);

                // Subtle curtains / blinds hint inside glass
                if (Math.random() < 0.55) {
                    fctx.fillStyle = 'rgba(220,212,198,0.18)';
                    fctx.fillRect(x + 2, y + 2, 96, 18 + Math.random() * 28);
                }
                // Diagonal sky reflection glint
                fctx.fillStyle = 'rgba(200,225,245,0.13)';
                fctx.beginPath();
                fctx.moveTo(x + 8, y); fctx.lineTo(x + 42, y);
                fctx.lineTo(x + 10, y + 104); fctx.lineTo(x, y + 104);
                fctx.closePath(); fctx.fill();

                // Center mullion & horizontal transom
                fctx.fillStyle = p.frame;
                fctx.fillRect(x + 46, y, 8, 104);
                fctx.fillRect(x, y + 36, 100, 5);

                // Projecting stone sill + under-sill shadow
                fctx.fillStyle = p.trim;
                fctx.fillRect(x - 14, y + 106, 128, 14);
                fctx.fillStyle = 'rgba(0,0,0,0.18)';
                fctx.fillRect(x - 10, y + 120, 120, 6);

                // Warm lit apartment window for dusk/night mode
                if (Math.random() < 0.48) {
                    nctx.fillStyle = Math.random() > 0.35 ? '#ffd48a' : '#ffe8b8';
                    nctx.fillRect(x + 4, y + 4, 38, 96);
                    nctx.fillRect(x + 58, y + 4, 38, 96);
                }
            }
        }
        const ft = new THREE.CanvasTexture(fc);
        ft.encoding = THREE.sRGBEncoding;
        ft.anisotropy = 4;
        Tex.facades.push(ft);
        Tex.facadesNight.push(new THREE.CanvasTexture(nc));
    });

    // 14. Snow Tire Track Rut Texture (128x128 crisp dark wet-asphalt rut + subtle compacted snow edges)
    const ttC = document.createElement('canvas');
    ttC.width = 128; ttC.height = 128;
    const tt = ttC.getContext('2d');
    tt.clearRect(0, 0, 128, 128);
    // Subtle raised white snow displacement ridges along outer sides of tire groove
    const sEdgeL = tt.createLinearGradient(0, 0, 22, 0);
    sEdgeL.addColorStop(0.0, 'rgba(225,235,245,0.0)');
    sEdgeL.addColorStop(0.55, 'rgba(220,232,244,0.34)');
    sEdgeL.addColorStop(1.0, 'rgba(220,232,244,0.0)');
    tt.fillStyle = sEdgeL; tt.fillRect(0, 0, 22, 128);
    const sEdgeR = tt.createLinearGradient(128, 0, 106, 0);
    sEdgeR.addColorStop(0.0, 'rgba(225,235,245,0.0)');
    sEdgeR.addColorStop(0.55, 'rgba(220,232,244,0.34)');
    sEdgeR.addColorStop(1.0, 'rgba(220,232,244,0.0)');
    tt.fillStyle = sEdgeR; tt.fillRect(106, 0, 22, 128);
    // Dark wet-asphalt compressed rut in the center
    const ttGrad = tt.createLinearGradient(14, 0, 114, 0);
    ttGrad.addColorStop(0.0, 'rgba(22, 28, 36, 0)');
    ttGrad.addColorStop(0.14, 'rgba(24, 30, 38, 0.78)');
    ttGrad.addColorStop(0.50, 'rgba(18, 22, 29, 0.88)');
    ttGrad.addColorStop(0.86, 'rgba(24, 30, 38, 0.78)');
    ttGrad.addColorStop(1.0, 'rgba(22, 28, 36, 0)');
    tt.fillStyle = ttGrad;
    tt.fillRect(14, 0, 100, 128);
    // Subtle dark rubber tread grooves (continuous feel without dotted stripes!)
    tt.fillStyle = 'rgba(10, 14, 20, 0.55)';
    [34, 52, 72, 90].forEach(gx => tt.fillRect(gx, 0, 5, 128));
    // Soft feathered top/bottom end fade so consecutive quads merge into a seamless ribbon
    tt.globalCompositeOperation = 'destination-in';
    const ttV = tt.createLinearGradient(0, 0, 0, 128);
    ttV.addColorStop(0.0, 'rgba(0,0,0,0.0)');
    ttV.addColorStop(0.12, 'rgba(0,0,0,1.0)');
    ttV.addColorStop(0.88, 'rgba(0,0,0,1.0)');
    ttV.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    tt.fillStyle = ttV;
    tt.fillRect(0, 0, 128, 128);
    tt.globalCompositeOperation = 'source-over';
    Tex.tireTrack = new THREE.CanvasTexture(ttC);
    Tex.tireTrack.anisotropy = 4;

    // 15. Dynamic Windshield Rain & Snow Accumulation Canvas (crystal-clear glass + subtle real droplets!)
    makeWindshieldWeatherCanvas();
}

// =========================================================================
// DYNAMIC WINDSHIELD RAIN / SNOW (CRYSTAL-CLEAR GLASS, ZERO OPAQUE WHITE WALL!)
// =========================================================================
const WS_W = 1024, WS_H = 512;
const _wsState = {
    lastMode: -1,
    dirty: false,
    prevAngles: [],
    fadeTimer: 0,
    streaks: []
};

function makeWindshieldWeatherCanvas() {
    const c = document.createElement('canvas');
    c.width = WS_W;
    c.height = WS_H;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, WS_W, WS_H);
    Tex.wsWeatherCanvas = c;
    Tex.wsWeatherCtx = ctx;
    Tex.wsWeatherTex = new THREE.CanvasTexture(c);
    Tex.wsWeatherTex.minFilter = THREE.LinearFilter;
    Tex.wsWeatherTex.magFilter = THREE.LinearFilter;
    Tex.wsWeatherTex.needsUpdate = true;
}

function clearWindshieldWeather() {
    if (!Tex.wsWeatherCtx || !Tex.wsWeatherTex) return;
    Tex.wsWeatherCtx.clearRect(0, 0, WS_W, WS_H);
    Tex.wsWeatherTex.needsUpdate = true;
    _wsState.dirty = false;
    _wsState.streaks.length = 0;
    _wsState.prevAngles.length = 0;
}

// Subtle translucent corner frost vignette drawn ONLY along outer glass edges (NEVER covers center road!)
function _drawEdgeFrost(ctx, alphaScale = 1.0) {
    const gL = ctx.createLinearGradient(0, 0, 115, 0);
    gL.addColorStop(0.0, `rgba(220,235,248,${(0.28 * alphaScale).toFixed(3)})`);
    gL.addColorStop(1.0, 'rgba(220,235,248,0)');
    ctx.fillStyle = gL; ctx.fillRect(0, 0, 115, WS_H);

    const gR = ctx.createLinearGradient(WS_W, 0, WS_W - 115, 0);
    gR.addColorStop(0.0, `rgba(220,235,248,${(0.28 * alphaScale).toFixed(3)})`);
    gR.addColorStop(1.0, 'rgba(220,235,248,0)');
    ctx.fillStyle = gR; ctx.fillRect(WS_W - 115, 0, 115, WS_H);

    const gT = ctx.createLinearGradient(0, 0, 0, 74);
    gT.addColorStop(0.0, `rgba(220,235,248,${(0.26 * alphaScale).toFixed(3)})`);
    gT.addColorStop(1.0, 'rgba(220,235,248,0)');
    ctx.fillStyle = gT; ctx.fillRect(0, 0, WS_W, 74);
}

function seedWindshieldWeather(weatherMode) {
    if (!Tex.wsWeatherCtx || !Tex.wsWeatherTex) return;
    const ctx = Tex.wsWeatherCtx;
    ctx.clearRect(0, 0, WS_W, WS_H);
    _wsState.streaks.length = 0;
    if (weatherMode === 1) {
        // Light delicate micro-beads — crystal-clear sightline!
        for (let i = 0; i < 240; i++) {
            _drawRainDrop(ctx, Math.random() * WS_W, Math.random() * WS_H, 1.0 + Math.random() * 1.9);
        }
        _wsState.dirty = true;
    } else if (weatherMode === 2) {
        // Soft edge frost ONLY on outer corners + sparse tiny snow specks
        _drawEdgeFrost(ctx, 0.9);
        for (let i = 0; i < 200; i++) {
            const x = Math.random() * WS_W;
            const y = Math.random() * WS_H;
            _drawSnowFlake(ctx, x, y, 0.9 + Math.random() * 2.1);
        }
        _wsState.dirty = true;
    } else {
        _wsState.dirty = false;
    }
    Tex.wsWeatherTex.needsUpdate = true;
}

function _drawRainDrop(ctx, x, y, r) {
    // Realistic glass droplet: almost transparent interior + crisp sky glint + tiny lower refraction crescent
    ctx.fillStyle = 'rgba(180, 210, 238, 0.14)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.78, r * 1.25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(25, 42, 60, 0.24)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.18, r * 0.74, r * 1.12, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.fillStyle = 'rgba(245, 252, 255, 0.58)';
    ctx.beginPath();
    ctx.arc(x - r * 0.22, y - r * 0.42, Math.max(0.45, r * 0.28), 0, Math.PI * 2);
    ctx.fill();
}

function _drawSnowFlake(ctx, x, y, r) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0.0, 'rgba(248, 252, 255, 0.62)');
    g.addColorStop(0.50, 'rgba(232, 242, 252, 0.24)');
    g.addColorStop(1.0, 'rgba(220, 236, 250, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

// Convert cockpit windshield local point (wx, wy) to 1024x512 canvas pixels (matches glass y=1.99..3.17)
function _wsToCanvasX(wx) { return (0.5 - wx / 2.40) * WS_W; }
function _wsToCanvasY(wy) { return (1.0 - (wy - 1.99) / 1.18) * WS_H; }

function updateWindshieldWeather(dt, weatherMode, wipers) {
    if (!Tex.wsWeatherCtx || !Tex.wsWeatherTex) return;
    const ctx = Tex.wsWeatherCtx;

    if (weatherMode === 0) {
        if (_wsState.dirty || _wsState.lastMode !== 0) {
            clearWindshieldWeather();
            _wsState.lastMode = 0;
        }
        return;
    }

    if (_wsState.lastMode !== weatherMode) {
        _wsState.lastMode = weatherMode;
        seedWindshieldWeather(weatherMode);
        _wsState.prevAngles = (wipers || []).map(w => w.rotation.z);
    }

    const speedRatio = typeof vehicle !== 'undefined' ? Math.min(1, Math.abs(vehicle.speed || 0) / 12) : 0;

    // 1. Steady gentle evaporation/runoff keeps opacity strictly bounded (NEVER turns opaque white!)
    _wsState.fadeTimer += dt;
    if (_wsState.fadeTimer > 0.09) {
        _wsState.fadeTimer = 0;
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = weatherMode === 1 ? 'rgba(0,0,0,0.045)' : 'rgba(0,0,0,0.055)';
        ctx.fillRect(0, 0, WS_W, WS_H);
        ctx.restore();
        if (weatherMode === 2) _drawEdgeFrost(ctx, 0.08);
    }

    // 2. Accumulate crisp delicate droplets / thin gravity rivulets OR subtle snow specks (NO full-canvas wash!)
    if (weatherMode === 1) {
        const dropCount = Math.max(2, Math.round((16 + speedRatio * 14) * dt * 60 * 0.25));
        for (let i = 0; i < dropCount; i++) {
            const x = Math.random() * WS_W;
            const y = Math.random() * WS_H;
            const r = 1.0 + Math.random() * 2.0;
            _drawRainDrop(ctx, x, y, r);
            if (_wsState.streaks.length < 28 && Math.random() < 0.09) {
                _wsState.streaks.push({
                    x, y,
                    r: 0.9 + Math.random() * 1.1,
                    vy: 58 + Math.random() * 88 + speedRatio * 35,
                    vx: (Math.random() - 0.5) * 14
                });
            }
        }
        // Thin crystal water rivulets sliding down the glass
        for (let i = _wsState.streaks.length - 1; i >= 0; i--) {
            const st = _wsState.streaks[i];
            const ox = st.x, oy = st.y;
            st.x += (st.vx + (Math.random() - 0.5) * 10) * dt;
            st.y += st.vy * dt;
            ctx.strokeStyle = 'rgba(215, 236, 252, 0.22)';
            ctx.lineWidth = st.r * 0.9;
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(st.x, st.y); ctx.stroke();
            _drawRainDrop(ctx, st.x, st.y, st.r * 1.2);
            if (st.y > WS_H + 8 || st.x < -6 || st.x > WS_W + 6) _wsState.streaks.splice(i, 1);
        }
    } else if (weatherMode === 2) {
        const flakeCount = Math.max(2, Math.round((14 + speedRatio * 10) * dt * 60 * 0.22));
        for (let i = 0; i < flakeCount; i++) {
            // Bias slightly toward outer edges so center road stays extra crisp!
            const raw = Math.random();
            const x = raw < 0.45 ? (Math.random() < 0.5 ? Math.random() * 260 : WS_W - Math.random() * 260) : Math.random() * WS_W;
            const y = Math.random() * WS_H;
            _drawSnowFlake(ctx, x, y, 0.9 + Math.random() * 2.2);
        }
    }

    // 3. Soft realistic wiping by the long pantograph wipers (destination-out along swept arc)
    if (wipers && wipers.length > 0) {
        for (let idx = 0; idx < wipers.length; idx++) {
            const w = wipers[idx];
            const currA = w.rotation.z;
            const prevA = (_wsState.prevAngles[idx] !== undefined) ? _wsState.prevAngles[idx] : currA;
            _wsState.prevAngles[idx] = currA;

            const deltaA = Math.abs(currA - prevA);
            if (deltaA < 0.0008) continue;

            const px = (w.userData && w.userData.pivotX !== undefined) ? w.userData.pivotX : 0;
            const py = (w.userData && w.userData.pivotY !== undefined) ? w.userData.pivotY : 1.98;
            const rMin = (w.userData && w.userData.rMin !== undefined) ? w.userData.rMin : 0.16;
            const rMax = (w.userData && w.userData.rMax !== undefined) ? w.userData.rMax : 0.86;

            const a0 = Math.min(prevA, currA) - 0.025;
            const a1 = Math.max(prevA, currA) + 0.025;
            const steps = Math.max(3, Math.ceil(deltaA / 0.04));

            ctx.save();
            ctx.globalCompositeOperation = 'destination-out';
            ctx.fillStyle = 'rgba(0,0,0,0.92)';
            ctx.beginPath();
            for (let s = 0; s <= steps; s++) {
                const a = a0 + (a1 - a0) * (s / steps);
                const cx = _wsToCanvasX(px + rMax * Math.cos(a));
                const cy = _wsToCanvasY(py + rMax * Math.sin(a));
                if (s === 0) ctx.moveTo(cx, cy);
                else ctx.lineTo(cx, cy);
            }
            for (let s = steps; s >= 0; s--) {
                const a = a0 + (a1 - a0) * (s / steps);
                const cx = _wsToCanvasX(px + rMin * Math.cos(a));
                const cy = _wsToCanvasY(py + rMin * Math.sin(a));
                ctx.lineTo(cx, cy);
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
    }

    _wsState.dirty = true;
    Tex.wsWeatherTex.needsUpdate = true;
}
