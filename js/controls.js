/**
 * ============================================================
 * 11. WHITEPASS-STYLE PC HUD, 8-BUTTON DOCK & CONTROLS
 *     Strict D/R gears, collapsible touch pedals (PC clean!)
 * ============================================================
 */
let _camToastTimer = null;
function showCameraToast(label) {
    const el = document.getElementById('cam-toast');
    if (!el) return;
    el.textContent = label;
    el.classList.add('show');
    if (_camToastTimer) clearTimeout(_camToastTimer);
    _camToastTimer = setTimeout(() => {
        el.classList.remove('show');
    }, 1900);
}

const OTHER_CAMERA_MODES = [0, 1, 2, 4, 5]; // Dış, Geniş, Yüksek, Yan, Arka Çapraz
let _lastOtherCamMode = 0;

function syncCameraShortcutUI() {
    const m = state.cameraMode;
    const bFree = document.getElementById('btn-cam-free');
    const bCockpit = document.getElementById('btn-cam-cockpit');
    const bOther = document.getElementById('btn-cam-other');
    const otherLbl = document.getElementById('cam-other-label');
    if (bFree) bFree.classList.toggle('is-active', m === 6);
    if (bCockpit) bCockpit.classList.toggle('is-active', m === 3);
    const isOther = (m !== 3 && m !== 6);
    if (bOther) bOther.classList.toggle('is-active', isOther);
    if (otherLbl) {
        otherLbl.textContent = isOther && CAMERA_MODES[m] ? CAMERA_MODES[m] : 'Diğer';
    }
}

function setCameraMode(modeIdx) {
    if (state.isAnimating) return;
    const idx = ((modeIdx % CAMERA_MODES.length) + CAMERA_MODES.length) % CAMERA_MODES.length;
    state.cameraMode = idx;
    if (idx !== 3 && idx !== 6) _lastOtherCamMode = idx;
    syncCameraShortcutUI();
    const toastTxt = (typeof CAMERA_TOAST_LABELS !== 'undefined' && CAMERA_TOAST_LABELS[idx])
        ? CAMERA_TOAST_LABELS[idx]
        : CAMERA_MODES[idx];
    showCameraToast(toastTxt);
}

function cycleOtherCamera() {
    if (state.isAnimating) return;
    if (state.cameraMode === 3 || state.cameraMode === 6) {
        setCameraMode(_lastOtherCamMode);
        return;
    }
    const pos = OTHER_CAMERA_MODES.indexOf(state.cameraMode);
    const nextMode = OTHER_CAMERA_MODES[(pos + 1) % OTHER_CAMERA_MODES.length];
    setCameraMode(nextMode);
}

function cycleCamera() {
    cycleOtherCamera();
}

