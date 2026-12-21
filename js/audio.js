/**
 * ============================================================
 * 1. REALISTIC HEAVY DIESEL TRUCK & LOUD MECHANICAL AUDIO
 *    Rich 6-cyl diesel chug (audible on PC/laptop speakers),
 *    ZERO annoying sine whine, loud cascading trash dump SFX
 * ============================================================
 */
class DieselTruckAudio {
    constructor() {
        this.ctx = null;
        this.muted = false;
        this.started = false;
        this.masterGain = null;
        this.cylOsc1 = null;
        this.cylOsc2 = null;
        this.subOsc = null;
        this.chugLfo = null;
        this.chugGain = null;
        this.engineFilter = null;
        this.engineGain = null;
        this.exhaustNoise = null;
        this.exhaustFilter = null;
        this.exhaustGain = null;
        this.roadNoise = null;
        this.roadGain = null;
        this.ambientGain = null;
        this.sweeperNoise = null;
        this.sweeperGain = null;
        this.lastLeafMs = 0;
        this.whiteBuffer = null;
        this.brownBuffer = null;
        this.hornNodes = null;
        this.lastBeep = 0;
        this.lastImpact = 0;
        this.smoothRpm = 0;
        this.wasBraking = false;
    }

    unlock() {
        try {
            if (this.started) {
                if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
                return;
            }
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            this.ctx = new AudioCtx();
            this.started = true;

            const sr = this.ctx.sampleRate;
            const len = sr * 2;
            this.whiteBuffer = this.ctx.createBuffer(1, len, sr);
            this.brownBuffer = this.ctx.createBuffer(1, len, sr);
            const wd = this.whiteBuffer.getChannelData(0);
            const bd = this.brownBuffer.getChannelData(0);
            let lastOut = 0;
            for (let i = 0; i < len; i++) {
                const w = Math.random() * 2 - 1;
                wd[i] = w;
                lastOut = (lastOut + 0.05 * w) / 1.05;
                bd[i] = Math.max(-1, Math.min(1, lastOut * 3.4));
            }

            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = this.muted ? 0 : 1.0;
            this.masterGain.connect(this.ctx.destination);

            // Warm diesel lowpass filter (cuts harsh buzz, keeps deep woody diesel growl!)
            this.engineFilter = this.ctx.createBiquadFilter();
            this.engineFilter.type = 'lowpass';
            this.engineFilter.frequency.value = 260;
            this.engineFilter.Q.value = 1.8;

            // Soft waveshaper for authentic diesel combustion grit
            const shaper = this.ctx.createWaveShaper();
            const curve = new Float32Array(256);
            for (let i = 0; i < 256; i++) {
                const x = (i * 2) / 256 - 1;
                curve[i] = Math.tanh(x * 2.2);
            }
            shaper.curve = curve;

            this.engineGain = this.ctx.createGain();
            this.engineGain.gain.value = 0.22;

            // Audible 6-cylinder diesel harmonics (58Hz + 87Hz + 29Hz sub)
            this.cylOsc1 = this.ctx.createOscillator();
            this.cylOsc1.type = 'sawtooth';
            this.cylOsc1.frequency.value = 56;
            const g1 = this.ctx.createGain();
            g1.gain.value = 0.55;
            this.cylOsc1.connect(g1); g1.connect(shaper);

            this.cylOsc2 = this.ctx.createOscillator();
            this.cylOsc2.type = 'triangle';
            this.cylOsc2.frequency.value = 84;
            const g2 = this.ctx.createGain();
            g2.gain.value = 0.45;
            this.cylOsc2.connect(g2); g2.connect(shaper);

            this.subOsc = this.ctx.createOscillator();
            this.subOsc.type = 'sine';
            this.subOsc.frequency.value = 42;
            const gSub = this.ctx.createGain();
            gSub.gain.value = 0.65;
            this.subOsc.connect(gSub); gSub.connect(this.engineFilter);

            shaper.connect(this.engineFilter);

            // Diesel cylinder firing pulse LFO (authentic rhythmic "gır-gır-gır" diesel idle!)
            this.chugLfo = this.ctx.createOscillator();
            this.chugLfo.type = 'sine';
            this.chugLfo.frequency.value = 14.5;
            this.chugGain = this.ctx.createGain();
            this.chugGain.gain.value = 58;
            this.chugLfo.connect(this.chugGain);
            this.chugGain.connect(this.engineFilter.frequency);

            this.engineFilter.connect(this.engineGain);
            this.engineGain.connect(this.masterGain);

            // Deep exhaust rumble noise (brown noise bandpass 110–300Hz)
            this.exhaustNoise = this.ctx.createBufferSource();
            this.exhaustNoise.buffer = this.brownBuffer;
            this.exhaustNoise.loop = true;

            this.exhaustFilter = this.ctx.createBiquadFilter();
            this.exhaustFilter.type = 'bandpass';
            this.exhaustFilter.frequency.value = 180;
            this.exhaustFilter.Q.value = 1.1;

            this.exhaustGain = this.ctx.createGain();
            this.exhaustGain.gain.value = 0.14;

            this.exhaustNoise.connect(this.exhaustFilter);
            this.exhaustFilter.connect(this.exhaustGain);
            this.exhaustGain.connect(this.masterGain);

            // Road / Tire Rolling Hum (scales smoothly with vehicle speed!)
            this.roadNoise = this.ctx.createBufferSource();
            this.roadNoise.buffer = this.brownBuffer;
            this.roadNoise.loop = true;
            const rFilter = this.ctx.createBiquadFilter();
            rFilter.type = 'bandpass'; rFilter.frequency.value = 340; rFilter.Q.value = 0.7;
            this.roadGain = this.ctx.createGain();
            this.roadGain.gain.value = 0.0;
            this.roadNoise.connect(rFilter); rFilter.connect(this.roadGain); this.roadGain.connect(this.masterGain);

            // Subtle ambient city wind bed so idle moments feel alive
            const ambSrc = this.ctx.createBufferSource();
            ambSrc.buffer = this.brownBuffer; ambSrc.loop = true;
            const ambF = this.ctx.createBiquadFilter();
            ambF.type = 'lowpass'; ambF.frequency.value = 180;
            this.ambientGain = this.ctx.createGain();
            this.ambientGain.gain.value = 0.032;
            ambSrc.connect(ambF); ambF.connect(this.ambientGain); this.ambientGain.connect(this.masterGain);

            // Road Sweeper vacuum suction & bristle brushing loop
            this.sweeperNoise = this.ctx.createBufferSource();
            this.sweeperNoise.buffer = this.whiteBuffer;
            this.sweeperNoise.loop = true;
            const swF = this.ctx.createBiquadFilter();
            swF.type = 'bandpass'; swF.frequency.value = 620; swF.Q.value = 1.2;
            this.sweeperGain = this.ctx.createGain();
            this.sweeperGain.gain.value = 0.0;
            this.sweeperNoise.connect(swF); swF.connect(this.sweeperGain); this.sweeperGain.connect(this.masterGain);

            this.cylOsc1.start();
            this.cylOsc2.start();
            this.subOsc.start();
            this.chugLfo.start();
            this.exhaustNoise.start();
            this.roadNoise.start();
            ambSrc.start();
            this.sweeperNoise.start();
        } catch (e) {}
    }

