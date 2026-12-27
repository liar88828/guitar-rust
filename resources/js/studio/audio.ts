import { midiToFreq, stringFretToMidi } from './parsers';
import { DEFAULT_FX_BY_TONE } from './presets';
import type { GuitarFxConfig, NoteTechnique, ToneId } from './types';

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 2048;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    const k = Math.max(0, amount) * 3.8;
    for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = k === 0 ? x : ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    return curve;
}

function createReverbImpulse(ctx: AudioContext, duration = 2.5, decay = 2.4): AudioBuffer {
    const clampedDur = Math.max(0.3, Math.min(6, duration));
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * clampedDur);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < length; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
        }
    }
    return impulse;
}

function createNoiseBuffer(ctx: AudioContext, duration = 0.25): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    return buffer;
}

function dbToGain(db: number): number {
    return Math.pow(10, db / 20);
}

export class GuitarSynth {
    private ctx: AudioContext | null = null;
    private noiseBuffer: AudioBuffer | null = null;

    // Persistent FX bus nodes
    private ampIn: GainNode | null = null;
    private sustainComp: DynamicsCompressorNode | null = null;
    private tightFilter: BiquadFilterNode | null = null;
    private biteFilter: BiquadFilterNode | null = null;
    private shaper: WaveShaperNode | null = null;
    private bassEq: BiquadFilterNode | null = null;
    private midEq: BiquadFilterNode | null = null;
    private trebleEq: BiquadFilterNode | null = null;
    private sagComp: DynamicsCompressorNode | null = null;
    private cabLowpass: BiquadFilterNode | null = null;
    private cabPeak: BiquadFilterNode | null = null;
    private dryGain: GainNode | null = null;
    private wetGain: GainNode | null = null;
    private convolver: ConvolverNode | null = null;
    private delayNode: DelayNode | null = null;
    private delayFeedback: GainNode | null = null;
    private delayWet: GainNode | null = null;
    private masterGain: GainNode | null = null;
    private mediaDest: MediaStreamAudioDestinationNode | null = null;

    private lastRoomSeconds = 2.5;
    private lastDrive = -1;
    private lastFretByString = new Map<number, number>();

