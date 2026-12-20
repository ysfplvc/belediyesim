/**
 * ============================================================
 * 11. HUD, INPUT & FREE CAMERA CONTROLS
 * ============================================================
 */
function hideFreeCamToast() {
    const hint = document.getElementById('free-cam-hint');
    if (freeCam.toastTimer) { clearTimeout(freeCam.toastTimer); freeCam.toastTimer = null; }
    if (!hint) return;
    hint.classList.remove('opacity-100');
    hint.classList.add('opacity-0');
    setTimeout(() => { if (hint.classList.contains('opacity-0')) hint.classList.add('hidden'); }, 300);
}

function showFreeCamToast() {
    const hint = document.getElementById('free-cam-hint');
    if (!hint) return;
    if (freeCam.toastTimer) clearTimeout(freeCam.toastTimer);
    hint.classList.remove('hidden');
    requestAnimationFrame(() => {
        hint.classList.remove('opacity-0');
        hint.classList.add('opacity-100');
    });
    freeCam.toastTimer = setTimeout(hideFreeCamToast, 2500);
}

function cycleCamera() {
    state.cameraMode = (state.cameraMode + 1) % CAMERA_MODES.length;
    document.getElementById('cam-label').textContent = CAMERA_MODES[state.cameraMode];
    if (state.cameraMode === 3) showFreeCamToast();
    else hideFreeCamToast();
}

function setGear(g) {
    vehicle.gear = g;
    ['D', 'N', 'R'].forEach(k => {
        const el = document.getElementById('gear-' + k);
        el.className = k === g
            ? 'px-2 py-0.5 rounded text-[10px] sm:text-xs font-bold mono bg-emerald-500 text-slate-950 border border-emerald-400'
            : 'px-2 py-0.5 rounded text-[10px] sm:text-xs font-bold mono bg-slate-800 text-slate-400 border border-slate-700';
    });
}

function toggleHandbrake() {
    audio.unlock();
    vehicle.handbrake = !vehicle.handbrake;
    audio.playAirBrake();
    const el = document.getElementById('btn-handbrake');
    el.className = vehicle.handbrake
        ? 'px-1.5 py-0.5 rounded bg-rose-600 border border-rose-400 text-[10px] font-bold text-white'
        : 'px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-[10px] font-bold text-slate-200';
}

function resetShift() {
    if (state.isAnimating) return;
    vehicle.pos.set(truckSpawn.x, 0, truckSpawn.z);
    vehicle.heading = truckSpawn.heading;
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
        b.group.position.copy(b.homePos);
        b.group.rotation.set(0, b.homeRotY, 0);
    });
    dumpPermanentItems.forEach(m => scene.remove(m));
    dumpPermanentItems = [];
    document.getElementById('shift-modal').classList.add('hidden');
    updateMissionUI();
}