function bindFreeCameraControls() {
    if (typeof renderer === 'undefined' || !renderer || !renderer.domElement || typeof freeCam === 'undefined') return;
    const canvas = renderer.domElement;

    const isFreeCamActive = () => {
        if (state.cameraMode !== 6 || state.isAnimating) return false;
        const sm = document.getElementById('settings-modal');
        if (sm && !sm.classList.contains('hidden')) return false;
        return true;
    };

    const clampFreeCam = () => {
        freeCam.targetPitch = Math.max(freeCam.minPitch, Math.min(freeCam.maxPitch, freeCam.targetPitch));
        freeCam.targetDistance = Math.max(freeCam.minDistance, Math.min(freeCam.maxDistance, freeCam.targetDistance));
    };

    // 1. Desktop Mouse Orbit (left or right drag strictly on WebGL canvas) & Wheel Zoom
    let mouseDragging = false;
    let lastMouseX = 0, lastMouseY = 0;

    canvas.addEventListener('mousedown', e => {
        if (e.target !== canvas || !isFreeCamActive()) return;
        if (e.button !== 0 && e.button !== 2) return;
        mouseDragging = true;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
    });
    window.addEventListener('mousemove', e => {
        if (!mouseDragging) return;
        if (!isFreeCamActive()) { mouseDragging = false; return; }
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        freeCam.targetYaw -= dx * 0.0068;
        freeCam.targetPitch += dy * 0.0055;
        clampFreeCam();
    });
    window.addEventListener('mouseup', () => { mouseDragging = false; });
    window.addEventListener('blur', () => { mouseDragging = false; freeCam.zoomHoldDir = 0; });

    canvas.addEventListener('contextmenu', e => {
        if (isFreeCamActive()) e.preventDefault();
    });

    canvas.addEventListener('wheel', e => {
        if (e.target !== canvas || !isFreeCamActive()) return;
        e.preventDefault();
        const delta = Math.sign(e.deltaY) * Math.min(2.6, Math.max(0.8, Math.abs(e.deltaY) * 0.015));
        freeCam.targetDistance += delta;
        clampFreeCam();
    }, { passive: false });

    // 2. Mobile / Tablet Touch Orbit (1-finger on canvas) & Pinch-to-Zoom (2-finger on canvas)
    // Tracks ONLY touches that started directly on renderer.domElement -> NEVER conflicts with GAZ/FREN/steering!
    const canvasTouches = new Map();
    let prevPinchDist = 0;

    const getPinchDist = () => {
        const pts = Array.from(canvasTouches.values());
        if (pts.length < 2) return 0;
        return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    };

    canvas.addEventListener('touchstart', e => {
        if (!isFreeCamActive()) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.target !== canvas) continue;
            canvasTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
        }
        if (canvasTouches.size === 2) {
            prevPinchDist = getPinchDist();
        }
    }, { passive: true });

    canvas.addEventListener('touchmove', e => {
        if (!isFreeCamActive() || canvasTouches.size === 0) return;
        let updated = false;
        let singleDx = 0, singleDy = 0;
        for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            const prev = canvasTouches.get(t.identifier);
            if (!prev) continue;
            if (canvasTouches.size === 1) {
                singleDx = t.clientX - prev.x;
                singleDy = t.clientY - prev.y;
            }
            prev.x = t.clientX;
            prev.y = t.clientY;
            updated = true;
        }
        if (!updated) return;
        e.preventDefault();
        if (canvasTouches.size === 1) {
            freeCam.targetYaw -= singleDx * 0.0085;
            freeCam.targetPitch += singleDy * 0.0068;
            clampFreeCam();
        } else if (canvasTouches.size >= 2) {
            const curDist = getPinchDist();
            if (prevPinchDist > 10 && curDist > 10) {
                const diff = prevPinchDist - curDist;
                freeCam.targetDistance += diff * 0.055;
                clampFreeCam();
            }
            prevPinchDist = curDist;
        }
    }, { passive: false });

    const onTouchEnd = e => {
        for (let i = 0; i < e.changedTouches.length; i++) {
            canvasTouches.delete(e.changedTouches[i].identifier);
        }
        prevPinchDist = canvasTouches.size === 2 ? getPinchDist() : 0;
    };
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });

    // 3. On-Screen + / - Zoom Buttons (both single tap AND press-and-hold continuous zoom!)
    const bindZoomBtn = (id, dir) => {
        const el = document.getElementById(id);
        if (!el) return;
        const onDown = e => {
            e.preventDefault();
            e.stopPropagation();
            if (!isFreeCamActive()) return;
            el.classList.add('pressed');
            // Immediate tap step + continuous hold
            freeCam.targetDistance += dir * 2.2;
            clampFreeCam();
            freeCam.zoomHoldDir = dir;
        };
        const onUp = e => {
            if (e) e.stopPropagation();
            el.classList.remove('pressed');
            if (freeCam.zoomHoldDir === dir) freeCam.zoomHoldDir = 0;
        };
        el.addEventListener('mousedown', onDown);
        el.addEventListener('mouseup', onUp);
        el.addEventListener('mouseleave', onUp);
        el.addEventListener('touchstart', onDown, { passive: false });
        el.addEventListener('touchend', onUp, { passive: false });
        el.addEventListener('touchcancel', onUp, { passive: false });
    };
    bindZoomBtn('btn-cam-zoom-in', -1);
    bindZoomBtn('btn-cam-zoom-out', 1);
}

let _radioToastTimer = null;
function showRadioToast(msg, speak = false) {
    const el = document.getElementById('radio-toast');
    if (el) {
        el.textContent = msg;
        el.classList.add('show');
        if (_radioToastTimer) clearTimeout(_radioToastTimer);
        _radioToastTimer = setTimeout(() => el.classList.remove('show'), 3200);
    }
    if (typeof audio.playRadioChirp === 'function') audio.playRadioChirp(false);
    if (speak && state.radioVoiceEnabled && !audio.muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(msg.replace(/[^\p{L}\p{N}\s.,!?:-]/gu, ''));
            u.lang = 'tr-TR';
            u.rate = 1.05;
            u.volume = Math.max(0.2, Math.min(1, state.masterVolume || 1));
            window.speechSynthesis.speak(u);
        } catch (e) {}
    }
}

function toggleCabDrawer(forceVal) {
    state.cabDrawerOpen = (forceVal !== undefined) ? !!forceVal : !state.cabDrawerOpen;
    const d = document.getElementById('cab-drawer');
    if (d) d.classList.toggle('hidden', !state.cabDrawerOpen);
    updateDockUI();
}

