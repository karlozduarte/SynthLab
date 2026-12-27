import type { DrumTrackId, WaveformType } from './musicTheory';

interface ActiveVoice {
  oscillator: OscillatorNode;
  gainNode: GainNode;
  stopTimeoutId?: number;
}

export interface SynthParams {
  waveform: WaveformType;
  attack: number; // seconds
  release: number; // seconds
}

const WAVEFORM_GAIN_SCALE: Record<WaveformType, number> = {
  sine: 0.48,
  triangle: 0.54,
  square: 0.21,
  sawtooth: 0.22,
};

class SynthAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private synthGain: GainNode | null = null;
  private drumGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeVoices = new Map<string, ActiveVoice>();
  private isMuted = false;
  private masterVolume = 0.85;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.synthGain = this.ctx.createGain();
      this.synthGain.gain.value = 0.85;

      this.drumGain = this.ctx.createGain();
      this.drumGain.gain.value = 0.9;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-10, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(16, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.16, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : this.masterVolume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.72;

      this.synthGain.connect(this.compressor);
      this.drumGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.createNoiseBuffer();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getCurrentTime(): number {
    return this.ensureContext().currentTime;
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVolume, now, 0.015);
    }
  }

  public async resetAudio(): Promise<void> {
    this.releaseAllNotes(0.05);
    this.isMuted = false;

    if (this.ctx) {
      try {
        if (this.ctx.state === 'closed') {
          this.ctx = null;
        } else {
          await this.ctx.resume();
          // Re-verify master gain is restored
          if (this.masterGain) {
            this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
            this.masterGain.gain.setValueAtTime(this.masterVolume, this.ctx.currentTime);
          }
        }
      } catch {
        this.ctx = null;
      }
    }

    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Ignore if browser still blocks
      }
    }

    // Play a gentle confirming ping so user hears audio is active again
    this.playReadyPing();
  }

  private playReadyPing(): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.07); // E5
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playSuccessChord(): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    const now = ctx.currentTime + 0.06;
    // Warm C major triad chime (C5, E5, G5)
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.52);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.56);
    });
  }

  public playInterval(freq1: number, freq2: number): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    const now = ctx.currentTime + 0.03;

    // Gentle pure sine + faint triangle blend so beating/dissonance vs consonance is unmistakably audible
    [freq1, freq2].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.03);
      gain.gain.setValueAtTime(0.22, now + 0.78);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 1.4);

      // Subtle second harmonic to clarify intervals
      const over = ctx.createOscillator();
      const overGain = ctx.createGain();
      over.type = 'triangle';
      over.frequency.setValueAtTime(freq, now);

      overGain.gain.setValueAtTime(0.0001, now);
      overGain.gain.linearRampToValueAtTime(0.06, now + 0.03);
      overGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

      over.connect(overGain);
      overGain.connect(this.masterGain!);
      over.start(now);
      over.stop(now + 1.2);
    });
  }

  public playSequentialInterval(freq1: number, freq2: number): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    const baseTime = ctx.currentTime + 0.04;

    // Note 1 plays first, followed cleanly by Note 2 0.58s later
    const sequence = [
      { freq: freq1, start: baseTime, duration: 0.52 },
      { freq: freq2, start: baseTime + 0.58, duration: 0.68 },
    ];

    for (const item of sequence) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(item.freq, item.start);

      gain.gain.setValueAtTime(0.0001, item.start);
      gain.gain.linearRampToValueAtTime(0.28, item.start + 0.025);
      gain.gain.setValueAtTime(0.24, item.start + item.duration * 0.55);
      gain.gain.exponentialRampToValueAtTime(0.0001, item.start + item.duration);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(item.start);
      osc.stop(item.start + item.duration + 0.04);

      // Gentle triangle overtone for clear pitch perception
      const over = ctx.createOscillator();
      const overGain = ctx.createGain();
      over.type = 'triangle';
      over.frequency.setValueAtTime(item.freq, item.start);

      overGain.gain.setValueAtTime(0.0001, item.start);
      overGain.gain.linearRampToValueAtTime(0.07, item.start + 0.025);
      overGain.gain.exponentialRampToValueAtTime(0.0001, item.start + item.duration * 0.9);

      over.connect(overGain);
      overGain.connect(this.masterGain);
      over.start(item.start);
      over.stop(item.start + item.duration + 0.04);
    }
  }

  public noteOn(noteId: string, frequency: number, params: SynthParams): void {
    const ctx = this.ensureContext();
    if (!this.synthGain) return;

    // Cleanly release any previous instance of the same note
    const existing = this.activeVoices.get(noteId);
    if (existing) {
      this.forceStopVoice(existing, ctx.currentTime);
      this.activeVoices.delete(noteId);
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gainNode = this.ctx!.createGain();

    osc.type = params.waveform;
    osc.frequency.setValueAtTime(frequency, now);

    const peakGain = WAVEFORM_GAIN_SCALE[params.waveform];
    const attackTime = Math.max(0.005, params.attack);

    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.linearRampToValueAtTime(peakGain, now + attackTime);

    osc.connect(gainNode);
    gainNode.connect(this.synthGain);
    osc.start(now);

    this.activeVoices.set(noteId, { oscillator: osc, gainNode });
  }

  public noteOff(noteId: string, releaseSeconds: number): void {
    const voice = this.activeVoices.get(noteId);
    if (!voice || !this.ctx) return;

    this.activeVoices.delete(noteId);

    const now = this.ctx.currentTime;
    const release = Math.max(0.03, releaseSeconds);
    const param = voice.gainNode.gain;

    try {
      const currentVal = Math.max(0.0001, param.value);
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(currentVal, now);
      }
      param.exponentialRampToValueAtTime(0.0001, now + release);
    } catch {
      param.setValueAtTime(0.0001, now + release);
    }

    const stopTime = now + release + 0.04;
    try {
      voice.oscillator.stop(stopTime);
    } catch {
      // Oscillator may already be stopped
    }

    voice.stopTimeoutId = window.setTimeout(() => {
      try {
        voice.oscillator.disconnect();
        voice.gainNode.disconnect();
      } catch {
        // Already disconnected
      }
    }, (release + 0.12) * 1000);
  }

  public releaseAllNotes(releaseSeconds = 0.12): void {
    const keys = Array.from(this.activeVoices.keys());
    for (const key of keys) {
      this.noteOff(key, releaseSeconds);
    }
  }

  private forceStopVoice(voice: ActiveVoice, now: number): void {
    if (voice.stopTimeoutId !== undefined) {
      window.clearTimeout(voice.stopTimeoutId);
    }
    try {
      voice.gainNode.gain.cancelScheduledValues(now);
      voice.gainNode.gain.setTargetAtTime(0.0001, now, 0.008);
      voice.oscillator.stop(now + 0.035);
    } catch {
      // Already stopped
    }
  }

  public triggerDrum(track: DrumTrackId, scheduledTime?: number): void {
    const ctx = this.ensureContext();
    if (!this.drumGain) return;
    const time = scheduledTime ?? ctx.currentTime;

    switch (track) {
      case 'kick':
        this.playKick(ctx, this.drumGain, time);
        break;
      case 'snare':
        this.playSnare(ctx, this.drumGain, time);
        break;
      case 'hihat':
        this.playHiHat(ctx, this.drumGain, time);
        break;
      case 'clap':
        this.playClap(ctx, this.drumGain, time);
        break;
    }
  }

  private playKick(ctx: AudioContext, dest: AudioNode, time: number): void {
    // Sub body oscillator
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);

    gain.gain.setValueAtTime(0.95, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.36);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.38);

    // Subtle punch click
    const click = ctx.createOscillator();
    const clickGain = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(280, time);
    click.frequency.exponentialRampToValueAtTime(65, time + 0.028);

    clickGain.gain.setValueAtTime(0.32, time);
    clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.035);

    click.connect(clickGain);
    clickGain.connect(dest);
    click.start(time);
    click.stop(time + 0.04);
  }

  private playSnare(ctx: AudioContext, dest: AudioNode, time: number): void {
    // Crisp filtered noise burst
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.setValueAtTime(1100, time);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.55, time);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.19);

      noise.connect(highpass);
      highpass.connect(noiseGain);
      noiseGain.connect(dest);
      noise.start(time);
      noise.stop(time + 0.21);
    }

    // Tonal body shell
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, time);
    body.frequency.exponentialRampToValueAtTime(115, time + 0.09);

    bodyGain.gain.setValueAtTime(0.45, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

    body.connect(bodyGain);
    bodyGain.connect(dest);
    body.start(time);
    body.stop(time + 0.13);
  }

  private playHiHat(ctx: AudioContext, dest: AudioNode, time: number): void {
    if (!this.noiseBuffer) return;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(7600, time);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(10200, time);
    bandpass.Q.setValueAtTime(0.8, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.068);

    noise.connect(highpass);
    highpass.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(dest);
    noise.start(time);
    noise.stop(time + 0.08);
  }

  private playClap(ctx: AudioContext, dest: AudioNode, time: number): void {
    if (!this.noiseBuffer) return;

    // Classic TR-808 multi-tap clap bursts
    const burstOffsets = [0, 0.011, 0.022];
    for (const offset of burstOffsets) {
      const burstTime = time + offset;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1320, burstTime);
      filter.Q.setValueAtTime(1.5, burstTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.42, burstTime);
      gain.gain.exponentialRampToValueAtTime(0.001, burstTime + 0.035);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      noise.start(burstTime);
      noise.stop(burstTime + 0.04);
    }

    // Tail slap
    const tailTime = time + 0.028;
    const tail = ctx.createBufferSource();
    tail.buffer = this.noiseBuffer;

    const tailFilter = ctx.createBiquadFilter();
    tailFilter.type = 'bandpass';
    tailFilter.frequency.setValueAtTime(1250, tailTime);
    tailFilter.Q.setValueAtTime(1.1, tailTime);

    const tailGain = ctx.createGain();
    tailGain.gain.setValueAtTime(0.46, tailTime);
    tailGain.gain.exponentialRampToValueAtTime(0.001, tailTime + 0.19);

    tail.connect(tailFilter);
    tailFilter.connect(tailGain);
    tailGain.connect(dest);
    tail.start(tailTime);
    tail.stop(tailTime + 0.21);
  }
}

export const audioEngine = new SynthAudioEngine();
