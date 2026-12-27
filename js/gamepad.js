/**
 * ============================================================
 * 11b. XBOX KOLU (Gamepad API)
 *      Cubuk ve tetikler kademeli (analog) calisir: input.padSteer / padGas / padBrake
 *      Menulerde yon tuslari gezinir, A secer, B kapatir
 * ============================================================
 */
const PadControl = (() => {
    // Standart kol duzenindeki dugme numaralari
    const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, VIEW = 8, MENU = 9, RS = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
    const CAMERA_ORDER = [0, 1, 2, 4, 5, 6, 3];           // dis kameralar, serbest, kokpit
    const MODALS = ['shift-modal', 'settings-modal', 'vehicle-menu'];

    let pad = null, padIndex = -1, warnedLayout = false;
    let was = [], now = [];                               // dugmelerin onceki / simdiki hali
    let horn = false, soundTimer = -1, soundTold = false;
    let modal = null, focusEl = null, navDir = '', navT = 0;
    let lastRumble = 0;
    const look = { yaw: 0, pitch: 0, driving: false };    // dis kameralarda sag cubukla gecici bakis

    // Olu bolge: birakilan cubuk tam ortada durmaz, kucuk sapmalar yok sayilir
    const axis = (i, dead) => {
        const v = pad.axes[i] || 0, a = Math.abs(v);
        return a < dead ? 0 : Math.sign(v) * Math.min(1, (a - dead) / (1 - dead));
    };
    const trigger = i => {
        const b = pad.buttons[i], v = b ? b.value : 0;
        return v < 0.06 ? 0 : Math.min(1, (v - 0.06) / 0.92);
    };
    const pressed = i => now[i] && !was[i];

    function setPadMode(on) {
        if (document.body.classList.contains('pad-mode') === on) return;
        document.body.classList.toggle('pad-mode', on);
        updateMissionUI();                                // yazilardaki tus adi degisir (BOSLUK / A)
    }

    // ---------------------------------------------------------------- kolu bul
    function findPad() {
        let list = null;
        try { list = navigator.getGamepads ? navigator.getGamepads() : null; } catch (e) { list = null; }
        let found = null;
        for (let i = 0; list && i < list.length; i++) {
            const p = list[i];
            if (!p || !p.connected) continue;
            if (p.mapping !== 'standard') {
                if (!warnedLayout && p.buttons.some(b => b.pressed)) {
                    warnedLayout = true;
                    showCameraToast('🎮 Bu tarayıcı kolu tam tanımıyor. Chrome veya Edge deneyin.');
                }
                continue;
            }
            // Birden cok kol varsa dugmesine basilan kullanilir
            if (!found || p.index === padIndex) found = p;
            if (p.index !== padIndex && p.buttons.some(b => b.pressed) && !now.some(Boolean)) { found = p; break; }
        }
        return found;
    }

    function release() {
        input.padSteer = input.padGas = input.padBrake = 0;
        look.driving = false;
        if (horn) { horn = false; hornOff(); }
    }
    function connect(p) {
        padIndex = p.index;
        // Baglanirken basili olan dugme is baslatmasin
        was = p.buttons.map(b => b.pressed);
        now = was.slice();
        setPadMode(true);
        showCameraToast('🎮 Kol bağlandı');
        syncUI();
    }
    function disconnect() {
        release();
        closeNav();
        padIndex = -1; pad = null; was = []; now = [];
        setPadMode(false);
        showCameraToast('🎮 Kol bağlantısı kesildi');
        syncUI();
    }

    // ---------------------------------------------------------------- korna, ses, titresim
    function hornOn() {
        const b = document.getElementById('dock-horn');
        if (b) b.classList.add('active-amber');
        audio.startHorn();
        if (typeof notifyTrafficHorn === 'function') notifyTrafficHorn();
    }
    function hornOff() {
        const b = document.getElementById('dock-horn');
        if (b) b.classList.remove('active-amber');
        audio.stopHorn();
    }
    // Bazi tarayicilar sesi ancak ekrana dokununca acar: kol tusu yetmediyse oyuncuya soylenir
    function checkSound(dt) {
        if (soundTimer < 0 || soundTold) return;
        soundTimer += dt;
        if (soundTimer < 0.8) return;
        soundTimer = -1;
        if (audio.ctx && audio.ctx.state === 'suspended') {
            soundTold = true;
            showCameraToast('🔊 Sesi açmak için ekrana bir kez tıklayın');
        }
    }
    function resumeSound() {
        if (audio.started && audio.ctx && audio.ctx.state === 'suspended') audio.unlock();
    }
    function rumble(strength, ms) {
        if (!pad || !state.padRumble || !document.body.classList.contains('pad-mode')) return;
        const act = pad.vibrationActuator, t = performance.now();
        if (!act || !act.playEffect || t - lastRumble < 160) return;
        lastRumble = t;
        const s = Math.max(0, Math.min(1, strength));
        try {
            const r = act.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 });
            if (r && r.catch) r.catch(() => {});
        } catch (e) {}
    }

    // ---------------------------------------------------------------- menulerde gezinme
    const openModal = () => {
        for (let i = 0; i < MODALS.length; i++) {
            const m = document.getElementById(MODALS[i]);
            if (m && !m.classList.contains('hidden')) return m;
        }
        return null;
    };
    const items = () => Array.from(modal.querySelectorAll('button, input[type="range"]'))
        .filter(el => !el.disabled && el.getClientRects().length > 0);
    function setFocus(el) {
        if (focusEl === el) return;
        if (focusEl) focusEl.classList.remove('pad-focus');
        focusEl = el;
        if (el) { el.classList.add('pad-focus'); el.scrollIntoView({ block: 'nearest' }); }
    }
    function closeNav() {
        setFocus(null);
        modal = null; navDir = '';
    }
    const firstItem = list => list.find(el => el.classList.contains('veh-card') || (el.classList.contains('settings-tab-btn') && el.classList.contains('active'))) || list[0];
    // Basilan yondeki en yakin dugmeye gecer
    function moveFocus(dir) {
        const list = items();
        if (list.length === 0) return;
        if (!focusEl || list.indexOf(focusEl) < 0) { setFocus(firstItem(list)); return; }
        if (focusEl.type === 'range' && (dir === 'left' || dir === 'right')) {
            const v = focusEl.value;
            if (dir === 'left') focusEl.stepDown(); else focusEl.stepUp();
            if (focusEl.value !== v) focusEl.dispatchEvent(new Event('input', { bubbles: true }));
            return;
        }
        const r = focusEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const sx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0, sy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
        let best = null, cost = Infinity;
        list.forEach(el => {
            if (el === focusEl) return;
            const q = el.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
            const along = dx * sx + dy * sy;
            if (along < 6) return;
            // Yan sapma: iki dugme o yonde ust uste geliyorsa yoktur
            const gap = sx ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right);
            if (sx && gap > 0) return;                    // sag/sol ayni satirda kalir
            const c = along + gap * 3 + Math.abs(sx ? dy : dx) * 0.25;
            if (c < cost) { cost = c; best = el; }
        });
        if (best) setFocus(best);
    }
    function closeModal() {
        if (modal.id === 'settings-modal') toggleSettingsModal(false);
        else if (modal.id === 'vehicle-menu') Garage.closeMenu();
        else document.getElementById('btn-keep-driving').click();
    }
    function updateMenu(dt, m) {
        if (modal !== m) {
            closeNav();
            modal = m;
            setFocus(firstItem(items()) || null);
            navDir = 'wait';                              // menu acilirken itili duran cubuk secimi kaydirmasin
        }
        const x = axis(0, 0.5), y = axis(1, 0.5);
        const dir = now[UP] ? 'up' : now[DOWN] ? 'down' : now[LEFT] ? 'left' : now[RIGHT] ? 'right'
            : Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y ? (y < 0 ? 'up' : 'down') : '';
        if (navDir === 'wait') { if (!dir) navDir = ''; }
        else if (dir !== navDir) { navDir = dir; navT = 0.38; if (dir) moveFocus(dir); }
        else if (dir && (navT -= dt) <= 0) { navT = 0.11; moveFocus(dir); }

        if (m.id === 'settings-modal' && (pressed(LB) || pressed(RB))) {
            const tabs = Array.from(m.querySelectorAll('.settings-tab-btn'));
            const at = tabs.findIndex(t => t.classList.contains('active'));
            const next = tabs[(at + (pressed(RB) ? 1 : tabs.length - 1)) % tabs.length];
            next.click();
            setFocus(next);
        } else if (pressed(A)) {
            if (focusEl && focusEl.isConnected && focusEl.type !== 'range') focusEl.click();
        } else if (pressed(B) || (pressed(MENU) && m.id === 'settings-modal') || (pressed(VIEW) && m.id === 'vehicle-menu')) closeModal();
        if (!openModal()) closeNav();
    }

    // ---------------------------------------------------------------- kamera
    function nextCamera() {
        const i = CAMERA_ORDER.indexOf(state.cameraMode);
        setCameraMode(CAMERA_ORDER[(i + 1) % CAMERA_ORDER.length]);
    }
    // Sag cubuga basinca: serbest kamerada uzaklik, kokpitte yakinlastirma
    function stickClick() {
        if (state.cameraMode === 6) {
            const d = freeCam.targetDistance;
            freeCam.targetDistance = d < 10 ? 13 : d < 17 ? 20 : 7.5;
        } else if (state.cameraMode === 3) cockpitLook.tZoom = cockpitLook.tZoom < 0.9 ? 1 : 0.55;
    }
    function updateLook(dt, active) {
        const x = active ? axis(2, 0.14) : 0, y = active ? axis(3, 0.14) : 0, on = x !== 0 || y !== 0;
        if (state.cameraMode === 6) {
            if (on) {
                freeCam.targetYaw -= x * Math.abs(x) * 2.9 * dt;
                freeCam.targetPitch = Math.max(freeCam.minPitch, Math.min(freeCam.maxPitch, freeCam.targetPitch + y * Math.abs(y) * 1.7 * dt));
            }
        } else if (state.cameraMode === 3) {
            // Kokpitte bas, cubuk itili oldugu surece doner; birakinca yola bakar
            if (on || look.driving) {
                cockpitLook.tYaw = -x * 2.4;
                cockpitLook.tPitch = -y * (y < 0 ? COCKPIT_LOOK_LIMIT.up : -COCKPIT_LOOK_LIMIT.down);
            }
        }
        look.driving = on;
        const ext = state.cameraMode !== 6 && state.cameraMode !== 3, k = 1 - Math.exp(-dt * 6);
        look.yaw += ((ext ? -x * Math.PI * 0.95 : 0) - look.yaw) * k;
        look.pitch += ((ext ? y : 0) - look.pitch) * k;
        if (!on && Math.abs(look.yaw) < 0.002 && Math.abs(look.pitch) < 0.002) look.yaw = look.pitch = 0;
    }

    // ---------------------------------------------------------------- her kare (garaj ve fizikten once)
    function update(dt) {
        if (!window.gameReady) return;
        const p = findPad();
        if (!p) {
            if (padIndex >= 0) disconnect();
            if (look.yaw || look.pitch) updateLook(dt, false);
            return;
        }
        pad = p;
        if (p.index !== padIndex) connect(p);
        const t = was; was = now; now = t;
        for (let i = 0; i < p.buttons.length; i++) now[i] = p.buttons[i].pressed || p.buttons[i].value > 0.5;

        let any = false;
        for (let i = 0; i < p.buttons.length; i++) if (pressed(i)) any = true;
        if (any) {
            audio.unlock();
            if (soundTimer < 0) soundTimer = 0;
        }
        checkSound(dt);
        if (any || Math.abs(axis(0, 0.3)) > 0 || Math.abs(axis(1, 0.3)) > 0) setPadMode(true);

        const m = openModal();
        if (m) {
            release();
            updateLook(dt, false);
            updateMenu(dt, m);
            return;
        }
        if (modal) closeNav();

        // Cubugun ortasi hassas, ucu tam direksiyon
        const s = axis(0, 0.11);
        input.padSteer = -Math.sign(s) * Math.pow(Math.abs(s), 1.6);
        input.padGas = Math.pow(trigger(RT), 1.25);
        input.padBrake = Math.pow(trigger(LT), 1.25);
        updateLook(dt, true);

        if (pressed(RT)) Garage.skip();
        if (pressed(A)) triggerContextAction();
        if (pressed(X)) toggleBeacon();
        if (pressed(Y)) nextCamera();
        if (pressed(LB)) toggleTurnSignal(-1);
        if (pressed(RB)) toggleTurnSignal(1);
        if (pressed(UP)) toggleHeadlights();
        if (pressed(RIGHT)) toggleWipers();
        if (pressed(DOWN)) toggleHazards();
        if (pressed(LEFT)) cyclePlowSide();
        if (pressed(RS)) stickClick();
        if (pressed(MENU)) toggleSettingsModal(true);
        else if (pressed(VIEW)) Garage.toggleMenu();
        if (pressed(B)) { horn = true; hornOn(); }
        else if (horn && !now[B]) { horn = false; hornOff(); }
    }

    // ---------------------------------------------------------------- ayarlar penceresi
    function syncUI() {
        const st = document.getElementById('pad-status');
        if (st) {
            st.textContent = padIndex >= 0 ? 'Kol bağlı' : 'Kol bağlı değil. Kolu bağlayıp bir tuşuna basın.';
            st.classList.toggle('is-on', padIndex >= 0);
        }
        const rb = document.getElementById('set-rumble-btn');
        if (rb) rb.textContent = state.padRumble ? '📳 Titreşim: Açık' : '📳 Titreşim: Kapalı';
    }
    function bind() {
        const rb = document.getElementById('set-rumble-btn');
        if (rb) rb.addEventListener('click', () => {
            state.padRumble = !state.padRumble;
            saveSettings(); syncUI();
            if (state.padRumble) rumble(0.7, 220);
        });
        // Klavyeye ya da ekrana donulunce onlarin ipuclari ve dugmeleri geri gelir
        window.addEventListener('keydown', () => { resumeSound(); setPadMode(false); });
        window.addEventListener('touchstart', () => { resumeSound(); setPadMode(false); }, { passive: true });
        window.addEventListener('pointerdown', resumeSound);
        syncUI();
    }

    return { bind, update, rumble, syncUI, look, get connected() { return padIndex >= 0; } };
})();