function toggleHandbrake() {
    audio.unlock();
    if (state.childMode) { state.handbrakeOn = false; updateDockUI(); return; }
    state.handbrakeOn = !state.handbrakeOn;
    if (typeof audio.playHandbrake === 'function') audio.playHandbrake(state.handbrakeOn);
    showCameraToast(state.handbrakeOn ? '🅿️ El Freni Çekildi' : 'El Freni Bırakıldı');
    updateDockUI();
}

function toggleCabWindow() {
    audio.unlock();
    state.windowOpen = !state.windowOpen;
    if (typeof audio.playWindowMotor === 'function') audio.playWindowMotor(state.windowOpen);
    showCameraToast(state.windowOpen ? '🪟 Yan Cam Açık' : '🪟 Yan Cam Kapalı');
    updateDockUI();
}

function toggleDomeLight() {
    audio.unlock();
    state.domeLightOn = !state.domeLightOn;
    showCameraToast(state.domeLightOn ? '💡 Tavan Lambası Açık' : 'Tavan Lambası Kapalı');
    updateDockUI();
}

function toggleChildMode() {
    state.childMode = !state.childMode;
    if (state.childMode) {
        state.handbrakeOn = false;
        state.fuel = 100;
        state.sweeperWater = 100;
    }
    saveSettings();
    syncSettingsUI();
    updateDockUI();
    if (typeof updateMissionUI === 'function') updateMissionUI();
    showCameraToast(state.childMode ? '🧸 Çocuk Modu Açık (Sınırsız Yakıt/Su/Hazne)' : 'Çocuk Modu Kapalı');
}

function toggleDynamicTime() {
    state.dynamicTimeEnabled = !state.dynamicTimeEnabled;
    if (state.dynamicTimeEnabled) {
        state.dayCyclePhase = state.timeOfDay === 0 ? 0.22 : (state.timeOfDay === 1 ? 0.50 : 0.80);
    }
    saveSettings();
    syncSettingsUI();
    showCameraToast(state.dynamicTimeEnabled ? '🕒 Dinamik Zaman Açık (12 dk döngü)' : 'Dinamik Zaman Kapalı');
}

function toggleCabRadio() {
    audio.unlock();
    state.radioOn = !state.radioOn;
    if (typeof audio.setRadioEnabled === 'function') audio.setRadioEnabled(state.radioOn);
    showCameraToast(state.radioOn ? '📻 Kabin Radyosu Açık' : '📻 Kabin Radyosu Kapalı');
    updateDockUI();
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

    const wBtn = document.getElementById('dock-wipers');
    if (wBtn) wBtn.className = state.wipersOn ? 'dock-btn active-sky' : 'dock-btn';

    // Bicak yonu dugmesi ve F ipucu yalnizca karla mucadele aracinda gorunur
    const isPlow = state.activeVehicle === 'snowplow';
    const pBtn = document.getElementById('dock-plow-side');
    if (pBtn) {
        pBtn.classList.toggle('hidden', !isPlow);
        const arrow = document.getElementById('plow-side-arrow');
        if (arrow) arrow.setAttribute('transform', state.plowSide === 1 ? 'matrix(-1 0 0 1 24 0)' : (state.plowSide === 0 ? 'rotate(-90 12 12)' : ''));
        const l = document.getElementById('plow-side-label');
        if (l) l.textContent = plowSideLabel();
    }
    const pHint = document.getElementById('hint-plow-side');
    if (pHint) pHint.classList.toggle('plow-hint-on', isPlow);

    const cabBtn = document.getElementById('dock-cab');
    const anyCab = state.cabDrawerOpen || state.handbrakeOn || state.windowOpen || state.domeLightOn || state.radioOn;
    if (cabBtn) cabBtn.className = anyCab ? 'dock-btn active-sky' : 'dock-btn';

    const hbEl = document.getElementById('cab-handbrake');
    if (hbEl) hbEl.className = state.handbrakeOn ? 'cab-pill-btn active-red' : 'cab-pill-btn';
    const winEl = document.getElementById('cab-window');
    if (winEl) winEl.className = state.windowOpen ? 'cab-pill-btn active-sky' : 'cab-pill-btn';
    const domEl = document.getElementById('cab-dome');
    if (domEl) domEl.className = state.domeLightOn ? 'cab-pill-btn active-amber' : 'cab-pill-btn';
    const radEl = document.getElementById('cab-radio');
    if (radEl) radEl.className = state.radioOn ? 'cab-pill-btn active-green' : 'cab-pill-btn';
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
    headlights.forEach(h => h.visible = state.lightsOn);
    if (typeof syncHeadlightIntensity === 'function') {
        syncHeadlightIntensity();
    } else {
        headlightSpots.forEach(s => { s.intensity = state.lightsOn ? 2.1 : 0.0; });
        if (typeof syncBlenderHeadlightGlow === 'function') syncBlenderHeadlightGlow();
    }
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

function toggleWipers() {
    audio.unlock();
    state.wipersOn = !state.wipersOn;
    updateDockUI();
}

function isMobileTouchDevice() {
    return (typeof detectTouchDevice === 'function')
        ? detectTouchDevice()
        : (typeof IS_MOBILE_DEVICE !== 'undefined' && IS_MOBILE_DEVICE);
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
                : (mesh.userData.offMat || cockpitMirrorOffMat || mesh.material);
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
    ['drive', 'graphics'].forEach(k => {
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
            fpsLimit: state.fpsLimit,
            bloomEnabled: state.bloomEnabled,
            trafficEnabled: state.trafficEnabled,
            pedestriansEnabled: state.pedestriansEnabled,
            showFps: state.showFps,
            mirrorsEnabled: state.mirrorsEnabled,
            desktopControlsVisible: state.desktopControlsVisible,
            radioVoiceEnabled: state.radioVoiceEnabled,
            childMode: state.childMode,
            dynamicTimeEnabled: state.dynamicTimeEnabled,
            customPlate: state.customPlate
        }));
    } catch (e) {}
}