    public ensureContext(): AudioContext | null {
        if (typeof window === 'undefined') return null;
        if (!this.ctx) {
            const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return null;

            const ctx = new AudioCtx();
            this.noiseBuffer = createNoiseBuffer(ctx, 0.35);

            // Signal chain: ampIn -> sustainComp -> tightFilter -> biteFilter -> shaper -> EQ (bass/mid/treble) -> sagComp -> cab -> split(dry, reverb, delay) -> master
            const ampIn = ctx.createGain();
            ampIn.gain.value = 1;

            const sustainComp = ctx.createDynamicsCompressor();
            sustainComp.attack.value = 0.008;
            sustainComp.release.value = 0.25;
            sustainComp.knee.value = 18;
            sustainComp.ratio.value = 1;
            sustainComp.threshold.value = -6;

            const tightFilter = ctx.createBiquadFilter();
            tightFilter.type = 'highpass';
            tightFilter.frequency.value = 150;
            tightFilter.Q.value = 0.7;

            const biteFilter = ctx.createBiquadFilter();
            biteFilter.type = 'peaking';
            biteFilter.frequency.value = 1850;
            biteFilter.Q.value = 1.1;
            biteFilter.gain.value = 7;

            const shaper = ctx.createWaveShaper();
            shaper.oversample = '2x';
            shaper.curve = makeDistortionCurve(0);

            const bassEq = ctx.createBiquadFilter();
            bassEq.type = 'lowshelf';
            bassEq.frequency.value = 110;

            const midEq = ctx.createBiquadFilter();
            midEq.type = 'peaking';
            midEq.frequency.value = 700;
            midEq.Q.value = 1.0;

            const trebleEq = ctx.createBiquadFilter();
            trebleEq.type = 'highshelf';
            trebleEq.frequency.value = 2800;

            const sagComp = ctx.createDynamicsCompressor();
            sagComp.attack.value = 0.015;
            sagComp.release.value = 0.16;
            sagComp.ratio.value = 3.5;
            sagComp.knee.value = 12;
            sagComp.threshold.value = -18;

            const cabLowpass = ctx.createBiquadFilter();
            cabLowpass.type = 'lowpass';
            cabLowpass.frequency.value = 3200;
            cabLowpass.Q.value = 0.8;

            const cabPeak = ctx.createBiquadFilter();
            cabPeak.type = 'peaking';
            cabPeak.frequency.value = 2200;
            cabPeak.Q.value = 1.2;
            cabPeak.gain.value = 2.5;

            const dryGain = ctx.createGain();
            const wetGain = ctx.createGain();
            const convolver = ctx.createConvolver();
            convolver.buffer = createReverbImpulse(ctx, 2.5);

            const delayNode = ctx.createDelay(1.0);
            delayNode.delayTime.value = 0;
            const delayFeedback = ctx.createGain();
            delayFeedback.gain.value = 0.3;
            const delayWet = ctx.createGain();
            delayWet.gain.value = 0;

            const masterGain = ctx.createGain();
            masterGain.gain.value = 0.55;

            ampIn.connect(sustainComp);
            sustainComp.connect(tightFilter);
            tightFilter.connect(biteFilter);
            biteFilter.connect(shaper);
            shaper.connect(bassEq);
            bassEq.connect(midEq);
            midEq.connect(trebleEq);
            trebleEq.connect(sagComp);
            sagComp.connect(cabLowpass);
            cabLowpass.connect(cabPeak);

            // Split post-cab
            cabPeak.connect(dryGain);
            dryGain.connect(masterGain);

            cabPeak.connect(convolver);
            convolver.connect(wetGain);
            wetGain.connect(masterGain);

            cabPeak.connect(delayNode);
            delayNode.connect(delayFeedback);
            delayFeedback.connect(delayNode);
            delayNode.connect(delayWet);
            delayWet.connect(masterGain);

            masterGain.connect(ctx.destination);

            this.ctx = ctx;
            this.ampIn = ampIn;
            this.sustainComp = sustainComp;
            this.tightFilter = tightFilter;
            this.biteFilter = biteFilter;
            this.shaper = shaper;
            this.bassEq = bassEq;
            this.midEq = midEq;
            this.trebleEq = trebleEq;
            this.sagComp = sagComp;
            this.cabLowpass = cabLowpass;
            this.cabPeak = cabPeak;
            this.dryGain = dryGain;
            this.wetGain = wetGain;
            this.convolver = convolver;
            this.delayNode = delayNode;
            this.delayFeedback = delayFeedback;
            this.delayWet = delayWet;
            this.masterGain = masterGain;
        }
        if (this.ctx.state === 'suspended') {
            void this.ctx.resume();
        }
        return this.ctx;
    }

    public getMediaStream(): MediaStream | null {
        const ctx = this.ensureContext();
        if (!ctx || !this.masterGain) return null;
        if (!this.mediaDest) {
            this.mediaDest = ctx.createMediaStreamDestination();
            this.masterGain.connect(this.mediaDest);
        }
        return this.mediaDest.stream;
    }

    public updateMixer(volumePct: number, reverbPct: number, fx?: GuitarFxConfig): void {
        if (!this.ctx || !this.masterGain || !this.dryGain || !this.wetGain) return;
        const now = this.ctx.currentTime;
        const vol = Math.max(0, Math.min(1, volumePct / 100));
        const rev = Math.max(0, Math.min(1, reverbPct / 100));

        this.masterGain.gain.setTargetAtTime(vol * 0.62, now, 0.02);
        this.dryGain.gain.setTargetAtTime(1 - rev * 0.35, now, 0.02);
        this.wetGain.gain.setTargetAtTime(rev * 0.85, now, 0.02);

        if (fx) {
            this.applyFx(fx);
        }
    }

