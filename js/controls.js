/**
 * ============================================================
 * 11. WHITEPASS-STYLE PC HUD, 8-BUTTON DOCK & CONTROLS
 *     Strict D/R gears, collapsible touch pedals (PC clean!)
 * ============================================================
 */
function cycleCamera() {
    if (state.isAnimating) return;
    state.cameraMode = (state.cameraMode + 1) % CAMERA_MODES.length;
    const lbl = document.getElementById('cam-label');
    if (lbl) lbl.textContent = CAMERA_MODES[state.cameraMode];
}

function updateDockUI() {
    const trBtn = document.getElementById('dock-traffic');
    if (trBtn) trBtn.className = state.trafficEnabled ? 'dock-btn active-green' : 'dock-btn';

    const lBtn = document.getElementById('dock-lights');
    if (lBtn) lBtn.className = state.lightsOn ? 'dock-btn active-amber' : 'dock-btn';

    const hBtn = document.getElementById('dock-hazards');
    if (hBtn) hBtn.className = state.hazardsOn ? 'dock-btn active-amber' : 'dock-btn';

    const slBtn = document.getElementById('dock-sig-l');
    if (slBtn) slBtn.className = state.turnSignal === -1 ? 'dock-btn active-green' : 'dock-btn';

    const srBtn = document.getElementById('dock-sig-r');
    if (srBtn) srBtn.className = state.turnSignal === 1 ? 'dock-btn active-green' : 'dock-btn';

    const bBtn = document.getElementById('dock-beacon');
    if (bBtn) bBtn.className = state.beaconOn ? 'dock-btn active-amber' : 'dock-btn';

    const dBtn = document.getElementById('dock-damper');
    if (dBtn) {
        dBtn.className = state.sweeperDumping ? 'dock-btn active-amber' : 'dock-btn';
    }
}

function setGear(g) {
    if (g !== 'D' && g !== 'R') return;
    if (vehicle.gear !== g) audio.playGearShift();
    vehicle.gear = g;
    updateDockUI();
}

function toggleGear() {
    audio.unlock();
    setGear(vehicle.gear === 'D' ? 'R' : 'D');
}

function toggleHeadlights() {
    state.lightsOn = !state.lightsOn;
    // IMPORTANT: Never toggle SpotLight.visible (causes 1-2s WebGL shader recompile stall in Three.js r128!).
    // Toggle intensity only for instant 0ms switching.
    headlights.forEach(h => h.visible = state.lightsOn);
    headlightSpots.forEach(s => { s.intensity = state.lightsOn ? 2.2 : 0.0; });
    headlightCones.forEach(c => c.visible = state.lightsOn);
    if (typeof syncBlenderHeadlightGlow === 'function') syncBlenderHeadlightGlow();
    updateDockUI();
}

function toggleHazards() {
    state.hazardsOn = !state.hazardsOn;
    if (state.hazardsOn) state.turnSignal = 0;
    updateDockUI();
}

function toggleTurnSignal(dir) {
    audio.unlock();
    if (state.turnSignal === dir) state.turnSignal = 0;
    else {
        state.turnSignal = dir;
        state.hazardsOn = false;
    }
    updateDockUI();
}

function toggleBeacon() {
    state.beaconOn = !state.beaconOn;
    // IMPORTANT: Never toggle PointLight.visible (causes 1-2s WebGL shader recompile stall in Three.js r128!).
    if (beaconInnerBeam) beaconInnerBeam.visible = true;
    if (beaconPointLight) beaconPointLight.intensity = state.beaconOn ? 1.45 : 0.0;
    updateDockUI();
}

function isMobileTouchDevice() {
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    return !!(coarse && (window.innerHeight <= 620 || window.innerWidth <= 960));
}

