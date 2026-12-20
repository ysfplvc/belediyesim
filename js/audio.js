/**
 * ============================================================
 * 1. HEAVY DIESEL TRUCK & MECHANICAL AUDIO ENGINE (WEB AUDIO)
 * ============================================================
 */
class DieselTruckAudio {
    constructor() {
        this.ctx = null;
        this.muted = false;
        this.started = false;
        this.masterGain = null;
        this.mainOsc = null;
        this.subOsc = null;
        this.harmOsc = null;
        this.engineFilter = null;
        this.engineGain = null;
        this.lfoOsc = null;
        this.lfoGain = null;
        this.exhaustNoise = null;
        this.exhaustFilter = null;
        this.exhaustGain = null;
        this.whiteBuffer = null;
        this.brownBuffer = null;
        this.lastBeep = 0;
        this.lastImpact = 0;
        this.smoothRpm = 0;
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
                lastOut = (lastOut + 0.04 * w) / 1.04;
                bd[i] = Math.max(-1, Math.min(1, lastOut * 3.2));
            }

            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = this.muted ? 0 : 1.0;
            this.masterGain.connect(this.ctx.destination);

            this.engineFilter = this.ctx.createBiquadFilter();
            this.engineFilter.type = 'lowpass';
            this.engineFilter.frequency.value = 135;
            this.engineFilter.Q.value = 2.2;

            this.engineGain = this.ctx.createGain();
            this.engineGain.gain.value = 0.08;

            this.mainOsc = this.ctx.createOscillator();
            this.mainOsc.type = 'triangle';
            this.mainOsc.frequency.value = 38;
            const mainG = this.ctx.createGain();
            mainG.gain.value = 0.62;
            this.mainOsc.connect(mainG);
            mainG.connect(this.engineFilter);

            this.subOsc = this.ctx.createOscillator();
            this.subOsc.type = 'sine';
            this.subOsc.frequency.value = 19;
            const subG = this.ctx.createGain();
            subG.gain.value = 0.55;
            this.subOsc.connect(subG);
            subG.connect(this.engineFilter);

            this.harmOsc = this.ctx.createOscillator();
            this.harmOsc.type = 'sawtooth';
            this.harmOsc.frequency.value = 38;
            const harmG = this.ctx.createGain();
            harmG.gain.value = 0.22;
            this.harmOsc.connect(harmG);
            harmG.connect(this.engineFilter);

            this.lfoOsc = this.ctx.createOscillator();
            this.lfoOsc.type = 'sine';
            this.lfoOsc.frequency.value = 13.5;
            this.lfoGain = this.ctx.createGain();
            this.lfoGain.gain.value = 26;
            this.lfoOsc.connect(this.lfoGain);
            this.lfoGain.connect(this.engineFilter.frequency);

            this.engineFilter.connect(this.engineGain);
            this.engineGain.connect(this.masterGain);

            this.exhaustNoise = this.ctx.createBufferSource();
            this.exhaustNoise.buffer = this.brownBuffer;
            this.exhaustNoise.loop = true;

            this.exhaustFilter = this.ctx.createBiquadFilter();
            this.exhaustFilter.type = 'bandpass';
            this.exhaustFilter.frequency.value = 165;
            this.exhaustFilter.Q.value = 1.4;

            this.exhaustGain = this.ctx.createGain();
            this.exhaustGain.gain.value = 0.035;

            this.exhaustNoise.connect(this.exhaustFilter);
            this.exhaustFilter.connect(this.exhaustGain);
            this.exhaustGain.connect(this.masterGain);