function loadSettings() {
    const mob = (typeof IS_MOBILE_DEVICE !== 'undefined' && IS_MOBILE_DEVICE) || isMobileTouchDevice();
    try {
        const raw = localStorage.getItem('kamyonsim_settings_v1');
        if (!raw) {
            state.graphicsQuality = mob ? 'medium' : 'high';
            state.fpsLimit = mob ? 40 : 60;
            state.bloomEnabled = !mob;
            return;
        }
        const d = JSON.parse(raw);
        if (typeof d.maxSpeedKmh === 'number') state.maxSpeedKmh = Math.max(25, Math.min(75, d.maxSpeedKmh));
        if (typeof d.steerSensitivity === 'number') state.steerSensitivity = Math.max(0.6, Math.min(1.6, d.steerSensitivity));
        if (typeof d.masterVolume === 'number') state.masterVolume = Math.max(0, Math.min(1, d.masterVolume));
        if (typeof d.baseFov === 'number') state.baseFov = Math.max(54, Math.min(82, d.baseFov));
        if (typeof d.cameraHeightOffset === 'number') state.cameraHeightOffset = Math.max(-0.20, Math.min(0.45, d.cameraHeightOffset));
        if (typeof d.curbBumpEnabled === 'boolean') state.curbBumpEnabled = d.curbBumpEnabled;
        if (['low', 'medium', 'high', 'ultra'].indexOf(d.graphicsQuality) !== -1) state.graphicsQuality = d.graphicsQuality;
        else state.graphicsQuality = mob ? 'medium' : 'high';
        if ([30, 40, 45, 60].indexOf(d.fpsLimit) !== -1) state.fpsLimit = d.fpsLimit;
        else state.fpsLimit = mob ? 40 : 60;
        if (typeof d.bloomEnabled === 'boolean') state.bloomEnabled = d.bloomEnabled;
        else state.bloomEnabled = (state.graphicsQuality === 'high' || state.graphicsQuality === 'ultra');
        if (typeof d.trafficEnabled === 'boolean') state.trafficEnabled = d.trafficEnabled;
        if (typeof d.pedestriansEnabled === 'boolean') state.pedestriansEnabled = d.pedestriansEnabled;
        if (typeof d.showFps === 'boolean') state.showFps = d.showFps;
        if (typeof d.mirrorsEnabled === 'boolean') state.mirrorsEnabled = d.mirrorsEnabled;
        if (typeof d.desktopControlsVisible === 'boolean') state.desktopControlsVisible = d.desktopControlsVisible;
        if (typeof d.radioVoiceEnabled === 'boolean') state.radioVoiceEnabled = d.radioVoiceEnabled;
        if (typeof d.childMode === 'boolean') state.childMode = d.childMode;
        if (typeof d.dynamicTimeEnabled === 'boolean') state.dynamicTimeEnabled = d.dynamicTimeEnabled;
        if (typeof d.customPlate === 'string') state.customPlate = d.customPlate.slice(0, 13);
    } catch (e) {}
}

function applyTextureAnisotropy(targetAniso) {
    if (!renderer || typeof Tex === 'undefined') return;
    const cap = renderer.capabilities && renderer.capabilities.getMaxAnisotropy
        ? renderer.capabilities.getMaxAnisotropy() : 4;
    const aniso = Math.max(1, Math.min(targetAniso, cap));
    const singleKeys = [
        'road', 'roadBump', 'roadRough', 'interAsphalt', 'sidewalk', 'sidewalkBump', 'sidewalkRough',
        'grass', 'grassBump', 'parkGrass', 'parkGrassBump', 'mountainRock', 'mountainBump',
        'snowRoad', 'snowRoadBump', 'snowRoadRough', 'snowGround', 'snowParkGrass', 'snowMountain',
        'snowBump', 'snowRough', 'tireTrack', 'facadeBump', 'facadeRough', 'dirt', 'bark'
    ];
    singleKeys.forEach(k => {
        if (Tex[k]) {
            Tex[k].anisotropy = aniso;
            Tex[k].needsUpdate = true;
        }
    });
    if (Array.isArray(Tex.facades)) {
        Tex.facades.forEach(t => { if (t) { t.anisotropy = aniso; t.needsUpdate = true; } });
    }
}