function bindControls(canvas) {
    function bindHold(id, key) {
        const el = document.getElementById(id);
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

    document.getElementById('gear-D').addEventListener('click', () => { audio.unlock(); setGear('D'); });
    document.getElementById('gear-N').addEventListener('click', () => { audio.unlock(); setGear('N'); });
    document.getElementById('gear-R').addEventListener('click', () => { audio.unlock(); setGear('R'); });
    document.getElementById('btn-handbrake').addEventListener('click', toggleHandbrake);
    document.getElementById('btn-horn').addEventListener('click', () => audio.playHorn());
    document.getElementById('btn-action').addEventListener('click', triggerContextAction);
    const vehBtn = document.getElementById('btn-vehicle');
    if (vehBtn) vehBtn.addEventListener('click', switchVehicle);
    document.getElementById('btn-camera').addEventListener('click', cycleCamera);
    const timeBtn = document.getElementById('btn-time');
    if (timeBtn) timeBtn.addEventListener('click', () => applyTimeOfDay(state.timeMode + 1));
    document.getElementById('btn-lights').addEventListener('click', () => {
        state.lightsOn = !state.lightsOn;
        headlights.forEach(h => h.visible = state.lightsOn);
        if (beaconInnerBeam) beaconInnerBeam.visible = state.lightsOn;
    });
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

    window.addEventListener('keydown', e => {
        audio.unlock();
        const k = e.key.toLowerCase();
        if (k === 'w' || e.key === 'ArrowUp') { input.gas = true; if (vehicle.gear === 'N') setGear('D'); }
        if (k === 's' || e.key === 'ArrowDown') {
            if (vehicle.speed > 0.3) input.brake = true;
            else { setGear('R'); input.gas = true; }
        }
        if (k === 'a' || e.key === 'ArrowLeft') input.left = true;
        if (k === 'd' || e.key === 'ArrowRight') input.right = true;
        if (k === '1') setGear('D');
        if (k === '2') setGear('N');
        if (k === '3') setGear('R');
        if (e.code === 'Space') { e.preventDefault(); toggleHandbrake(); }
        if (k === 'e') triggerContextAction();
        if (k === 'v') switchVehicle();
        if (k === 'f') toggleSweeperDump();
        if (k === 'c') cycleCamera();
        if (k === 't') applyTimeOfDay(state.timeMode + 1);
        if (k === 'h') audio.playHorn();
        if (k === 'l') document.getElementById('btn-lights').click();
    });
    window.addEventListener('keyup', e => {
        const k = e.key.toLowerCase();
        if (k === 'w' || e.key === 'ArrowUp') input.gas = false;
        if (k === 's' || e.key === 'ArrowDown') { input.brake = false; input.gas = false; }
        if (k === 'a' || e.key === 'ArrowLeft') input.left = false;
        if (k === 'd' || e.key === 'ArrowRight') input.right = false;
    });

    canvas.addEventListener('mousedown', e => {
        if (state.cameraMode !== 3) return;
        hideFreeCamToast();
        freeCam.dragging = true;
        freeCam.lastX = e.clientX;
        freeCam.lastY = e.clientY;
    });
    window.addEventListener('mousemove', e => {
        if (!freeCam.dragging || state.cameraMode !== 3) return;
        freeCam.yaw -= (e.clientX - freeCam.lastX) * 0.007;
        freeCam.pitch = Math.max(0.14, Math.min(1.35, freeCam.pitch + (e.clientY - freeCam.lastY) * 0.006));
        freeCam.lastX = e.clientX;
        freeCam.lastY = e.clientY;
    });
    window.addEventListener('mouseup', () => { freeCam.dragging = false; });
    canvas.addEventListener('wheel', e => {
        if (state.cameraMode !== 3) return;
        e.preventDefault();
        hideFreeCamToast();
        freeCam.dist = Math.max(6.0, Math.min(28.0, freeCam.dist + e.deltaY * 0.01));
    }, { passive: false });

    canvas.addEventListener('touchstart', e => {
        if (state.cameraMode !== 3) return;
        hideFreeCamToast();
        if (e.touches.length === 1) {
            freeCam.dragging = true;
            freeCam.lastX = e.touches[0].clientX;
            freeCam.lastY = e.touches[0].clientY;
        } else if (e.touches.length === 2) {
            freeCam.dragging = false;
            freeCam.pinchDist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            );
        }
    }, { passive: true });
    canvas.addEventListener('touchmove', e => {
        if (state.cameraMode !== 3) return;
        if (e.touches.length === 1 && freeCam.dragging) {
            freeCam.yaw -= (e.touches[0].clientX - freeCam.lastX) * 0.008;
            freeCam.pitch = Math.max(0.14, Math.min(1.35, freeCam.pitch + (e.touches[0].clientY - freeCam.lastY) * 0.007));
            freeCam.lastX = e.touches[0].clientX;
            freeCam.lastY = e.touches[0].clientY;
        } else if (e.touches.length === 2) {
            const nd = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            );
            freeCam.dist = Math.max(6.0, Math.min(28.0, freeCam.dist - (nd - freeCam.pinchDist) * 0.04));
            freeCam.pinchDist = nd;
        }
    }, { passive: true });
    canvas.addEventListener('touchend', () => { freeCam.dragging = false; });
}