    public applyFx(fx: GuitarFxConfig): void {
        if (!this.ctx) return;
        const now = this.ctx.currentTime;

        if (this.sustainComp) {
            const sustainAmt = Math.max(0, Math.min(1, fx.sustain / 100));
            this.sustainComp.ratio.setTargetAtTime(1 + sustainAmt * 11, now, 0.02);
            this.sustainComp.threshold.setTargetAtTime(-4 - sustainAmt * 28, now, 0.02);
        }

        if (this.tightFilter) {
            this.tightFilter.frequency.setTargetAtTime(Math.max(40, Math.min(350, fx.tight)), now, 0.02);
        }

        if (this.biteFilter) {
            this.biteFilter.gain.setTargetAtTime(Math.max(0, Math.min(14, fx.bite)), now, 0.02);
        }

        if (this.shaper && Math.abs(this.lastDrive - fx.drive) > 0.5) {
            this.lastDrive = fx.drive;
            this.shaper.curve = makeDistortionCurve(fx.drive);
        }

        if (this.bassEq) {
            this.bassEq.gain.setTargetAtTime(Math.max(-10, Math.min(10, fx.bass)), now, 0.02);
        }
        if (this.midEq) {
            this.midEq.gain.setTargetAtTime(Math.max(-10, Math.min(10, fx.mid)), now, 0.02);
        }
        if (this.trebleEq) {
            this.trebleEq.gain.setTargetAtTime(Math.max(-10, Math.min(10, fx.treble)), now, 0.02);
        }

        if (this.sagComp) {
            this.sagComp.threshold.setTargetAtTime(Math.max(-36, Math.min(-2, fx.sag)), now, 0.02);
        }

        if (this.cabLowpass && this.cabPeak) {
            if (fx.cabinet) {
                this.cabLowpass.frequency.setTargetAtTime(3200, now, 0.03);
                this.cabLowpass.Q.setTargetAtTime(0.95, now, 0.03);
                this.cabPeak.gain.setTargetAtTime(2.5, now, 0.03);
            } else {
                this.cabLowpass.frequency.setTargetAtTime(14000, now, 0.03);
                this.cabLowpass.Q.setTargetAtTime(0.4, now, 0.03);
                this.cabPeak.gain.setTargetAtTime(0, now, 0.03);
            }
        }

        if (this.convolver && Math.abs(this.lastRoomSeconds - fx.roomSeconds) > 0.15) {
            this.lastRoomSeconds = fx.roomSeconds;
            this.convolver.buffer = createReverbImpulse(this.ctx, fx.roomSeconds, 2.2);
        }

        if (this.delayNode && this.delayFeedback && this.delayWet) {
            const active = fx.delayTimeMs > 0;
            this.delayNode.delayTime.setTargetAtTime(Math.max(0, Math.min(0.85, fx.delayTimeMs / 1000)), now, 0.03);
            this.delayFeedback.gain.setTargetAtTime(
                active ? Math.max(0, Math.min(0.75, fx.delayRepeats / 100)) : 0,
                now,
                0.03,
            );
            this.delayWet.gain.setTargetAtTime(active ? Math.max(0, Math.min(0.8, fx.delayLevel / 100)) : 0, now, 0.03);
        }
    }

