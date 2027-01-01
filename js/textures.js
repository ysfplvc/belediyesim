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
    const blinkOn = !!(typeof state !== 'undefined' && state.blinkOn);      // dis sinyallerle ayni role (js/main.js)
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
    const lowFuel = fuelVal < 20;
    const isPlow = (typeof state !== 'undefined' && state.activeVehicle === 'snowplow');
    const isSwp = (typeof state !== 'undefined' && state.activeVehicle === 'sweeper');
    const workOn = isPlow ? !!state.plowDown : (isSwp ? !!state.sweeperActive : false);
    const cargoFull = isSwp ? (state.sweeperCargo >= 90) : (state.totalBins > 0 && state.cargoCount >= state.totalBins);

    // 2 satirli net gosterge paneli LED'leri
    const drawLed = (px, py, pw, text, on, onCol) => {
        ctx.fillStyle = on ? onCol : '#16202d';
        ctx.fillRect(px, py, pw, 22);
        ctx.fillStyle = on ? '#071018' : '#4b5b70';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, px + pw * 0.5, py + 11.5);
    };
    drawLed(396, 238, 72, 'FAR', lightsOn, '#38bdf8');
    drawLed(474, 238, 72, 'İKAZ', beaconOn, '#f59e0b');
    drawLed(552, 238, 75, 'DÖRTLÜ', hazardsOn, '#ef4444');

    drawLed(396, 265, 72, isPlow ? 'BIÇAK' : 'SÜPÜR', workOn, '#22c55e');
    drawLed(474, 265, 72, 'YAKIT', lowFuel, '#ef4444');
    drawLed(552, 265, 75, 'DOLU', cargoFull, '#f59e0b');

    // Geri vitesteyken kokpit LCD icinde mini park sensoru cubugu (0 GPU yuku)
    if (gear === 'R' && typeof vehicle !== 'undefined' && vehicle.rearSensorDist < 5.5) {
        const d = vehicle.rearSensorDist;
        const bars = d < 0.85 ? 4 : (d < 1.8 ? 3 : (d < 3.1 ? 2 : 1));
        const cols = ['#22c55e', '#facc15', '#f97316', '#ef4444'];
        for (let b = 0; b < 4; b++) {
            ctx.fillStyle = b < bars ? cols[b] : '#1c2836';
            ctx.fillRect(408 + b * 52, 34, 46, 8);
        }
    }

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

// Saz ve kamis (kiyi bitkisi): uzun ince yapraklar, birkac kahverengi basak
function makeReedCardTex() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.lineCap = 'round';
    for (let i = 0; i < 30; i++) {
        const bx = 70 + Math.random() * 116, h = 210 + Math.random() * 250, bend = (bx - 128) * 0.7 + (Math.random() - 0.5) * 46;
        const dry = Math.random() > 0.70;
        const g = ctx.createLinearGradient(0, 508, 0, 508 - h);
        g.addColorStop(0, '#39461f');
        g.addColorStop(0.5, dry ? '#8d8449' : '#5b7a35');
        g.addColorStop(1, dry ? '#b8a768' : '#86a04c');
        ctx.fillStyle = g;
        const w = 4 + Math.random() * 3.5, mx = bx + bend * 0.3, my = 508 - h * 0.55;
        ctx.beginPath();
        ctx.moveTo(bx - w, 510); ctx.quadraticCurveTo(mx - w, my, bx + bend, 508 - h); ctx.quadraticCurveTo(mx + w, my, bx + w, 510);
        ctx.fill();
    }
    for (let i = 0; i < 6; i++) {
        const bx = 88 + i * 16 + Math.random() * 8, h = 330 + Math.random() * 120, tx = bx + (bx - 128) * 0.35;
        ctx.strokeStyle = '#6c7a3c'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(bx, 510); ctx.lineTo(tx, 508 - h); ctx.stroke();
        ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 12;
        ctx.beginPath(); ctx.moveTo(tx - (tx - bx) * 0.05, 508 - h + 22); ctx.lineTo(tx - (tx - bx) * 0.2, 508 - h + 74); ctx.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
}

// Kesme tas duvar (rihtim, kopru, tunel agzi): 4 sira blok, dikissiz tekrar eder
function makeAshlarTextures() {
    const N = 512, c = document.createElement('canvas'), b = document.createElement('canvas');
    c.width = c.height = b.width = b.height = N;
    const x = c.getContext('2d'), y = b.getContext('2d');
    x.fillStyle = '#8b867c'; x.fillRect(0, 0, N, N);
    y.fillStyle = '#404040'; y.fillRect(0, 0, N, N);
    const H = N / 4;
    for (let r = 0; r < 4; r++) {
        const cuts = r % 2 ? [0.12, 0.46, 0.74] : [0.0, 0.30, 0.62];
        cuts.forEach((a, k) => {
            const x0 = a * N, w = ((k < 2 ? cuts[k + 1] : cuts[0] + 1) - a) * N;
            const v = 196 + Math.random() * 44, warm = Math.random() * 14, bv = 150 + Math.random() * 60;
            [x0, x0 - N].forEach(px => {
                x.fillStyle = `rgb(${v | 0},${(v - warm * 0.4) | 0},${(v - warm) | 0})`;
                x.fillRect(px + 3, r * H + 3, w - 6, H - 6);
                x.fillStyle = 'rgba(255,255,255,0.20)'; x.fillRect(px + 3, r * H + 3, w - 6, 4);
                x.fillStyle = 'rgba(40,36,30,0.22)'; x.fillRect(px + 3, r * H + H - 9, w - 6, 6);
                y.fillStyle = `rgb(${bv | 0},${bv | 0},${bv | 0})`;
                y.fillRect(px + 4, r * H + 4, w - 8, H - 8);
            });
        });
    }
    for (let i = 0; i < 5200; i++) {
        const px = Math.random() * N, py = Math.random() * N, s = 1 + Math.random() * 3, k = Math.random();
        x.fillStyle = k < 0.5 ? 'rgba(60,56,48,0.13)' : 'rgba(255,252,244,0.12)'; x.fillRect(px, py, s, s);
        y.fillStyle = k < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.10)'; y.fillRect(px, py, s, s);
    }
    const mk = (cv, srgb) => {
        const t = new THREE.CanvasTexture(cv);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        if (srgb) t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 8;
        return t;
    };
    return { map: mk(c, true), bump: mk(b, false) };
}

