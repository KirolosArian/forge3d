/**
 * Pure Web Audio API Beat & SFX Synthesizer for Forge3D Rig & Animate.
 * All audio is synthesized in code — zero external audio files.
 * Autoplay-safe: AudioContext starts ONLY after an explicit user click.
 */

export type BeatPreset = "hiphop" | "house" | "trap";

export class ForgeSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private volume = 0.65;
  private muted = false;
  private bpm = 120;
  private preset: BeatPreset = "hiphop";
  private playing = false;
  private step = 0;
  private nextNoteTime = 0;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private onBeatListeners = new Set<(beatIndex: number, isQuarter: boolean) => void>();

  /** Must be called from a user click/gesture handler */
  public ensureStarted(): boolean {
    if (typeof window === "undefined") return false;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return false;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      this.streamDest = this.ctx.createMediaStreamDestination();
      this.masterGain.connect(this.streamDest);

      // Shared 0.5s white noise buffer for snare / hi-hat / whoosh / riser
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  public getAudioStreamTrack(): MediaStreamTrack | null {
    if (!this.streamDest) return null;
    return this.streamDest.stream.getAudioTracks()[0] || null;
  }

  public setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public setBpm(nextBpm: number) {
    this.bpm = Math.min(180, Math.max(60, nextBpm));
  }

  public setPreset(nextPreset: BeatPreset) {
    this.preset = nextPreset;
  }

  public onBeat(cb: (beatIndex: number, isQuarter: boolean) => void) {
    this.onBeatListeners.add(cb);
    return () => {
      this.onBeatListeners.delete(cb);
    };
  }

  public startBeat() {
    if (!this.ensureStarted() || !this.ctx) return;
    if (this.playing) return;
    this.playing = true;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.04;

    this.timerId = setInterval(() => {
      this.scheduleLookahead();
    }, 25);
  }

  public stopBeat() {
    this.playing = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private scheduleLookahead() {
    if (!this.ctx || !this.playing) return;
    const sixteenthSec = 60 / this.bpm / 4;

    while (this.nextNoteTime < this.ctx.currentTime + 0.1) {
      this.scheduleStep(this.step, this.nextNoteTime);
      this.nextNoteTime += sixteenthSec;
      this.step = (this.step + 1) % 16;
    }
  }

  private scheduleStep(step: number, time: number) {
    if (!this.ctx || !this.masterGain) return;

    const isQuarter = step % 4 === 0;
    if (isQuarter || step % 2 === 0) {
      const delayMs = Math.max(0, (time - this.ctx.currentTime) * 1000);
      setTimeout(() => {
        if (!this.playing) return;
        this.onBeatListeners.forEach((cb) => cb(Math.floor(step / 4), isQuarter));
      }, delayMs);
    }

    if (this.preset === "hiphop") {
      // Boom-bap Hip-hop pattern
      if (step === 0 || step === 7 || step === 10) this.triggerKick(time, 1.0);
      if (step === 4 || step === 12) this.triggerSnare(time, 0.85);
      if (step % 2 === 0) this.triggerHat(time, step % 4 === 2 ? 0.36 : 0.22);
    } else if (this.preset === "house") {
      // Four-on-the-floor House
      if (step % 4 === 0) this.triggerKick(time, 1.0);
      if (step === 4 || step === 12) this.triggerSnare(time, 0.78);
      if (step % 4 === 2) this.triggerHat(time, 0.45);
      else if (step % 2 === 1) this.triggerHat(time, 0.16);
    } else {
      // Trap 808 + rapid hi-hat rolls
      if (step === 0 || step === 6 || step === 10 || step === 14) {
        this.triggerKick(time, 1.05);
      }
      if (step === 8) this.triggerSnare(time, 0.95);
      if (step % 2 === 0 || step === 11 || step === 13 || step === 15) {
        this.triggerHat(time, step >= 11 ? 0.34 : 0.24);
      }
    }
  }

  private triggerKick(time: number, gainAmt: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    g.gain.setValueAtTime(0.9 * gainAmt, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.3);
  }

  private triggerSnare(time: number, gainAmt: number) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(950, time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5 * gainAmt, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.17);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(time);
    noise.stop(time + 0.18);

    const tone = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    tone.type = "triangle";
    tone.frequency.setValueAtTime(195, time);
    tone.frequency.exponentialRampToValueAtTime(95, time + 0.08);
    tg.gain.setValueAtTime(0.32 * gainAmt, time);
    tg.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
    tone.connect(tg);
    tg.connect(this.masterGain);
    tone.start(time);
    tone.stop(time + 0.11);
  }

  private triggerHat(time: number, gainAmt: number) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(6500, time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.26 * gainAmt, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start(time);
    src.stop(time + 0.06);
  }

  public playProjectorClick() {
    if (!this.ensureStarted() || !this.ctx || !this.masterGain || !this.noiseBuffer) {
      return;
    }
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(2100, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.03);
  }

  public playWhoosh() {
    if (!this.ensureStarted() || !this.ctx || !this.masterGain || !this.noiseBuffer) {
      return;
    }
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(320, t);
    bp.frequency.exponentialRampToValueAtTime(2400, t + 0.2);
    bp.frequency.exponentialRampToValueAtTime(420, t + 0.42);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.16);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.45);
  }

  public playImpact() {
    if (!this.ensureStarted() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.24);
    g.gain.setValueAtTime(0.65, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  public playRiser() {
    if (!this.ensureStarted() || !this.ctx || !this.masterGain || !this.noiseBuffer) {
      return;
    }
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 2.8;
    bp.frequency.setValueAtTime(240, t);
    bp.frequency.exponentialRampToValueAtTime(3200, t + 0.38);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.02, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.34);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.44);
  }

  public dispose() {
    this.stopBeat();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