function applyControlPanelMode() {
    const isMob = isMobileTouchDevice();
    const show = isMob ? true : !!state.desktopControlsVisible;
    state.touchControlsVisible = show;
    document.body.classList.toggle('tablet-mode', show);
    const tc = document.getElementById('touch-controls');
    const btn = document.getElementById('btn-touch-toggle');
    if (tc) tc.classList.toggle('hidden', !show);
    if (btn) {
        btn.classList.toggle('hidden', isMob); // Fixed on mobile; collapsible toggle on desktop!
        btn.classList.toggle('is-active', show);
    }
    if (typeof syncSettingsUI === 'function') syncSettingsUI();
}

function toggleTouchControls(forceVal) {
    if (isMobileTouchDevice()) {
        applyControlPanelMode();
        return;
    }
    state.desktopControlsVisible = (forceVal !== undefined) ? !!forceVal : !state.desktopControlsVisible;
    applyControlPanelMode();
    saveSettings();
}

function applyMirrorState() {
    if (typeof cockpitMirrorScreens !== 'undefined') {
        cockpitMirrorScreens.forEach(mesh => {
            if (!mesh) return;
            mesh.material = state.mirrorsEnabled && mesh.userData.liveMat
                ? mesh.userData.liveMat
                : (cockpitMirrorOffMat || mesh.material);
        });
    }
    if (typeof cockpitMirrorOverlays !== 'undefined') {
        cockpitMirrorOverlays.forEach(ov => { if (ov) ov.visible = !!state.mirrorsEnabled; });
    }
}

function toggleMirrors() {
    state.mirrorsEnabled = !state.mirrorsEnabled;
    applyMirrorState();
    saveSettings();
    syncSettingsUI();
}

function selectSettingsTab(tabKey) {
    ['drive', 'graphics', 'controls'].forEach(k => {
        const b = document.getElementById('stab-' + k);
        const p = document.getElementById('spanel-' + k);
        const active = k === tabKey;
        if (b) b.classList.toggle('active', active);
        if (p) p.classList.toggle('hidden', !active);
    });
}

function saveSettings() {
    try {
        localStorage.setItem('kamyonsim_settings_v1', JSON.stringify({
            maxSpeedKmh: state.maxSpeedKmh,
            steerSensitivity: state.steerSensitivity,
            masterVolume: state.masterVolume,
            baseFov: state.baseFov,
            cameraHeightOffset: state.cameraHeightOffset,
            curbBumpEnabled: state.curbBumpEnabled,
            graphicsQuality: state.graphicsQuality,
            showFps: state.showFps,
            mirrorsEnabled: state.mirrorsEnabled,
            desktopControlsVisible: state.desktopControlsVisible
        }));
    } catch (e) {}
}

function loadSettings() {
    try {
        const raw = localStorage.getItem('kamyonsim_settings_v1');
        if (!raw) return;
        const d = JSON.parse(raw);
        if (typeof d.maxSpeedKmh === 'number') state.maxSpeedKmh = Math.max(25, Math.min(75, d.maxSpeedKmh));
        if (typeof d.steerSensitivity === 'number') state.steerSensitivity = Math.max(0.6, Math.min(1.6, d.steerSensitivity));
        if (typeof d.masterVolume === 'number') state.masterVolume = Math.max(0, Math.min(1, d.masterVolume));
        if (typeof d.baseFov === 'number') state.baseFov = Math.max(54, Math.min(82, d.baseFov));
        if (typeof d.cameraHeightOffset === 'number') state.cameraHeightOffset = Math.max(-0.20, Math.min(0.45, d.cameraHeightOffset));
        if (typeof d.curbBumpEnabled === 'boolean') state.curbBumpEnabled = d.curbBumpEnabled;
        if (['low', 'medium', 'high', 'ultra'].indexOf(d.graphicsQuality) !== -1) state.graphicsQuality = d.graphicsQuality;
        if (typeof d.showFps === 'boolean') state.showFps = d.showFps;
        if (typeof d.mirrorsEnabled === 'boolean') state.mirrorsEnabled = d.mirrorsEnabled;
        if (typeof d.desktopControlsVisible === 'boolean') state.desktopControlsVisible = d.desktopControlsVisible;
    } catch (e) {}
}

