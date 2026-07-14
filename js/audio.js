// Synthesized 8-bit style sound effects via WebAudio. No external assets.

const AudioSys = (() => {
  let ctx = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;

  function ac() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function env(gain, t0, peak, decay) {
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
  }

  function tone(type, f0, f1, dur, peak) {
    if (muted) return;
    const a = ac();
    const t0 = a.currentTime;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    env(g, t0, peak, dur);
    o.connect(g).connect(a.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function noise(dur, peak, filterFreq) {
    if (muted) return;
    const a = ac();
    const t0 = a.currentTime;
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = a.createBufferSource();
    src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(filterFreq, t0);
    f.frequency.exponentialRampToValueAtTime(120, t0 + dur);
    const g = a.createGain();
    env(g, t0, peak, dur);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t0);
  }

  // Minimal pulse-bass loop, keeps the arcade mood without assets.
  const BASSLINE = [55, 55, 82.4, 55, 65.4, 65.4, 98, 73.4];
  function musicTick() {
    if (muted) return;
    const a = ac();
    const t0 = a.currentTime;
    const f = BASSLINE[musicStep % BASSLINE.length];
    musicStep++;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = "square";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.03, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    o.connect(g).connect(a.destination);
    o.start(t0);
    o.stop(t0 + 0.24);
    if (musicStep % 2 === 0) {
      const h = a.createOscillator();
      const hg = a.createGain();
      h.type = "triangle";
      h.frequency.value = f * 4;
      hg.gain.setValueAtTime(0.012, t0);
      hg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
      h.connect(hg).connect(a.destination);
      h.start(t0);
      h.stop(t0 + 0.14);
    }
  }

  return {
    unlock() { ac(); },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() { return muted; },
    shoot()      { tone("square", 880, 220, 0.09, 0.05); },
    enemyShoot() { tone("sawtooth", 320, 90, 0.12, 0.03); },
    hit()        { tone("square", 200, 60, 0.08, 0.06); },
    explode()    { noise(0.35, 0.22, 1400); tone("triangle", 140, 30, 0.3, 0.12); },
    bigExplode() { noise(0.8, 0.3, 900); tone("triangle", 90, 20, 0.7, 0.16); },
    powerup()    { tone("square", 440, 880, 0.08, 0.06); setTimeout(() => tone("square", 660, 1320, 0.1, 0.06), 70); },
    oneUp()      { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone("square", f, f, 0.1, 0.06), i * 90)); },
    playerDie()  { noise(0.6, 0.3, 700); tone("sawtooth", 400, 40, 0.5, 0.1); },
    bomb()       { noise(1.0, 0.35, 600); tone("sine", 60, 20, 0.9, 0.2); },
    startMusic() {
      if (musicTimer) return;
      musicTimer = setInterval(musicTick, 250);
    },
    stopMusic() {
      clearInterval(musicTimer);
      musicTimer = null;
    },
  };
})();
