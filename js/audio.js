// Web Audio engine with real sampled Grand Piano & GM Drum Kit (via Soundfont-Player)
// and instant fallback to built-in Web Audio synthesis when offline or still loading.

const DRUM_TOKEN_TO_MIDI = {
  kick: 36,
  snare: 38,
  snare_rim: 40,
  hihat_closed: 42,
  hihat_pedal: 44,
  hihat_open: 46,
  tom_low: 43,
  tom_mid: 45,
  tom_high: 48,
  crash: 49,
  ride: 51,
};

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.satCurve = null;

    this.piano = null;
    this.pianoReady = false;
    this.drums = null;
    this.drumsReady = false;
    this.samplesLoading = false;
    this.onStatusChange = null;
  }

  setStatus(text, isSampled = false) {
    console.log('[AudioEngine]', text);
    if (this.onStatusChange) this.onStatusChange(text, isSampled);
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 12;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      comp.connect(this.ctx.destination);
      this.master = comp;

      this.noiseBuffer = this.createNoiseBuffer();
      this.satCurve = this.createSaturationCurve(3.5);
      this.loadSampledInstruments();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  async loadSampledInstruments() {
    if (this.samplesLoading) return;
    this.samplesLoading = true;
    this.setStatus('Sound: Loading SoundFont...');

    const nameToUrl = (name, sf, format) =>
      `https://cdn.jsdelivr.net/gh/gleitz/midi-js-soundfonts@gh-pages/${sf || 'FluidR3_GM'}/${name}-${format || 'mp3'}.js`;

    const pianoP = window.Soundfont
      ? window.Soundfont.instrument(this.ctx, 'acoustic_grand_piano', {
          soundfont: 'FluidR3_GM',
          nameToUrl,
          destination: this.master,
          gain: 1.8,
        }).then((inst) => {
          this.piano = inst;
          this.pianoReady = true;
        })
      : Promise.reject(new Error('Soundfont-player missing'));

    const drumsP = this.loadWebAudioFontDrums();

    const results = await Promise.allSettled([pianoP, drumsP]);
    const errors = results
      .filter((r) => r.status === 'rejected')
      .map((r) => r.reason?.message || String(r.reason));

    if (this.pianoReady && this.drumsReady) {
      this.setStatus('Sound: Sampled (GM)', true);
    } else if (this.pianoReady || this.drumsReady) {
      this.setStatus(`Sound: Partial (${this.pianoReady ? 'Piano' : 'Drums'})`, true);
      console.warn('Partial soundfont load errors:', errors);
    } else {
      this.setStatus(`Sound: Synth (${errors[0] || 'unavailable'})`);
    }
  }

  loadWebAudioFontDrums() {
    if (!window.WebAudioFontPlayer) {
      return Promise.reject(new Error('WebAudioFontPlayer missing'));
    }
    const player = new window.WebAudioFontPlayer();
    this.wafPlayer = player;
    this.drumPresets = {};

    const uniqueMidis = [...new Set(Object.values(DRUM_TOKEN_TO_MIDI))];
    const loaders = uniqueMidis.map(
      (midi) =>
        new Promise((resolve) => {
          const url = `https://surikov.github.io/webaudiofontdata/sound/128${midi}_0_FluidR3_GM_sf2_file.js`;
          const varName = `_drum_${midi}_0_FluidR3_GM_sf2_file`;
          player.loader.startLoad(this.ctx, url, varName);
          player.loader.waitLoad(() => {
            if (window[varName]) {
              this.drumPresets[midi] = window[varName];
            }
            resolve();
          });
        })
    );

    return Promise.all(loaders).then(() => {
      const count = Object.keys(this.drumPresets).length;
      if (count === 0) throw new Error('No drum presets loaded');
      this.drumsReady = true;
      console.log(`Loaded ${count} FluidR3_GM drum presets via WebAudioFont`);
    });
  }

  get currentTime() {
    return this.ensureContext().currentTime;
  }

  /**
   * Audio clock adjusted for hardware/OS output latency so visuals match what you hear.
   */
  get playbackTime() {
    const ctx = this.ensureContext();
    const latency = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    return Math.max(0, ctx.currentTime - latency);
  }

  createNoiseBuffer() {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2.0;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  createSaturationCurve(amount) {
    const samples = 256;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  playMetronome(time, accent = false) {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1480 : 990, time);
    osc.frequency.exponentialRampToValueAtTime(accent ? 1100 : 760, time + 0.03);
    gain.gain.setValueAtTime(accent ? 0.35 : 0.2, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);
    osc.connect(gain).connect(this.master);
    osc.start(time);
    osc.stop(time + 0.06);
  }

  playPianoNote(midi, time, durationSec = 0.5, velocity = 0.8) {
    this.ensureContext();
    if (this.pianoReady && this.piano) {
      try {
        this.piano.play(midi, time, {
          gain: velocity * 1.6,
          duration: Math.max(durationSec, 0.2),
        });
        return;
      } catch {
        // Fallback to synth below
      }
    }
    this.playSynthPiano(midi, time, durationSec, velocity);
  }

  playSynthPiano(midi, time, durationSec = 0.5, velocity = 0.8) {
    const ctx = this.ensureContext();
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const dur = Math.max(durationSec, 0.22);

    const partials = [
      { ratio: 1, type: 'triangle', amp: 0.55, detune: 0 },
      { ratio: 1, type: 'sine', amp: 0.35, detune: 2.5 },
      { ratio: 2, type: 'sine', amp: 0.22, detune: -1.5 },
      { ratio: 3, type: 'sine', amp: 0.1, detune: 1.0 },
      { ratio: 4, type: 'sine', amp: 0.04, detune: 0 },
    ];

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const bright = Math.min(8500, freq * (4 + velocity * 5));
    filter.frequency.setValueAtTime(bright, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.4, 320), time + dur);
    filter.Q.value = 0.7;

    const env = ctx.createGain();
    const peak = 0.3 * velocity;
    env.gain.setValueAtTime(0.001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.008);
    env.gain.exponentialRampToValueAtTime(peak * 0.45, time + Math.min(0.14, dur * 0.4));
    env.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.18);

    filter.connect(env).connect(this.master);

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(freq * p.ratio, time);
      osc.detune.value = p.detune;
      g.gain.value = p.amp;
      osc.connect(g).connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.2);
    }

    const hammer = ctx.createBufferSource();
    hammer.buffer = this.noiseBuffer;
    const hBp = ctx.createBiquadFilter();
    hBp.type = 'bandpass';
    hBp.frequency.value = Math.min(3500, freq * 3.5);
    hBp.Q.value = 1.5;
    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.08 * velocity, time);
    hGain.gain.exponentialRampToValueAtTime(0.001, time + 0.022);
    hammer.connect(hBp).connect(hGain).connect(this.master);
    hammer.start(time);
    hammer.stop(time + 0.03);
  }

  playDrum(token, time) {
    this.ensureContext();
    const midiNote = DRUM_TOKEN_TO_MIDI[token];
    if (this.drumsReady && this.wafPlayer && midiNote && this.drumPresets?.[midiNote]) {
      try {
        this.wafPlayer.queueWaveTable(
          this.ctx,
          this.master,
          this.drumPresets[midiNote],
          time,
          midiNote,
          1.2,
          0.95
        );
        return;
      } catch {
        // Fallback to synth below if sample fails
      }
    }
    this.playSynthDrum(token, time);
  }

  playMetallic(time, dur, centerFreq, level) {
    const ctx = this.ensureContext();
    const ratios = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(centerFreq, time);
    bp.Q.value = 1.1;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(centerFreq * 0.65, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, time);
    env.gain.linearRampToValueAtTime(level, time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.001, time + dur);

    bp.connect(hp).connect(env).connect(this.master);

    for (const r of ratios) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(r * (centerFreq / 4200), time);
      const g = ctx.createGain();
      g.gain.value = 0.16;
      osc.connect(g).connect(bp);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const nGain = ctx.createGain();
    nGain.gain.value = 0.35;
    noise.connect(nGain).connect(bp);
    noise.start(time);
    noise.stop(time + dur + 0.02);
  }

  playSynthDrum(token, time) {
    const ctx = this.ensureContext();
    switch (token) {
      case 'kick': {
        const osc = ctx.createOscillator();
        const shaper = ctx.createWaveShaper();
        shaper.curve = this.satCurve;
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(160, time);
        osc.frequency.exponentialRampToValueAtTime(44, time + 0.09);

        gain.gain.setValueAtTime(0.95, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.32);

        osc.connect(shaper).connect(gain).connect(this.master);
        osc.start(time);
        osc.stop(time + 0.34);

        const click = ctx.createBufferSource();
        click.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2100;
        bp.Q.value = 1.4;
        const cGain = ctx.createGain();
        cGain.gain.setValueAtTime(0.38, time);
        cGain.gain.exponentialRampToValueAtTime(0.001, time + 0.02);
        click.connect(bp).connect(cGain).connect(this.master);
        click.start(time);
        click.stop(time + 0.025);
        break;
      }
      case 'snare':
      case 'snare_rim': {
        const isRim = token === 'snare_rim';
        for (const [fStart, fEnd, lvl] of isRim ? [[420, 310, 0.45]] : [[195, 110, 0.48], [330, 180, 0.25]]) {
          const osc = ctx.createOscillator();
          const oGain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(fStart, time);
          osc.frequency.exponentialRampToValueAtTime(fEnd, time + 0.08);
          oGain.gain.setValueAtTime(lvl, time);
          oGain.gain.exponentialRampToValueAtTime(0.001, time + (isRim ? 0.06 : 0.14));
          osc.connect(oGain).connect(this.master);
          osc.start(time);
          osc.stop(time + 0.15);
        }

        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = isRim ? 3200 : 2400;
        bp.Q.value = 0.7;
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(isRim ? 0.35 : 0.65, time);
        nGain.gain.exponentialRampToValueAtTime(0.001, time + (isRim ? 0.08 : 0.2));
        noise.connect(bp).connect(nGain).connect(this.master);
        noise.start(time);
        noise.stop(time + 0.22);
        break;
      }
      case 'hihat_closed':
        this.playMetallic(time, 0.065, 6800, 0.34);
        break;
      case 'hihat_pedal':
        this.playMetallic(time, 0.05, 4200, 0.24);
        break;
      case 'hihat_open':
        this.playMetallic(time, 0.45, 7200, 0.36);
        break;
      case 'crash':
        this.playMetallic(time, 1.1, 5200, 0.48);
        break;
      case 'ride':
        this.playMetallic(time, 0.65, 6200, 0.32);
        break;
      case 'tom_high':
      case 'tom_mid':
      case 'tom_low': {
        const startF = token === 'tom_high' ? 235 : token === 'tom_mid' ? 168 : 115;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(startF, time);
        osc.frequency.exponentialRampToValueAtTime(startF * 0.56, time + 0.22);
        gain.gain.setValueAtTime(0.75, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.3);
        osc.connect(gain).connect(this.master);
        osc.start(time);
        osc.stop(time + 0.32);

        const stick = ctx.createBufferSource();
        stick.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = startF * 8;
        const sGain = ctx.createGain();
        sGain.gain.setValueAtTime(0.22, time);
        sGain.gain.exponentialRampToValueAtTime(0.001, time + 0.025);
        stick.connect(bp).connect(sGain).connect(this.master);
        stick.start(time);
        stick.stop(time + 0.03);
        break;
      }
    }
  }
}

export const audio = new AudioEngine();
