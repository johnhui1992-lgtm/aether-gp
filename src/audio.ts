export interface AudioSettings {
  masterVolume: number; // 0..1
  engineVolume: number; // 0..1
  uiVolume: number; // 0..1
  bgmVolume: number; // 0..1
  muted: boolean;
}

const AUDIO_STORAGE_KEY = 'aether_gp_audio_v1';

const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  masterVolume: 0.85,
  engineVolume: 0.85,
  uiVolume: 0.85,
  bgmVolume: 0.45,
  muted: false,
};

export class AetherAudio {
  private ctx: AudioContext | null = null;
  private masterBus: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;

  private oscMain: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscWhine: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private subGain: GainNode | null = null;
  private whineGain: GainNode | null = null;
  private slipGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private bgmPadGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private bgmDuck = 1.0;

  private lastKerbMs = 0;
  private lastImpactMs = 0;

  public settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };

  constructor() {
    this.loadSettings();
  }

  public get muted(): boolean {
    return this.settings.muted;
  }

  public set muted(val: boolean) {
    this.settings.muted = val;
    this.applyBusVolumes();
    this.saveSettings();
  }

  private loadSettings(): void {
    try {
      const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<AudioSettings>;
      this.settings = {
        masterVolume: typeof parsed.masterVolume === 'number' ? parsed.masterVolume : DEFAULT_AUDIO_SETTINGS.masterVolume,
        engineVolume: typeof parsed.engineVolume === 'number' ? parsed.engineVolume : DEFAULT_AUDIO_SETTINGS.engineVolume,
        uiVolume: typeof parsed.uiVolume === 'number' ? parsed.uiVolume : DEFAULT_AUDIO_SETTINGS.uiVolume,
        bgmVolume: typeof parsed.bgmVolume === 'number' ? parsed.bgmVolume : DEFAULT_AUDIO_SETTINGS.bgmVolume,
        muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
      };
    } catch {
      this.settings = { ...DEFAULT_AUDIO_SETTINGS };
    }
  }

  private saveSettings(): void {
    try {
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage quota / private mode
    }
  }

  public setVolume(key: 'masterVolume' | 'engineVolume' | 'uiVolume' | 'bgmVolume', value: number): void {
    this.settings[key] = Math.max(0, Math.min(1, value));
    if (key === 'masterVolume' && value > 0 && this.settings.muted) {
      this.settings.muted = false;
    }
    this.applyBusVolumes();
    this.saveSettings();
  }

  public resetSettings(): void {
    this.settings = { ...DEFAULT_AUDIO_SETTINGS };
    this.applyBusVolumes();
    this.saveSettings();
  }

  private applyBusVolumes(): void {
    if (!this.ctx || !this.masterBus || !this.engineBus || !this.uiBus || !this.bgmBus) return;
    const now = this.ctx.currentTime;
    const m = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterBus.gain.setTargetAtTime(m, now, 0.03);
    this.engineBus.gain.setTargetAtTime(this.settings.engineVolume, now, 0.03);
    this.uiBus.gain.setTargetAtTime(this.settings.uiVolume, now, 0.03);
    this.bgmBus.gain.setTargetAtTime(this.settings.bgmVolume * this.bgmDuck, now, 0.14);
  }

  public setBgmMood(mode: 'MENU' | 'AIRSHIP' | 'GARAGE' | 'RACING' | 'RESULTS'): void {
    if (!this.ctx || !this.bgmFilter) return;
    const now = this.ctx.currentTime;
    if (mode === 'RACING') {
      this.bgmDuck = 0.22;
      this.bgmFilter.frequency.setTargetAtTime(340, now, 0.25);
    } else if (mode === 'AIRSHIP') {
      this.bgmDuck = 0.92;
      this.bgmFilter.frequency.setTargetAtTime(760, now, 0.35);
    } else if (mode === 'GARAGE') {
      this.bgmDuck = 0.65;
      this.bgmFilter.frequency.setTargetAtTime(520, now, 0.3);
    } else if (mode === 'RESULTS') {
      this.bgmDuck = 0.85;
      this.bgmFilter.frequency.setTargetAtTime(860, now, 0.3);
    } else {
      this.bgmDuck = 0.8;
      this.bgmFilter.frequency.setTargetAtTime(640, now, 0.3);
    }
    this.applyBusVolumes();
  }

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this.applyBusVolumes();
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    // Master -> Destination
    this.masterBus = this.ctx.createGain();
    this.masterBus.gain.value = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterBus.connect(this.ctx.destination);

    // Sub-buses
    this.engineBus = this.ctx.createGain();
    this.engineBus.gain.value = this.settings.engineVolume;
    this.engineBus.connect(this.masterBus);

    this.uiBus = this.ctx.createGain();
    this.uiBus.gain.value = this.settings.uiVolume;
    this.uiBus.connect(this.masterBus);

    this.bgmBus = this.ctx.createGain();
    this.bgmBus.gain.value = this.settings.bgmVolume * this.bgmDuck;
    this.bgmBus.connect(this.masterBus);

    // Shared white noise buffer for tyre slip, aero wind rush, kerb & impact bursts
    const bufferSize = this.ctx.sampleRate * 1.5;
    this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const out = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) out[i] = Math.random() * 2 - 1;

    // --- Engine Synth (V6-Hybrid + Sub-Octave Bass + Ether Core Whine) ---
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineGain.connect(this.engineBus);

    this.oscMain = this.ctx.createOscillator();
    this.oscMain.type = 'sawtooth';
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 560;
    this.oscMain.connect(lp);
    lp.connect(this.engineGain);
    this.oscMain.start();

    // Warm sub-octave bass layer for rich motorsport weight
    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'triangle';
    this.subGain = this.ctx.createGain();
    this.subGain.gain.value = 0.52;
    this.oscSub.connect(this.subGain);
    this.subGain.connect(this.engineGain);
    this.oscSub.start();

    this.oscWhine = this.ctx.createOscillator();
    this.oscWhine.type = 'sine';
    this.whineGain = this.ctx.createGain();
    this.whineGain.gain.value = 0.0;
    this.oscWhine.connect(this.whineGain);
    this.whineGain.connect(this.engineGain);
    this.oscWhine.start();

    // Tyre slip / screech noise loop
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450;
    bp.Q.value = 4.5;
    this.slipGain = this.ctx.createGain();
    this.slipGain.gain.value = 0;
    noise.connect(bp);
    bp.connect(this.slipGain);
    this.slipGain.connect(this.engineBus);
    noise.start();

    // High-speed aero wind-rush loop (>180 km/h & DRS surge)
    const windNoise = this.ctx.createBufferSource();
    windNoise.buffer = this.noiseBuffer;
    windNoise.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 620;
    this.windFilter.Q.value = 0.9;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    windNoise.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.engineBus);
    windNoise.start();

    // --- Subtle Sky-Sea Ambient Pad BGM (Warm Dmaj9 Airship Horizon Chord) ---
    this.bgmPadGain = this.ctx.createGain();
    this.bgmPadGain.gain.value = 0.032;
    this.bgmFilter = this.ctx.createBiquadFilter();
    this.bgmFilter.type = 'lowpass';
    this.bgmFilter.frequency.value = 640;
    this.bgmFilter.Q.value = 0.7;
    this.bgmPadGain.connect(this.bgmFilter);
    this.bgmFilter.connect(this.bgmBus);

    const chordFreqs = [146.83, 220.0, 277.18, 329.63]; // D3 A3 C#4 E4
    chordFreqs.forEach((f, idx) => {
      if (!this.ctx || !this.bgmPadGain) return;
      const o = this.ctx.createOscillator();
      o.type = idx % 2 === 0 ? 'triangle' : 'sine';
      o.frequency.value = f;
      o.detune.value = (idx - 1.5) * 4.5;
      const g = this.ctx.createGain();
      g.gain.value = idx === 0 ? 0.42 : 0.22;
      o.connect(g);
      g.connect(this.bgmPadGain);
      o.start();
    });
  }

  public update(
    rpm: number,
    throttle: number,
    ersOvertake: boolean,
    slipAudio: number,
    active: boolean,
    speedKmh = 0,
    drsActive = false
  ): void {
    if (
      !this.ctx ||
      !this.oscMain ||
      !this.oscSub ||
      !this.oscWhine ||
      !this.engineGain ||
      !this.whineGain ||
      !this.slipGain ||
      !this.windGain ||
      !this.windFilter
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.settings.muted || !active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      this.slipGain.gain.setTargetAtTime(0, now, 0.05);
      this.windGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }
    const freq = 58 + (rpm / 12800) * 245;
    this.oscMain.frequency.setTargetAtTime(freq, now, 0.038);
    this.oscSub.frequency.setTargetAtTime(freq * 0.5, now, 0.042);
    this.oscWhine.frequency.setTargetAtTime(freq * 3.1, now, 0.04);

    const vol = 0.048 + throttle * 0.048;
    this.engineGain.gain.setTargetAtTime(vol, now, 0.05);
    this.whineGain.gain.setTargetAtTime(ersOvertake ? 0.4 : 0.14, now, 0.06);
    this.slipGain.gain.setTargetAtTime(slipAudio * 0.068, now, 0.05);

    // High-speed aero wind rush above 175 km/h
    const windNorm = Math.max(0, Math.min(1, (speedKmh - 175) / 165));
    const windVol = windNorm * windNorm * (drsActive ? 0.075 : 0.044);
    this.windGain.gain.setTargetAtTime(windVol, now, 0.08);
    this.windFilter.frequency.setTargetAtTime(480 + windNorm * 950 + (drsActive ? 340 : 0), now, 0.08);
  }

  // --- Shared Tone Helper ---
  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    peakGain: number,
    type: OscillatorType = 'sine',
    delaySec = 0,
    bus: 'ui' | 'engine' = 'ui'
  ): void {
    const targetBus = bus === 'engine' ? this.engineBus : this.uiBus;
    const busVol = bus === 'engine' ? this.settings.engineVolume : this.settings.uiVolume;
    if (!this.ctx || !targetBus || this.settings.muted || busVol <= 0.01) return;
    if (this.ctx.state === 'suspended') return;
    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.012, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(targetBus);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private playNoiseBurst(durationSec: number, filterFreq: number, q: number, peakGain: number, bus: 'ui' | 'engine' = 'engine'): void {
    const targetBus = bus === 'engine' ? this.engineBus : this.uiBus;
    if (!this.ctx || !targetBus || !this.noiseBuffer || this.settings.muted) return;
    if (this.ctx.state === 'suspended') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(filterFreq, now);
    filt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peakGain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    src.connect(filt);
    filt.connect(g);
    g.connect(targetBus);
    src.start(now, Math.random() * 0.5, durationSec + 0.02);
  }

  // --- Iconic F1 Racing SFX (Batch B) ---
  public playStartBeep(isGo: boolean): void {
    if (isGo) {
      // LIGHTS OUT triumphant high tone!
      this.playTone(880, 885, 0.38, 0.14, 'triangle', 0, 'ui');
      this.playTone(1318.5, 1318.5, 0.34, 0.06, 'sine', 0, 'ui');
    } else {
      // Iconic 5-red-lights pulse beep
      this.playTone(440, 440, 0.13, 0.11, 'square', 0, 'ui');
    }
  }

  public playGearShift(upshift: boolean): void {
    if (upshift) {
      // Punchy motorsport upshift crack + quick drop
      this.playNoiseBurst(0.055, 580, 1.4, 0.09, 'engine');
      this.playTone(170, 95, 0.06, 0.075, 'triangle', 0, 'engine');
    } else {
      // Crisp downshift rev-match blip
      this.playTone(230, 340, 0.065, 0.06, 'sawtooth', 0, 'engine');
    }
  }

  public playKerbBump(): void {
    const now = performance.now();
    if (now - this.lastKerbMs < 75) return;
    this.lastKerbMs = now;
    this.playTone(115, 62, 0.055, 0.085, 'triangle', 0, 'engine');
  }

  public playImpact(intensity = 0.6): void {
    const now = performance.now();
    if (now - this.lastImpactMs < 130) return;
    this.lastImpactMs = now;
    const clamped = Math.max(0.25, Math.min(1, intensity));
    this.playNoiseBurst(0.18, 420 + clamped * 400, 1.1, 0.15 * clamped, 'engine');
    this.playTone(145, 48, 0.16, 0.16 * clamped, 'sawtooth', 0, 'engine');
  }

  public playDrsOpen(): void {
    this.playTone(620, 1280, 0.11, 0.06, 'sine', 0, 'engine');
    this.playNoiseBurst(0.14, 1950, 2.2, 0.055, 'engine');
  }

  public playApexChime(): void {
    this.playTone(880, 1318.5, 0.14, 0.055, 'sine', 0, 'ui');
    this.playTone(1760, 1760, 0.18, 0.032, 'triangle', 0.05, 'ui');
  }

  public playSectorChime(faster: boolean): void {
    if (faster) {
      this.playTone(783.99, 1046.5, 0.14, 0.065, 'triangle', 0, 'ui');
      this.playTone(1318.5, 1567.98, 0.2, 0.055, 'sine', 0.06, 'ui');
    } else {
      this.playTone(587.33, 523.25, 0.14, 0.045, 'triangle', 0, 'ui');
    }
  }

  // --- Commercial Game UI SFX ---
  public playHover(): void {
    this.playTone(1320, 1580, 0.032, 0.038, 'triangle');
  }

  public playTab(): void {
    this.playTone(880, 1140, 0.055, 0.055, 'triangle');
    this.playTone(1760, 1540, 0.04, 0.02, 'sine', 0.012);
  }

  public playConfirm(): void {
    this.playTone(659.25, 659.25, 0.11, 0.075, 'triangle', 0);
    this.playTone(987.77, 1318.5, 0.17, 0.062, 'sine', 0.038);
  }

  public playBack(): void {
    this.playTone(520, 340, 0.095, 0.06, 'triangle');
  }

  public playStinger(): void {
    if (!this.ctx || !this.uiBus || this.settings.muted || this.settings.uiVolume <= 0.01) return;
    if (this.ctx.state === 'suspended') return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.28);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(420, now);
    filt.frequency.exponentialRampToValueAtTime(2100, now + 0.13);
    filt.frequency.exponentialRampToValueAtTime(600, now + 0.26);
    filt.Q.value = 1.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.uiBus);
    src.start(now);

    this.playTone(587.33, 880, 0.22, 0.045, 'sine', 0.04);
  }

  public playLaunch(): void {
    this.playTone(440, 880, 0.14, 0.085, 'sawtooth', 0);
    this.playTone(880, 1318.5, 0.24, 0.075, 'triangle', 0.07);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.005, 0.34, 0.068, 'triangle', idx * 0.075);
    });
  }

  public playTelescopeOpen(): void {
    this.playTone(320, 620, 0.14, 0.055, 'triangle', 0);
    this.playTone(1180, 1420, 0.045, 0.04, 'sine', 0.11);
  }

  public playTelescopeClose(): void {
    this.playTone(580, 290, 0.12, 0.05, 'triangle', 0);
  }

  public playZoomTick(zoom: number): void {
    const base = 760 + Math.min(12, Math.max(2, zoom)) * 46;
    this.playTone(base, base * 1.08, 0.022, 0.028, 'triangle', 0);
  }

  public playTargetLock(): void {
    this.playTone(987.77, 1318.5, 0.09, 0.048, 'sine', 0);
    this.playTone(1975.5, 1975.5, 0.11, 0.026, 'sine', 0.045);
  }

  public playShutter(): void {
    this.playTone(1850, 520, 0.045, 0.075, 'triangle', 0);
    this.playTone(920, 420, 0.05, 0.045, 'sine', 0.045);
  }
}
