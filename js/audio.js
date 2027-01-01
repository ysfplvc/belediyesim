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
        this.engineFilter2 = null;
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
        this.smoothThrottle = 0;
        this.smoothPtoLoad = 0;
        this.ptoLoadTarget = 0;
        this.smoothKmh = 0;
        this.virtualGear = 1;
        this._lastEngineTime = 0;
        this._dumpBusyUntil = 0;
        this._crunchBusyUntil = 0;
        this._hydraulicBusyUntil = 0;
        this.wasBraking = false;
        this._lastWiperSfxMs = 0;
        this.cabFilter = null;
        this.echoSend = null;
        this.echoDelay = null;
        this.echoFeedback = null;
        this.wetSprayGain = null;
        this.snowCrunchGain = null;
        this.streamWaterGain = null;
        this.cricketGain = null;
        this._hornStageTimer = null;
        this._hornHeld = false;
        this._lastParkBeepMs = 0;
        this._lastRailClackMs = 0;
        this._lastBumpSfxMs = 0;
        this._lastGullMs = 0;
        this._cricketTimer = 0;
        this.washGain = null;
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
            this.masterGain.gain.value = this.muted ? 0 : (this.masterVolume !== undefined ? this.masterVolume : 1.0);
            // Soft bus compressor keeps diesel engine, hydraulics & dump foley balanced without clipping!
            this.compressor = this.ctx.createDynamicsCompressor();
            this.compressor.threshold.value = -14;
            this.compressor.knee.value = 18;
            this.compressor.ratio.value = 4;
            this.compressor.attack.value = 0.008;
            this.compressor.release.value = 0.18;
            this.masterGain.connect(this.compressor);
            this.compressor.connect(this.ctx.destination);

            // Kabin disi sesler bu filtreden gecer: kokpitte cam kapaliyken boguk, cam acik/dis kamerada net!
            this.cabFilter = this.ctx.createBiquadFilter();
            this.cabFilter.type = 'lowpass';
            this.cabFilter.frequency.value = 16000;
            this.cabFilter.Q.value = 0.65;
            this.cabFilter.connect(this.masterGain);

            // Hangar / kopru / tunel icin hafif akustik yanki (0 GPU yuku)
            this.echoSend = this.ctx.createGain();
            this.echoSend.gain.value = 0.0001;
            this.echoDelay = this.ctx.createDelay(0.5);
            this.echoDelay.delayTime.value = 0.145;
            const echoLP = this.ctx.createBiquadFilter();
            echoLP.type = 'lowpass';
            echoLP.frequency.value = 1350;
            this.echoFeedback = this.ctx.createGain();
            this.echoFeedback.gain.value = 0.28;
            this.cabFilter.connect(this.echoSend);
            this.echoSend.connect(this.echoDelay);
            this.echoDelay.connect(echoLP);
            echoLP.connect(this.echoFeedback);
            this.echoFeedback.connect(this.echoDelay);
            echoLP.connect(this.masterGain);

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

            // 2-stage lowpass cascade (-24dB/oct): kills harsh upper buzz, keeps deep calm diesel growl
            this.engineFilter.frequency.value = 185;
            this.engineFilter.Q.value = 1.15;

            this.engineFilter2 = this.ctx.createBiquadFilter();
            this.engineFilter2.type = 'lowpass';
            this.engineFilter2.frequency.value = 250;
            this.engineFilter2.Q.value = 0.85;

            this.engineFilter.connect(this.engineFilter2);
            this.engineFilter2.connect(this.engineGain);
            this.engineGain.connect(this.cabFilter);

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
            this.exhaustGain.connect(this.cabFilter);

            // Road / Tire Rolling Hum (scales smoothly with vehicle speed!)
            this.roadNoise = this.ctx.createBufferSource();
            this.roadNoise.buffer = this.brownBuffer;
            this.roadNoise.loop = true;
            const rFilter = this.ctx.createBiquadFilter();
            rFilter.type = 'bandpass'; rFilter.frequency.value = 340; rFilter.Q.value = 0.7;
            this.roadGain = this.ctx.createGain();
            this.roadGain.gain.value = 0.0;
            this.roadNoise.connect(rFilter); rFilter.connect(this.roadGain); this.roadGain.connect(this.cabFilter);

            // Subtle ambient city wind bed so idle moments feel alive
            const ambSrc = this.ctx.createBufferSource();
            ambSrc.buffer = this.brownBuffer; ambSrc.loop = true;
            const ambF = this.ctx.createBiquadFilter();
            ambF.type = 'lowpass'; ambF.frequency.value = 180;
            this.ambientGain = this.ctx.createGain();
            this.ambientGain.gain.value = 0.032;
            ambSrc.connect(ambF); ambF.connect(this.ambientGain); this.ambientGain.connect(this.cabFilter);

            // Road Sweeper vacuum suction & bristle brushing loop
            this.sweeperNoise = this.ctx.createBufferSource();
            this.sweeperNoise.buffer = this.whiteBuffer;
            this.sweeperNoise.loop = true;
            const swF = this.ctx.createBiquadFilter();
            swF.type = 'bandpass'; swF.frequency.value = 620; swF.Q.value = 1.2;
            this.sweeperGain = this.ctx.createGain();
            this.sweeperGain.gain.value = 0.0;
            this.sweeperNoise.connect(swF); swF.connect(this.sweeperGain); this.sweeperGain.connect(this.cabFilter);

            this.cylOsc1.start();
            this.cylOsc2.start();
            this.subOsc.start();
            this.chugLfo.start();
            this.exhaustNoise.start();
            this.roadNoise.start();
            ambSrc.start();
            this.sweeperNoise.start();

            // Islak asfalt su sicrama ugultusu
            const wetSrc = this.ctx.createBufferSource();
            wetSrc.buffer = this.whiteBuffer; wetSrc.loop = true;
            const wetF = this.ctx.createBiquadFilter();
            wetF.type = 'bandpass'; wetF.frequency.value = 1480; wetF.Q.value = 0.65;
            this.wetSprayGain = this.ctx.createGain();
            this.wetSprayGain.gain.value = 0.0001;
            wetSrc.connect(wetF); wetF.connect(this.wetSprayGain); this.wetSprayGain.connect(this.cabFilter);
            wetSrc.start();

            // Karda ezilen kar kitirtisi
            const snowSrc = this.ctx.createBufferSource();
            snowSrc.buffer = this.whiteBuffer; snowSrc.loop = true;
            const snowF = this.ctx.createBiquadFilter();
            snowF.type = 'bandpass'; snowF.frequency.value = 690; snowF.Q.value = 1.45;
            this.snowCrunchGain = this.ctx.createGain();
            this.snowCrunchGain.gain.value = 0.0001;
            snowSrc.connect(snowF); snowF.connect(this.snowCrunchGain); this.snowCrunchGain.connect(this.cabFilter);
            snowSrc.start();

            // Dere suyu akis sesi (x = -48 yakininda duyulur, karda donunca susar)
            const strSrc = this.ctx.createBufferSource();
            strSrc.buffer = this.brownBuffer; strSrc.loop = true;
            const strF = this.ctx.createBiquadFilter();
            strF.type = 'bandpass'; strF.frequency.value = 480; strF.Q.value = 0.55;
            this.streamWaterGain = this.ctx.createGain();
            this.streamWaterGain.gain.value = 0.0001;
            strSrc.connect(strF); strF.connect(this.streamWaterGain); this.streamWaterGain.connect(this.cabFilter);
            strSrc.start();

            // Yikama istasyonu tazyikli su sesi (0 GPU yuku)
            const washSrc = this.ctx.createBufferSource();
            washSrc.buffer = this.whiteBuffer; washSrc.loop = true;
            const washF = this.ctx.createBiquadFilter();
            washF.type = 'bandpass'; washF.frequency.value = 2150; washF.Q.value = 0.75;
            this.washGain = this.ctx.createGain();
            this.washGain.gain.value = 0.0001;
            washSrc.connect(washF); washF.connect(this.washGain); this.washGain.connect(this.cabFilter);
            washSrc.start();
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

    setPtoLoad(load = 0) {
        this.ptoLoadTarget = Math.max(0, Math.min(1, load));
    }

    playAutoShiftTick(isUpshift = true) {
        if (!this.ctx || !this.started || this.muted || !this.whiteBuffer) return;
        const now = this.ctx.currentTime;
        // Subtle pneumatic heavy-truck gearbox breath (non-intrusive, crisp gear feel)
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = isUpshift ? 950 : 620;
        f.Q.value = 1.6;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(isUpshift ? 0.045 : 0.032, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        src.connect(f); f.connect(g); g.connect(this.masterGain);
        src.start(now, Math.random() * 0.5, 0.13);
    }

    updateEngine(kmh, throttle, braking, ptoLoad, physData) {
        if (!this.ctx || !this.started || this.muted) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        const now = this.ctx.currentTime;
        const dt = this._lastEngineTime > 0 ? Math.max(0.004, Math.min(0.05, now - this._lastEngineTime)) : 0.016;
        this._lastEngineTime = now;

        const rawKmh = Math.abs(kmh);
        this.smoothKmh += (rawKmh - this.smoothKmh) * (1 - Math.exp(-dt * 9.0));

        const shiftDip = !!(physData && physData.shiftDip);
        const inCockpit = !!(physData && physData.inCockpit);

        const tTarget = (throttle && !shiftDip) ? 1.0 : 0.0;
        const tRate = shiftDip ? 16.0 : (tTarget > this.smoothThrottle ? 5.8 : 4.6);
        this.smoothThrottle += (tTarget - this.smoothThrottle) * (1 - Math.exp(-dt * tRate));

        const pTarget = (typeof ptoLoad === 'number') ? Math.max(0, Math.min(1, ptoLoad)) : this.ptoLoadTarget;
        this.smoothPtoLoad += (pTarget - this.smoothPtoLoad) * (1 - Math.exp(-dt * 3.8));

        // Drive RPM directly from real 6-speed physics gearbox (with clean fallback if physData omitted)
        let targetRpm;
        if (physData && typeof physData.rpmNorm === 'number') {
            targetRpm = Math.max(physData.rpmNorm, this.smoothPtoLoad * 0.44);
        } else {
            targetRpm = Math.max(Math.min(1, this.smoothKmh / 48) * 0.55 + this.smoothThrottle * 0.18, this.smoothPtoLoad * 0.44);
        }
        targetRpm = Math.max(0, Math.min(1, targetRpm));

        // Fast downward tracking during upshifts so every D1->D2->D3->D4 drop is clearly audible!
        const rpmRate = shiftDip ? 14.0 : (targetRpm > this.smoothRpm ? 6.5 : 8.5);
        this.smoothRpm += (targetRpm - this.smoothRpm) * (1 - Math.exp(-dt * rpmRate));

        // Calm, deep muffled heavy diesel curve (~700..2050 RPM ceiling — NEVER shrill)
        const baseF = 43 + this.smoothRpm * 43; // 43 Hz idle -> 86 Hz max cap
        const chugF = 11.2 + this.smoothRpm * 14.5;
        const cockpitCut = inCockpit ? -52 : 0;
        const shiftCut = shiftDip ? -75 : 0;
        const cutoff1 = Math.max(130, 175 + this.smoothRpm * 155 + this.smoothThrottle * 75 + this.smoothPtoLoad * 45 + cockpitCut + shiftCut);
        const cutoff2 = Math.max(165, cutoff1 * 1.24);

        const dumpDuck = now < this._dumpBusyUntil ? 0.68 : 1.0;
        const cabGain = inCockpit ? 0.84 : 1.0;
        const tau = shiftDip ? 0.032 : 0.06;

        this.cylOsc1.frequency.setTargetAtTime(baseF, now, tau);
        this.cylOsc2.frequency.setTargetAtTime(baseF * 1.5, now, tau);
        this.subOsc.frequency.setTargetAtTime(baseF * 0.67, now, tau);
        this.chugLfo.frequency.setTargetAtTime(chugF, now, 0.065);
        // Stronger rhythmic chug at idle/low RPM, smoother deep thrum at cruise
        if (this.chugGain) {
            this.chugGain.gain.setTargetAtTime(52 - this.smoothRpm * 18, now, 0.08);
        }
        this.engineFilter.frequency.setTargetAtTime(cutoff1, now, tau);
        if (this.engineFilter2) {
            this.engineFilter2.frequency.setTargetAtTime(cutoff2, now, tau);
        }
        this.engineGain.gain.setTargetAtTime(
            (0.17 + this.smoothRpm * 0.095 + this.smoothThrottle * 0.065 + this.smoothPtoLoad * 0.035) * dumpDuck * cabGain,
            now, 0.075
        );
        this.exhaustFilter.frequency.setTargetAtTime(130 + this.smoothRpm * 125 + (inCockpit ? -25 : 0), now, 0.08);
        this.exhaustGain.gain.setTargetAtTime(
            (0.10 + this.smoothRpm * 0.11 + this.smoothThrottle * 0.08) * dumpDuck * cabGain,
            now, 0.075
        );
        if (this.roadGain) {
            const roadVol = Math.min(0.16, Math.max(0, (this.smoothKmh - 3) / 48) * 0.16) * (inCockpit ? 0.78 : 1.0);
            this.roadGain.gain.setTargetAtTime(roadVol, now, 0.10);
        }

        if (this.wasBraking && !braking && this.smoothKmh > 2.2) {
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
        if (!this.ctx || this.muted || this._hornHeld) return;
        this._hornHeld = true;
        const now = this.ctx.currentTime;
        const out = this.cabFilter || this.masterGain;

        // 1. Kademe: Kisa basista net sehir ici kornasi (392Hz + 494Hz)
        const f1 = this.ctx.createBiquadFilter();
        f1.type = 'lowpass'; f1.frequency.value = 1850;
        const g1 = this.ctx.createGain();
        g1.gain.setValueAtTime(0.001, now);
        g1.gain.linearRampToValueAtTime(0.18, now + 0.025);
        const cityOscs = [392, 494].map(freq => {
            const o = this.ctx.createOscillator();
            o.type = 'sawtooth'; o.frequency.value = freq;
            o.connect(f1); o.start(now);
            return o;
        });
        f1.connect(g1); g1.connect(out);
        this.hornNodes = { oscs: cityOscs, g: g1, stage: 1 };

        // 2. Kademe: 260 ms basili tutulursa derin havali kamyon kornasina gecer!
        if (this._hornStageTimer) clearTimeout(this._hornStageTimer);
        this._hornStageTimer = setTimeout(() => {
            if (!this._hornHeld || !this.ctx || this.muted) return;
            const t = this.ctx.currentTime;
            if (this.hornNodes && this.hornNodes.stage === 1) {
                const prev = this.hornNodes;
                prev.g.gain.cancelScheduledValues(t);
                prev.g.gain.setTargetAtTime(0.0001, t, 0.035);
                prev.oscs.forEach(o => { try { o.stop(t + 0.14); } catch (e) {} });
            }
            const f2 = this.ctx.createBiquadFilter();
            f2.type = 'lowpass'; f2.frequency.value = 1280;
            const g2 = this.ctx.createGain();
            g2.gain.setValueAtTime(0.001, t);
            g2.gain.linearRampToValueAtTime(0.26, t + 0.055);
            const airOscs = [156, 196, 312].map((freq, idx) => {
                const o = this.ctx.createOscillator();
                o.type = idx === 2 ? 'triangle' : 'sawtooth';
                o.frequency.value = freq;
                o.connect(f2); o.start(t);
                return o;
            });
            f2.connect(g2); g2.connect(out);
            this.hornNodes = { oscs: airOscs, g: g2, stage: 2 };
        }, 260);
    }

    stopHorn() {
        this._hornHeld = false;
        if (this._hornStageTimer) { clearTimeout(this._hornStageTimer); this._hornStageTimer = null; }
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
        if (now < this._hydraulicBusyUntil) return;
        this._hydraulicBusyUntil = now + Math.min(dur * 0.75, 1.2);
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
        this.playBinEmptySound(dur);
    }

    // Crisp 1100L container-into-hopper pouring foley (non-overlapping lock!)
    playBinEmptySound(dur = 0.95) {
        this.unlock();
        if (!this.ctx || this.muted || !this.whiteBuffer) return;
        const now = this.ctx.currentTime;
        if (now < this._dumpBusyUntil) return;
        this._dumpBusyUntil = now + dur;

        // 1. Hollow steel lid flip + bin rim clack
        const lid = this.ctx.createOscillator();
        lid.type = 'triangle';
        lid.frequency.setValueAtTime(340, now);
        lid.frequency.exponentialRampToValueAtTime(110, now + 0.11);
        const lidG = this.ctx.createGain();
        lidG.gain.setValueAtTime(0.24, now);
        lidG.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        lid.connect(lidG); lidG.connect(this.masterGain);
        lid.start(now); lid.stop(now + 0.15);

        // 2. Staggered 5-6 garbage bags tumbling into rear steel hopper
        const drops = 5;
        for (let i = 0; i < drops; i++) {
            const t0 = now + 0.08 + (i / drops) * (dur - 0.18) + (Math.random() - 0.5) * 0.04;
            const o = this.ctx.createOscillator();
            o.type = 'triangle';
            o.frequency.setValueAtTime(125 + Math.random() * 45, t0);
            o.frequency.exponentialRampToValueAtTime(38, t0 + 0.12);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.001, t0);
            g.gain.linearRampToValueAtTime(0.22, t0 + 0.01);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
            o.connect(g); g.connect(this.masterGain);
            o.start(t0); o.stop(t0 + 0.16);

            const src = this.ctx.createBufferSource();
            src.buffer = this.whiteBuffer;
            const bp = this.ctx.createBiquadFilter();
            bp.type = 'bandpass'; bp.frequency.value = 900 + Math.random() * 750; bp.Q.value = 1.8;
            const cg = this.ctx.createGain();
            cg.gain.setValueAtTime(0.001, t0);
            cg.gain.linearRampToValueAtTime(0.13, t0 + 0.012);
            cg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.10);
            src.connect(bp); bp.connect(cg); cg.connect(this.masterGain);
            src.start(t0, Math.random() * 1.0, 0.12);
        }
    }

    // Realistic multi-stage mechanical garbage dump foley (ZERO continuous static hiss + overlap lock!)
    playLoudTrashDump(dur = 2.6) {
        this.unlock();
        if (!this.ctx || this.muted || !this.brownBuffer || !this.whiteBuffer) return;
        const now = this.ctx.currentTime;
        if (now < this._dumpBusyUntil) return;
        this._dumpBusyUntil = now + dur;

        const playThud = (t0, fStart, fEnd, gainVal, qDur) => {
            const osc = this.ctx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(fStart, t0);
            osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + qDur);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.001, t0);
            g.gain.linearRampToValueAtTime(gainVal, t0 + 0.012);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + qDur + 0.04);
            osc.connect(g); g.connect(this.masterGain);
            osc.start(t0); osc.stop(t0 + qDur + 0.06);
        };

        const playMetallicKnock = (t0, baseFreq, amp) => {
            // Hollow steel container ring (two detuned resonant partials)
            [1.0, 1.47].forEach((mult, idx) => {
                const o = this.ctx.createOscillator();
                o.type = idx === 0 ? 'triangle' : 'square';
                o.frequency.setValueAtTime(baseFreq * mult, t0);
                o.frequency.exponentialRampToValueAtTime(baseFreq * mult * 0.72, t0 + 0.14);
                const bp = this.ctx.createBiquadFilter();
                bp.type = 'bandpass'; bp.frequency.value = baseFreq * mult * 1.1; bp.Q.value = 5.5;
                const g = this.ctx.createGain();
                g.gain.setValueAtTime(amp * (idx === 0 ? 0.8 : 0.3), t0);
                g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
                o.connect(bp); bp.connect(g); g.connect(this.masterGain);
                o.start(t0); o.stop(t0 + 0.20);
            });
        };

        const playShortCrunch = (t0, cFreq, cDur, cAmp) => {
            const src = this.ctx.createBufferSource();
            src.buffer = this.whiteBuffer;
            const bp = this.ctx.createBiquadFilter();
            bp.type = 'bandpass'; bp.frequency.value = cFreq; bp.Q.value = 1.6;
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.001, t0);
            g.gain.linearRampToValueAtTime(cAmp, t0 + 0.015);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + cDur);
            src.connect(bp); bp.connect(g); g.connect(this.masterGain);
            src.start(t0, Math.random() * 1.0, cDur + 0.03);
        };

        // 1. Heavy steel container lid slam + latch knock
        playThud(now, 138, 36, 0.44, 0.22);
        playMetallicKnock(now + 0.01, 310, 0.28);
        playMetallicKnock(now + 0.11, 245, 0.20);

        // 2. Irregular cascading heavy trash bags thumping into hollow steel hopper
        const bagDrops = Math.max(7, Math.floor(dur * 4.5));
        for (let i = 0; i < bagDrops; i++) {
            const tDrop = now + 0.16 + (i / bagDrops) * Math.max(0.5, dur - 0.55) + (Math.random() - 0.5) * 0.10;
            const heavy = i % 2 === 0;
            playThud(tDrop, heavy ? 112 + Math.random() * 32 : 165 + Math.random() * 55, 34, heavy ? 0.30 : 0.18, heavy ? 0.16 : 0.10);
            playShortCrunch(tDrop + 0.01, 680 + Math.random() * 900, 0.09 + Math.random() * 0.09, 0.14 + Math.random() * 0.09);
            if (Math.random() < 0.48) {
                playMetallicKnock(tDrop + 0.02, 420 + Math.random() * 560, 0.14 + Math.random() * 0.08);
            }
        }

        // 3. Final hydraulic shake & deep steel hopper thud
        const tEnd = now + Math.max(0.45, dur - 0.28);
        playMetallicKnock(tEnd, 200, 0.26);
        playThud(tEnd + 0.04, 96, 28, 0.36, 0.26);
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
        if (now < this._crunchBusyUntil) return;
        this._crunchBusyUntil = now + 0.72;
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

    updateWeatherAudio(weatherMode, rainInt, snowInt) {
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
            this.weatherGain.connect(this.cabFilter || this.masterGain);
            src.start(now);
            this.weatherSrc = src;
        }
        const rI = (typeof rainInt === 'number') ? rainInt : (weatherMode === 1 ? 1.0 : 0.0);
        const sI = (typeof snowInt === 'number') ? snowInt : (weatherMode === 2 ? 1.0 : 0.0);
        if (this.muted || (rI < 0.01 && sI < 0.01)) {
            this.weatherGain.gain.setTargetAtTime(0.0001, now, 0.35);
        } else if (rI >= sI) {
            // Şiddete göre yumuşak çiseleme -> sağanak yağmur
            this.weatherFilter.frequency.setTargetAtTime(1450 + rI * 550, now, 0.25);
            this.weatherFilter.Q.setTargetAtTime(0.48, now, 0.25);
            this.weatherGain.gain.setTargetAtTime(Math.max(0.0001, rI * 0.095), now, 0.30);
        } else {
            // Şiddete göre kış rüzgârı
            this.weatherFilter.frequency.setTargetAtTime(360 + sI * 90, now, 0.25);
            this.weatherFilter.Q.setTargetAtTime(1.1, now, 0.25);
            this.weatherGain.gain.setTargetAtTime(Math.max(0.0001, sI * 0.055), now, 0.35);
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

    // Realistic rubber-on-glass wiper sweep + soft blade-flip reversal thump
    playWiperSweep(isUpstroke = true, weatherMode = 1, inCockpit = true, sweepDur = 0.72) {
        if (!this.ctx || !this.started || this.muted || !this.whiteBuffer || !this.brownBuffer) return;
        const nowMs = performance.now();
        if (nowMs - this._lastWiperSfxMs < 180) return;
        this._lastWiperSfxMs = nowMs;

        const now = this.ctx.currentTime;
        const dur = Math.max(0.38, Math.min(1.35, sweepDur * 0.84));
        const cabScale = inCockpit ? 1.0 : 0.16;

        // 1. Soft blade-reversal flip thump at start of each sweep
        const thump = this.ctx.createOscillator();
        thump.type = 'triangle';
        thump.frequency.setValueAtTime(isUpstroke ? 128 : 104, now);
        thump.frequency.exponentialRampToValueAtTime(48, now + 0.042);
        const thG = this.ctx.createGain();
        thG.gain.setValueAtTime(0.0001, now);
        thG.gain.linearRampToValueAtTime(0.085 * cabScale, now + 0.008);
        thG.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);
        thump.connect(thG); thG.connect(this.masterGain);
        thump.start(now); thump.stop(now + 0.06);

        // 2. Rubber-on-glass glide (wet rain swoosh vs heavy snowy scrape vs subtle dry rubber rub)
        const src = this.ctx.createBufferSource();
        src.buffer = weatherMode === 2 ? this.brownBuffer : this.whiteBuffer;
        src.loop = true;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        let fStart, fPeak, fEnd, qVal, peakGain;
        if (weatherMode === 1) {
            // Wet glass: smooth hydrodynamic swoosh
            fStart = isUpstroke ? 460 : 410;
            fPeak  = isUpstroke ? 880 : 760;
            fEnd   = 380;
            qVal   = 1.35;
            peakGain = 0.072 * cabScale;
        } else if (weatherMode === 2) {
            // Slushy snow: slightly deeper tactile brush
            fStart = isUpstroke ? 320 : 290;
            fPeak  = isUpstroke ? 620 : 540;
            fEnd   = 260;
            qVal   = 1.65;
            peakGain = 0.095 * cabScale;
        } else {
            // Dry glass: subtle rubber friction rub
            fStart = isUpstroke ? 780 : 700;
            fPeak  = isUpstroke ? 1180 : 1020;
            fEnd   = 640;
            qVal   = 3.8;
            peakGain = 0.045 * cabScale;
        }
        bp.Q.value = qVal;
        bp.frequency.setValueAtTime(fStart, now);
        bp.frequency.linearRampToValueAtTime(fPeak, now + dur * 0.48);
        bp.frequency.linearRampToValueAtTime(fEnd, now + dur);

        const swG = this.ctx.createGain();
        swG.gain.setValueAtTime(0.0001, now);
        swG.gain.linearRampToValueAtTime(peakGain, now + dur * 0.28);
        swG.gain.linearRampToValueAtTime(peakGain * 0.82, now + dur * 0.68);
        swG.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        src.connect(bp); bp.connect(swG); swG.connect(this.masterGain);
        src.start(now, Math.random() * 0.8, dur + 0.05);

        // 3. Faint electric wiper motor whir inside cab only
        if (inCockpit) {
            const mot = this.ctx.createOscillator();
            mot.type = 'sine';
            mot.frequency.setValueAtTime(isUpstroke ? 148 : 132, now);
            mot.frequency.linearRampToValueAtTime(isUpstroke ? 162 : 124, now + dur);
            const mG = this.ctx.createGain();
            mG.gain.setValueAtTime(0.0001, now);
            mG.gain.linearRampToValueAtTime(0.016, now + 0.08);
            mG.gain.setValueAtTime(0.014, now + dur * 0.78);
            mG.gain.exponentialRampToValueAtTime(0.0001, now + dur);
            mot.connect(mG); mG.connect(this.masterGain);
            mot.start(now); mot.stop(now + dur + 0.04);
        }
    }

    // Classic Turkish level-crossing metallic ding-ding bell (distance-attenuated)
    playCrossingBell(dist = 10, inCockpit = false) {
        if (!this.ctx || !this.started || this.muted) return;
        const att = Math.max(0, 1.0 - dist / 56.0);
        if (att <= 0.01) return;
        const gain = att * att * (inCockpit ? 0.11 : 0.18);
        const now = this.ctx.currentTime;
        [784, 1595].forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            osc.type = idx === 0 ? 'sine' : 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.0001, now);
            g.gain.linearRampToValueAtTime(gain * (idx === 0 ? 1.0 : 0.35), now + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, now + (idx === 0 ? 0.38 : 0.18));
            osc.connect(g); g.connect(this.masterGain);
            osc.start(now); osc.stop(now + 0.42);
        });
    }

    // Mellow dual-tone regional train air horn
    playTrainHorn(dist = 40) {
        if (!this.ctx || !this.started || this.muted) return;
        const att = Math.max(0, 1.0 - dist / 135.0);
        if (att <= 0.02) return;
        const vol = att * att * 0.16;
        const now = this.ctx.currentTime;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 920;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(vol, now + 0.12);
        g.gain.setValueAtTime(vol * 0.92, now + 0.85);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
        [277, 349].forEach(freq => {
            const osc = this.ctx.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.value = freq;
            osc.connect(lp);
            osc.start(now); osc.stop(now + 1.30);
        });
        lp.connect(g); g.connect(this.masterGain);
    }

    // Smooth passing rail rumble when train is nearby
    updateTrainRumble(active, dist = 999) {
        if (!this.ctx || !this.started || !this.brownBuffer) return;
        const now = this.ctx.currentTime;
        if (!this.trainRumbleGain) {
            const src = this.ctx.createBufferSource();
            src.buffer = this.brownBuffer; src.loop = true;
            const lp = this.ctx.createBiquadFilter();
            lp.type = 'lowpass'; lp.frequency.value = 185;
            this.trainRumbleGain = this.ctx.createGain();
            this.trainRumbleGain.gain.value = 0.0001;
            src.connect(lp); lp.connect(this.trainRumbleGain); this.trainRumbleGain.connect(this.cabFilter || this.masterGain);
            src.start(now);
        }
        if (this.muted || !active || dist >= 72) {
            this.trainRumbleGain.gain.setTargetAtTime(0.0001, now, 0.25);
        } else {
            const att = Math.max(0, 1.0 - dist / 72.0);
            this.trainRumbleGain.gain.setTargetAtTime(att * att * 0.19, now, 0.14);
        }
    }

    updateCabinAcoustics(inCockpit, windowOpenAmt = 0, reverbAmt = 0) {
        if (!this.ctx || !this.started) return;
        const now = this.ctx.currentTime;
        if (this.cabFilter) {
            const w = Math.max(0, Math.min(1, windowOpenAmt));
            const targetHz = inCockpit ? (740 + w * 4600) : 16000;
            this.cabFilter.frequency.setTargetAtTime(targetHz, now, 0.09);
        }
        if (this.echoSend) {
            const rev = this.muted ? 0.0001 : Math.max(0.0001, Math.min(0.30, reverbAmt * 0.28));
            this.echoSend.gain.setTargetAtTime(rev, now, 0.14);
        }
    }

    updateSurfaceAudio(kmh, surfId, weatherMode) {
        if (!this.ctx || !this.started) return;
        const now = this.ctx.currentTime;
        const spd = Math.min(1, Math.max(0, (Math.abs(kmh) - 2.5) / 42));
        const gWet = (typeof state !== 'undefined' && typeof state.groundWetness === 'number') ? state.groundWetness : (weatherMode === 1 ? 1.0 : 0.0);
        const sCov = (typeof state !== 'undefined' && typeof state.snowCover === 'number') ? state.snowCover : (weatherMode === 2 ? 1.0 : 0.0);
        const wetScale = (surfId === 'asphalt_wet' || surfId === 'asphalt_slush') ? Math.max(0.45, gWet) : gWet;
        const isWet = !this.muted && wetScale > 0.10;
        const isSnow = !this.muted && sCov > 0.08 && (surfId === 'snow_packed' || surfId === 'snow_deep_offroad' || surfId === 'asphalt_slush');
        if (this.wetSprayGain) {
            this.wetSprayGain.gain.setTargetAtTime(isWet ? Math.max(0.0001, spd * 0.11 * wetScale) : 0.0001, now, 0.12);
        }
        if (this.snowCrunchGain) {
            this.snowCrunchGain.gain.setTargetAtTime(isSnow ? Math.max(0.0001, spd * 0.095 * Math.min(1, sCov * 1.4)) : 0.0001, now, 0.10);
        }
    }

    playRailClack(kmh = 20) {
        if (!this.ctx || !this.started || this.muted) return;
        const nowMs = performance.now();
        if (nowMs - this._lastRailClackMs < 95) return;
        this._lastRailClackMs = nowMs;
        const now = this.ctx.currentTime;
        const amp = Math.max(0.14, Math.min(0.42, 0.14 + Math.abs(kmh) * 0.006));
        const out = this.cabFilter || this.masterGain;
        // Cift ray darbesi ("tak-tuk")
        [0, 0.055].forEach((off, idx) => {
            const t0 = now + off;
            const o = this.ctx.createOscillator();
            o.type = 'triangle';
            o.frequency.setValueAtTime(idx === 0 ? 155 : 132, t0);
            o.frequency.exponentialRampToValueAtTime(42, t0 + 0.08);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(amp * (idx === 0 ? 1.0 : 0.78), t0);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.095);
            o.connect(g); g.connect(out);
            o.start(t0); o.stop(t0 + 0.11);
        });
    }

    playSpeedBumpThump(kmh = 18) {
        if (!this.ctx || !this.started || this.muted) return;
        const nowMs = performance.now();
        if (nowMs - this._lastBumpSfxMs < 240) return;
        this._lastBumpSfxMs = nowMs;
        const now = this.ctx.currentTime;
        const amp = Math.max(0.15, Math.min(0.42, 0.12 + Math.abs(kmh) * 0.008));
        const o = this.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(102, now);
        o.frequency.exponentialRampToValueAtTime(34, now + 0.14);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(amp, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        o.connect(g); g.connect(this.masterGain);
        o.start(now); o.stop(now + 0.18);
    }

    playParkSensorBeep(dist, nowMs) {
        if (!this.ctx || !this.started || this.muted || dist > 4.6) return;
        const interval = dist < 0.75 ? 95 : Math.round(115 + ((dist - 0.75) / 3.85) * 440);
        if (nowMs - this._lastParkBeepMs < interval) return;
        this._lastParkBeepMs = nowMs;
        const now = this.ctx.currentTime;
        const dur = dist < 0.75 ? 0.085 : 0.055;
        const o = this.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = dist < 0.85 ? 2150 : 1780;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.068, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        o.connect(g); g.connect(this.masterGain);
        o.start(now); o.stop(now + dur + 0.015);
    }

    playWindowMotor(opening) {
        this.unlock();
        if (!this.ctx || !this.started || this.muted) return;
        const now = this.ctx.currentTime;
        const o = this.ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(opening ? 210 : 175, now);
        o.frequency.linearRampToValueAtTime(opening ? 170 : 225, now + 0.36);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 520;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.045, now + 0.05);
        g.gain.setValueAtTime(0.040, now + 0.28);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.40);
        o.connect(lp); lp.connect(g); g.connect(this.masterGain);
        o.start(now); o.stop(now + 0.42);
    }

    playRadioChirp(isEnd = false) {
        if (!this.ctx || !this.started || this.muted || !this.whiteBuffer) return;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 2.4;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.001, now);
        ng.gain.linearRampToValueAtTime(0.065, now + 0.01);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        src.connect(bp); bp.connect(ng); ng.connect(this.masterGain);
        src.start(now, Math.random() * 0.6, 0.12);

        const o = this.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(isEnd ? 1180 : 1480, now + 0.04);
        if (isEnd) o.frequency.setValueAtTime(920, now + 0.09);
        const og = this.ctx.createGain();
        og.gain.setValueAtTime(0.001, now + 0.04);
        og.gain.linearRampToValueAtTime(0.045, now + 0.05);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        o.connect(og); og.connect(this.masterGain);
        o.start(now + 0.04); o.stop(now + 0.17);
    }

    updateAmbientEnvironment(x, z, tod, weather, dt) {
        if (!this.ctx || !this.started) return;
        const now = this.ctx.currentTime;
        // 1. Dere suyu akisi (x = -48, karda donunca susar)
        if (this.streamWaterGain) {
            const dStream = Math.abs(x + 48.0);
            const frozen = (typeof state !== 'undefined' && typeof state.snowCover === 'number') ? (state.snowCover >= 0.42) : (weather === 2);
            const streamAtt = (frozen || this.muted) ? 0 : Math.max(0, 1.0 - dStream / 32.0);
            this.streamWaterGain.gain.setTargetAtTime(Math.max(0.0001, streamAtt * streamAtt * 0.13), now, 0.25);
        }
        // 2. Gece sakin havada hafif circir bocegi
        if (!this.muted && tod === 2 && weather === 0) {
            this._cricketTimer -= dt;
            if (this._cricketTimer <= 0) {
                this._cricketTimer = 1.6 + Math.random() * 2.4;
                const out = this.cabFilter || this.masterGain;
                for (let k = 0; k < 3; k++) {
                    const t0 = now + k * 0.07;
                    const o = this.ctx.createOscillator();
                    o.type = 'sine'; o.frequency.value = 4150 + Math.random() * 220;
                    const g = this.ctx.createGain();
                    g.gain.setValueAtTime(0.0001, t0);
                    g.gain.linearRampToValueAtTime(0.012, t0 + 0.012);
                    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
                    o.connect(g); g.connect(out);
                    o.start(t0); o.stop(t0 + 0.055);
                }
            }
        }
        // 3. Dokum sahasi veya dere kenarinda gunduz uzak marti sesi
        const nearGullZone = (x > 102 && z < -44) || Math.abs(x + 48) < 26;
        const nowMs = performance.now();
        if (!this.muted && tod !== 2 && weather !== 1 && nearGullZone && nowMs - this._lastGullMs > 9500) {
            if (Math.random() < dt * 0.35) {
                this._lastGullMs = nowMs;
                const out = this.cabFilter || this.masterGain;
                const o = this.ctx.createOscillator();
                o.type = 'triangle';
                o.frequency.setValueAtTime(1450 + Math.random() * 250, now);
                o.frequency.exponentialRampToValueAtTime(920, now + 0.36);
                const g = this.ctx.createGain();
                g.gain.setValueAtTime(0.0001, now);
                g.gain.linearRampToValueAtTime(0.022, now + 0.06);
                g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
                o.connect(g); g.connect(out);
                o.start(now); o.stop(now + 0.42);
            }
        }
    }

    // Itfaiye sireni: yavas inip cikan iki tonlu ses (ilk kullanimda kurulur)
    updateSiren(active) {
        if (!this.ctx || !this.started) return;
        const on = !this.muted && active, now = this.ctx.currentTime;
        if (!this.sirenGain) {
            if (!on) return;
            this.sirenGain = this.ctx.createGain(); this.sirenGain.gain.value = 0.0001;
            const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 950; f.Q.value = 0.7;
            this.sirenOsc = [1, 1.006].map(k => {
                const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 520 * k;
                const lfo = this.ctx.createOscillator(), amt = this.ctx.createGain();      // 520 +- 210 Hz, 3.4 saniyede bir tur
                lfo.type = 'triangle'; lfo.frequency.value = 0.295; amt.gain.value = 250 * k;
                lfo.connect(amt); amt.connect(o.frequency); lfo.start();
                o.frequency.value = 720 * k; o.connect(f); o.start();
                return o;
            });
            f.connect(this.sirenGain); this.sirenGain.connect(this.cabFilter || this.masterGain);
        }
        this.sirenGain.gain.setTargetAtTime(on ? 0.040 : 0.0001, now, on ? 0.10 : 0.05);
    }
    // Hortum suyu (amount 0..1) ve vinc motoru
    updateHose(amount) {
        if (!this.ctx || !this.started || !this.whiteBuffer) return;
        if (!this.hoseGain) {
            if (!amount) return;
            const s = this.ctx.createBufferSource(); s.buffer = this.whiteBuffer; s.loop = true;
            const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1350; f.Q.value = 0.5;
            this.hoseGain = this.ctx.createGain(); this.hoseGain.gain.value = 0.0001;
            s.connect(f); f.connect(this.hoseGain); this.hoseGain.connect(this.cabFilter || this.masterGain); s.start();
        }
        this.hoseGain.gain.setTargetAtTime(this.muted ? 0.0001 : Math.max(0.0001, 0.17 * amount), this.ctx.currentTime, 0.10);
    }
    updateWinch(active) {
        if (!this.ctx || !this.started) return;
        if (!this.winchGain) {
            if (!active) return;
            this.winchGain = this.ctx.createGain(); this.winchGain.gain.value = 0.0001;
            const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
            [88, 176.8, 353].forEach((hz, i) => { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = i ? 'square' : 'sawtooth'; o.frequency.value = hz; g.gain.value = [1, 0.35, 0.18][i]; o.connect(g); g.connect(f); o.start(); });
            f.connect(this.winchGain); this.winchGain.connect(this.cabFilter || this.masterGain);
        }
        this.winchGain.gain.setTargetAtTime(!this.muted && active ? 0.045 : 0.0001, this.ctx.currentTime, 0.08);
    }

    updateWashAudio(active) {
        if (!this.ctx || !this.started || !this.washGain) return;
        const target = (!this.muted && active) ? 0.14 : 0.0001;
        this.washGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    }

    playSchoolBell(dist = 18) {
        if (!this.ctx || !this.started || this.muted) return;
        const att = Math.max(0, 1.0 - dist / 42.0);
        if (att <= 0.02) return;
        const vol = att * att * 0.095;
        const now = this.ctx.currentTime;
        const out = this.cabFilter || this.masterGain;
        // Klasik iki tonlu uzak okul zili (Mi - Do - Mi - Do)
        [0, 0.38, 0.78, 1.16].forEach((off, i) => {
            const t0 = now + off;
            const o = this.ctx.createOscillator();
            o.type = 'sine';
            o.frequency.value = i % 2 === 0 ? 659.25 : 523.25;
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
            o.connect(g); g.connect(out);
            o.start(t0); o.stop(t0 + 0.36);
        });
    }

    playBusDoor(opening) {
        this.unlock();
        if (!this.ctx || !this.started || this.muted || !this.whiteBuffer) return;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = opening ? 2100 : 1550; bp.Q.value = 1.4;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.14, now + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        src.connect(bp); bp.connect(g); g.connect(this.masterGain);
        src.start(now, Math.random() * 0.5, 0.48);
    }

    playBusChime() {
        if (!this.ctx || !this.started || this.muted) return;
        const now = this.ctx.currentTime;
        [880, 1175].forEach((freq, i) => {
            const o = this.ctx.createOscillator();
            o.type = 'sine'; o.frequency.value = freq;
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.001, now + i * 0.14);
            g.gain.linearRampToValueAtTime(0.08, now + i * 0.14 + 0.01);
            g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.28);
            o.connect(g); g.connect(this.masterGain);
            o.start(now + i * 0.14); o.stop(now + i * 0.14 + 0.30);
        });
    }

    playCompactor(dur = 2.8) {
        if (!this.ctx || !this.started || this.muted || !this.brownBuffer) return;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.brownBuffer; src.loop = true;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'bandpass'; lp.frequency.value = 145; lp.Q.value = 2.2;
        const lfo = this.ctx.createOscillator();
        lfo.frequency.value = 18;
        const lfoG = this.ctx.createGain(); lfoG.gain.value = 0.08;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.16, now);
        g.gain.setValueAtTime(0.15, now + dur - 0.25);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        lfo.connect(lfoG); lfoG.connect(g.gain);
        src.connect(lp); lp.connect(g); g.connect(this.cabFilter || this.masterGain);
        src.start(now); lfo.start(now);
        src.stop(now + dur + 0.05); lfo.stop(now + dur + 0.05);
    }

    // Tirmik agzinin asfalta surtunmesi
    // Kamyon kapisi: acilirken mandal tiki, kapanirken tok bir kapanma
    playCabDoor(open) {
        if (!this.ctx || !this.started || this.muted || !this.brownBuffer) return;
        const now = this.ctx.currentTime;
        (open ? [[1900, 0.10, 0.05, 0], [900, 0.12, 0.07, 0.05]] : [[140, 0.85, 0.20, 0], [1500, 0.14, 0.05, 0.03]]).forEach(([hz, vol, len, at]) => {
            const src = this.ctx.createBufferSource(), bp = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
            src.buffer = this.brownBuffer;
            bp.type = 'bandpass'; bp.frequency.value = hz; bp.Q.value = 0.9;
            g.gain.setValueAtTime(vol, now + at); g.gain.exponentialRampToValueAtTime(0.001, now + at + len);
            src.connect(bp); bp.connect(g); g.connect(this.cabFilter || this.masterGain);
            src.start(now + at, Math.random()); src.stop(now + at + len + 0.02);
        });
    }

    playRakeScrape() {
        if (!this.ctx || !this.started || this.muted || !this.brownBuffer) return;
        const now = this.ctx.currentTime, src = this.ctx.createBufferSource();
        src.buffer = this.brownBuffer; src.loop = true;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.Q.value = 0.8;
        bp.frequency.setValueAtTime(1500, now); bp.frequency.linearRampToValueAtTime(2300, now + 0.55);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.32, now + 0.12);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        src.connect(bp); bp.connect(g); g.connect(this.cabFilter || this.masterGain);
        src.start(now, Math.random()); src.stop(now + 0.7);
    }

    playElectricFix() {
        if (!this.ctx || !this.started || this.muted) return;
        const now = this.ctx.currentTime;
        [1320, 1760, 2093].forEach((freq, i) => {
            const o = this.ctx.createOscillator();
            o.type = 'triangle'; o.frequency.value = freq;
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.001, now + i * 0.07);
            g.gain.linearRampToValueAtTime(0.075, now + i * 0.07 + 0.01);
            g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.18);
            o.connect(g); g.connect(this.masterGain);
            o.start(now + i * 0.07); o.stop(now + i * 0.07 + 0.20);
        });
    }
}

const audio = new DieselTruckAudio();
