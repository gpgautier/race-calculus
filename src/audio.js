const asset = (path) => `${import.meta.env.BASE_URL}${path}`;

const SAMPLE_URLS = {
  crash: asset("sounds/crash-botsing.m4a"),
  bomb: asset("sounds/snelheidsbom.m4a"),
  chase: asset("sounds/politieachtervolging.m4a"),
};

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.engine = null;
    this.engineGain = null;
    this.master = null;
    this.sampleGain = null;
    this.buffers = {};
    this.encoded = null;
    this.decoding = null;
    this.chaseSource = null;
    this.chaseGain = null;
    this.chaseWanted = false;
    this.megaphone = null;
    this.activeSamples = {
      crash: null,
      bomb: null,
      chase: null,
    };
    this.preload();
  }

  preload() {
    const fetchBuf = async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Kon geluid niet laden: ${url}`);
      return response.arrayBuffer();
    };
    this.encoded = {
      crash: fetchBuf(SAMPLE_URLS.crash),
      bomb: fetchBuf(SAMPLE_URLS.bomb),
      chase: fetchBuf(SAMPLE_URLS.chase),
    };
  }

  async decodeSamples() {
    if (this.buffers.crash && this.buffers.bomb && this.buffers.chase) return;
    if (!this.ctx) return;
    if (this.decoding) return this.decoding;
    this.decoding = (async () => {
      const [crash, bomb, chase] = await Promise.all([
        this.encoded.crash,
        this.encoded.bomb,
        this.encoded.chase,
      ]);
      this.buffers.crash = await this.ctx.decodeAudioData(crash.slice(0));
      this.buffers.bomb = await this.ctx.decodeAudioData(bomb.slice(0));
      this.buffers.chase = await this.ctx.decodeAudioData(chase.slice(0));
      if (this.chaseWanted) this.playChase();
    })().catch(() => {
      this.decoding = null;
    });
    return this.decoding;
  }

  ensure() {
    if (this.ctx) return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.18;
    this.master.connect(ctx.destination);
    this.sampleGain = ctx.createGain();
    this.sampleGain.gain.value = 0.92;
    this.megaphone = this.createMegaphone(ctx);
    this.sampleGain.connect(this.megaphone.input);
    this.megaphone.output.connect(ctx.destination);

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = 70;
    filter.type = "lowpass";
    filter.frequency.value = 420;
    gain.gain.value = 0;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start();
    this.engine = osc;
    this.engineGain = gain;
    this.filter = filter;

    const bike = ctx.createOscillator();
    const bikeHigh = ctx.createOscillator();
    const bikeFilter = ctx.createBiquadFilter();
    const bikeGain = ctx.createGain();
    const pulse = ctx.createOscillator();
    const pulseGain = ctx.createGain();
    bike.type = "sawtooth";
    bikeHigh.type = "square";
    bike.frequency.value = 90;
    bikeHigh.frequency.value = 180;
    bikeFilter.type = "bandpass";
    bikeFilter.frequency.value = 680;
    bikeFilter.Q.value = 1.4;
    bikeGain.gain.value = 0;
    pulse.type = "sine";
    pulse.frequency.value = 18;
    pulseGain.gain.value = 0.045;
    this.bikePulseGain = pulseGain;
    bike.connect(bikeFilter);
    bikeHigh.connect(bikeFilter);
    bikeFilter.connect(bikeGain);
    pulse.connect(pulseGain);
    pulseGain.connect(bikeGain.gain);
    bikeGain.connect(this.master);
    bike.start();
    bikeHigh.start();
    pulse.start();
    this.bike = bike;
    this.bikeHigh = bikeHigh;
    this.bikeGain = bikeGain;
    this.bikeFilter = bikeFilter;
    this.bikePulse = pulse;
    this.bikeMode = false;
    this.lastPop = 0;
    this.decodeSamples();
  }

  resume() {
    this.ensure();
    if (this.ctx.state === "suspended") this.ctx.resume();
    this.decodeSamples();
  }

  createMegaphone(ctx) {
    const input = ctx.createGain();
    const highpass = ctx.createBiquadFilter();
    const peak = ctx.createBiquadFilter();
    const lowpass = ctx.createBiquadFilter();
    const shaper = ctx.createWaveShaper();
    const output = ctx.createGain();

    highpass.type = "highpass";
    highpass.frequency.value = 520;
    highpass.Q.value = 0.7;
    peak.type = "peaking";
    peak.frequency.value = 1750;
    peak.Q.value = 1.05;
    peak.gain.value = 3.8;
    lowpass.type = "lowpass";
    lowpass.frequency.value = 3600;
    lowpass.Q.value = 0.75;

    const curve = new Float32Array(256);
    for (let i = 0; i < curve.length; i += 1) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 1.35);
    }
    shaper.curve = curve;
    shaper.oversample = "2x";
    output.gain.value = 1.05;

    input.connect(highpass);
    highpass.connect(peak);
    peak.connect(lowpass);
    lowpass.connect(shaper);
    shaper.connect(output);
    return { input, output };
  }

  stopSample(name) {
    const active = this.activeSamples[name];
    if (!active) return;
    try {
      active.source.stop();
    } catch {
      // Source may already have ended.
    }
    active.source.disconnect();
    active.gain.disconnect();
    this.activeSamples[name] = null;
    if (name === "chase") {
      this.chaseSource = null;
      this.chaseGain = null;
    }
  }

  playSample(name, volume = 1, offset = 0) {
    const buffer = this.buffers[name];
    if (!buffer || !this.sampleGain) return false;
    if (this.activeSamples[name]) return true;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(this.sampleGain);
    source.onended = () => {
      if (this.activeSamples[name]?.source === source) this.stopSample(name);
    };
    source.start(0, Math.min(offset, Math.max(0, buffer.duration - 0.05)));
    this.activeSamples[name] = { source, gain };
    if (name === "chase") {
      this.chaseSource = source;
      this.chaseGain = gain;
    }
    return true;
  }

  setEngine(speed, maxSpeed, running, gear = 1, bike = false) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const ratio = Math.max(0, speed / maxSpeed);
    this.bikeMode = bike;
    if (bike) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.05);
      const tone = 78 + gear * 16 + ratio * 260;
      this.bike.frequency.setTargetAtTime(tone, t, 0.06);
      this.bikeHigh.frequency.setTargetAtTime(tone * 2.02, t, 0.06);
      this.bikeFilter.frequency.setTargetAtTime(520 + ratio * 1600, t, 0.08);
      this.bikePulse.frequency.setTargetAtTime(12 + ratio * 22, t, 0.08);
      this.bikeGain.gain.setTargetAtTime(running ? 0.11 + ratio * 0.16 : 0, t, 0.06);
      this.bikePulseGain.gain.setTargetAtTime(running ? 0.045 : 0, t, 0.06);
      if (running && ratio > 0.35 && t - this.lastPop > 0.55 + Math.random() * 0.5) {
        this.lastPop = t;
        this.beep(90 + Math.random() * 40, 0.07, "square", 0.05);
      }
    } else {
      this.bikeGain.gain.setTargetAtTime(0, t, 0.05);
      this.bikePulseGain.gain.setTargetAtTime(0, t, 0.05);
      const gearTone = 48 + gear * 10;
      this.engine.frequency.setTargetAtTime(gearTone + ratio * 150, t, 0.08);
      this.filter.frequency.setTargetAtTime(280 + ratio * 900, t, 0.1);
      this.engineGain.gain.setTargetAtTime(running ? 0.08 + ratio * 0.12 : 0, t, 0.08);
    }
  }

  revBike() {
    this.ensure();
    this.beep(160, 0.12, "sawtooth", 0.1);
    setTimeout(() => this.beep(240, 0.14, "sawtooth", 0.11), 90);
    setTimeout(() => this.beep(320, 0.18, "square", 0.09), 190);
    setTimeout(() => this.beep(140, 0.1, "square", 0.06), 340);
  }

  beep(freq, duration, type = "square", volume = 0.12) {
    this.ensure();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = volume;
    osc.connect(gain);
    gain.connect(this.master);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.stop(this.ctx.currentTime + duration);
  }

  crash() {
    this.ensure();
    this.stopChase();
    if (this.playSample("crash", 1, 1.1)) return;
    this.beep(90, 0.55, "sawtooth", 0.22);
    this.beep(50, 0.8, "square", 0.16);
    setTimeout(() => this.beep(70, 0.4, "sawtooth", 0.14), 280);
    setTimeout(() => this.beep(40, 0.5, "square", 0.12), 620);
  }

  explode() {
    this.ensure();
    this.stopChase();
    if (this.playSample("bomb", 1, 0.25)) return;
    this.beep(40, 0.7, "sawtooth", 0.28);
    this.beep(70, 0.45, "square", 0.18);
  }

  correct() {
    this.beep(523, 0.12, "triangle", 0.12);
    setTimeout(() => this.beep(784, 0.16, "triangle", 0.12), 90);
  }

  coin() {
    this.beep(988, 0.07, "square", 0.07);
    setTimeout(() => this.beep(1319, 0.12, "square", 0.07), 60);
  }

  wrong() {
    this.beep(180, 0.22, "square", 0.12);
  }

  playChase() {
    this.chaseWanted = true;
    this.ensure();
    if (this.activeSamples.chase) return;
    if (!this.buffers.chase) {
      this.decodeSamples();
      return;
    }
    this.playSample("chase", 0.62, 0.7);
  }

  stopChase() {
    this.chaseWanted = false;
    this.stopSample("chase");
  }

  siren() {
    if (this.buffers.chase || this.chaseWanted) return;
    this.beep(740, 0.12, "square", 0.06);
    setTimeout(() => this.beep(520, 0.12, "square", 0.06), 130);
  }
}