            this.mainOsc.start();
            this.subOsc.start();
            this.harmOsc.start();
            this.lfoOsc.start();
            this.exhaustNoise.start();
        } catch (e) {}
    }

    setMuted(m) {
        this.muted = m;
        if (this.masterGain && this.ctx) {
            this.masterGain.gain.setTargetAtTime(m ? 0 : 1.0, this.ctx.currentTime, 0.06);
        }
    }

    updateEngine(kmh, throttle) {
        if (!this.ctx || !this.started || this.muted) return;
        const now = this.ctx.currentTime;
        const absKmh = Math.abs(kmh);
        let gearRatio = 0;
        if (absKmh < 10) gearRatio = absKmh / 10;
        else if (absKmh < 20) gearRatio = 0.34 + ((absKmh - 10) / 10) * 0.66;
        else if (absKmh < 30) gearRatio = 0.40 + ((absKmh - 20) / 10) * 0.60;
        else gearRatio = Math.min(1, 0.46 + ((absKmh - 30) / 10) * 0.54);

        const targetRpm = Math.min(1, gearRatio * 0.85 + (throttle ? 0.18 : 0));
        this.smoothRpm += (targetRpm - this.smoothRpm) * 0.12;

        const mainFreq = 36 + this.smoothRpm * 56;
        const subFreq = mainFreq * 0.5;
        const chugFreq = 12.5 + this.smoothRpm * 13;
        const cutoff = 125 + this.smoothRpm * 195 + (throttle ? 55 : 0);

        this.mainOsc.frequency.setTargetAtTime(mainFreq, now, 0.06);
        this.subOsc.frequency.setTargetAtTime(subFreq, now, 0.06);
        this.harmOsc.frequency.setTargetAtTime(mainFreq * 1.005, now, 0.06);
        this.lfoOsc.frequency.setTargetAtTime(chugFreq, now, 0.06);
        this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.07);
        this.engineGain.gain.setTargetAtTime(0.075 + this.smoothRpm * 0.055 + (throttle ? 0.025 : 0), now, 0.08);
        this.exhaustFilter.frequency.setTargetAtTime(160 + this.smoothRpm * 165, now, 0.08);
        this.exhaustGain.gain.setTargetAtTime(0.03 + this.smoothRpm * 0.05 + (throttle ? 0.045 : 0), now, 0.08);
    }

    playImpact(intensity = 0.6) {
        const nowMs = performance.now();
        if (!this.ctx || this.muted || nowMs - this.lastImpact < 260) return;
        this.lastImpact = nowMs;
        const now = this.ctx.currentTime;
        const clamped = Math.max(0.2, Math.min(1.0, intensity));
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(92, now);
        osc.frequency.exponentialRampToValueAtTime(26, now + 0.22);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.16 * clamped, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + 0.25);
    }

    playAirBrake() {
        if (!this.ctx || !this.whiteBuffer || this.muted) return;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.setValueAtTime(2200, now); f.Q.value = 1.6;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.075, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        src.connect(f); f.connect(g); g.connect(this.masterGain);
        src.start(now); src.stop(now + 0.4);
    }

    playHorn() {
        this.unlock();
        if (!this.ctx || this.muted) return;
        const now = this.ctx.currentTime;
        [275, 345].forEach(freq => {
            const osc = this.ctx.createOscillator();
            osc.type = 'sawtooth'; osc.frequency.setValueAtTime(freq, now);
            const f = this.ctx.createBiquadFilter();
            f.type = 'lowpass'; f.frequency.value = 780;
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.085, now + 0.04);
            g.gain.setValueAtTime(0.085, now + 0.35);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
            osc.connect(f); f.connect(g); g.connect(this.masterGain);
            osc.start(now); osc.stop(now + 0.54);
        });
    }

    playReverseBeep(nowMs) {
        if (!this.ctx || this.muted || nowMs - this.lastBeep < 700) return;
        this.lastBeep = nowMs;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine'; osc.frequency.setValueAtTime(1020, now);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.045, now + 0.015);
        g.gain.setValueAtTime(0.045, now + 0.22);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + 0.29);
    }

    playHydraulic(dur = 1.4, f1 = 115, f2 = 175) {
        this.unlock();
        if (!this.ctx || this.muted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f1, now);
        osc.frequency.linearRampToValueAtTime(f2, now + dur * 0.65);
        osc.frequency.linearRampToValueAtTime(f1 * 0.92, now + dur);
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 340;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.075, now + 0.12);
        g.gain.setValueAtTime(0.065, now + dur - 0.15);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(f); f.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + dur + 0.05);
    }

    playGateMotor(dur = 1.6) {
        if (!this.ctx || this.muted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(92, now);
        osc.frequency.linearRampToValueAtTime(106, now + dur * 0.5);
        osc.frequency.linearRampToValueAtTime(88, now + dur);
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 260;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.055, now + 0.15);
        g.gain.setValueAtTime(0.05, now + dur - 0.2);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(f); f.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + dur + 0.05);
    }

    playTrashRustle(dur = 0.8) {
        if (!this.ctx || !this.brownBuffer || this.muted) return;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.brownBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(680, now);
        f.frequency.linearRampToValueAtTime(260, now + dur);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.09, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(f); f.connect(g); g.connect(this.masterGain);
        src.start(now); src.stop(now + dur + 0.05);
    }

    playHeavyThud() {
        if (!this.ctx || this.muted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(85, now);
        osc.frequency.exponentialRampToValueAtTime(28, now + 0.18);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + 0.22);
    }

    playCrunch() {
        if (!this.ctx || !this.brownBuffer || this.muted) return;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.brownBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(320, now);
        f.frequency.linearRampToValueAtTime(105, now + 0.9);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.12, now + 0.1);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
        src.connect(f); f.connect(g); g.connect(this.masterGain);
        src.start(now); src.stop(now + 1.0);
    }
}

const audio = new DieselTruckAudio();