    public playNote(
        stringNum: number,
        fret: number,
        durationMs: number,
        options: {
            tone: ToneId;
            drive: number;
            volume: number;
            reverb: number;
            velocity?: number;
            technique?: NoteTechnique;
            fx?: GuitarFxConfig;
        },
    ): void {
        const ctx = this.ensureContext();
        if (!ctx || !this.ampIn) return;

        const fx = options.fx ?? { ...DEFAULT_FX_BY_TONE[options.tone], drive: options.drive };
        this.updateMixer(options.volume, options.reverb, fx);

        const humanFactor = Math.max(0, Math.min(2, fx.humanize / 100));
        const pitchWobble = (Math.random() * 2 - 1) * 0.0022 * humanFactor;
        const levelWobble = 1 + (Math.random() * 2 - 1) * 0.08 * humanFactor;
        const timeJitter = Math.max(0, (Math.random() - 0.5) * 0.008 * humanFactor);

        const freq = midiToFreq(stringFretToMidi(stringNum, fret)) * (1 + pitchWobble);
        const now = ctx.currentTime + timeJitter;

        // Separation trims or extends note before next note; decay scales overall ring time
        const sepTrimSec = fx.separation / 1000;
        const decayScale = Math.max(0.25, Math.min(4, fx.decay / 100));
        const baseDur = (durationMs / 1000) * decayScale - sepTrimSec;
        const durSec = Math.max(0.14, Math.min(5.0, baseDur));
        const vel = Math.max(0.2, Math.min(1, (options.velocity ?? 0.85) * levelWobble));

        // Optional per-note Wah bandpass sweep in front of the amp
        const voiceOut = ctx.createGain();
        let entryNode: AudioNode = voiceOut;

        const wahActive =
            fx.wah === 'auto' ||
            (fx.wah === 'tab' && (options.technique === 'bend' || options.technique === 'slide' || vel > 0.8));

        if (wahActive) {
            const wah = ctx.createBiquadFilter();
            wah.type = 'bandpass';
            wah.Q.value = 3.8;
            wah.frequency.setValueAtTime(480, now);
            wah.frequency.exponentialRampToValueAtTime(2200, now + 0.09);
            wah.frequency.exponentialRampToValueAtTime(580, now + Math.min(0.45, durSec * 0.7));
            wah.connect(voiceOut);
            entryNode = wah;
        }

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const osc2Gain = ctx.createGain();
        const pickFilter = ctx.createBiquadFilter();
        const env = ctx.createGain();

        if (options.tone === 'acoustic') {
            osc1.type = 'triangle';
            osc2.type = 'sawtooth';
            osc1.frequency.setValueAtTime(freq, now);
            osc2.frequency.setValueAtTime(freq * 2, now);
            osc2Gain.gain.value = 0.2;
            pickFilter.type = 'lowpass';
            pickFilter.frequency.setValueAtTime(Math.min(6200, freq * 8), now);
            pickFilter.frequency.exponentialRampToValueAtTime(Math.max(460, freq * 2.2), now + durSec * 0.78);
        } else if (options.tone === 'clean') {
            osc1.type = 'triangle';
            osc2.type = 'sine';
            osc1.frequency.setValueAtTime(freq, now);
            osc2.frequency.setValueAtTime(freq * 1.002, now);
            osc2Gain.gain.value = 0.35;
            pickFilter.type = 'lowpass';
            pickFilter.frequency.setValueAtTime(4000, now);
            pickFilter.frequency.exponentialRampToValueAtTime(1200, now + durSec);
        } else if (options.tone === 'crunch') {
            osc1.type = 'sawtooth';
            osc2.type = 'triangle';
            osc1.frequency.setValueAtTime(freq, now);
            osc2.frequency.setValueAtTime(freq * 1.004, now);
            osc2Gain.gain.value = 0.4;
            pickFilter.type = 'lowpass';
            pickFilter.frequency.setValueAtTime(3600, now);
        } else if (options.tone === 'lead') {
            osc1.type = 'sawtooth';
            osc2.type = 'square';
            osc1.frequency.setValueAtTime(freq, now);
            osc2.frequency.setValueAtTime(freq * 1.003, now);
            osc2Gain.gain.value = 0.38;
            pickFilter.type = 'bandpass';
            pickFilter.frequency.setValueAtTime(1200, now);
            pickFilter.Q.value = 0.65;
        } else {
            // Metal
            osc1.type = 'sawtooth';
            osc2.type = 'sawtooth';
            osc1.frequency.setValueAtTime(freq, now);
            osc2.frequency.setValueAtTime(freq * 0.996, now);
            osc2Gain.gain.value = 0.45;
            pickFilter.type = 'lowpass';
            pickFilter.frequency.setValueAtTime(4400, now);
            pickFilter.frequency.exponentialRampToValueAtTime(2000, now + 0.14);
        }

        // Studio double-tracking layer (subtle detuned widening)
        const studioBlend = Math.max(0, Math.min(1, fx.studio / 100));
        if (studioBlend > 0.02) {
            const dbl = ctx.createOscillator();
            const dblGain = ctx.createGain();
            dbl.type = osc1.type;
            dbl.frequency.setValueAtTime(freq * 1.006, now + 0.011);
            dblGain.gain.value = studioBlend * 0.42;
            dbl.connect(dblGain);
            dblGain.connect(pickFilter);
            dbl.start(now + 0.011);
            dbl.stop(now + durSec + 0.25);
        }

        osc1.connect(pickFilter);
        osc2.connect(osc2Gain);
        osc2Gain.connect(pickFilter);
        pickFilter.connect(env);
        env.connect(entryNode);
        voiceOut.connect(this.ampIn);

        const peak = vel * (fx.drive > 40 ? 0.34 : 0.44) * (1 + studioBlend * 0.15);
        const sustainTail = Math.min(0.88, 0.46 + (fx.sustain / 100) * 0.38);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peak, now + 0.007);
        env.gain.exponentialRampToValueAtTime(peak * sustainTail, now + 0.09);
        env.gain.exponentialRampToValueAtTime(0.0001, now + durSec + 0.18);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + durSec + 0.22);
        osc2.stop(now + durSec + 0.22);

        // Noises: Pick attack, Finger-off release, and Slide squeak
        if (this.noiseBuffer) {
            // Pick noise burst
            if (fx.pickNoise > -17) {
                const src = ctx.createBufferSource();
                src.buffer = this.noiseBuffer;
                const bp = ctx.createBiquadFilter();
                bp.type = 'bandpass';
                bp.frequency.value = 3400;
                bp.Q.value = 1.6;
                const ng = ctx.createGain();
                const level = dbToGain(fx.pickNoise) * 0.22 * vel;
                ng.gain.setValueAtTime(level, now);
                ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
                src.connect(bp);
                bp.connect(ng);
                ng.connect(this.ampIn);
                src.start(now);
                src.stop(now + 0.03);
            }

            // Finger-off release noise
            if (fx.fingerOff > -17) {
                const relTime = now + durSec;
                const src = ctx.createBufferSource();
                src.buffer = this.noiseBuffer;
                const bp = ctx.createBiquadFilter();
                bp.type = 'highpass';
                bp.frequency.value = 1600;
                const ng = ctx.createGain();
                const level = dbToGain(fx.fingerOff) * 0.07 * vel;
                ng.gain.setValueAtTime(level, relTime);
                ng.gain.exponentialRampToValueAtTime(0.0001, relTime + 0.045);
                src.connect(bp);
                bp.connect(ng);
                ng.connect(this.ampIn);
                src.start(relTime);
                src.stop(relTime + 0.05);
            }

            // Slide squeak on big fret jumps
            const prevFret = this.lastFretByString.get(stringNum);
            if (fx.slideSqueak > -17 && prevFret !== undefined && Math.abs(fret - prevFret) >= fx.squeakFrom) {
                const sqStart = Math.max(ctx.currentTime, now - 0.045);
                const src = ctx.createBufferSource();
                src.buffer = this.noiseBuffer;
                const bp = ctx.createBiquadFilter();
                bp.type = 'bandpass';
                bp.frequency.setValueAtTime(2400, sqStart);
                bp.frequency.exponentialRampToValueAtTime(3800, sqStart + 0.07);
                bp.Q.value = 4.2;
                const ng = ctx.createGain();
                const level = dbToGain(fx.slideSqueak) * 0.1 * vel;
                ng.gain.setValueAtTime(0.0001, sqStart);
                ng.gain.linearRampToValueAtTime(level, sqStart + 0.015);
                ng.gain.exponentialRampToValueAtTime(0.0001, sqStart + 0.085);
                src.connect(bp);
                bp.connect(ng);
                ng.connect(this.ampIn);
                src.start(sqStart);
                src.stop(sqStart + 0.09);
            }
            this.lastFretByString.set(stringNum, fret);
        }
    }

    public dispose(): void {
        if (this.ctx) {
            void this.ctx.close();
            this.ctx = null;
        }
    }
}
