/*
 * BelediyeSim kabin radyosu: uc ozgun parca, notalari burada yazili; ses dosyasi yoktur, Web Audio ile calinir.
 * Parca adimlardan olusur (16'lik nota). Her karede yalnizca ~0,35 sn ilerisi planlanir; kapatinca ses hemen kesilir.
 * Melodi: olcu basina [adim, midi nota, uzunluk]. Akor: ilk nota bas, digerleri uste.
 */
const RADIO_TRACKS = [
    {
        name: 'Sabah Vardiyası', step: 60 / 108 / 4, bar: 16, lead: 'square', leadGain: 0.060, cut: 2400,
        kick: [0, 6, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bass: [0, 6, 8, 14], strum: [2, 6, 10, 14],
        chords: [[36, 60, 64, 67], [43, 59, 62, 67], [45, 60, 64, 69], [41, 60, 65, 69], [36, 60, 64, 67], [43, 59, 62, 67], [41, 60, 65, 69], [43, 59, 62, 65]],
        melody: [
            [[0, 76, 3], [3, 79, 3], [6, 76, 2], [8, 72, 4], [12, 74, 4]], [[0, 74, 3], [3, 71, 3], [6, 74, 2], [8, 67, 6]],
            [[0, 72, 3], [3, 76, 3], [6, 81, 2], [8, 79, 4], [12, 76, 4]], [[0, 77, 3], [3, 76, 3], [6, 72, 2], [8, 69, 6]],
            [[0, 76, 2], [2, 76, 2], [4, 79, 4], [8, 84, 4], [12, 79, 4]], [[0, 83, 3], [3, 81, 3], [6, 79, 2], [8, 74, 6]],
            [[0, 81, 3], [3, 79, 3], [6, 77, 2], [8, 76, 4], [12, 74, 4]], [[0, 74, 3], [3, 76, 3], [6, 74, 2], [8, 71, 8]]
        ]
    },
    {
        name: 'Gece Işıkları', step: 60 / 90 / 4, bar: 16, lead: 'triangle', leadGain: 0.130, cut: 3200,
        kick: [0, 10], snare: [4, 12], hat: [2, 6, 10, 14], bass: [0, 7, 10], strum: [0, 4, 8, 12],
        chords: [[45, 60, 64, 69], [41, 60, 65, 69], [36, 60, 64, 67], [43, 59, 62, 67], [38, 62, 65, 69], [45, 60, 64, 69], [40, 59, 64, 68], [45, 60, 64, 69]],
        melody: [
            [[0, 69, 6], [6, 72, 2], [8, 76, 6]], [[0, 77, 4], [4, 76, 4], [8, 72, 8]], [[0, 79, 6], [6, 76, 2], [8, 72, 4], [12, 74, 4]], [[0, 71, 12]],
            [[0, 74, 4], [4, 77, 4], [8, 81, 6], [14, 79, 2]], [[0, 76, 8], [8, 72, 8]], [[0, 71, 4], [4, 74, 4], [8, 80, 8]], [[0, 81, 4], [4, 76, 4], [8, 69, 8]]
        ]
    },
    {   // 9/8 aksak (2+2+2+3)
        name: 'Aksak Yollar', step: 60 / 210 / 2, bar: 18, lead: 'sawtooth', leadGain: 0.055, cut: 2100,
        kick: [0, 8], snare: [4, 12, 15], hat: [2, 6, 10, 14, 16], bass: [0, 4, 8, 12], strum: [2, 6, 10, 14, 16],
        chords: [[38, 57, 62, 66], [38, 57, 62, 66], [36, 60, 63, 67], [38, 57, 62, 66], [43, 58, 62, 67], [38, 57, 62, 66], [36, 60, 63, 67], [38, 57, 62, 66]],
        melody: [
            [[0, 74, 4], [4, 75, 4], [8, 78, 4], [12, 79, 6]], [[0, 81, 4], [4, 79, 2], [6, 78, 2], [8, 79, 4], [12, 78, 6]],
            [[0, 75, 4], [4, 78, 2], [6, 75, 2], [8, 74, 4], [12, 72, 6]], [[0, 74, 4], [4, 72, 2], [6, 74, 2], [8, 75, 4], [12, 74, 6]],
            [[0, 82, 4], [4, 81, 4], [8, 79, 4], [12, 78, 3], [15, 79, 3]], [[0, 81, 4], [4, 78, 4], [8, 79, 2], [10, 78, 2], [12, 75, 6]],
            [[0, 79, 2], [2, 78, 2], [4, 75, 4], [8, 78, 2], [10, 75, 2], [12, 72, 6]], [[0, 75, 4], [4, 74, 2], [6, 72, 2], [8, 74, 4], [12, 74, 6]]
        ]
    }
];

const CabRadio = (() => {
    const REPEAT = 3;                       // parca bu kadar donunce siradakine gecilir
    let on = false, track = -1, pos = 0, nextT = 0, bus = null, gain = null, meter = null, bins = null;

    const hz = n => 440 * Math.pow(2, (n - 69) / 12);

    function build() {
        const c = audio.ctx;
        const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 95;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7200;
        const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
        meter = c.createAnalyser(); meter.fftSize = 64; meter.smoothingTimeConstant = 0.72;
        bins = new Uint8Array(meter.frequencyBinCount);
        gain = c.createGain(); gain.gain.value = 0.0001;
        bus = hp; hp.connect(lp); lp.connect(comp); comp.connect(meter); comp.connect(gain); gain.connect(audio.masterGain);
    }

    function env(t, peak, len, rel) {
        const g = audio.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.012);
        g.gain.setValueAtTime(peak, t + 0.012);
        g.gain.linearRampToValueAtTime(peak * 0.62, t + len);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len + rel);
        g.connect(bus);
        return g;
    }
    function osc(type, f, t, end, to) {
        const o = audio.ctx.createOscillator();
        o.type = type; o.frequency.setValueAtTime(f, t);
        o.connect(to); o.start(t); o.stop(end);
        return o;
    }
    function lead(T, t, n, len) {
        const f = audio.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = T.cut;
        f.connect(env(t, T.leadGain, len * 0.86, 0.09));
        const end = t + len + 0.12, o = osc(T.lead, hz(n), t, end, f);
        osc(T.lead, hz(n) * 1.004, t, end, f);
        if (len > 0.45) {                   // uzun notada hafif titresim
            const v = audio.ctx.createGain(); v.gain.value = hz(n) * 0.006; v.connect(o.frequency);
            osc('sine', 5.4, t + 0.22, end, v);
        }
    }
    function noise(t, type, freq, peak, len) {
        const s = audio.ctx.createBufferSource(), f = audio.ctx.createBiquadFilter(), g = audio.ctx.createGain();
        s.buffer = audio.whiteBuffer; f.type = type; f.frequency.value = freq;
        g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        s.connect(f); f.connect(g); g.connect(bus);
        s.start(t, Math.random()); s.stop(t + len + 0.02);
    }

    function playStep(T, t) {
        const bar = Math.floor(pos / T.bar) % T.chords.length, st = pos % T.bar, ch = T.chords[bar];
        if (T.kick.includes(st)) {
            const o = osc('sine', 130, t, t + 0.2, env(t, 0.34, 0.05, 0.12));
            o.frequency.exponentialRampToValueAtTime(48, t + 0.11);
        }
        if (T.snare.includes(st)) noise(t, 'bandpass', 1900, 0.20, 0.13);
        if (T.hat.includes(st)) noise(t, 'highpass', 6200, st % 4 ? 0.045 : 0.070, 0.045);
        if (T.bass.includes(st)) osc('triangle', hz(ch[0] + (st > T.bar / 2 ? 12 : 0)), t, t + 0.34, env(t, 0.20, T.step * 2.4, 0.10));
        if (T.strum.includes(st)) for (let i = 1; i < ch.length; i++) osc('triangle', hz(ch[i]), t + i * 0.008, t + 0.3, env(t + i * 0.008, 0.042, T.step * 1.2, 0.14));
        const m = T.melody[bar];
        for (let i = 0; i < m.length; i++) if (m[i][0] === st) lead(T, t, m[i][1], m[i][2] * T.step);
    }

    function start(k) { track = k % RADIO_TRACKS.length; pos = 0; nextT = 0; }

    return {
        get on() { return on; },
        get trackName() { return track < 0 ? '' : RADIO_TRACKS[track].name; },
        /** Her acista siradaki parca. */
        toggle() {
            on = !on;
            if (on) { audio.unlock(); start(track + 1); }
            else if (gain) gain.gain.setTargetAtTime(0.0001, audio.ctx.currentTime, 0.03);
            return on;
        },
        update() {
            if (!on || !audio.ctx || !audio.started) return;
            if (!bus) build();
            const now = audio.ctx.currentTime;
            // Kabinde net, disaridan kisik (cam aciksa daha cok duyulur)
            const inside = state.cameraMode === 3 && !state.isAnimating;
            gain.gain.setTargetAtTime(inside ? 0.88 : 0.13 + 0.20 * (state.windowOpenAmt || 0), now, 0.12);
            if (audio.muted || audio.ctx.state !== 'running') { nextT = 0; return; }
            const T = RADIO_TRACKS[track];
            if (nextT < now) nextT = now + 0.06;             // ilk nota ya da sekme uykudan dondu
            while (nextT < now + 0.35) {
                playStep(T, nextT);
                nextT += T.step;
                if (++pos >= T.bar * T.chords.length * REPEAT) { start(track + 1); nextT = now + 0.9; break; }
            }
        },
        /** Navigasyon ekranindaki ses cubuklari: 0..1 */
        level(i) {
            if (!meter || !on || audio.muted) return 0;
            if (i === 0) meter.getByteFrequencyData(bins);
            return bins[1 + i] / 255;
        }
    };
})();