    setMuted(m) {
        this.muted = m;
        if (this.masterGain && this.ctx) {
            this.masterGain.gain.setTargetAtTime(m ? 0 : (this.masterVolume !== undefined ? this.masterVolume : 1.0), this.ctx.currentTime, 0.06);
        }
    }

    setMasterVolume(vol) {
        this.masterVolume = Math.max(0, Math.min(1, vol));
        if (this.masterGain && this.ctx && !this.muted) {
            this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.05);
        }
    }

    updateEngine(kmh, throttle, braking) {
        if (!this.ctx || !this.started || this.muted) return;
        const now = this.ctx.currentTime;
        const absKmh = Math.abs(kmh);
        let gearRatio = 0;
        if (absKmh < 12) gearRatio = absKmh / 12;
        else if (absKmh < 24) gearRatio = 0.35 + ((absKmh - 12) / 12) * 0.65;
        else if (absKmh < 36) gearRatio = 0.42 + ((absKmh - 24) / 12) * 0.58;
        else gearRatio = Math.min(1, 0.48 + ((absKmh - 36) / 12) * 0.52);

        const targetRpm = Math.min(1, gearRatio * 0.82 + (throttle ? 0.22 : 0));
        this.smoothRpm += (targetRpm - this.smoothRpm) * 0.10;

        const baseF = 54 + this.smoothRpm * 64; // 54Hz idle -> 118Hz under load (punchy & deep!)
        const chugF = 14 + this.smoothRpm * 16;
        const cutoff = 210 + this.smoothRpm * 290 + (throttle ? 110 : 0);

        this.cylOsc1.frequency.setTargetAtTime(baseF, now, 0.05);
        this.cylOsc2.frequency.setTargetAtTime(baseF * 1.5, now, 0.05);
        this.subOsc.frequency.setTargetAtTime(baseF * 0.75, now, 0.05);
        this.chugLfo.frequency.setTargetAtTime(chugF, now, 0.05);
        this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.06);
        this.engineGain.gain.setTargetAtTime(0.18 + this.smoothRpm * 0.12 + (throttle ? 0.08 : 0), now, 0.07);
        this.exhaustFilter.frequency.setTargetAtTime(165 + this.smoothRpm * 185, now, 0.07);
        this.exhaustGain.gain.setTargetAtTime(0.12 + this.smoothRpm * 0.14 + (throttle ? 0.10 : 0), now, 0.07);
        if (this.roadGain) {
            const roadVol = Math.min(0.18, Math.max(0, (absKmh - 2) / 42) * 0.18);
            this.roadGain.gain.setTargetAtTime(roadVol, now, 0.08);
        }

        if (this.wasBraking && !braking && absKmh > 1.5) {
            this.playAirBrake();
        }
        this.wasBraking = !!braking;
    }

    updateSweeperAudio(active, speedMs) {
        if (!this.ctx || !this.started || !this.sweeperGain || this.muted) return;
        const target = active ? (0.07 + Math.min(0.08, speedMs * 0.01)) : 0.0;
        this.sweeperGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }

    playBlinkerTick(isOn) {
        if (!this.ctx || !this.started || this.muted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(isOn ? 920 : 680, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.024);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.055, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + 0.032);
    }

    playLeafSweep() {
        if (!this.ctx || !this.started || this.muted || !this.whiteBuffer) return;
        const nowMs = performance.now();
        if (nowMs - this.lastLeafMs < 90) return;
        this.lastLeafMs = nowMs;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = 1850; f.Q.value = 1.6;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        src.connect(f); f.connect(g); g.connect(this.masterGain);
        src.start(now); src.stop(now + 0.10);
    }

    playImpact(intensity = 0.6) {
        if (!this.ctx || this.muted) return;
        const nowMs = performance.now();
        if (nowMs - this.lastImpact < 220) return;
        this.lastImpact = nowMs;
        const now = this.ctx.currentTime;
        const clamped = Math.max(0.25, Math.min(1.0, intensity));
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(115, now);
        osc.frequency.exponentialRampToValueAtTime(32, now + 0.24);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.36 * clamped, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + 0.28);
    }

    playAirBrake() {
        if (!this.ctx || this.muted || !this.whiteBuffer) return;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 1.4;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        src.connect(f); f.connect(g); g.connect(this.masterGain);
        src.start(now); src.stop(now + 0.38);
    }

    playGearShift() {
        if (!this.ctx || this.muted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(62, now + 0.07);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.12, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + 0.09);
        this.playAirBrake();
    }

    startHorn() {
        this.unlock();
        if (!this.ctx || this.muted || this.hornNodes) return;
        const now = this.ctx.currentTime;
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 1350;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.22, now + 0.03);
        const oscs = [176, 222].map(freq => {
            const o = this.ctx.createOscillator();
            o.type = 'sawtooth';
            o.frequency.value = freq;
            o.connect(f);
            o.start(now);
            return o;
        });
        f.connect(g); g.connect(this.masterGain);
        this.hornNodes = { oscs, g };
    }

    stopHorn() {
        if (!this.hornNodes || !this.ctx) return;
        const now = this.ctx.currentTime;
        const { oscs, g } = this.hornNodes;
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0.0001, now, 0.04);
        oscs.forEach(o => { try { o.stop(now + 0.16); } catch (e) {} });
        this.hornNodes = null;
    }

    playHorn() {
        this.startHorn();
        setTimeout(() => this.stopHorn(), 420);
    }

    playReverseBeep(nowMs) {
        if (!this.ctx || this.muted || nowMs - this.lastBeep < 650) return;
        this.lastBeep = nowMs;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine'; osc.frequency.value = 1040;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.08, now + 0.015);
        g.gain.setValueAtTime(0.08, now + 0.18);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + 0.24);
    }

    playHydraulic(dur = 1.4, f1 = 110, f2 = 165) {
        if (!this.ctx || this.muted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f1, now);
        osc.frequency.linearRampToValueAtTime(f2, now + dur * 0.5);
        osc.frequency.linearRampToValueAtTime(f1 * 0.9, now + dur);
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 1.8;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.15);
        g.gain.setValueAtTime(0.10, now + dur - 0.18);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(f); f.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + dur + 0.05);
    }

    playMetalLatch() {
        if (!this.ctx || this.muted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(540, now);
        osc.frequency.exponentialRampToValueAtTime(120, now + 0.12);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + 0.15);
    }

    playBinRoll(dur = 1.2) {
        if (!this.ctx || this.muted || !this.brownBuffer) return;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.brownBuffer; src.loop = true;
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 260;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.16, now + 0.1);
        g.gain.setValueAtTime(0.14, now + dur - 0.15);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(f); f.connect(g); g.connect(this.masterGain);
        src.start(now); src.stop(now + dur + 0.05);
    }

    playGateMotor(dur = 1.6) {
        if (!this.ctx || this.muted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(75, now);
        osc.frequency.linearRampToValueAtTime(92, now + dur * 0.4);
        osc.frequency.linearRampToValueAtTime(72, now + dur);
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 260;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.12, now + 0.12);
        g.gain.setValueAtTime(0.11, now + dur - 0.2);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(f); f.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + dur + 0.05);
    }

    playTrashRustle(dur = 0.8) {
        this.playLoudTrashDump(dur);
    }

    // LOUD, heavy cascading garbage dump & metal hopper bang!
    playLoudTrashDump(dur = 2.6) {
        this.unlock();
        if (!this.ctx || this.muted || !this.brownBuffer || !this.whiteBuffer) return;
        const now = this.ctx.currentTime;

        // 1. Heavy metallic hopper slam at start
        const slam = this.ctx.createOscillator();
        slam.type = 'sawtooth';
        slam.frequency.setValueAtTime(145, now);
        slam.frequency.exponentialRampToValueAtTime(38, now + 0.28);
        const slamG = this.ctx.createGain();
        slamG.gain.setValueAtTime(0.45, now);
        slamG.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
        slam.connect(slamG); slamG.connect(this.masterGain);
        slam.start(now); slam.stop(now + 0.32);

        // 2. Loud low-mid cascading garbage avalanche rumble
        const lowSrc = this.ctx.createBufferSource();
        lowSrc.buffer = this.brownBuffer; lowSrc.loop = true;
        const lowF = this.ctx.createBiquadFilter();
        lowF.type = 'lowpass'; lowF.frequency.value = 480;
        const lowG = this.ctx.createGain();
        lowG.gain.setValueAtTime(0.001, now);
        lowG.gain.linearRampToValueAtTime(0.58, now + 0.12);
        lowG.gain.setValueAtTime(0.50, now + Math.max(0.2, dur - 0.45));
        lowG.gain.exponentialRampToValueAtTime(0.001, now + dur);
        lowSrc.connect(lowF); lowF.connect(lowG); lowG.connect(this.masterGain);
        lowSrc.start(now); lowSrc.stop(now + dur + 0.06);

        // 3. Loud crashing plastic/cardboard/debris cascade
        const hiSrc = this.ctx.createBufferSource();
        hiSrc.buffer = this.whiteBuffer; hiSrc.loop = true;
        const hiF = this.ctx.createBiquadFilter();
        hiF.type = 'bandpass'; hiF.frequency.value = 1150; hiF.Q.value = 0.6;
        const hiG = this.ctx.createGain();
        hiG.gain.setValueAtTime(0.001, now);
        hiG.gain.linearRampToValueAtTime(0.38, now + 0.10);
        hiG.gain.exponentialRampToValueAtTime(0.001, now + dur);
        hiSrc.connect(hiF); hiF.connect(hiG); hiG.connect(this.masterGain);
        hiSrc.start(now); hiSrc.stop(now + dur + 0.06);

        // 4. Multiple loud metallic bin clangs & bottle crashes
        const clanks = Math.max(6, Math.floor(dur * 6));
        for (let i = 0; i < clanks; i++) {
            const t0 = now + 0.06 + Math.random() * Math.max(0.2, dur - 0.25);
            const osc = this.ctx.createOscillator();
            osc.type = i % 2 === 0 ? 'triangle' : 'sawtooth';
            const fStart = i % 3 === 0 ? (680 + Math.random() * 900) : (160 + Math.random() * 240);
            osc.frequency.setValueAtTime(fStart, t0);
            osc.frequency.exponentialRampToValueAtTime(fStart * 0.42, t0 + 0.18);
            const cg = this.ctx.createGain();
            cg.gain.setValueAtTime(0.22 + Math.random() * 0.12, t0);
            cg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.20);
            osc.connect(cg); cg.connect(this.masterGain);
            osc.start(t0); osc.stop(t0 + 0.22);
        }
    }

    playHeavyThud() {
        if (!this.ctx || this.muted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(98, now);
        osc.frequency.exponentialRampToValueAtTime(30, now + 0.30);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.38, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + 0.34);
    }

    playCrunch() {
        if (!this.ctx || this.muted || !this.whiteBuffer) return;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.setValueAtTime(1400, now);
        f.frequency.exponentialRampToValueAtTime(260, now + 0.65);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.28, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
        src.connect(f); f.connect(g); g.connect(this.masterGain);
        src.start(now); src.stop(now + 0.70);
    }

    updateWeatherAudio(weatherMode) {
        if (!this.ctx || !this.whiteBuffer || !this.brownBuffer) return;
        const now = this.ctx.currentTime;
        if (!this.weatherGain) {
            const src = this.ctx.createBufferSource();
            src.buffer = this.whiteBuffer;
            src.loop = true;
            this.weatherFilter = this.ctx.createBiquadFilter();
            this.weatherFilter.type = 'bandpass';
            this.weatherFilter.frequency.value = 1800;
            this.weatherFilter.Q.value = 0.55;
            this.weatherGain = this.ctx.createGain();
            this.weatherGain.gain.value = 0.0001;
            src.connect(this.weatherFilter);
            this.weatherFilter.connect(this.weatherGain);
            this.weatherGain.connect(this.masterGain);
            src.start(now);
            this.weatherSrc = src;
        }
        if (this.muted || weatherMode === 0) {
            this.weatherGain.gain.setTargetAtTime(0.0001, now, 0.25);
        } else if (weatherMode === 1) {
            // Crisp falling rain patter
            this.weatherFilter.frequency.setTargetAtTime(1950, now, 0.2);
            this.weatherFilter.Q.setTargetAtTime(0.45, now, 0.2);
            this.weatherGain.gain.setTargetAtTime(0.095, now, 0.3);
        } else {
            // Soft winter snow wind
            this.weatherFilter.frequency.setTargetAtTime(420, now, 0.25);
            this.weatherFilter.Q.setTargetAtTime(1.1, now, 0.2);
            this.weatherGain.gain.setTargetAtTime(0.055, now, 0.35);
        }
    }

    playFuelPump() {
        if (!this.ctx || this.muted || !this.brownBuffer) return;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.brownBuffer; src.loop = true;
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 1.6;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.12);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        src.connect(f); f.connect(g); g.connect(this.masterGain);
        src.start(now); src.stop(now + 0.44);
    }
}

const audio = new DieselTruckAudio();