function applyGraphicsQuality() {
    if (!renderer || !camera) return;
    const mob = (typeof IS_MOBILE_DEVICE !== 'undefined' && IS_MOBILE_DEVICE) || isMobileTouchDevice();
    const q = state.graphicsQuality || (mob ? 'medium' : 'high');
    const dpr = window.devicePixelRatio || 1;

    let targetDpr = 1.5, shadowOn = true, shadowSize = 2048, shadowFrustum = 55;
    let detailShadows = true, foliageShadows = false, aniso = 8, farDist = 620;

    if (q === 'low') {
        targetDpr = mob ? Math.min(dpr, 0.95) : Math.min(dpr, 0.72); // 1080p PC'de %48 daha az piksel
        shadowOn = false; shadowSize = 512; shadowFrustum = 30;
        detailShadows = false; foliageShadows = false; aniso = 1; farDist = 360;
    } else if (q === 'medium') {
        targetDpr = Math.min(dpr, 1.35);
        shadowOn = true; shadowSize = 1024; shadowFrustum = 40;
        detailShadows = false; foliageShadows = false; aniso = 4; farDist = 480;
    } else if (q === 'high') {
        targetDpr = Math.min(dpr, mob ? 1.6 : 2.0);
        shadowOn = true; shadowSize = 2048; shadowFrustum = 48;
        detailShadows = true; foliageShadows = false; aniso = 8; farDist = 620;
    } else { // ultra: tam kalite (mobilde 2048 gölge ile 42°C ısınma önlenir, PC'de 4096)
        targetDpr = Math.min(dpr, 2.0);
        shadowOn = true; shadowSize = mob ? 2048 : 4096; shadowFrustum = mob ? 56 : 65;
        detailShadows = true; foliageShadows = true; aniso = 8; farDist = 760;
    }

    renderer.setPixelRatio(targetDpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = shadowOn;

    if (sunLight) {
        sunLight.castShadow = shadowOn;
        sunLight.shadow.camera.left = -shadowFrustum;
        sunLight.shadow.camera.right = shadowFrustum;
        sunLight.shadow.camera.top = shadowFrustum;
        sunLight.shadow.camera.bottom = -shadowFrustum;
        sunLight.shadow.camera.updateProjectionMatrix();
        if (sunLight.shadow.mapSize.width !== shadowSize) {
            sunLight.shadow.mapSize.width = shadowSize;
            sunLight.shadow.mapSize.height = shadowSize;
            if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
        }
    }

    if (typeof detailShadowMeshes !== 'undefined' && Array.isArray(detailShadowMeshes)) {
        for (let i = 0; i < detailShadowMeshes.length; i++) {
            if (detailShadowMeshes[i]) detailShadowMeshes[i].castShadow = detailShadows;
        }
    }
    if (typeof foliageShadowMeshes !== 'undefined' && Array.isArray(foliageShadowMeshes)) {
        for (let i = 0; i < foliageShadowMeshes.length; i++) {
            if (foliageShadowMeshes[i]) foliageShadowMeshes[i].castShadow = foliageShadows;
        }
    }

    if (typeof SnowField !== 'undefined' && typeof SnowField.setQuality === 'function') {
        SnowField.setQuality(q);
    }
    if (typeof setWeatherParticleQuality === 'function') {
        setWeatherParticleQuality(q);
    }

    applyTextureAnisotropy(aniso);
    if (scene) {
        scene.environment = (q === 'low') ? null : (typeof currentEnvRT !== 'undefined' && currentEnvRT ? currentEnvRT.texture : null);
    }
    if (typeof syncLightingBrightness === 'function') syncLightingBrightness();
    if (bloomPass) bloomPass.enabled = !!state.bloomEnabled;
    if (composer) {
        if (typeof composer.setPixelRatio === 'function') composer.setPixelRatio(targetDpr);
        composer.setSize(window.innerWidth, window.innerHeight);
    }
    camera.far = farDist;
    camera.updateProjectionMatrix();
}

function applySettings() {
    vehicle.maxFwdSpeed = (state.maxSpeedKmh || 44) / 3.6;
    if (typeof audio.setMasterVolume === 'function') audio.setMasterVolume(state.masterVolume);
    if (typeof setTrafficEnabled === 'function') setTrafficEnabled(state.trafficEnabled);
    if (typeof setPedestriansEnabled === 'function') setPedestriansEnabled(state.pedestriansEnabled);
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
    const fpsLimVal = document.getElementById('set-fps-limit-val');
    if (fpsLimVal) fpsLimVal.textContent = (state.fpsLimit === 60 ? '60 FPS' : (state.fpsLimit + ' FPS'));
    [30, 40, 45, 60].forEach(cap => {
        const b = document.getElementById('set-fpslim-' + cap);
        if (!b) return;
        const active = (state.fpsLimit || 60) === cap;
        b.className = active
            ? 'py-1.5 rounded-lg bg-emerald-600/30 border border-emerald-400/70 text-emerald-200 font-bold'
            : 'py-1.5 rounded-lg bg-slate-800/80 border border-white/15 text-slate-300 font-semibold';
    });

    const blB = document.getElementById('set-bloom-btn');
    if (blB) {
        blB.textContent = state.bloomEnabled ? '✨ Bloom: Açık' : '✨ Bloom: Kapalı';
        blB.className = state.bloomEnabled
            ? 'py-2 rounded-xl bg-amber-500/25 border border-amber-400/60 text-amber-200 font-semibold'
            : 'py-2 rounded-xl bg-slate-800/80 border border-white/15 text-slate-300 font-semibold';
    }

    const fpsB = document.getElementById('set-fps-btn');
    if (fpsB) {
        fpsB.textContent = state.showFps ? '📊 FPS: Açık' : '📊 FPS: Kapalı';
        fpsB.className = state.showFps
            ? 'py-2 rounded-xl bg-sky-600/25 border border-sky-400/60 text-sky-200 font-semibold'
            : 'py-2 rounded-xl bg-slate-800/80 border border-white/15 text-slate-300 font-semibold';
    }

    const trB = document.getElementById('set-traffic-btn');
    if (trB) {
        trB.textContent = state.trafficEnabled ? '🚗 Trafik: Açık' : '🚗 Trafik: Kapalı';
        trB.className = state.trafficEnabled
            ? 'py-2 rounded-xl bg-emerald-600/25 border border-emerald-400/50 text-emerald-200 font-semibold'
            : 'py-2 rounded-xl bg-slate-800/80 border border-white/15 text-slate-300 font-semibold';
    }
    const pedB = document.getElementById('set-peds-btn');
    if (pedB) {
        pedB.textContent = state.pedestriansEnabled ? '🚶 Yayalar: Açık' : '🚶 Yayalar: Kapalı';
        pedB.className = state.pedestriansEnabled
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
    const rvB = document.getElementById('set-radio-voice-btn');
    if (rvB) {
        rvB.textContent = state.radioVoiceEnabled ? '📻 Telsiz Sesi: Açık' : '📻 Telsiz Sesi: Kapalı';
        rvB.className = state.radioVoiceEnabled
            ? 'w-full py-2.5 rounded-xl bg-sky-600/25 border border-sky-400/50 text-sky-200 font-semibold'
            : 'w-full py-2.5 rounded-xl bg-slate-800/80 border border-white/15 text-slate-300 font-semibold';
    }
    const cmB = document.getElementById('set-child-mode-btn');
    if (cmB) {
        cmB.textContent = state.childMode ? '🧸 Çocuk Modu: Açık' : '🧸 Çocuk Modu: Kapalı';
        cmB.className = state.childMode
            ? 'w-full py-2.5 rounded-xl bg-amber-500/25 border border-amber-400/60 text-amber-200 font-semibold'
            : 'w-full py-2.5 rounded-xl bg-slate-800/80 border border-white/15 text-slate-300 font-semibold';
    }
    const dtB = document.getElementById('set-dyn-time-btn');
    if (dtB) {
        dtB.textContent = state.dynamicTimeEnabled ? '🕒 Dinamik Zaman (12 dk): Açık' : '🕒 Dinamik Zaman (12 dk): Kapalı';
        dtB.className = state.dynamicTimeEnabled
            ? 'col-span-2 py-2.5 rounded-xl bg-sky-600/25 border border-sky-400/60 text-sky-200 font-semibold'
            : 'col-span-2 py-2.5 rounded-xl bg-slate-800/80 border border-white/15 text-slate-300 font-semibold';
    }
    const plIn = document.getElementById('set-plate-input');
    if (plIn && document.activeElement !== plIn) {
        plIn.value = state.customPlate || (typeof CityExtras !== 'undefined' ? CityExtras.identity.plate : '');
    }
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
    if (state.activeVehicle === 'snowplow') vehicle.pos.set(DEPOT_POS.x - 5.4, 0.24, DEPOT_POS.z + 1.5);   // kendi park yeri
    else vehicle.pos.set(3.1, 0, 28);
    vehicle.heading = Math.PI;
    vehicle.speed = 0;
    vehicle.steerAngle = 0;
    vehicle.lateralSlip = 0;
    vehicle.velX = 0;
    vehicle.velZ = 0;
    vehicle.gearIndex = 1;
    vehicle.gearLabel = 'D1';
    vehicle.rpm = 700;
    vehicle.rpmNorm = 0;
    vehicle.throttle = 0;
    vehicle.brakePressure = 0;
    vehicle.shiftDipTimer = 0;
    vehicle.shiftCooldown = 0;
    vehicle.reverseHoldTimer = 0;
    vehicle.lastAccel = 0;
    vehicle.physicsAccum = 0;
    if (vehicle.prevPos) vehicle.prevPos.copy(vehicle.pos);
    vehicle.prevHeading = vehicle.heading;
    if (vehicle.renderPos) vehicle.renderPos.copy(vehicle.pos);
    vehicle.renderHeading = vehicle.heading;
    vehicle.prevHeave = 0;
    vehicle.prevRoll = 0;
    vehicle.prevPitch = 0;
    vehicle.wheelspin = 0;
    vehicle.dirtLevel = 0.0;
    if (typeof winterShaderUniforms !== 'undefined' && winterShaderUniforms.uDirtLevel) {
        winterShaderUniforms.uDirtLevel.value = 0.0;
    }
    vehicle.absPhase = 0;
    vehicle.absActive = false;
    vehicle.cabShakeY = 0;
    vehicle.cabShakeRoll = 0;
    vehicle.prevCabShakeY = 0;
    vehicle.prevCabShakeRoll = 0;
    vehicle.renderCabShakeY = 0;
    vehicle.renderCabShakeRoll = 0;
    if (vehicle.wheelOff) vehicle.wheelOff.fill(0);
    if (vehicle.prevWheelOff) vehicle.prevWheelOff.fill(0);
    if (typeof clearSnowSprayPool === 'function') clearSnowSprayPool();
    if (vehicle.susp) {
        vehicle.susp.comp.fill(0);
        vehicle.susp.vel.fill(0);
        vehicle.susp.groundY.fill(0.032);
        vehicle.susp.prevGroundY.fill(0.032);
        vehicle.susp.heave = 0;
    }
    if (typeof clearTireTracks === 'function') clearTireTracks();
    setGear('D');
    state.collectedCount = 0;
    state.cargoCount = 0;
    state.sweeperCargo = 0;
    state.sweptCount = 0;
    state.plowedMeters = 0;
    state.plowedRoadPct = 0;
    state.sweeperWater = 100;
    state.handbrakeOn = false;
    if (typeof ExtraVehicles !== 'undefined') ExtraVehicles.reset();
    state.plowDown = false;
    state.plowSide = -1;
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
    DumpTrash.clear();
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
    window.addEventListener('blur', () => { input.left = input.right = input.gas = input.brake = false; });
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
    bindClick('dock-wipers', toggleWipers);
    bindClick('dock-action', triggerContextAction);
    bindClick('dock-plow-side', cyclePlowSide);
    bindClick('dock-cab', () => toggleCabDrawer());
    bindClick('cab-handbrake', toggleHandbrake);
    bindClick('cab-window', toggleCabWindow);
    bindClick('cab-dome', toggleDomeLight);
    bindClick('cab-radio', toggleCabRadio);
    bindClick('set-radio-voice-btn', () => { state.radioVoiceEnabled = !state.radioVoiceEnabled; saveSettings(); syncSettingsUI(); });
    bindClick('set-child-mode-btn', toggleChildMode);
    bindClick('set-dyn-time-btn', toggleDynamicTime);
    const plIn = document.getElementById('set-plate-input');
    if (plIn) {
        plIn.addEventListener('change', e => {
            const v = e.target.value.trim().toUpperCase();
            if (v && typeof CityExtras !== 'undefined') {
                state.customPlate = CityExtras.refreshVehiclePlates(v);
                saveSettings();
            }
        });
    }
    bindClick('set-plate-rand', () => {
        if (typeof CityExtras !== 'undefined') {
            state.customPlate = CityExtras.refreshVehiclePlates('');
            saveSettings();
            syncSettingsUI();
            showCameraToast('🚘 Yeni Plaka: ' + state.customPlate);
        }
    });

    bindClick('btn-action', triggerContextAction);
    bindClick('btn-cam-free', () => setCameraMode(6));
    bindClick('btn-cam-cockpit', () => setCameraMode(3));
    bindClick('btn-cam-other', cycleOtherCamera);
    syncCameraShortcutUI();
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
        bindClick('set-gfx-' + lv, () => {
            state.graphicsQuality = lv;
            state.bloomEnabled = (lv === 'ultra') || (!isMobileTouchDevice() && lv === 'high');
            applySettings();
            saveSettings();
        });
    });
    [30, 40, 45, 60].forEach(cap => {
        bindClick('set-fpslim-' + cap, () => {
            state.fpsLimit = cap;
            if (typeof _nextRenderTime !== 'undefined') _nextRenderTime = 0;
            syncSettingsUI();
            saveSettings();
        });
    });
    bindClick('set-bloom-btn', () => {
        state.bloomEnabled = !state.bloomEnabled;
        applySettings();
        saveSettings();
    });
    bindClick('set-fps-btn', () => { state.showFps = !state.showFps; applySettings(); saveSettings(); });
    bindClick('set-traffic-btn', () => { if (typeof toggleTraffic === 'function') toggleTraffic(); saveSettings(); syncSettingsUI(); });
    bindClick('set-peds-btn', () => { if (typeof togglePedestrians === 'function') togglePedestrians(); saveSettings(); syncSettingsUI(); });
    ['drive', 'graphics'].forEach(k => {
        bindClick('stab-' + k, () => selectSettingsTab(k));
    });
    bindClick('set-mirrors-btn', toggleMirrors);

    loadSettings();
    applySettings();
    bindFreeCameraControls();
    if (typeof bindCockpitLook === 'function') bindCockpitLook();
    bindClick('btn-sound', e => {
        audio.unlock();
        audio.setMuted(!audio.muted);
        e.currentTarget.innerHTML = audio.muted
            ? '<svg class="top-svg text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
            : '<svg class="top-svg text-slate-100" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
    });
    bindClick('btn-reset', resetShift);
    bindClick('btn-new-shift', resetShift);
    bindClick('btn-keep-driving', () => {
        document.getElementById('shift-modal').classList.add('hidden');
    });

    // PC Keyboard: Simple automatic forward/reverse driving!
    window.addEventListener('keydown', e => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        audio.unlock();
        const k = e.key.toLowerCase();
        const c = e.code || '';
        if (c === 'KeyW' || e.key === 'ArrowUp') input.gas = true;
        if (c === 'KeyS' || e.key === 'ArrowDown') input.brake = true;
        if (c === 'KeyA' || e.key === 'ArrowLeft') input.left = true;
        if (c === 'KeyD' || e.key === 'ArrowRight') input.right = true;
        if (c === 'Space') { e.preventDefault(); triggerContextAction(); }
        if (c === 'KeyQ') toggleTurnSignal(-1);
        if (c === 'KeyE') toggleTurnSignal(1);
        if (c === 'KeyF' && !e.repeat) cyclePlowSide();
        if (c === 'KeyI' || k === 'i' || k === 'ı') toggleWipers();
        if (c === 'KeyL') toggleHeadlights();
        if (c === 'KeyC') cycleCamera();
        if (c === 'Digit1') setCameraMode(3);      // 1 = İç (Kokpit)
        if (c === 'Digit2') setCameraMode(6);      // 2 = Serbest
        if (c === 'Digit3') cycleOtherCamera();    // 3 = Diğerleri
        if (c === 'KeyV' && typeof switchVehicle === 'function') switchVehicle();
        if (c === 'KeyT') cycleTimeOfDay();
        if (c === 'KeyM' && typeof cycleWeather === 'function') cycleWeather();
        if (c === 'KeyY' && typeof toggleTraffic === 'function') toggleTraffic();
        if (c === 'KeyX') toggleHazards();
        if (c === 'KeyB') toggleBeacon();
        if (c === 'KeyP' && !e.repeat) toggleHandbrake();
        if (c === 'KeyK' && !e.repeat) toggleCabWindow();
        if (c === 'KeyG' && !e.repeat) toggleDomeLight();
        if (c === 'KeyR' && !e.repeat) toggleCabRadio();
        if (c === 'KeyO') toggleSettingsModal();
        if (e.key === 'Escape') toggleSettingsModal(false);
        if (c === 'KeyH' && !e.repeat) {
            if (hornBtn) hornBtn.classList.add('active-amber');
            audio.startHorn();
            if (typeof notifyTrafficHorn === 'function') notifyTrafficHorn();
        }
    });
    window.addEventListener('keyup', e => {
        const c = e.code || '';
        if (c === 'KeyW' || e.key === 'ArrowUp') input.gas = false;
        if (c === 'KeyS' || e.key === 'ArrowDown') input.brake = false;
        if (c === 'KeyA' || e.key === 'ArrowLeft') input.left = false;
        if (c === 'KeyD' || e.key === 'ArrowRight') input.right = false;
        if (c === 'KeyH') {
            if (hornBtn) hornBtn.classList.remove('active-amber');
            audio.stopHorn();
        }
    });
}