function makeMountainRockTextures() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    const bc = document.createElement('canvas');
    bc.width = 512; bc.height = 512;
    const bctx = bc.getContext('2d');

    // Neutral light rock base so vertex colors (forest / cliff / snow) multiply crisply!
    ctx.fillStyle = '#dcdad6';
    ctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 512, 512);

    // Layered geological strata bands
    for (let y = 0; y < 512; y += 12 + Math.random() * 16) {
        const shade = 158 + Math.floor(Math.random() * 78);
        const h = 7 + Math.random() * 16;
        ctx.fillStyle = `rgba(${shade},${shade - 2},${shade - 6},0.36)`;
        ctx.fillRect(0, y, 512, h);
        const bVal = 55 + Math.floor(Math.random() * 145);
        bctx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.55)`;
        bctx.fillRect(0, y, 512, h);
    }

    // Stronger angular rock cliff cracks & fractures
    for (let i = 0; i < 165; i++) {
        let x = Math.random() * 512, y = Math.random() * 512;
        ctx.strokeStyle = 'rgba(56,58,64,0.40)';
        ctx.lineWidth = 1.6 + Math.random() * 2.8;
        bctx.strokeStyle = 'rgba(16,16,16,0.74)';
        bctx.lineWidth = 2.2 + Math.random() * 3.2;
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

    // Subtle weathered asphalt repair patches (soft blended edges, no harsh black outlines!)
    const patchSpots = [
        { x: 140, y: 180, w: 190, h: 240 },
        { x: 640, y: 610, w: 220, h: 210 },
        { x: 260, y: 760, w: 160, h: 150 }
    ];
    patchSpots.forEach(p => {
        rctx.fillStyle = 'rgba(58,63,70,0.22)';
        rctx.fillRect(p.x, p.y, p.w, p.h);
        rctx.strokeStyle = 'rgba(42,46,52,0.22)';
        rctx.lineWidth = 1.5;
        rctx.strokeRect(p.x, p.y, p.w, p.h);
        rrctx.fillStyle = 'rgba(176,176,176,0.52)';
        rrctx.fillRect(p.x * 0.5, p.y * 0.5, p.w * 0.5, p.h * 0.5);
    });

    // Polished longitudinal tire wear tracks (richer tonal & specular roughness contrast for Dusk/Night!)
    const trackXs = [155, 295, 680, 820];
    trackXs.forEach(tx => {
        const tg = rctx.createLinearGradient(tx - 58, 0, tx + 58, 0);
        tg.addColorStop(0, 'rgba(38,42,48,0)');
        tg.addColorStop(0.5, 'rgba(38,42,48,0.34)');
        tg.addColorStop(1, 'rgba(38,42,48,0)');
        rctx.fillStyle = tg;
        rctx.fillRect(tx - 58, 0, 116, 1024);

        const rg = rrctx.createLinearGradient(tx * 0.5 - 29, 0, tx * 0.5 + 29, 0);
        rg.addColorStop(0, 'rgba(142,142,142,0)');
        rg.addColorStop(0.5, 'rgba(142,142,142,0.82)');
        rg.addColorStop(1, 'rgba(142,142,142,0)');
        rrctx.fillStyle = rg;
        rrctx.fillRect(tx * 0.5 - 29, 0, 58, 512);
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

    // Subtle organic asphalt micro-weathering mottling (replaces harsh zigzag cracks!)
    for (let m = 0; m < 28; m++) {
        const mx = Math.random() * 1024, my = Math.random() * 1024, mr = 46 + Math.random() * 94;
        const mg = rctx.createRadialGradient(mx, my, 4, mx, my, mr);
        const lighter = m % 2 === 0;
        const a = (0.06 + Math.random() * 0.03).toFixed(3);
        mg.addColorStop(0, lighter ? `rgba(116,122,130,${a})` : `rgba(40,44,50,${a})`);
        mg.addColorStop(1, 'rgba(98,104,112,0)');
        rctx.fillStyle = mg;
        rctx.beginPath(); rctx.arc(mx, my, mr, 0, Math.PI * 2); rctx.fill();
    }

    // Only 6 ultra-fine, gentle hairline tar seams
    rctx.strokeStyle = 'rgba(28,32,38,0.22)';
    rctx.lineWidth = 1.2;
    rbctx.strokeStyle = 'rgba(84,84,84,0.38)';
    rbctx.lineWidth = 1;
    for (let c = 0; c < 6; c++) {
        let cx = 110 + Math.random() * 800, cy = Math.random() * 1024;
        rctx.beginPath(); rbctx.beginPath();
        rctx.moveTo(cx, cy); rbctx.moveTo(cx * 0.5, cy * 0.5);
        for (let s = 0; s < 4; s++) {
            cx += (Math.random() - 0.5) * 24;
            cy += 14 + Math.random() * 26;
            rctx.lineTo(cx, cy); rbctx.lineTo(cx * 0.5, cy * 0.5);
        }
        rctx.stroke(); rbctx.stroke();
    }

    // Natural matte weathered lane markings (anti-glare at night under headlights & wet bloom!)
    rctx.fillStyle = 'rgba(154,160,158,0.80)';
    rctx.fillRect(502, 70, 20, 320);
    rctx.fillRect(502, 580, 20, 320);
    rctx.fillStyle = 'rgba(146,152,150,0.42)';
    rctx.fillRect(36, 0, 14, 1024);
    rctx.fillRect(974, 0, 14, 1024);
    // Keep painted stripes strictly matte in roughness map so night headlights never cause neon glare
    rrctx.fillStyle = 'rgb(248,248,248)';
    rrctx.fillRect(250, 35, 12, 160);
    rrctx.fillRect(250, 290, 12, 160);
    rrctx.fillRect(17, 0, 9, 512);
    rrctx.fillRect(486, 0, 9, 512);
    // Faint tire chipping across painted lines
    for (let i = 0; i < 180; i++) {
        rctx.fillStyle = 'rgba(94,100,108,0.46)';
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
    // Subtle aggregate mottling on intersections (no harsh zigzag cracks!)
    for (let m = 0; m < 10; m++) {
        const mx = Math.random() * 512, my = Math.random() * 512, mr = 38 + Math.random() * 72;
        const mg = ictx.createRadialGradient(mx, my, 4, mx, my, mr);
        mg.addColorStop(0, m % 2 === 0 ? 'rgba(112,118,126,0.07)' : 'rgba(40,44,50,0.08)');
        mg.addColorStop(1, 'rgba(95,101,109,0)');
        ictx.fillStyle = mg;
        ictx.beginPath(); ictx.arc(mx, my, mr, 0, Math.PI * 2); ictx.fill();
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

    // 3A. Dedicated Multi-Tone Park Grass (512x512, repeat 4x4 so 30x30m park lawns never blur to flat green!)
    const pgc = document.createElement('canvas');
    pgc.width = 512; pgc.height = 512;
    const pgctx = pgc.getContext('2d');
    pgctx.fillStyle = '#506b3b';
    pgctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 64; i++) {
        const px = Math.random() * 512, py = Math.random() * 512, pr = 30 + Math.random() * 76;
        const kind = i % 3;
        const pgr = pgctx.createRadialGradient(px, py, 4, px, py, pr);
        if (kind === 0) {
            pgr.addColorStop(0, 'rgba(62,91,46,0.38)');
            pgr.addColorStop(1, 'rgba(62,91,46,0)');
        } else if (kind === 1) {
            pgr.addColorStop(0, 'rgba(114,116,66,0.34)');
            pgr.addColorStop(1, 'rgba(114,116,66,0)');
        } else {
            pgr.addColorStop(0, 'rgba(107,94,73,0.24)');
            pgr.addColorStop(1, 'rgba(107,94,73,0)');
        }
        pgctx.fillStyle = pgr;
        pgctx.beginPath(); pgctx.arc(px, py, pr, 0, Math.PI * 2); pgctx.fill();
    }
    // Subtle earthy dirt specks & worn trail breakup
    for (let i = 0; i < 900; i++) {
        const dx = Math.random() * 512, dy = Math.random() * 512;
        pgctx.fillStyle = Math.random() > 0.5 ? 'rgba(107,94,73,0.22)' : 'rgba(84,74,56,0.18)';
        pgctx.fillRect(dx, dy, 2 + Math.random() * 4, 2 + Math.random() * 3);
    }
    // 14,000 crisp directional turf blades + dry straw/clover accents
    pgctx.lineWidth = 1.6;
    for (let i = 0; i < 14000; i++) {
        const gx = Math.random() * 512, gy = Math.random() * 512;
        const dry = Math.random() > 0.72;
        const r = dry ? (108 + Math.floor(Math.random() * 32)) : (50 + Math.floor(Math.random() * 30));
        const g = dry ? (108 + Math.floor(Math.random() * 24)) : (78 + Math.floor(Math.random() * 38));
        const b = dry ? (52 + Math.floor(Math.random() * 18)) : (34 + Math.floor(Math.random() * 20));
        pgctx.strokeStyle = `rgba(${r},${g},${b},0.68)`;
        pgctx.beginPath();
        pgctx.moveTo(gx, gy);
        pgctx.lineTo(gx + (Math.random() - 0.5) * 4.5, gy - 4 - Math.random() * 8.5);
        pgctx.stroke();
    }
    Tex.parkGrass = new THREE.CanvasTexture(pgc);
    Tex.parkGrass.wrapS = Tex.parkGrass.wrapT = THREE.RepeatWrapping;
    Tex.parkGrass.repeat.set(4, 4);
    Tex.parkGrass.encoding = THREE.sRGBEncoding;
    Tex.parkGrass.anisotropy = 4;
    Tex.parkGrassBump = makeNoiseBump(256, 128, 48);
    Tex.parkGrassBump.repeat.set(4, 4);

    // 3B. Alpha-Cutout Foliage, Bark, Ground Clutter, Mountain Strata & Shared Contact Shadow
    const barkSet = makeBarkTextures();
    Tex.bark = barkSet.map;
    Tex.barkBump = barkSet.bump;
    Tex.pineBranch = makePineBranchCardTex();
    Tex.leafCluster = makeLeafClusterCardTex();
    Tex.bushCluster = makeBushCardTex();
    Tex.grassTuft = makeGrassTuftCardTex();
    Tex.reeds = makeReedCardTex();
    const ashSet = makeAshlarTextures();
    Tex.ashlar = ashSet.map;
    Tex.ashlarBump = ashSet.bump;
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
    Tex.depotSign = makeSignTex('BELEDİYE PARK ALANI', 'HİZMET ARAÇLARI OTOPARKI', '#1e3a8a', '#38bdf8');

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

    // High-contrast winter road overlay:
    // Deep wet dark-anthracite slush wheel ruts carved cleanly between sculpted snow shoulders & center ridge!
    const srC = document.createElement('canvas');
    srC.width = 512; srC.height = 512;
    const sr = srC.getContext('2d');
    sr.clearRect(0, 0, 512, 512);
    // Damp compacted cool snow-slush base (never chalky flat white!)
    sr.fillStyle = 'rgba(182,196,212,0.72)';
    sr.fillRect(0, 0, 512, 512);
    // Thick crisp wind-drifted snow banks along left & right curb gutters
    const leftEdge = sr.createLinearGradient(0, 0, 138, 0);
    leftEdge.addColorStop(0.0, 'rgba(226,236,246,0.98)');
    leftEdge.addColorStop(0.55, 'rgba(210,222,235,0.90)');
    leftEdge.addColorStop(1.0, 'rgba(182,196,212,0.0)');
    sr.fillStyle = leftEdge; sr.fillRect(0, 0, 138, 512);
    const rightEdge = sr.createLinearGradient(512, 0, 374, 0);
    rightEdge.addColorStop(0.0, 'rgba(226,236,246,0.98)');
    rightEdge.addColorStop(0.55, 'rgba(210,222,235,0.90)');
    rightEdge.addColorStop(1.0, 'rgba(182,196,212,0.0)');
    sr.fillStyle = rightEdge; sr.fillRect(374, 0, 138, 512);
    // Sculpted snowy center median ridge between opposing lanes
    const midRidge = sr.createLinearGradient(212, 0, 300, 0);
    midRidge.addColorStop(0.0, 'rgba(218,230,242,0.0)');
    midRidge.addColorStop(0.5, 'rgba(224,235,246,0.92)');
    midRidge.addColorStop(1.0, 'rgba(218,230,242,0.0)');
    sr.fillStyle = midRidge; sr.fillRect(212, 0, 88, 512);
    // Deep, unmistakable dark wet-slush asphalt wheel lanes (#202833) for crisp road-vs-sidewalk readability!
    [116, 178, 334, 396].forEach(tx => {
        const tg = sr.createLinearGradient(tx - 32, 0, tx + 32, 0);
        tg.addColorStop(0.0, 'rgba(34,42,54,0.0)');
        tg.addColorStop(0.32, 'rgba(30,38,48,0.74)');
        tg.addColorStop(0.50, 'rgba(24,31,41,0.86)');
        tg.addColorStop(0.68, 'rgba(30,38,48,0.74)');
        tg.addColorStop(1.0, 'rgba(34,42,54,0.0)');
        sr.fillStyle = tg;
        sr.fillRect(tx - 32, 0, 64, 512);
    });
    // Granular snow & slush splatter grain across the road
    for (let i = 0; i < 9200; i++) {
        const sx = Math.random() * 512;
        const sy = Math.random() * 512;
        const isSlush = Math.abs(sx - 147) < 52 || Math.abs(sx - 365) < 52;
        sr.fillStyle = isSlush && Math.random() < 0.55
            ? 'rgba(38,46,58,0.36)'
            : (Math.random() < 0.55 ? 'rgba(234,242,250,0.44)' : 'rgba(138,158,180,0.38)');
        sr.fillRect(sx, sy, 2 + Math.random() * 6, 3 + Math.random() * 10);
    }
    Tex.snowRoad = new THREE.CanvasTexture(srC);
    Tex.snowRoad.wrapS = Tex.snowRoad.wrapT = THREE.RepeatWrapping;
    Tex.snowRoad.repeat.set(1, 14);
    Tex.snowRoad.anisotropy = 8;
    Tex.snowRoad.encoding = THREE.sRGBEncoding;

    // Seamless snowy crossroad intersection texture (crossed dark wet-slush lanes + snowy corners, ZERO white box cut!)
    const siC = document.createElement('canvas');
    siC.width = 512; siC.height = 512;
    const si = siC.getContext('2d');
    si.clearRect(0, 0, 512, 512);
    // Compacted winter snow base matching Tex.snowRoad
    si.fillStyle = 'rgba(184,198,214,0.74)';
    si.fillRect(0, 0, 512, 512);
    // Snowy drift corners hugging the 4 sidewalk curb corners
    [[0, 0], [512, 0], [0, 512], [512, 512]].forEach(([cx, cy]) => {
        const cg = si.createRadialGradient(cx, cy, 12, cx, cy, 155);
        cg.addColorStop(0.0, 'rgba(226,236,246,0.96)');
        cg.addColorStop(0.55, 'rgba(210,222,235,0.72)');
        cg.addColorStop(1.0, 'rgba(184,198,214,0.0)');
        si.fillStyle = cg;
        si.fillRect(0, 0, 512, 512);
    });
    // Crossed dark wet-slush wheel-track lanes matching Tex.snowRoad's exact [116, 178, 334, 396] track positions!
    [116, 178, 334, 396].forEach(tx => {
        const gV = si.createLinearGradient(tx - 32, 0, tx + 32, 0);
        gV.addColorStop(0.0, 'rgba(30,38,48,0.0)');
        gV.addColorStop(0.5, 'rgba(26,33,43,0.78)');
        gV.addColorStop(1.0, 'rgba(30,38,48,0.0)');
        si.fillStyle = gV;
        si.fillRect(tx - 32, 0, 64, 512);

        const gH = si.createLinearGradient(0, tx - 32, 0, tx + 32);
        gH.addColorStop(0.0, 'rgba(30,38,48,0.0)');
        gH.addColorStop(0.5, 'rgba(26,33,43,0.78)');
        gH.addColorStop(1.0, 'rgba(30,38,48,0.0)');
        si.fillStyle = gH;
        si.fillRect(0, tx - 32, 512, 64);
    });
    // Center slush churn + fine snow/slush grain
    const midChurn = si.createRadialGradient(256, 256, 18, 256, 256, 160);
    midChurn.addColorStop(0.0, 'rgba(36,44,56,0.42)');
    midChurn.addColorStop(1.0, 'rgba(36,44,56,0.0)');
    si.fillStyle = midChurn;
    si.fillRect(96, 96, 320, 320);
    for (let i = 0; i < 4200; i++) {
        const sx = Math.random() * 512, sy = Math.random() * 512;
        si.fillStyle = Math.random() < 0.45 ? 'rgba(38,46,58,0.28)' : 'rgba(232,240,248,0.34)';
        si.fillRect(sx, sy, 2 + Math.random() * 5, 2 + Math.random() * 5);
    }
    Tex.snowInter = new THREE.CanvasTexture(siC);
    Tex.snowInter.encoding = THREE.sRGBEncoding;
    Tex.snowInter.anisotropy = 8;

    // Winter road roughness map: glossy damp slush wheel lanes (~0.28-0.36) vs matte snow curbs (~0.85)
    const srrC = document.createElement('canvas');
    srrC.width = 256; srrC.height = 256;
    const srr = srrC.getContext('2d');
    srr.fillStyle = 'rgb(218,218,218)';
    srr.fillRect(0, 0, 256, 256);
    [59, 89, 167, 197].forEach(tx => {
        const rg = srr.createLinearGradient(tx - 16, 0, tx + 16, 0);
        rg.addColorStop(0.0, 'rgba(72,72,72,0.0)');
        rg.addColorStop(0.5, 'rgba(70,70,70,0.92)');
        rg.addColorStop(1.0, 'rgba(72,72,72,0.0)');
        srr.fillStyle = rg;
        srr.fillRect(tx - 16, 0, 32, 256);
    });
    for (let i = 0; i < 2400; i++) {
        const rv = 150 + Math.floor(Math.random() * 80);
        srr.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
        srr.fillRect(Math.random() * 256, Math.random() * 256, 2, 5);
    }
    Tex.snowRoadRough = new THREE.CanvasTexture(srrC);
    Tex.snowRoadRough.wrapS = Tex.snowRoadRough.wrapT = THREE.RepeatWrapping;
    Tex.snowRoadRough.repeat.set(1, 14);
    Tex.snowRoadRough.anisotropy = 8;

    // Winter road bump map: recessed longitudinal slush ruts + grainy snow ridges
    const srbC = document.createElement('canvas');
    srbC.width = 256; srbC.height = 256;
    const srb = srbC.getContext('2d');
    srb.fillStyle = 'rgb(142,142,142)';
    srb.fillRect(0, 0, 256, 256);
    [59, 89, 167, 197].forEach(tx => {
        const bg = srb.createLinearGradient(tx - 15, 0, tx + 15, 0);
        bg.addColorStop(0.0, 'rgba(82,82,82,0.0)');
        bg.addColorStop(0.5, 'rgba(78,78,78,0.85)');
        bg.addColorStop(1.0, 'rgba(82,82,82,0.0)');
        srb.fillStyle = bg;
        srb.fillRect(tx - 15, 0, 30, 256);
    });
    for (let i = 0; i < 3200; i++) {
        const bv = 104 + Math.floor(Math.random() * 58);
        srb.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
        srb.fillRect(Math.random() * 256, Math.random() * 256, 2, 4);
    }
    Tex.snowRoadBump = new THREE.CanvasTexture(srbC);
    Tex.snowRoadBump.wrapS = Tex.snowRoadBump.wrapT = THREE.RepeatWrapping;
    Tex.snowRoadBump.repeat.set(1, 14);
    Tex.snowRoadBump.anisotropy = 8;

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

    // Roughness map for building facades: matte plaster (~0.91) vs. glossy window glass (~0.14)!
    const frc = document.createElement('canvas');
    frc.width = 512; frc.height = 1024;
    const frctx = frc.getContext('2d');
    frctx.fillStyle = '#e8e8e8';
    frctx.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 6000; i++) {
        const rv = 218 + Math.floor(Math.random() * 28);
        frctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        frctx.fillRect(Math.random() * 512, Math.random() * 1024, 5, 5);
    }
    for (let row = 0; row < 5; row++) {
        const y = 64 + row * 180;
        for (let col = 0; col < 3; col++) {
            const x = 44 + col * 156;
            // Glossy reflective glass panes (~0.095 roughness, excluding center vertical mullion & transom)
            frctx.fillStyle = '#181818';
            frctx.fillRect(x + 2, y + 2, 42, 32);
            frctx.fillRect(x + 56, y + 2, 42, 32);
            frctx.fillRect(x + 2, y + 43, 42, 59);
            frctx.fillRect(x + 56, y + 43, 42, 59);
        }
    }
    Tex.facadeRough = new THREE.CanvasTexture(frc);
    Tex.facadeRough.anisotropy = 4;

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

        // Ground-floor stone plinth base + subtle bottom AO grime gradient
        fctx.fillStyle = p.plinth;
        fctx.fillRect(0, 880, 512, 144);
        const botAo = fctx.createLinearGradient(0, 950, 0, 1024);
        botAo.addColorStop(0, 'rgba(16,18,22,0.0)');
        botAo.addColorStop(1, 'rgba(16,18,22,0.34)');
        fctx.fillStyle = botAo;
        fctx.fillRect(0, 950, 512, 74);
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

                // Deeper glossy reflective glass pane with realistic dark interior depth
                const gg = fctx.createLinearGradient(x, y, x + 100, y + 104);
                gg.addColorStop(0, '#132230');
                gg.addColorStop(0.48, '#253e54');
                gg.addColorStop(1, '#0f1b26');
                fctx.fillStyle = gg;
                fctx.fillRect(x, y, 100, 104);

                // Subtle curtains / blinds hint inside glass
                if (Math.random() < 0.55) {
                    fctx.fillStyle = 'rgba(220,212,198,0.16)';
                    fctx.fillRect(x + 2, y + 2, 96, 18 + Math.random() * 28);
                }
                // Crisp diagonal sky reflection streak
                fctx.fillStyle = 'rgba(215,236,255,0.18)';
                fctx.beginPath();
                fctx.moveTo(x + 8, y); fctx.lineTo(x + 38, y);
                fctx.lineTo(x + 12, y + 104); fctx.lineTo(x, y + 104);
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

    // 14. Carved 3D-Look Recessed Snow Tire-Rut Decal Texture + Matching Bump Map!
    const ttC = document.createElement('canvas');
    ttC.width = 256; ttC.height = 256;
    const tt = ttC.getContext('2d');
    const ttbC = document.createElement('canvas');
    ttbC.width = 256; ttbC.height = 256;
    const ttb = ttbC.getContext('2d');
    tt.clearRect(0, 0, 256, 256);
    ttb.fillStyle = 'rgb(128,128,128)';
    ttb.fillRect(0, 0, 256, 256);

    // Bright pale displaced snow berms pushed outward along both outer rims of the rut
    const sEdgeL = tt.createLinearGradient(4, 0, 48, 0);
    sEdgeL.addColorStop(0.0, 'rgba(225, 236, 246, 0.0)');
    sEdgeL.addColorStop(0.55, 'rgba(234, 243, 252, 0.62)');
    sEdgeL.addColorStop(1.0, 'rgba(160, 178, 198, 0.0)');
    tt.fillStyle = sEdgeL; tt.fillRect(4, 0, 44, 256);
    const sEdgeR = tt.createLinearGradient(252, 0, 208, 0);
    sEdgeR.addColorStop(0.0, 'rgba(225, 236, 246, 0.0)');
    sEdgeR.addColorStop(0.55, 'rgba(234, 243, 252, 0.62)');
    sEdgeR.addColorStop(1.0, 'rgba(160, 178, 198, 0.0)');
    tt.fillStyle = sEdgeR; tt.fillRect(208, 0, 44, 256);

    // Bump map raised outer snow rims (brighter = higher)
    const bEdgeL = ttb.createLinearGradient(6, 0, 46, 0);
    bEdgeL.addColorStop(0.0, 'rgb(128,128,128)');
    bEdgeL.addColorStop(0.55, 'rgb(232,232,232)');
    bEdgeL.addColorStop(1.0, 'rgb(128,128,128)');
    ttb.fillStyle = bEdgeL; ttb.fillRect(6, 0, 40, 256);
    const bEdgeR = ttb.createLinearGradient(250, 0, 210, 0);
    bEdgeR.addColorStop(0.0, 'rgb(128,128,128)');
    bEdgeR.addColorStop(0.55, 'rgb(232,232,232)');
    bEdgeR.addColorStop(1.0, 'rgb(128,128,128)');
    ttb.fillStyle = bEdgeR; ttb.fillRect(210, 0, 40, 256);

    // Deep recessed shadowed groove interior (cool winter slate-blue shadow + damp compressed slush)
    const ttGrad = tt.createLinearGradient(32, 0, 224, 0);
    ttGrad.addColorStop(0.0, 'rgba(34, 45, 58, 0.0)');
    ttGrad.addColorStop(0.14, 'rgba(42, 54, 68, 0.78)');
    ttGrad.addColorStop(0.28, 'rgba(32, 41, 52, 0.96)');
    ttGrad.addColorStop(0.50, 'rgba(48, 59, 72, 0.88)');
    ttGrad.addColorStop(0.72, 'rgba(32, 41, 52, 0.96)');
    ttGrad.addColorStop(0.86, 'rgba(42, 54, 68, 0.78)');
    ttGrad.addColorStop(1.0, 'rgba(34, 45, 58, 0.0)');
    tt.fillStyle = ttGrad;
    tt.fillRect(32, 0, 192, 256);

    // Bump map recessed groove bed (darker = sunken)
    const bGroove = ttb.createLinearGradient(34, 0, 222, 0);
    bGroove.addColorStop(0.0, 'rgb(128,128,128)');
    bGroove.addColorStop(0.20, 'rgb(52,52,52)');
    bGroove.addColorStop(0.50, 'rgb(74,74,74)');
    bGroove.addColorStop(0.80, 'rgb(52,52,52)');
    bGroove.addColorStop(1.0, 'rgb(128,128,128)');
    ttb.fillStyle = bGroove;
    ttb.fillRect(34, 0, 188, 256);

    // Deep heavy-truck chevron lug pockets & compressed snow ribs
    tt.fillStyle = 'rgba(20, 27, 36, 0.56)';
    ttb.fillStyle = 'rgb(24,24,24)';
    [76, 124, 172].forEach(gx => {
        tt.fillRect(gx, 0, 8, 256);
        ttb.fillRect(gx, 0, 8, 256);
    });
    for (let ty = 6; ty < 256; ty += 22) {
        tt.fillStyle = 'rgba(18, 24, 33, 0.52)';
        ttb.fillStyle = 'rgb(20,20,20)';
        tt.beginPath(); ttb.beginPath();
        tt.moveTo(46, ty); tt.lineTo(74, ty + 5); tt.lineTo(74, ty + 14); tt.lineTo(46, ty + 9);
        ttb.moveTo(46, ty); ttb.lineTo(74, ty + 5); ttb.lineTo(74, ty + 14); ttb.lineTo(46, ty + 9);
        tt.closePath(); tt.fill(); ttb.closePath(); ttb.fill();

        tt.beginPath(); ttb.beginPath();
        tt.moveTo(210, ty + 7); tt.lineTo(182, ty + 12); tt.lineTo(182, ty + 21); tt.lineTo(210, ty + 16);
        ttb.moveTo(210, ty + 7); ttb.lineTo(182, ty + 12); ttb.lineTo(182, ty + 21); ttb.lineTo(210, ty + 16);
        tt.closePath(); tt.fill(); ttb.closePath(); ttb.fill();

        tt.fillRect(88, ty + 2, 32, 9); ttb.fillRect(88, ty + 2, 32, 9);
        tt.fillRect(136, ty + 11, 32, 9); ttb.fillRect(136, ty + 11, 32, 9);

        // Raised packed-snow mini-ridges between tire lugs
        tt.fillStyle = 'rgba(156, 174, 194, 0.28)';
        ttb.fillStyle = 'rgb(164,164,164)';
        tt.fillRect(88, ty + 12, 32, 5); ttb.fillRect(88, ty + 12, 32, 5);
        tt.fillRect(136, ty + 2, 32, 5); ttb.fillRect(136, ty + 2, 32, 5);
    }

    for (let i = 0; i < 460; i++) {
        const sx = 38 + Math.random() * 180;
        const sy = Math.random() * 256;
        tt.fillStyle = Math.random() < 0.55 ? 'rgba(24, 32, 42, 0.26)' : 'rgba(156, 174, 194, 0.24)';
        tt.fillRect(sx, sy, 2 + Math.random() * 5, 2 + Math.random() * 4);
    }

    tt.globalCompositeOperation = 'destination-in';
    const ttV = tt.createLinearGradient(0, 0, 0, 256);
    ttV.addColorStop(0.0, 'rgba(0,0,0,0.0)');
    ttV.addColorStop(0.22, 'rgba(0,0,0,1.0)');
    ttV.addColorStop(0.78, 'rgba(0,0,0,1.0)');
    ttV.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    tt.fillStyle = ttV;
    tt.fillRect(0, 0, 256, 256);
    tt.globalCompositeOperation = 'source-over';

    Tex.tireTrack = new THREE.CanvasTexture(ttC);
    Tex.tireTrack.encoding = THREE.sRGBEncoding;
    Tex.tireTrack.anisotropy = 4;
    Tex.tireTrackBump = new THREE.CanvasTexture(ttbC);
    Tex.tireTrackBump.anisotropy = 4;

    // 14B. Truck PBR Weathering Maps (break uniform "toy paint" look — built ONCE at startup!)
    // Paint roughness: semi-gloss baseline (~0.42) + vertical rain/grime streaks + matte road-dust mottling (0.65..0.82)
    const tprC = document.createElement('canvas');
    tprC.width = 256; tprC.height = 256;
    const tpr = tprC.getContext('2d');
    tpr.fillStyle = 'rgb(108,108,108)';
    tpr.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 42; i++) {
        const px = Math.random() * 256, py = Math.random() * 256, pr = 16 + Math.random() * 44;
        const v = 165 + Math.floor(Math.random() * 45);
        const dg = tpr.createRadialGradient(px, py, 2, px, py, pr);
        dg.addColorStop(0, `rgba(${v},${v},${v},0.42)`);
        dg.addColorStop(1, `rgba(${v},${v},${v},0)`);
        tpr.fillStyle = dg;
        tpr.beginPath(); tpr.arc(px, py, pr, 0, Math.PI * 2); tpr.fill();
    }
    for (let i = 0; i < 65; i++) {
        const sx = Math.random() * 256;
        const sg = tpr.createLinearGradient(0, 0, 0, 80 + Math.random() * 140);
        const sv = 152 + Math.floor(Math.random() * 52);
        sg.addColorStop(0, `rgba(${sv},${sv},${sv},0.28)`);
        sg.addColorStop(1, `rgba(${sv},${sv},${sv},0)`);
        tpr.fillStyle = sg;
        tpr.fillRect(sx, Math.random() * 80, 1 + Math.random() * 3.5, 160);
    }
    for (let i = 0; i < 1200; i++) {
        const mv = 90 + Math.floor(Math.random() * 70);
        tpr.fillStyle = `rgba(${mv},${mv},${mv},0.20)`;
        tpr.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 1);
    }
    Tex.truckPaintRough = new THREE.CanvasTexture(tprC);
    Tex.truckPaintRough.wrapS = Tex.truckPaintRough.wrapT = THREE.RepeatWrapping;
    Tex.truckPaintRough.anisotropy = 4;

    // Paint bump: subtle orange-peel grain (128 ± 14) + faint panel seam lines
    const tpbC = document.createElement('canvas');
    tpbC.width = 256; tpbC.height = 256;
    const tpb = tpbC.getContext('2d');
    tpb.fillStyle = 'rgb(128,128,128)';
    tpb.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 7500; i++) {
        const v = 114 + Math.floor(Math.random() * 29);
        tpb.fillStyle = `rgb(${v},${v},${v})`;
        tpb.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    tpb.strokeStyle = 'rgba(72,72,72,0.52)';
    tpb.lineWidth = 1.5;
    [64, 128, 192].forEach(sy => { tpb.beginPath(); tpb.moveTo(0, sy); tpb.lineTo(256, sy); tpb.stroke(); });
    tpb.strokeStyle = 'rgba(92,92,92,0.36)';
    [128].forEach(sx => { tpb.beginPath(); tpb.moveTo(sx, 0); tpb.lineTo(sx, 256); tpb.stroke(); });
    Tex.truckPaintBump = new THREE.CanvasTexture(tpbC);
    Tex.truckPaintBump.wrapS = Tex.truckPaintBump.wrapT = THREE.RepeatWrapping;

    // Lower skirt / fender / chassis dirt & mud spatter roughness (~0.72..0.94)
    const tlrC = document.createElement('canvas');
    tlrC.width = 256; tlrC.height = 256;
    const tlr = tlrC.getContext('2d');
    tlr.fillStyle = 'rgb(198,198,198)';
    tlr.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) {
        const px = Math.random() * 256, py = Math.random() * 256, pr = 4 + Math.random() * 22;
        const v = 185 + Math.floor(Math.random() * 56);
        tlr.fillStyle = `rgba(${v},${v},${v},0.42)`;
        tlr.beginPath(); tlr.arc(px, py, pr, 0, Math.PI * 2); tlr.fill();
    }
    for (let i = 0; i < 1800; i++) {
        const v = 175 + Math.floor(Math.random() * 68);
        tlr.fillStyle = `rgba(${v},${v},${v},0.30)`;
        tlr.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    Tex.truckLowerRough = new THREE.CanvasTexture(tlrC);
    Tex.truckLowerRough.wrapS = Tex.truckLowerRough.wrapT = THREE.RepeatWrapping;

    // Tire sidewall dusty matte rubber roughness (~0.80..0.97)
    const tsrC = document.createElement('canvas');
    tsrC.width = 256; tsrC.height = 256;
    const tsr = tsrC.getContext('2d');
    tsr.fillStyle = 'rgb(220,220,220)';
    tsr.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 95; i++) {
        const px = Math.random() * 256, py = Math.random() * 256, pr = 10 + Math.random() * 34;
        const v = 205 + Math.floor(Math.random() * 44);
        const sg = tsr.createRadialGradient(px, py, 2, px, py, pr);
        sg.addColorStop(0, `rgba(${v},${v},${v},0.45)`);
        sg.addColorStop(1, `rgba(${v},${v},${v},0)`);
        tsr.fillStyle = sg;
        tsr.beginPath(); tsr.arc(px, py, pr, 0, Math.PI * 2); tsr.fill();
    }
    Tex.tireSidewallRough = new THREE.CanvasTexture(tsrC);
    Tex.tireSidewallRough.wrapS = Tex.tireSidewallRough.wrapT = THREE.RepeatWrapping;

    // Deep heavy-truck winter/off-road chevron lug bump & sidewall rib map (256x256)
    const tbC = document.createElement('canvas');
    tbC.width = 256; tbC.height = 256;
    const tb = tbC.getContext('2d');
    tb.fillStyle = 'rgb(76,76,76)';
    tb.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4500; i++) {
        const v = 64 + Math.floor(Math.random() * 34);
        tb.fillStyle = `rgb(${v},${v},${v})`;
        tb.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    // Deep interlocking off-road/winter tread blocks & shoulder lugs
    tb.fillStyle = 'rgb(218,218,218)';
    for (let y = 0; y < 256; y += 24) {
        // Left shoulder chevron lug
        tb.beginPath();
        tb.moveTo(6, y + 2); tb.lineTo(66, y + 8); tb.lineTo(66, y + 20); tb.lineTo(6, y + 14);
        tb.closePath(); tb.fill();
        // Right shoulder chevron lug (staggered)
        tb.beginPath();
        tb.moveTo(250, y + 12); tb.lineTo(190, y + 18); tb.lineTo(190, y + 30); tb.lineTo(250, y + 24);
        tb.closePath(); tb.fill();
        // Center staggered heavy grip blocks
        tb.fillRect(78, y + 2, 42, 15);
        tb.fillRect(136, y + 12, 42, 15);
        // Fine winter sipes cut inside center blocks
        tb.fillStyle = 'rgb(62,62,62)';
        tb.fillRect(82, y + 8, 34, 2);
        tb.fillRect(140, y + 18, 34, 2);
        tb.fillStyle = 'rgb(218,218,218)';
    }
    // Deep circumferential water/slush evacuation channels
    tb.fillStyle = 'rgb(34,34,34)';
    [70, 126, 182].forEach(cx => tb.fillRect(cx, 0, 6, 256));
    Tex.tireBump = new THREE.CanvasTexture(tbC);
    Tex.tireBump.wrapS = Tex.tireBump.wrapT = THREE.RepeatWrapping;
    Tex.tireBump.anisotropy = 4;

    // 14C. High-Contrast Crisp 512x512 Vehicle Mud/Slush Splatter, Road-Salt & Snow-Clump Mask
    // R = sharp-edged flung mud droplets & wheel-arch streaks | G = fine road salt specks | B = packed snow chunks
    const msC = document.createElement('canvas');
    msC.width = 512; msC.height = 512;
    const ms = msC.getContext('2d');
    ms.fillStyle = 'rgb(0,0,0)';
    ms.fillRect(0, 0, 512, 512);
    const drawWrap = (fn) => {
        for (let ox = -512; ox <= 512; ox += 512) {
            for (let oy = -512; oy <= 512; oy += 512) fn(ox, oy);
        }
    };
    let mSeed = 4219;
    const mRnd = () => { mSeed = (mSeed * 16807) % 2147483647; return (mSeed - 1) / 2147483646; };
    ms.globalCompositeOperation = 'lighter';
    // Compact organic mud clumps & snow pockets (tighter radii -> crisp, never hazy fog!)
    for (let i = 0; i < 110; i++) {
        const x = mRnd() * 512, y = mRnd() * 512;
        const rx = 6 + mRnd() * 18, ry = 4 + mRnd() * 12, ang = (mRnd() - 0.5) * 0.9;
        const rVal = Math.floor(110 + mRnd() * 140);
        const gVal = Math.floor(45 + mRnd() * 90);
        const bVal = Math.floor(85 + mRnd() * 155);
        drawWrap((ox, oy) => {
            if (x + ox + rx < 0 || x + ox - rx > 512 || y + oy + rx < 0 || y + oy - rx > 512) return;
            ms.save();
            ms.translate(x + ox, y + oy);
            ms.rotate(ang);
            ms.scale(1, ry / rx);
            const g = ms.createRadialGradient(0, 0, rx * 0.25, 0, 0, rx);
            g.addColorStop(0.0, `rgb(${rVal},${gVal},${bVal})`);
            g.addColorStop(0.75, `rgb(${Math.floor(rVal * 0.72)},${Math.floor(gVal * 0.6)},${Math.floor(bVal * 0.65)})`);
            g.addColorStop(1.0, 'rgb(0,0,0)');
            ms.fillStyle = g;
            ms.beginPath(); ms.arc(0, 0, rx, 0, Math.PI * 2); ms.fill();
            ms.restore();
        });
    }
    // Crisp tire-flung mud streaks & sharp droplet splatters (realistic high-speed wheel spray!)
    for (let i = 0; i < 820; i++) {
        const x = mRnd() * 512, y = mRnd() * 512;
        const len = 3 + mRnd() * 18, rad = 0.9 + mRnd() * 2.8;
        const ang = -0.22 + (mRnd() - 0.5) * 0.50;
        const rVal = Math.floor(145 + mRnd() * 110);
        const gVal = Math.floor(95 + mRnd() * 145);
        const bVal = mRnd() < 0.30 ? Math.floor(110 + mRnd() * 135) : 0;
        drawWrap((ox, oy) => {
            if (x + ox + len < 0 || x + ox - len > 512 || y + oy + len < 0 || y + oy - len > 512) return;
            ms.save();
            ms.translate(x + ox, y + oy);
            ms.rotate(ang);
            ms.fillStyle = `rgb(${rVal},${gVal},${bVal})`;
            ms.beginPath(); ms.ellipse(0, 0, len * 0.5, rad, 0, 0, Math.PI * 2); ms.fill();
            ms.restore();
        });
    }
    // Dense sharp micro-speckling (flung slush dots + salt spray)
    for (let i = 0; i < 6500; i++) {
        const x = mRnd() * 512, y = mRnd() * 512;
        const rv = mRnd() < 0.58 ? Math.floor(135 + mRnd() * 120) : 0;
        const gv = Math.floor(90 + mRnd() * 165);
        const bv = mRnd() < 0.50 ? Math.floor(95 + mRnd() * 155) : 0;
        ms.fillStyle = `rgb(${rv},${gv},${bv})`;
        ms.fillRect(x, y, 1.2 + mRnd() * 2.2, 1.2 + mRnd() * 2.2);
    }
    ms.globalCompositeOperation = 'source-over';
    Tex.mudSplatter = new THREE.CanvasTexture(msC);
    Tex.mudSplatter.wrapS = Tex.mudSplatter.wrapT = THREE.RepeatWrapping;
    Tex.mudSplatter.anisotropy = 4;
    if (typeof winterShaderUniforms !== 'undefined' && winterShaderUniforms.uMudSplatterTex) {
        winterShaderUniforms.uMudSplatterTex.value = Tex.mudSplatter;
    }

    // 14D. Soft Multi-Lobe Billowing Snow-Dust & Mist Sprite Texture (128x128)
    const spC = document.createElement('canvas');
    spC.width = 128; spC.height = 128;
    const spCtx = spC.getContext('2d');
    spCtx.clearRect(0, 0, 128, 128);
    const lobes = [
        [64, 64, 48, 0.52],
        [48, 56, 36, 0.42],
        [80, 58, 34, 0.40],
        [58, 78, 36, 0.38],
        [74, 74, 30, 0.34],
        [62, 46, 28, 0.32]
    ];
    lobes.forEach(([lx, ly, lr, la]) => {
        const g = spCtx.createRadialGradient(lx, ly, lr * 0.08, lx, ly, lr);
        g.addColorStop(0.0, `rgba(255,255,255,${la})`);
        g.addColorStop(0.45, `rgba(245,250,255,${(la * 0.58).toFixed(3)})`);
        g.addColorStop(0.78, `rgba(232,242,252,${(la * 0.18).toFixed(3)})`);
        g.addColorStop(1.0, 'rgba(225,238,250,0.0)');
        spCtx.fillStyle = g;
        spCtx.beginPath(); spCtx.arc(lx, ly, lr, 0, Math.PI * 2); spCtx.fill();
    });
    Tex.snowSprayPuff = new THREE.CanvasTexture(spC);
    Tex.snowSprayPuff.encoding = THREE.sRGBEncoding;

    // 15. Real Snow-Covered World Texture Variants (built ONCE at startup so color*map NEVER stays green/red!)
    const makeSnowBlanketTex = (baseHex, driftHex, shadowHex, repX, repY, rockSpecks = 0) => {
        const sc = document.createElement('canvas');
        sc.width = 512; sc.height = 512;
        const sx = sc.getContext('2d');
        sx.fillStyle = baseHex;
        sx.fillRect(0, 0, 512, 512);
        // Wind-blown snow drifts & gentle blue shadow troughs
        for (let i = 0; i < 68; i++) {
            const px = Math.random() * 512, py = Math.random() * 512, pr = 34 + Math.random() * 88;
            const g = sx.createRadialGradient(px, py, 4, px, py, pr);
            const isLight = i % 2 === 0;
            g.addColorStop(0, isLight ? driftHex : shadowHex);
            g.addColorStop(1, 'rgba(232,240,248,0)');
            sx.fillStyle = g;
            sx.beginPath(); sx.arc(px, py, pr, 0, Math.PI * 2); sx.fill();
        }
        // Fine sparkling crystalline snow grain
        for (let i = 0; i < 9500; i++) {
            const v = 222 + Math.floor(Math.random() * 34);
            sx.fillStyle = `rgba(${v},${Math.min(255, v + 3)},${Math.min(255, v + 8)},0.38)`;
            sx.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2 + Math.random() * 3);
        }
        // Optional subtle dark slate rock fractures (for winter alpine mountain slopes!)
        for (let i = 0; i < rockSpecks; i++) {
            let rx = Math.random() * 512, ry = Math.random() * 512;
            sx.strokeStyle = 'rgba(72,82,96,0.34)';
            sx.lineWidth = 2 + Math.random() * 3;
            sx.beginPath(); sx.moveTo(rx, ry);
            for (let s = 0; s < 4; s++) {
                rx += (Math.random() - 0.35) * 44;
                ry += (Math.random() - 0.5) * 20;
                sx.lineTo(rx, ry);
            }
            sx.stroke();
        }
        const t = new THREE.CanvasTexture(sc);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(repX, repY);
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 4;
        return t;
    };

    const makeSnowFoliageTex = (srcTex, topSnowAlpha, speckCount) => {
        const img = srcTex && srcTex.image;
        const w = (img && img.width) || 512;
        const h = (img && img.height) || 512;
        const fc = document.createElement('canvas');
        fc.width = w; fc.height = h;
        const f = fc.getContext('2d');
        if (img) f.drawImage(img, 0, 0, w, h);
        // Clip strictly to existing opaque needles/leaves so alpha cutout silhouettes stay razor crisp!
        f.globalCompositeOperation = 'source-atop';
        // Rich dark shadowed evergreen underside for genuine 3D tree volume (NO flat pale washout!)
        const underG = f.createLinearGradient(0, h * 0.42, 0, h);
        underG.addColorStop(0.0, 'rgba(14,26,20,0.0)');
        underG.addColorStop(1.0, 'rgba(12,24,20,0.42)');
        f.fillStyle = underG;
        f.fillRect(0, h * 0.42, w, h * 0.58);
        // Bright sunlit fresh snow blanket resting specifically on UPPER boughs & crown
        const sg = f.createLinearGradient(0, 0, 0, h * 0.64);
        sg.addColorStop(0.0, `rgba(248,252,255,${topSnowAlpha})`);
        sg.addColorStop(0.52, `rgba(232,242,252,${(topSnowAlpha * 0.68).toFixed(2)})`);
        sg.addColorStop(1.0, 'rgba(218,232,246,0.0)');
        f.fillStyle = sg;
        f.fillRect(0, 0, w, h * 0.66);
        // Sculpted white snow pillows clinging to upper-mid branches
        for (let i = 0; i < speckCount; i++) {
            const x = Math.random() * w;
            const y = Math.random() * h * 0.68;
            const r = 5 + Math.random() * (w * 0.036);
            f.fillStyle = `rgba(246,250,255,${(0.52 + Math.random() * 0.38).toFixed(2)})`;
            f.beginPath(); f.ellipse(x, y, r * 1.32, r * 0.64, (Math.random() - 0.5) * 0.45, 0, Math.PI * 2); f.fill();
        }
        f.globalCompositeOperation = 'source-over';
        const t = new THREE.CanvasTexture(fc);
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 4;
        return t;
    };

    const makeSnowAwningTex = (srcTex) => {
        const img = srcTex && srcTex.image;
        const w = (img && img.width) || 256;
        const h = (img && img.height) || 128;
        const ac = document.createElement('canvas');
        ac.width = w; ac.height = h;
        const a = ac.getContext('2d');
        if (img) a.drawImage(img, 0, 0, w, h);
        // Thick fresh snow blanket covering top 82% of shop awning (stripes peek at scalloped front edge!)
        const ag = a.createLinearGradient(0, 0, 0, h * 0.90);
        ag.addColorStop(0.0, 'rgba(246,250,255,0.98)');
        ag.addColorStop(0.72, 'rgba(238,245,252,0.95)');
        ag.addColorStop(0.88, 'rgba(226,236,246,0.55)');
        ag.addColorStop(1.0, 'rgba(226,236,246,0.0)');
        a.fillStyle = ag;
        a.fillRect(0, 0, w, h);
        // Soft wavy snow overhang puffs along bottom edge of awning
        for (let x = 0; x <= w; x += 18) {
            const pr = 9 + Math.random() * 10;
            a.fillStyle = 'rgba(242,248,254,0.92)';
            a.beginPath(); a.arc(x, h * 0.78 + Math.random() * 8, pr, 0, Math.PI * 2); a.fill();
        }
        const t = new THREE.CanvasTexture(ac);
        t.encoding = THREE.sRGBEncoding;
        return t;
    };

    Tex.snowGround = makeSnowBlanketTex('#d0dce8', 'rgba(244,249,255,0.78)', 'rgba(134,158,184,0.52)', 26, 26, 0);
    Tex.snowParkGrass = makeSnowBlanketTex('#d5e1ec', 'rgba(246,251,255,0.78)', 'rgba(146,168,194,0.48)', 4, 4, 0);
    Tex.snowMountain = makeSnowBlanketTex('#cfdbe8', 'rgba(244,249,255,0.76)', 'rgba(128,150,176,0.52)', 22, 22, 115);
    Tex.leafSnow = makeSnowFoliageTex(Tex.leafCluster, 0.92, 110);
    Tex.pineSnow = makeSnowFoliageTex(Tex.pineBranch, 0.94, 130);
    Tex.bushSnow = makeSnowFoliageTex(Tex.bushCluster, 0.90, 80);
    Tex.grassTuftSnow = makeSnowFoliageTex(Tex.grassTuft, 0.86, 50);
    Tex.reedsSnow = makeSnowFoliageTex(Tex.reeds, 0.80, 50);
    Tex.awningsSnow = (Tex.awnings || []).map(makeSnowAwningTex);

    // 15B. Deep Sculpted Wind-Carved Sastrugi Snow Bump & Glazed Ice-Crust Roughness Maps!
    const sbC = document.createElement('canvas');
    sbC.width = 512; sbC.height = 512;
    const sb = sbC.getContext('2d');
    sb.fillStyle = 'rgb(128,128,128)';
    sb.fillRect(0, 0, 512, 512);
    // Pronounced diagonal wind-sculpted snow drift ridges & shadowed hollows
    for (let i = 0; i < 46; i++) {
        const y0 = (i / 46) * 512;
        const rg = sb.createLinearGradient(0, y0 - 22, 0, y0 + 22);
        rg.addColorStop(0.0, 'rgba(128,128,128,0)');
        rg.addColorStop(0.38, 'rgba(218,218,218,0.58)');
        rg.addColorStop(0.66, 'rgba(54,54,54,0.50)');
        rg.addColorStop(1.0, 'rgba(128,128,128,0)');
        sb.fillStyle = rg;
        sb.beginPath();
        sb.moveTo(0, y0 - 22);
        sb.bezierCurveTo(170, y0 - 38 + Math.sin(i * 1.3) * 18, 340, y0 + 18 + Math.cos(i * 0.9) * 18, 512, y0 - 22);
        sb.lineTo(512, y0 + 22);
        sb.lineTo(0, y0 + 22);
        sb.closePath();
        sb.fill();
    }
    for (let i = 0; i < 8500; i++) {
        const v = 84 + Math.floor(Math.random() * 92);
        sb.fillStyle = `rgba(${v},${v},${v},0.42)`;
        sb.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 4, 2 + Math.random() * 4);
    }
    Tex.snowBump = new THREE.CanvasTexture(sbC);
    Tex.snowBump.wrapS = Tex.snowBump.wrapT = THREE.RepeatWrapping;
    Tex.snowBump.repeat.set(16, 16);
    Tex.snowBump.anisotropy = 8;

    // Wider frost-sheen roughness map (0.30 wind-glazed ice crust .. 0.92 deep powder snow)
    const sfC = document.createElement('canvas');
    sfC.width = 256; sfC.height = 256;
    const sf = sfC.getContext('2d');
    sf.fillStyle = 'rgb(212,212,212)';
    sf.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 64; i++) {
        const px = Math.random() * 256, py = Math.random() * 256, pr = 14 + Math.random() * 44;
        const rv = i % 3 === 0 ? (78 + Math.floor(Math.random() * 34)) : (188 + Math.floor(Math.random() * 46));
        const g = sf.createRadialGradient(px, py, 2, px, py, pr);
        g.addColorStop(0, `rgba(${rv},${rv},${rv},0.72)`);
        g.addColorStop(1, `rgba(${rv},${rv},${rv},0.0)`);
        sf.fillStyle = g;
        sf.beginPath(); sf.arc(px, py, pr, 0, Math.PI * 2); sf.fill();
    }
    for (let i = 0; i < 2400; i++) {
        const rv = 90 + Math.floor(Math.random() * 145);
        sf.fillStyle = `rgba(${rv},${rv},${rv},0.34)`;
        sf.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    Tex.snowRough = new THREE.CanvasTexture(sfC);
    Tex.snowRough.wrapS = Tex.snowRough.wrapT = THREE.RepeatWrapping;
    Tex.snowRough.repeat.set(16, 16);
    Tex.snowRough.anisotropy = 8;

    // 15C. Tepe lambasi halesi (js/roof-beacons.js)
    const bgC = document.createElement('canvas');
    bgC.width = bgC.height = 64;
    const bgX = bgC.getContext('2d');
    const bgG = bgX.createRadialGradient(32, 32, 1, 32, 32, 31);
    bgG.addColorStop(0.0, 'rgba(255, 244, 214, 1.0)');
    bgG.addColorStop(0.16, 'rgba(255, 214, 140, 0.75)');
    bgG.addColorStop(0.42, 'rgba(255, 180, 80, 0.20)');
    bgG.addColorStop(1.0, 'rgba(255, 160, 40, 0.0)');
    bgX.fillStyle = bgG; bgX.fillRect(0, 0, 64, 64);
    Tex.beaconFlare = new THREE.CanvasTexture(bgC);
    Tex.beaconFlare.encoding = THREE.sRGBEncoding;

    // 15D. Kabin ici nazar boncugu susu dokusu (64x64)
    const nzC = document.createElement('canvas');
    nzC.width = 128; nzC.height = 128;
    const nz = nzC.getContext('2d');
    nz.clearRect(0, 0, 128, 128);
    [[58, '#0c3b96'], [40, '#f8fafc'], [25, '#38bdf8'], [12, '#09111d']].forEach(([r, col]) => {
        nz.fillStyle = col; nz.beginPath(); nz.arc(64, 64, r, 0, Math.PI * 2); nz.fill();
    });
    nz.fillStyle = 'rgba(255,255,255,0.65)';
    nz.beginPath(); nz.arc(54, 52, 6, 0, Math.PI * 2); nz.fill();
    Tex.nazarCharm = new THREE.CanvasTexture(nzC);
    Tex.nazarCharm.encoding = THREE.sRGBEncoding;

    // 16. Dynamic Windshield & Side Window Weather Layers
    makeWindshieldWeatherCanvas();
    makeSideWindowWeatherCanvas();
}

// =========================================================================
// DYNAMIC FRONT WINDSHIELD & SIDE WINDOWS (FAST SPRITE-STAMPED PIPELINE):
// - RAIN: Pre-baked optical droplet & wet-film sprites + batched rivulets
// - SNOW: Pre-baked multi-lobe snow sprites + slow 10-22s melting channels
// - Staggered front (1024x512) & side (768x384) uploads -> zero frame spikes!
// =========================================================================
const WS_W = 1024, WS_H = 512;
const SW_W = 768,  SW_H = 384;
const FILM_W = 512, FILM_H = 256;

const _weatherSprites = {
    ready: false,
    drop: null,
    filmDab: null,
    snowA: null,
    snowB: null
};

function _ensureWeatherSprites() {
    if (_weatherSprites.ready) return;
    _weatherSprites.ready = true;

    // 1. Pre-baked optical water droplet sprite (32x32, radius 12 -> scale = r * 2.667)
    const dc = document.createElement('canvas');
    dc.width = 32; dc.height = 32;
    const dctx = dc.getContext('2d');
    const cx = 16, cy = 16, cr = 11.5, rx = cr * 0.80, ry = cr * 1.18;
    dctx.fillStyle = 'rgba(6, 15, 26, 0.58)';
    dctx.beginPath(); dctx.ellipse(cx, cy + cr * 0.22, rx * 1.04, ry * 0.90, 0, 0, Math.PI * 2); dctx.fill();
    dctx.fillStyle = 'rgba(150, 188, 220, 0.17)';
    dctx.beginPath(); dctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); dctx.fill();
    dctx.strokeStyle = 'rgba(225, 244, 255, 0.56)';
    dctx.lineWidth = 2.2;
    dctx.beginPath(); dctx.ellipse(cx, cy + cr * 0.08, rx * 0.68, ry * 0.72, 0, 0.28, Math.PI - 0.28); dctx.stroke();
    dctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    dctx.beginPath(); dctx.arc(cx - cr * 0.24, cy - cr * 0.36, cr * 0.27, 0, Math.PI * 2); dctx.fill();
    _weatherSprites.drop = dc;

    // 2. Pre-baked translucent wet-film dab sprite (32x32)
    const fc = document.createElement('canvas');
    fc.width = 32; fc.height = 32;
    const fctx = fc.getContext('2d');
    const fg = fctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    fg.addColorStop(0.0, 'rgba(130, 162, 188, 0.055)');
    fg.addColorStop(0.62, 'rgba(24, 42, 60, 0.048)');
    fg.addColorStop(1.0, 'rgba(24, 42, 60, 0.0)');
    fctx.fillStyle = fg;
    fctx.fillRect(0, 0, 32, 32);
    _weatherSprites.filmDab = fc;

    // 3. Pre-baked snowflake sprites (small soft crystal + multi-lobe fluffy cluster)
    const makeSnow = (lobes) => {
        const sc = document.createElement('canvas');
        sc.width = 32; sc.height = 32;
        const sctx = sc.getContext('2d');
        const sg = sctx.createRadialGradient(16, 16, 0, 16, 16, 14);
        sg.addColorStop(0.0, 'rgba(250, 253, 255, 0.90)');
        sg.addColorStop(0.50, 'rgba(232, 242, 252, 0.58)');
        sg.addColorStop(1.0, 'rgba(218, 232, 246, 0.0)');
        sctx.fillStyle = sg;
        sctx.fillRect(0, 0, 32, 32);
        if (lobes) {
            sctx.fillStyle = 'rgba(246, 251, 255, 0.52)';
            for (let k = 0; k < 4; k++) {
                const a = 0.4 + k * 1.57;
                sctx.beginPath();
                sctx.arc(16 + Math.cos(a) * 5.2, 16 + Math.sin(a) * 4.6, 4.4, 0, Math.PI * 2);
                sctx.fill();
            }
        }
        return sc;
    };
    _weatherSprites.snowA = makeSnow(false);
    _weatherSprites.snowB = makeSnow(true);
}

const _wsState = {
    lastMode: 0,
    dirty: false,
    prevAngles: [],
    accumDt: 0,
    fadeTimer: 0,
    dryTimer: 0,
    filmCanvas: null,
    filmCtx: null,
    rainDrops: [],
    rainSlides: [],
    snowSpots: [],
    meltBeads: []
};

const _swState = {
    lastMode: 0,
    dirty: false,
    accumDt: 0,
    fadeTimer: 0,
    dryTimer: 0,
    filmCanvas: null,
    filmCtx: null,
    rainDrops: [],
    rainSlides: [],
    snowSpots: [],
    meltBeads: []
};

function makeWindshieldWeatherCanvas() {
    _ensureWeatherSprites();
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

    const fc = document.createElement('canvas');
    fc.width = FILM_W;
    fc.height = FILM_H;
    _wsState.filmCanvas = fc;
    _wsState.filmCtx = fc.getContext('2d');
}

function makeSideWindowWeatherCanvas() {
    _ensureWeatherSprites();
    const c = document.createElement('canvas');
    c.width = SW_W;
    c.height = SW_H;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, SW_W, SW_H);
    Tex.sideWeatherCanvas = c;
    Tex.sideWeatherCtx = ctx;
    Tex.sideWeatherTex = new THREE.CanvasTexture(c);
    Tex.sideWeatherTex.minFilter = THREE.LinearFilter;
    Tex.sideWeatherTex.magFilter = THREE.LinearFilter;
    Tex.sideWeatherTex.needsUpdate = true;

    const fc = document.createElement('canvas');
    fc.width = FILM_W;
    fc.height = FILM_H;
    _swState.filmCanvas = fc;
    _swState.filmCtx = fc.getContext('2d');
}

function clearWindshieldWeather() {
    if (Tex.wsWeatherCtx && Tex.wsWeatherTex) {
        Tex.wsWeatherCtx.clearRect(0, 0, WS_W, WS_H);
        Tex.wsWeatherTex.needsUpdate = true;
    }
    if (_wsState.filmCtx) _wsState.filmCtx.clearRect(0, 0, FILM_W, FILM_H);
    _wsState.dirty = false;
    _wsState.accumDt = 0;
    _wsState.fadeTimer = 0;
    _wsState.dryTimer = 0;
    _wsState.lastMode = 0;
    _wsState.prevAngles.length = 0;
    _wsState.rainDrops.length = 0;
    _wsState.rainSlides.length = 0;
    _wsState.snowSpots.length = 0;
    _wsState.meltBeads.length = 0;

    if (Tex.sideWeatherCtx && Tex.sideWeatherTex) {
        Tex.sideWeatherCtx.clearRect(0, 0, SW_W, SW_H);
        Tex.sideWeatherTex.needsUpdate = true;
    }
    if (_swState.filmCtx) _swState.filmCtx.clearRect(0, 0, FILM_W, FILM_H);
    _swState.dirty = false;
    _swState.accumDt = 0;
    _swState.fadeTimer = 0;
    _swState.dryTimer = 0;
    _swState.lastMode = 0;
    _swState.rainDrops.length = 0;
    _swState.rainSlides.length = 0;
    _swState.snowSpots.length = 0;
    _swState.meltBeads.length = 0;
}

// Convert cockpit windshield local point (wx, wy) to 1024x512 canvas pixels
// (Blender kokpiti yuklenince js/cockpit.js bu olculeri yeni cama gore gunceller)
const _wsGlass = { w: 2.40, y0: 1.99, h: 1.18 };
function _wsToCanvasX(wx) { return (0.5 - wx / _wsGlass.w) * WS_W; }
function _wsToCanvasY(wy) { return (1.0 - (wy - _wsGlass.y0) / _wsGlass.h) * WS_H; }

// Fast sprite-stamped optical water droplet (zero path/ellipse allocation!)
function _drawWaterDrop(ctx, x, y, r, alpha = 1.0) {
    if (!_weatherSprites.ready) _ensureWeatherSprites();
    const cr = r > 4.2 ? 4.2 : r;
    const sz = cr * 2.68;
    const half = sz * 0.5;
    if (alpha < 0.99) {
        ctx.globalAlpha = alpha;
        ctx.drawImage(_weatherSprites.drop, x - half, y - half, sz, sz);
        ctx.globalAlpha = 1.0;
    } else {
        ctx.drawImage(_weatherSprites.drop, x - half, y - half, sz, sz);
    }
}

// Fast sprite-stamped translucent watery film dab
function _stampWetFilmDab(fctx, fx, fy, fr) {
    if (!_weatherSprites.ready) _ensureWeatherSprites();
    fctx.drawImage(_weatherSprites.filmDab, fx - fr, fy - fr, fr * 2, fr * 2);
}

// Translucent frost + snowy sill buildup along outer glass borders (Snow mode only)
function _drawEdgeFrost(ctx, w, h, alphaScale = 1.0) {
    const sideW = Math.round(w * 0.14);
    const topH  = Math.round(h * 0.17);
    const botH  = Math.round(h * 0.18);

    const gL = ctx.createLinearGradient(0, 0, sideW, 0);
    gL.addColorStop(0.0, `rgba(228,240,250,${(0.48 * alphaScale).toFixed(3)})`);
    gL.addColorStop(1.0, 'rgba(228,240,250,0)');
    ctx.fillStyle = gL; ctx.fillRect(0, 0, sideW, h);

    const gR = ctx.createLinearGradient(w, 0, w - sideW, 0);
    gR.addColorStop(0.0, `rgba(228,240,250,${(0.48 * alphaScale).toFixed(3)})`);
    gR.addColorStop(1.0, 'rgba(228,240,250,0)');
    ctx.fillStyle = gR; ctx.fillRect(w - sideW, 0, sideW, h);

    const gT = ctx.createLinearGradient(0, 0, 0, topH);
    gT.addColorStop(0.0, `rgba(234,244,252,${(0.46 * alphaScale).toFixed(3)})`);
    gT.addColorStop(1.0, 'rgba(234,244,252,0)');
    ctx.fillStyle = gT; ctx.fillRect(0, 0, w, topH);

    const gB = ctx.createLinearGradient(0, h, 0, h - botH);
    gB.addColorStop(0.0, `rgba(232,242,250,${(0.52 * alphaScale).toFixed(3)})`);
    gB.addColorStop(1.0, 'rgba(232,242,250,0)');
    ctx.fillStyle = gB; ctx.fillRect(0, h - botH, w, botH);
}

// Fast sprite-stamped sticking snowflake cluster
function _drawSnowFlake(ctx, x, y, r, alpha = 0.84) {
    if (!_weatherSprites.ready) _ensureWeatherSprites();
    const cr = r > 5.8 ? 5.8 : r;
    const sz = cr * 2.85;
    const half = sz * 0.5;
    const sp = cr > 2.2 ? _weatherSprites.snowB : _weatherSprites.snowA;
    ctx.globalAlpha = alpha;
    ctx.drawImage(sp, x - half, y - half, sz, sz);
    ctx.globalAlpha = 1.0;
}

// =========================================================================
// RAIN MODE: FAST SPRITE WET FILM + BATCHED RIVULETS + CRISP DROPLETS
// =========================================================================
function _spawnRainDropObj(st, w, h, scale, maxDrops) {
    if (st.rainDrops.length >= maxDrops) return;
    const r = (1.55 + Math.random() * 1.95) * scale;
    st.rainDrops.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r,
        maxR: (3.05 + Math.random() * 0.95) * scale
    });
}

function _spawnRainSlideObj(st, x, y, r, scale, isSide, speedRatio, maxSlides) {
    if (st.rainSlides.length >= maxSlides) return;
    st.rainSlides.push({
        x, y,
        r: Math.min(4.0 * scale, Math.max(2.35 * scale, r)),
        vy: (54 + Math.random() * 82) * scale,
        vx: isSide ? (22 + speedRatio * 185) * scale : (Math.random() - 0.5) * 16 * scale,
        trail: [{ x, y }],
        stepDist: 0,
        life: 2.0 + Math.random() * 2.8
    });
}

function _stepAndRenderRain(ctx, st, w, h, dt, speedRatio, isSide, intensity = 1.0) {
    // Side canvas is 768x384 (0.75x of 1024x512) -> 0.56x pixel scale preserves exact physical droplet size!
    const inten = Math.max(0, Math.min(1, intensity));
    const scale = isSide ? 0.56 : 1.0;
    const maxDrops = isSide ? 340 : 580;
    const maxSlides = isSide ? 40 : 68;
    const fctx = st.filmCtx;

    // 1. Build or dry translucent wet-water film on unwiped glass
    if (fctx) {
        st.fadeTimer += dt;
        const fadeStep = inten > 0.01 ? 0.28 : 0.16;
        if (st.fadeTimer >= fadeStep) {
            st.fadeTimer = 0;
            fctx.save();
            fctx.globalCompositeOperation = 'destination-out';
            fctx.fillStyle = inten > 0.01 ? 'rgba(0,0,0,0.022)' : 'rgba(0,0,0,0.095)';
            fctx.fillRect(0, 0, FILM_W, FILM_H);
            fctx.restore();
        }
        if (inten > 0.01) {
            const dabF = (isSide ? 14 : 28) * inten * (1.0 + speedRatio * 0.9) * dt * 10;
            const dabN = Math.floor(dabF) + (Math.random() < (dabF % 1) ? 1 : 0);
            const dabScale = isSide ? 0.85 : 1.0;
            for (let i = 0; i < dabN; i++) {
                _stampWetFilmDab(fctx, Math.random() * FILM_W, Math.random() * FILM_H, (3.5 + Math.random() * 6.5) * dabScale);
            }
        }
    }

    // 2. Populate fresh raindrop beads scaled by live rain intensity
    if (inten > 0.01) {
        const addF = (isSide ? 64 : 115) * inten * (1.0 + speedRatio * 0.9) * dt;
        const addN = Math.floor(addF) + (Math.random() < (addF % 1) ? 1 : 0);
        for (let i = 0; i < addN; i++) _spawnRainDropObj(st, w, h, scale, maxDrops);
    }

    // 3. Swell static drops in rain OR gently evaporate when drying
    const swellRate = (0.24 + speedRatio * 0.20) * scale * (0.35 + 0.65 * inten);
    const drops = st.rainDrops;
    const slides = st.rainSlides;
    for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        if (inten <= 0.01) {
            d.r -= dt * (0.55 + speedRatio * 0.45) * scale;
            if (d.r < 0.72 * scale) drops.splice(i, 1);
        } else if (Math.random() < dt * 3.2 * (0.4 + 0.6 * inten)) {
            d.r += swellRate * (0.4 + Math.random() * 0.7);
            if (d.r >= d.maxR && slides.length < maxSlides) {
                _spawnRainSlideObj(st, d.x, d.y, Math.min(3.8 * scale, d.r), scale, isSide, speedRatio, maxSlides);
                drops.splice(i, 1);
            }
        }
    }

    // 4. Step sliding beads & batch wet-film clearing into 1 single stroke call!
    const fxScale = FILM_W / w;
    const fyScale = FILM_H / h;
    if (fctx && slides.length > 0) {
        fctx.save();
        fctx.globalCompositeOperation = 'destination-out';
        fctx.strokeStyle = 'rgba(0,0,0,0.45)';
        fctx.lineWidth = Math.max(1.2, 2.8 * scale * fxScale * 1.45);
        fctx.lineCap = 'round';
        fctx.beginPath();
    }
    for (let i = slides.length - 1; i >= 0; i--) {
        const s = slides[i];
        s.life -= dt;
        const ox = s.x, oy = s.y;
        const windX = isSide ? (22 + speedRatio * 205) * scale : (Math.sin(s.y * 0.04 + i) * 12 * scale);
        const effVy = s.vy * (isSide ? Math.max(0.32, 1.0 - speedRatio * 0.48) : (1.0 + speedRatio * 0.38));
        const dx = (s.vx * 0.35 + windX * 0.65) * dt;
        const dy = effVy * dt;
        s.x += dx;
        s.y += dy;
        s.stepDist += Math.hypot(dx, dy);

        if (fctx) {
            fctx.moveTo(ox * fxScale, oy * fyScale);
            fctx.lineTo(s.x * fxScale, s.y * fyScale);
        }

        if (s.stepDist >= 6.0 * scale) {
            s.stepDist = 0;
            s.trail.push({ x: s.x, y: s.y });
            if (s.trail.length > 8) s.trail.shift();
        }

        const eatR2 = (s.r * 1.65) * (s.r * 1.65);
        for (let k = drops.length - 1; k >= 0; k--) {
            const d = drops[k];
            const ddx = d.x - s.x, ddy = d.y - s.y;
            if (ddx * ddx + ddy * ddy < eatR2) {
                s.r = Math.min(4.1 * scale, s.r + d.r * 0.06);
                s.vy = Math.min(185 * scale, s.vy + 5.0 * scale);
                drops.splice(k, 1);
            }
        }

        if (s.life <= 0 || s.y > h + 8 || s.x < -8 || s.x > w + 8) {
            slides.splice(i, 1);
        }
    }
    if (fctx && slides.length >= 0) {
        if (fctx.globalCompositeOperation === 'destination-out') {
            fctx.stroke();
            fctx.restore();
        }
    }

    // 5. Composite: clear -> persistent wet film -> 6 batched rivulet strokes -> sprite-stamped droplets
    ctx.clearRect(0, 0, w, h);
    if (st.filmCanvas) {
        ctx.drawImage(st.filmCanvas, 0, 0, w, h);
    }

    if (slides.length > 0) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const darkTiers = ['rgba(10, 22, 34, 0.11)', 'rgba(10, 22, 34, 0.21)', 'rgba(10, 22, 34, 0.30)'];
        const glintTiers = ['rgba(222, 240, 255, 0.13)', 'rgba(222, 240, 255, 0.23)', 'rgba(222, 240, 255, 0.32)'];
        const widths = [Math.max(0.7, 0.85 * scale), Math.max(0.85, 1.15 * scale), Math.max(1.0, 1.45 * scale)];

        for (let tier = 0; tier < 3; tier++) {
            const loF = tier / 3, hiF = (tier + 1) / 3;
            ctx.strokeStyle = darkTiers[tier];
            ctx.lineWidth = widths[tier];
            ctx.beginPath();
            for (let i = 0; i < slides.length; i++) {
                const s = slides[i], tr = s.trail, len = tr.length;
                if (len < 1) continue;
                for (let p = 1; p < len; p++) {
                    const f = p / len;
                    if (f > loF && f <= hiF) {
                        ctx.moveTo(tr[p - 1].x, tr[p - 1].y);
                        ctx.lineTo(tr[p].x, tr[p].y);
                    }
                }
                if (tier === 2) {
                    const last = tr[len - 1];
                    ctx.moveTo(last.x, last.y);
                    ctx.lineTo(s.x, s.y);
                }
            }
            ctx.stroke();

            ctx.strokeStyle = glintTiers[tier];
            ctx.lineWidth = Math.max(0.45, widths[tier] * 0.48);
            ctx.beginPath();
            for (let i = 0; i < slides.length; i++) {
                const s = slides[i], tr = s.trail, len = tr.length;
                if (len < 2) continue;
                for (let p = 1; p < len; p++) {
                    const f = p / len;
                    if (f > loF && f <= hiF) {
                        ctx.moveTo(tr[p - 1].x - 0.5, tr[p - 1].y);
                        ctx.lineTo(tr[p].x - 0.5, tr[p].y);
                    }
                }
            }
            ctx.stroke();
        }
    }

    // Stamp all static droplets & sliding heads via fast drawImage
    const dropSp = _weatherSprites.drop;
    ctx.globalAlpha = 0.94;
    for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        const sz = (d.r > 4.2 ? 4.2 : d.r) * 2.68;
        ctx.drawImage(dropSp, d.x - sz * 0.5, d.y - sz * 0.5, sz, sz);
    }
    ctx.globalAlpha = 1.0;
    for (let i = 0; i < slides.length; i++) {
        const s = slides[i];
        const sz = (s.r > 4.2 ? 4.2 : s.r) * 2.68;
        ctx.drawImage(dropSp, s.x - sz * 0.5, s.y - sz * 0.5, sz, sz);
    }
}

// =========================================================================
// SNOW MODE: THICK PERSISTENT SNOW STICKING + SLOW 10-22s MELTING CHANNELS
// =========================================================================
function _stepSnowSurface(ctx, st, w, h, dt, speedRatio, isSide, intensity = 1.0) {
    const inten = Math.max(0, Math.min(1, intensity));
    const scale = isSide ? 0.57 : 1.0;

    // 1. Ultra-slow ceiling in snowfall; steady natural melting when snowfall stops
    st.fadeTimer += dt;
    if (inten > 0.01) {
        if (st.fadeTimer > 2.2) {
            st.fadeTimer = 0;
            ctx.save();
            ctx.globalCompositeOperation = 'destination-out';
            ctx.fillStyle = 'rgba(0,0,0,0.004)';
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
            _drawEdgeFrost(ctx, w, h, 0.085 * inten);
        }
    } else if (st.fadeTimer > 0.22) {
        st.fadeTimer = 0;
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0,0,0,0.065)';
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
    }

    // 2. Snow sticking scaled by live snowfall intensity
    const rate = (isSide ? 55.0 : 98.0) * inten * (1.0 + speedRatio * 0.75);
    const flakeN = inten > 0.01 ? (Math.floor(rate * dt) + (Math.random() < (rate * dt) % 1 ? 1 : 0)) : 0;
    const maxTracked = isSide ? 95 : 190;

    for (let i = 0; i < flakeN; i++) {
        const roll = Math.random();
        let x, y;
        if (roll < 0.28) {
            x = Math.random() < 0.5 ? Math.random() * w * 0.25 : w - Math.random() * w * 0.25;
            y = Math.random() * h;
        } else if (roll < 0.44) {
            x = Math.random() * w;
            y = h * (0.74 + Math.random() * 0.26);
        } else {
            x = Math.random() * w;
            y = Math.random() * h;
        }
        const bigFlake = Math.random() < 0.42;
        const r = (bigFlake ? (2.4 + Math.random() * 2.8) : (1.3 + Math.random() * 1.4)) * scale;
        _drawSnowFlake(ctx, x, y, r, 0.76 + Math.random() * 0.20);

        // ~20% of center/lower flakes slowly melt after 10..22 seconds into sliding water drops
        if (st.snowSpots.length < maxTracked && Math.random() < 0.22) {
            const centerWarmth = 1.0 - Math.abs(x / w - 0.5) * 1.45;
            const lowWarmth = y / h;
            const meltChance = (isSide ? 0.10 : 0.15) + Math.max(0, centerWarmth) * 0.16 + lowWarmth * 0.08;
            if (Math.random() < meltChance) {
                st.snowSpots.push({
                    x, y, r,
                    age: 0,
                    meltAt: 10.0 + Math.random() * 12.0
                });
            }
        }
    }

    // 3. Slow melting into small clear water droplets
    const maxMeltBeads = isSide ? 12 : 22;
    for (let i = st.snowSpots.length - 1; i >= 0; i--) {
        const sp = st.snowSpots[i];
        sp.age += dt;
        if (sp.age < sp.meltAt) continue;

        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0,0,0,0.88)';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * 1.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const dropR = Math.min(3.4 * scale, Math.max(1.8 * scale, sp.r * 0.68));
        _drawWaterDrop(ctx, sp.x, sp.y, dropR, 0.96);

        if (dropR > 2.0 * scale && st.meltBeads.length < maxMeltBeads && Math.random() < 0.58) {
            st.meltBeads.push({
                x: sp.x, y: sp.y,
                r: dropR,
                vy: (26 + Math.random() * 38) * scale,
                vx: isSide ? (16 + speedRatio * 135) * scale : (Math.random() - 0.5) * 9 * scale,
                life: 2.0 + Math.random() * 2.6
            });
        }
        st.snowSpots.splice(i, 1);
    }

    // 4. Sliding meltwater beads carve thin clear tracks right through the accumulated snow coat
    for (let i = st.meltBeads.length - 1; i >= 0; i--) {
        const b = st.meltBeads[i];
        b.life -= dt;
        const ox = b.x, oy = b.y;
        const windX = isSide ? (18 + speedRatio * 145) * scale : (Math.random() - 0.5) * 10 * scale;
        b.x += (b.vx * 0.4 + windX * 0.6) * dt;
        b.y += b.vy * (isSide ? Math.max(0.38, 1.0 - speedRatio * 0.38) : 1.0) * dt;

        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0,0,0,0.94)';
        ctx.beginPath(); ctx.arc(ox, oy, b.r * 1.32, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.86)';
        ctx.lineWidth = Math.max(1.4, b.r * 1.05);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = 'rgba(14, 28, 44, 0.26)';
        ctx.lineWidth = Math.max(0.75, b.r * 0.40);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(b.x, b.y); ctx.stroke();

        if (b.life <= 0 || b.y > h + 8 || b.x < -8 || b.x > w + 8) {
            st.meltBeads.splice(i, 1);
        } else {
            _drawWaterDrop(ctx, b.x, b.y, b.r, 0.96);
        }
    }
}

function seedWindshieldWeather(weatherMode) {
    clearWindshieldWeather();
    if (weatherMode === 0) return;

    if (weatherMode === 1) {
        if (_wsState.filmCtx) {
            for (let i = 0; i < 380; i++) _stampWetFilmDab(_wsState.filmCtx, Math.random() * FILM_W, Math.random() * FILM_H, 4.0 + Math.random() * 7.0);
        }
        for (let i = 0; i < 380; i++) _spawnRainDropObj(_wsState, WS_W, WS_H, 1.0, 580);
        for (let i = 0; i < 28; i++) _spawnRainSlideObj(_wsState, Math.random() * WS_W, Math.random() * WS_H * 0.72, 2.5 + Math.random() * 1.2, 1.0, false, 0, 68);
        if (Tex.wsWeatherCtx && Tex.wsWeatherTex) {
            _stepAndRenderRain(Tex.wsWeatherCtx, _wsState, WS_W, WS_H, 0.016, 0, false);
            _wsState.dirty = true;
            Tex.wsWeatherTex.needsUpdate = true;
        }

        if (_swState.filmCtx) {
            for (let i = 0; i < 260; i++) _stampWetFilmDab(_swState.filmCtx, Math.random() * FILM_W, Math.random() * FILM_H, 3.5 + Math.random() * 5.8);
        }
        for (let i = 0; i < 230; i++) _spawnRainDropObj(_swState, SW_W, SW_H, 0.56, 340);
        for (let i = 0; i < 18; i++) _spawnRainSlideObj(_swState, Math.random() * SW_W * 0.8, Math.random() * SW_H * 0.72, (2.4 + Math.random() * 1.1) * 0.56, 0.56, true, 0, 40);
        if (Tex.sideWeatherCtx && Tex.sideWeatherTex) {
            _stepAndRenderRain(Tex.sideWeatherCtx, _swState, SW_W, SW_H, 0.016, 0, true);
            _swState.dirty = true;
            Tex.sideWeatherTex.needsUpdate = true;
        }
    } else if (weatherMode === 2) {
        if (Tex.wsWeatherCtx && Tex.wsWeatherTex) {
            _drawEdgeFrost(Tex.wsWeatherCtx, WS_W, WS_H, 1.0);
            for (let i = 0; i < 680; i++) {
                const x = Math.random() * WS_W, y = Math.random() * WS_H;
                const r = Math.random() < 0.45 ? (2.3 + Math.random() * 2.8) : (1.3 + Math.random() * 1.4);
                _drawSnowFlake(Tex.wsWeatherCtx, x, y, r, 0.78);
                if (i < 75) _wsState.snowSpots.push({ x, y, r, age: Math.random() * 2.0, meltAt: 10.0 + Math.random() * 12.0 });
            }
            _wsState.dirty = true;
            Tex.wsWeatherTex.needsUpdate = true;
        }
        if (Tex.sideWeatherCtx && Tex.sideWeatherTex) {
            _drawEdgeFrost(Tex.sideWeatherCtx, SW_W, SW_H, 0.92);
            for (let i = 0; i < 420; i++) {
                const x = Math.random() * SW_W, y = Math.random() * SW_H;
                const r = (Math.random() < 0.45 ? (2.2 + Math.random() * 2.6) : (1.2 + Math.random() * 1.3)) * 0.57;
                _drawSnowFlake(Tex.sideWeatherCtx, x, y, r, 0.76);
                if (i < 42) _swState.snowSpots.push({ x, y, r, age: Math.random() * 2.0, meltAt: 11.0 + Math.random() * 12.0 });
            }
            _swState.dirty = true;
            Tex.sideWeatherTex.needsUpdate = true;
        }
    }
}

// Silecek izi mevcut acidan yeniden baslar (kokpite giris / arac degisimi)
function resetWindshieldWiperTrail() {
    if (_wsState.prevAngles) _wsState.prevAngles.length = 0;
}

function hasWindshieldWeatherResidue() {
    return !!(_wsState.dirty || _swState.dirty || (state.rainIntensity || 0) > 0.01 || (state.snowIntensity || 0) > 0.01);
}

function updateWindshieldWeather(dt, weatherMode, wipers, rainInt, snowInt) {
    if (!Tex.wsWeatherCtx || !Tex.wsWeatherTex) return;

    const rI = (typeof rainInt === 'number') ? rainInt : (weatherMode === 1 ? 1.0 : 0.0);
    const sI = (typeof snowInt === 'number') ? snowInt : (weatherMode === 2 ? 1.0 : 0.0);
    const activePrecip = rI > 0.01 ? 1 : (sI > 0.01 ? 2 : 0);

    if (activePrecip === 0) {
        if (!_wsState.dirty && !_swState.dirty) {
            _wsState.lastMode = 0;
            _swState.lastMode = 0;
            return;
        }
        _wsState.dryTimer += dt;
        const doneRain = (_wsState.lastMode === 1) && _wsState.rainDrops.length === 0 && _wsState.rainSlides.length === 0 && _swState.rainDrops.length === 0 && _swState.rainSlides.length === 0 && _wsState.dryTimer > 3.2;
        if (doneRain || _wsState.dryTimer > 7.0) {
            clearWindshieldWeather();
            return;
        }
    } else {
        _wsState.dryTimer = 0;
        if (_wsState.lastMode !== activePrecip) {
            const wasDirty = _wsState.dirty || _swState.dirty;
            if (wasDirty && _wsState.lastMode !== 0) clearWindshieldWeather();
            _wsState.lastMode = activePrecip;
            _swState.lastMode = activePrecip;
            // Ani yüksek şiddette geçiş yapılırsa tohumla, kademeli yağışta doğal biriksin
            const curInt = activePrecip === 1 ? rI : sI;
            if (curInt >= 0.72) seedWindshieldWeather(activePrecip);
            _wsState.prevAngles = (wipers || []).map(w => w.rotation.z);
        }
    }
    const modeNow = activePrecip || _wsState.lastMode || 1;
    const stepInt = activePrecip === 1 ? rI : (activePrecip === 2 ? sI : 0.0);

    const speedRatio = typeof vehicle !== 'undefined' ? Math.min(1, Math.abs(vehicle.speed || 0) / 12) : 0;

    // Collect active wiper sweeps this frame
    const activeSweeps = [];
    if (wipers && wipers.length > 0) {
        for (let idx = 0; idx < wipers.length; idx++) {
            const w = wipers[idx];
            const currA = w.rotation.z;
            const prevA = (_wsState.prevAngles[idx] !== undefined) ? _wsState.prevAngles[idx] : currA;
            _wsState.prevAngles[idx] = currA;
            const deltaA = Math.abs(currA - prevA);
            if (deltaA >= 0.0008) {
                activeSweeps.push({
                    px: (w.userData && w.userData.pivotX !== undefined) ? w.userData.pivotX : 0,
                    py: (w.userData && w.userData.pivotY !== undefined) ? w.userData.pivotY : 1.70,
                    rMin: (w.userData && w.userData.rMin !== undefined) ? w.userData.rMin : 0.17,
                    rMax: (w.userData && w.userData.rMax !== undefined) ? w.userData.rMax : 0.88,
                    a0: Math.min(prevA, currA) - 0.03,
                    a1: Math.max(prevA, currA) + 0.03,
                    deltaA
                });
            }
        }
    }

    const eraseWiperArcOn = (targetCtx, scaleX, scaleY) => {
        for (let i = 0; i < activeSweeps.length; i++) {
            const sw = activeSweeps[i];
            const steps = Math.max(4, Math.ceil(sw.deltaA / 0.035));
            targetCtx.save();
            targetCtx.globalCompositeOperation = 'destination-out';
            targetCtx.fillStyle = 'rgba(0,0,0,0.97)';
            targetCtx.beginPath();
            for (let s = 0; s <= steps; s++) {
                const a = sw.a0 + (sw.a1 - sw.a0) * (s / steps);
                const cx = _wsToCanvasX(sw.px + sw.rMax * Math.cos(a)) * scaleX;
                const cy = _wsToCanvasY(sw.py + sw.rMax * Math.sin(a)) * scaleY;
                if (s === 0) targetCtx.moveTo(cx, cy); else targetCtx.lineTo(cx, cy);
            }
            for (let s = steps; s >= 0; s--) {
                const a = sw.a0 + (sw.a1 - sw.a0) * (s / steps);
                const cx = _wsToCanvasX(sw.px + sw.rMin * Math.cos(a)) * scaleX;
                const cy = _wsToCanvasY(sw.py + sw.rMin * Math.sin(a)) * scaleY;
                targetCtx.lineTo(cx, cy);
            }
            targetCtx.closePath();
            targetCtx.fill();
            targetCtx.restore();
        }
    };

    const purgeSwept = arr => {
        if (!activeSweeps.length || !arr.length) return;
        for (let k = arr.length - 1; k >= 0; k--) {
            const pt = arr[k];
            const wx = (0.5 - pt.x / WS_W) * _wsGlass.w;
            const wy = _wsGlass.y0 + (1.0 - pt.y / WS_H) * _wsGlass.h;
            for (let s = 0; s < activeSweeps.length; s++) {
                const sw = activeSweeps[s];
                const ddx = wx - sw.px, ddy = wy - sw.py;
                const rr = Math.hypot(ddx, ddy);
                if (rr >= sw.rMin - 0.02 && rr <= sw.rMax + 0.02) {
                    const ang = Math.atan2(ddy, ddx);
                    if (ang >= sw.a0 - 0.04 && ang <= sw.a1 + 0.04) {
                        arr.splice(k, 1);
                        break;
                    }
                }
            }
        }
    };

    // 1. FRONT WINDSHIELD (~21 Hz idle, instant when wipers sweep)
    let frontDirty = false;
    _wsState.accumDt += dt;
    const frontTick = _wsState.accumDt >= 0.048;

    if (modeNow === 1) {
        if (activeSweeps.length) {
            if (_wsState.filmCtx) eraseWiperArcOn(_wsState.filmCtx, FILM_W / WS_W, FILM_H / WS_H);
            purgeSwept(_wsState.rainDrops);
            purgeSwept(_wsState.rainSlides);
        }
        if (frontTick || activeSweeps.length) {
            const stepDt = Math.min(0.08, _wsState.accumDt);
            _wsState.accumDt = 0;
            _stepAndRenderRain(Tex.wsWeatherCtx, _wsState, WS_W, WS_H, stepDt, speedRatio, false, stepInt);
            frontDirty = true;
        }
    } else if (modeNow === 2) {
        if (frontTick) {
            const stepDt = Math.min(0.10, _wsState.accumDt);
            _wsState.accumDt = 0;
            _stepSnowSurface(Tex.wsWeatherCtx, _wsState, WS_W, WS_H, stepDt, speedRatio, false, stepInt);
            frontDirty = true;
        }
        if (activeSweeps.length) {
            eraseWiperArcOn(Tex.wsWeatherCtx, 1.0, 1.0);
            purgeSwept(_wsState.snowSpots);
            purgeSwept(_wsState.meltBeads);
            frontDirty = true;
        }
    }

    if (frontDirty) {
        _wsState.dirty = true;
        Tex.wsWeatherTex.needsUpdate = true;
    }

    // 2. LEFT & RIGHT SIDE WINDOWS (~15.5 Hz, 768x384, staggered so front+side never upload on the same frame!)
    if (Tex.sideWeatherCtx && Tex.sideWeatherTex) {
        _swState.accumDt += dt;
        const canUploadSide = (!frontDirty && _swState.accumDt >= 0.064) || _swState.accumDt >= 0.12;
        if (canUploadSide) {
            const sDt = Math.min(0.12, _swState.accumDt);
            _swState.accumDt = 0;
            if (modeNow === 1) {
                _stepAndRenderRain(Tex.sideWeatherCtx, _swState, SW_W, SW_H, sDt, speedRatio, true, stepInt);
            } else {
                _stepSnowSurface(Tex.sideWeatherCtx, _swState, SW_W, SW_H, sDt, speedRatio, true, stepInt);
            }
            _swState.dirty = true;
            Tex.sideWeatherTex.needsUpdate = true;
        }
    }
}