function applyGraphicsQuality() {
    if (!renderer || !camera) return;
    const q = state.graphicsQuality || 'high';
    const dpr = window.devicePixelRatio || 1;
    let targetDpr = 1.0, shadowOn = true, shadowSize = 2048, bloomOn = true, bloomStr = 0.16, farDist = 620;
    if (q === 'low') {
        targetDpr = 0.80; shadowOn = false; shadowSize = 512; bloomOn = false; bloomStr = 0; farDist = 300;
    } else if (q === 'medium') {
        targetDpr = 1.0; shadowOn = true; shadowSize = 1024; bloomOn = true; bloomStr = 0.10; farDist = 420;
    } else if (q === 'high') {
        targetDpr = Math.min(dpr, 1.5); shadowOn = true; shadowSize = 2048; bloomOn = true; bloomStr = 0.16; farDist = 620;
    } else { // ultra
        targetDpr = Math.min(dpr, 2.0); shadowOn = true; shadowSize = 4096; bloomOn = true; bloomStr = 0.24; farDist = 800;
    }
    renderer.setPixelRatio(targetDpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = shadowOn;
    if (sunLight) {
        sunLight.castShadow = shadowOn;
        if (sunLight.shadow.mapSize.width !== shadowSize) {
            sunLight.shadow.mapSize.width = shadowSize;
            sunLight.shadow.mapSize.height = shadowSize;
            if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
        }
    }
    if (bloomPass) {
        bloomPass.enabled = bloomOn;
        if (bloomOn) bloomPass.strength = bloomStr;
    }
    if (composer) composer.setSize(window.innerWidth, window.innerHeight);
    camera.far = farDist;
    camera.updateProjectionMatrix();
}

function applySettings() {
    vehicle.maxFwdSpeed = (state.maxSpeedKmh || 44) / 3.6;
    if (typeof audio.setMasterVolume === 'function') audio.setMasterVolume(state.masterVolume);
    applyGraphicsQuality();
    applyMirrorState();
    applyControlPanelMode();
    const fpsEl = document.getElementById('fps-badge');
    if (fpsEl) fpsEl.classList.toggle('hidden', !state.showFps);
    syncSettingsUI();
}

function syncSettingsUI() {
    const sp = document.getElementById('set-speed');
    const spV = document.getElementById('set-speed-val');
    if (sp) sp.value = state.maxSpeedKmh;
    if (spV) spV.textContent = state.maxSpeedKmh + ' km/sa';

    const st = document.getElementById('set-steer');
    const stV = document.getElementById('set-steer-val');
    if (st) st.value = state.steerSensitivity;
    if (stV) stV.textContent = state.steerSensitivity.toFixed(1) + '×';

    const vl = document.getElementById('set-vol');
    const vlV = document.getElementById('set-vol-val');
    if (vl) vl.value = Math.round(state.masterVolume * 100);
    if (vlV) vlV.textContent = Math.round(state.masterVolume * 100) + '%';

    const fv = document.getElementById('set-fov');
    const fvV = document.getElementById('set-fov-val');
    if (fv) fv.value = state.baseFov;
    if (fvV) fvV.textContent = state.baseFov + '°';

    const ht = document.getElementById('set-height');
    const htV = document.getElementById('set-height-val');
    if (ht) ht.value = state.cameraHeightOffset.toFixed(2);
    if (htV) htV.textContent = (state.cameraHeightOffset >= 0 ? '+' : '') + Math.round(state.cameraHeightOffset * 100) + ' cm';

    const wSetBtn = document.getElementById('set-weather-btn');
    if (wSetBtn && typeof WEATHER_MODES !== 'undefined') {
        const wm = WEATHER_MODES[state.weather || 0] || WEATHER_MODES[0];
        wSetBtn.textContent = `${wm.icon} Hava: ${wm.label}`;
    }

    ['low', 'medium', 'high', 'ultra'].forEach(lv => {
        const qb = document.getElementById('set-gfx-' + lv);
        if (!qb) return;
        const active = (state.graphicsQuality || 'high') === lv;
        qb.className = active
            ? 'py-1.5 rounded-lg bg-emerald-600/30 border border-emerald-400/70 text-emerald-200 font-bold'
            : 'py-1.5 rounded-lg bg-slate-800/80 border border-white/15 text-slate-300 font-semibold';
    });
    const fpsB = document.getElementById('set-fps-btn');
    if (fpsB) {
        fpsB.textContent = state.showFps ? '📊 FPS Sayacı: Açık' : '📊 FPS Sayacı: Kapalı';
        fpsB.className = state.showFps
            ? 'w-full py-2 rounded-xl bg-sky-600/25 border border-sky-400/60 text-sky-200 font-semibold'
            : 'w-full py-2 rounded-xl bg-slate-800/80 border border-white/15 text-slate-300 font-semibold';
    }

    const trB = document.getElementById('set-traffic-btn');
    if (trB) {
        trB.textContent = state.trafficEnabled ? '🚗 Trafik: Açık' : '🚗 Trafik: Kapalı';
        trB.className = state.trafficEnabled
            ? 'py-2 rounded-xl bg-emerald-600/25 border border-emerald-400/50 text-emerald-200 font-semibold'
            : 'py-2 rounded-xl bg-slate-800/80 border border-white/15 text-slate-300 font-semibold';
    }
    const cbB = document.getElementById('set-curb-btn');
    if (cbB) {
        cbB.textContent = state.curbBumpEnabled ? '🛞 Kaldırım: Açık' : '🛞 Kaldırım: Kapalı';
        cbB.className = state.curbBumpEnabled
            ? 'py-2 rounded-xl bg-emerald-600/25 border border-emerald-400/50 text-emerald-200 font-semibold'
            : 'py-2 rounded-xl bg-slate-800/80 border border-white/15 text-slate-300 font-semibold';
    }
    const mirB = document.getElementById('set-mirrors-btn');
    if (mirB) {
        mirB.textContent = state.mirrorsEnabled ? '🪞 Aynalar: Açık' : '🪞 Aynalar: Kapalı';
        mirB.className = state.mirrorsEnabled
            ? 'py-2 rounded-xl bg-emerald-600/25 border border-emerald-400/50 text-emerald-200 font-semibold'
            : 'py-2 rounded-xl bg-slate-800/80 border border-white/15 text-slate-300 font-semibold';
    }
    const isMob = isMobileTouchDevice();
    const pcCtrlB = document.getElementById('set-pc-controls-btn');
    const mobNote = document.getElementById('set-mobile-note');
    if (pcCtrlB) {
        pcCtrlB.classList.toggle('hidden', isMob);
        pcCtrlB.textContent = state.desktopControlsVisible
            ? '🎮 Masaüstü Kontrol Paneli: Açık'
            : '🎮 Masaüstü Kontrol Paneli: Kapalı';
        pcCtrlB.className = (isMob ? 'hidden ' : '') + (state.desktopControlsVisible
            ? 'w-full py-2.5 rounded-xl bg-amber-500/25 border border-amber-400/60 text-amber-200 font-semibold'
            : 'w-full py-2.5 rounded-xl bg-slate-800/80 border border-white/15 text-slate-200 font-semibold');
    }
    if (mobNote) mobNote.classList.toggle('hidden', !isMob);
}

function toggleSettingsModal(forceOpen) {
    const m = document.getElementById('settings-modal');
    if (!m) return;
    const show = (forceOpen !== undefined) ? forceOpen : m.classList.contains('hidden');
    m.classList.toggle('hidden', !show);
    if (show) syncSettingsUI();
}

function resetShift() {
    if (state.isAnimating) return;
    vehicle.pos.set(3.1, 0, 28);
    vehicle.heading = Math.PI;
    vehicle.speed = 0;
    vehicle.steerAngle = 0;
    vehicle.lateralSlip = 0;
    vehicle.velX = 0;
    vehicle.velZ = 0;
    if (typeof clearTireTracks === 'function') clearTireTracks();
    setGear('D');
    state.collectedCount = 0;
    state.cargoCount = 0;
    state.sweeperCargo = 0;
    state.sweptCount = 0;
    state.fuel = 100;
    state.isRefueling = false;
    state.turnSignal = 0;
    if (typeof resetRoadLitter === 'function') resetRoadLitter();
    state.shiftDone = false;
    state.shiftStarted = false;
    state.shiftTimer = 0;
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
    updateDockUI();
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

    // Holdable Air Horn Button (dock)
    const hornBtn = document.getElementById('dock-horn');
    if (hornBtn) {
        const hStart = e => {
            e.preventDefault();
            hornBtn.classList.add('active-amber');
            audio.startHorn();
            if (typeof notifyTrafficHorn === 'function') notifyTrafficHorn();
        };
        const hEnd = e => {
            e.preventDefault();
            hornBtn.classList.remove('active-amber');
            audio.stopHorn();
        };
        hornBtn.addEventListener('mousedown', hStart);
        hornBtn.addEventListener('mouseup', hEnd);
        hornBtn.addEventListener('mouseleave', hEnd);
        hornBtn.addEventListener('touchstart', hStart, { passive: false });
        hornBtn.addEventListener('touchend', hEnd, { passive: false });
    }

    const bindClick = (id, fn) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', fn);
    };

    bindClick('dock-traffic', () => { if (typeof toggleTraffic === 'function') toggleTraffic(); });
    bindClick('dock-lights', toggleHeadlights);
    bindClick('dock-sig-l', () => toggleTurnSignal(-1));
    bindClick('dock-hazards', toggleHazards);
    bindClick('dock-sig-r', () => toggleTurnSignal(1));
    bindClick('dock-beacon', toggleBeacon);
    bindClick('dock-action', triggerContextAction);
    bindClick('dock-damper', () => {
        if (state.activeVehicle === 'sweeper' && typeof toggleSweeperDump === 'function') toggleSweeperDump();
        else if (inDumpZone) runDumpSequence();
    });

    bindClick('btn-action', triggerContextAction);
    bindClick('btn-camera', cycleCamera);
    bindClick('btn-vehicle', () => { if (typeof switchVehicle === 'function') switchVehicle(); });
    bindClick('btn-time', cycleTimeOfDay);
    bindClick('btn-weather', () => { if (typeof cycleWeather === 'function') cycleWeather(); });
    bindClick('btn-touch-toggle', () => toggleTouchControls());
    bindClick('btn-settings', () => toggleSettingsModal());
    bindClick('btn-settings-close', () => toggleSettingsModal(false));
    const smodal = document.getElementById('settings-modal');
    if (smodal) smodal.addEventListener('click', e => { if (e.target === smodal) toggleSettingsModal(false); });

    const sSp = document.getElementById('set-speed');
    if (sSp) sSp.addEventListener('input', e => { state.maxSpeedKmh = Number(e.target.value); applySettings(); saveSettings(); });
    const sSt = document.getElementById('set-steer');
    if (sSt) sSt.addEventListener('input', e => { state.steerSensitivity = Number(e.target.value); applySettings(); saveSettings(); });
    const sVl = document.getElementById('set-vol');
    if (sVl) sVl.addEventListener('input', e => { state.masterVolume = Number(e.target.value) / 100; applySettings(); saveSettings(); });
    const sFv = document.getElementById('set-fov');
    if (sFv) sFv.addEventListener('input', e => { state.baseFov = Number(e.target.value); applySettings(); saveSettings(); });
    const sHt = document.getElementById('set-height');
    if (sHt) sHt.addEventListener('input', e => { state.cameraHeightOffset = Number(e.target.value); applySettings(); saveSettings(); });
    bindClick('set-height-reset', () => { state.cameraHeightOffset = 0.18; state.baseFov = 62; applySettings(); saveSettings(); });
    bindClick('set-weather-btn', () => { if (typeof cycleWeather === 'function') cycleWeather(); syncSettingsUI(); });
    bindClick('set-goto-depot', () => { if (typeof teleportToDepot === 'function') teleportToDepot(); toggleSettingsModal(false); });
    ['low', 'medium', 'high', 'ultra'].forEach(lv => {
        bindClick('set-gfx-' + lv, () => { state.graphicsQuality = lv; applySettings(); saveSettings(); });
    });
    bindClick('set-fps-btn', () => { state.showFps = !state.showFps; applySettings(); saveSettings(); });
    bindClick('set-traffic-btn', () => { if (typeof toggleTraffic === 'function') toggleTraffic(); syncSettingsUI(); });
    ['drive', 'graphics', 'controls'].forEach(k => {
        bindClick('stab-' + k, () => selectSettingsTab(k));
    });
    bindClick('set-mirrors-btn', toggleMirrors);
    bindClick('set-pc-controls-btn', () => toggleTouchControls());
    bindClick('set-curb-btn', () => { state.curbBumpEnabled = !state.curbBumpEnabled; saveSettings(); syncSettingsUI(); });

    loadSettings();
    applySettings();
    bindClick('btn-sound', e => {
        audio.unlock();
        audio.setMuted(!audio.muted);
        e.currentTarget.textContent = audio.muted ? '🔇' : '🔊';
    });
    bindClick('btn-reset', resetShift);
    bindClick('btn-new-shift', resetShift);
    bindClick('btn-keep-driving', () => {
        document.getElementById('shift-modal').classList.add('hidden');
    });

    // PC Keyboard: Simple automatic forward/reverse driving!
    window.addEventListener('keydown', e => {
        audio.unlock();
        const k = e.key.toLowerCase();
        if (k === 'w' || e.key === 'ArrowUp') input.gas = true;
        if (k === 's' || e.key === 'ArrowDown') input.brake = true;
        if (k === 'a' || e.key === 'ArrowLeft') input.left = true;
        if (k === 'd' || e.key === 'ArrowRight') input.right = true;
        if (k === 'e' || e.code === 'Space') { e.preventDefault(); triggerContextAction(); }
        if (k === 'c') cycleCamera();
        if (k === 'v' && typeof switchVehicle === 'function') switchVehicle();
        if (k === 'f' && typeof toggleSweeperDump === 'function') toggleSweeperDump();
        if (k === 't') cycleTimeOfDay();
        if (k === 'm' && typeof cycleWeather === 'function') cycleWeather();
        if (k === 'q') toggleTurnSignal(-1);
        if (k === 'g') toggleTurnSignal(1);
        if (k === 'y' && typeof toggleTraffic === 'function') toggleTraffic();
        if (k === 'l') toggleHeadlights();
        if (k === 'x') toggleHazards();
        if (k === 'b') toggleBeacon();
        if (k === 'o') toggleSettingsModal();
        if (k === 'escape') toggleSettingsModal(false);
        if (k === 'h' && !e.repeat) {
            if (hornBtn) hornBtn.classList.add('active-amber');
            audio.startHorn();
            if (typeof notifyTrafficHorn === 'function') notifyTrafficHorn();
        }
    });
    window.addEventListener('keyup', e => {
        const k = e.key.toLowerCase();
        if (k === 'w' || e.key === 'ArrowUp') input.gas = false;
        if (k === 's' || e.key === 'ArrowDown') input.brake = false;
        if (k === 'a' || e.key === 'ArrowLeft') input.left = false;
        if (k === 'd' || e.key === 'ArrowRight') input.right = false;
        if (k === 'h') {
            if (hornBtn) hornBtn.classList.remove('active-amber');
            audio.stopHorn();
        }
    });
}
