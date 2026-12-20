/**
 * ============================================================
 * 11. HUD & PC CONTROLS (STRICT D / R ONLY, HOLDABLE HORN,
 *     OUTSIDE/COCKPIT CAMERA, DAY/DUSK/NIGHT, HEADLIGHTS)
 * ============================================================
 */
function cycleCamera() {
    if (state.isAnimating) return;
    state.cameraMode = (state.cameraMode + 1) % CAMERA_MODES.length;
    const lbl = document.getElementById('cam-label');
    if (lbl) lbl.textContent = CAMERA_MODES[state.cameraMode];
}

function setGear(g) {
    if (g !== 'D' && g !== 'R') return;
    if (vehicle.gear !== g) audio.playGearShift();
    vehicle.gear = g;
    const dBtn = document.getElementById('gear-D');
    const rBtn = document.getElementById('gear-R');
    if (dBtn) {
        dBtn.className = g === 'D'
            ? 'px-3 py-1 rounded-lg text-xs font-bold mono bg-emerald-500 text-slate-950 border-2 border-emerald-300 shadow'
            : 'px-3 py-1 rounded-lg text-xs font-bold mono bg-slate-800 text-slate-400 border border-slate-700';
    }
    if (rBtn) {
        rBtn.className = g === 'R'
            ? 'px-3 py-1 rounded-lg text-xs font-bold mono bg-amber-500 text-slate-950 border-2 border-amber-300 shadow'
            : 'px-3 py-1 rounded-lg text-xs font-bold mono bg-slate-800 text-slate-400 border border-slate-700';
    }
}

function resetShift() {
    if (state.isAnimating) return;
    vehicle.pos.set(0, 0, 28);
    vehicle.heading = Math.PI;
    vehicle.speed = 0;
    vehicle.steerAngle = 0;
    setGear('D');
    state.collectedCount = 0;
    state.cargoCount = 0;
    state.shiftDone = false;
    updatePackedTrashVisual();
    bins.forEach(b => {
        b.state = 'full';
        b.marker.visible = true;
        b.collider.active = true;
        if (b.trashGroup) b.trashGroup.visible = true;
        if (b.lidPivot) b.lidPivot.rotation.x = -0.34;
        b.group.position.copy(b.homePos);
        b.group.rotation.set(0, b.homeRotY, 0);
    });
    dumpPermanentItems.forEach(m => scene.remove(m));
    dumpPermanentItems = [];
    document.getElementById('shift-modal').classList.add('hidden');
    updateMissionUI();
}

function toggleHeadlights() {
    state.lightsOn = !state.lightsOn;
    headlights.forEach(h => h.visible = state.lightsOn);
    headlightSpots.forEach(s => s.visible = state.lightsOn);
    headlightCones.forEach(c => c.visible = state.lightsOn);
    if (beaconInnerBeam) beaconInnerBeam.visible = state.lightsOn;
    if (beaconPointLight) beaconPointLight.visible = state.lightsOn;
}

function bindControls() {
    function bindHold(id, key) {
        const el = document.getElementById(id);
        if (!el) return;
        const onDown = e => { e.preventDefault(); audio.unlock(); input[key] = true; el.classList.add('pressed'); };
        const onUp = e => { e.preventDefault(); input[key] = false; el.classList.remove('pressed'); };
        el.addEventListener('mousedown', onDown);
        el.addEventListener('mouseup', onUp);
        el.addEventListener('mouseleave', onUp);
        el.addEventListener('touchstart', onDown, { passive: false });
        el.addEventListener('touchend', onUp, { passive: false });
        el.addEventListener('touchcancel', onUp, { passive: false });
    }
    bindHold('btn-left', 'left');
    bindHold('btn-right', 'right');
    bindHold('btn-gas', 'gas');
    bindHold('btn-brake', 'brake');

    // Holdable Air Horn Button
    const hornBtn = document.getElementById('btn-horn');
    if (hornBtn) {
        const hStart = e => { e.preventDefault(); audio.startHorn(); if (typeof notifyTrafficHorn === 'function') notifyTrafficHorn(); };
        const hEnd = e => { e.preventDefault(); audio.stopHorn(); };
        hornBtn.addEventListener('mousedown', hStart);
        hornBtn.addEventListener('mouseup', hEnd);
        hornBtn.addEventListener('mouseleave', hEnd);
        hornBtn.addEventListener('touchstart', hStart, { passive: false });
        hornBtn.addEventListener('touchend', hEnd, { passive: false });
    }

    document.getElementById('gear-D').addEventListener('click', () => { audio.unlock(); setGear('D'); });
    document.getElementById('gear-R').addEventListener('click', () => { audio.unlock(); setGear('R'); });
    document.getElementById('btn-action').addEventListener('click', triggerContextAction);
    document.getElementById('btn-camera').addEventListener('click', cycleCamera);
    const trafficBtn = document.getElementById('btn-traffic');
    if (trafficBtn) trafficBtn.addEventListener('click', toggleTraffic);
    const vehBtn = document.getElementById('btn-vehicle');
    if (vehBtn) vehBtn.addEventListener('click', switchVehicle);
    const timeBtn = document.getElementById('btn-time');
    if (timeBtn) timeBtn.addEventListener('click', cycleTimeOfDay);
    document.getElementById('btn-lights').addEventListener('click', toggleHeadlights);
    document.getElementById('btn-sound').addEventListener('click', e => {
        audio.unlock();
        audio.setMuted(!audio.muted);
        e.currentTarget.textContent = audio.muted ? '🔇' : '🔊';
    });
    document.getElementById('btn-reset').addEventListener('click', resetShift);
    document.getElementById('btn-new-shift').addEventListener('click', resetShift);
    document.getElementById('btn-keep-driving').addEventListener('click', () => {
        document.getElementById('shift-modal').classList.add('hidden');
    });

    // PC Keyboard: Strict D/R gears, Brake NEVER auto-reverses!
    window.addEventListener('keydown', e => {
        audio.unlock();
        const k = e.key.toLowerCase();
        if (k === 'w' || e.key === 'ArrowUp') input.gas = true;
        if (k === 's' || e.key === 'ArrowDown') input.brake = true;
        if (k === 'a' || e.key === 'ArrowLeft') input.left = true;
        if (k === 'd' || e.key === 'ArrowRight') input.right = true;
        if (k === '1' || k === 'q') setGear('D');
        if (k === '2' || k === 'r') setGear('R');
        if (k === 'e' || e.code === 'Space') { e.preventDefault(); triggerContextAction(); }
        if (k === 'c') cycleCamera();
        if (k === 'v') switchVehicle();
        if (k === 'f') toggleSweeperDump();
        if (k === 't') cycleTimeOfDay();
        if (k === 'y') toggleTraffic();
        if (k === 'l') toggleHeadlights();
        if (k === 'h' && !e.repeat) { audio.startHorn(); if (typeof notifyTrafficHorn === 'function') notifyTrafficHorn(); }
    });
    window.addEventListener('keyup', e => {
        const k = e.key.toLowerCase();
        if (k === 'w' || e.key === 'ArrowUp') input.gas = false;
        if (k === 's' || e.key === 'ArrowDown') input.brake = false;
        if (k === 'a' || e.key === 'ArrowLeft') input.left = false;
        if (k === 'd' || e.key === 'ArrowRight') input.right = false;
        if (k === 'h') audio.stopHorn();
    });
}
