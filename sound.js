"use strict";
/* Âm thanh: nhạc xuân tự soạn và tiếng động, tạo bằng Web Audio (không dùng file nhạc có bản quyền).
   Nhạc chỉ bắt đầu khi người dùng bấm nút, vì trình duyệt chặn nhạc tự phát. */
const sound = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  const BEAT = 60 / 132 / 2; // một nốt móc đơn
  // Mỗi ký tự là một móc đơn trên thang ngũ cung c d e g a (chữ hoa: cao hơn một quãng tám), "." là nghỉ
  const TUNE = ("g.gaC.a. g.e.d.e. g.gaC.D. E.D.C... E.EDC.a. C.a.g.e. d.ega.g. c...g.a. "
    + "C.CDE.E. D.CaC... a.aCD.D. C.age... g.aCE.D. C.Da.ge. d.eg.a.e C...C...").replace(/ /g, "");
  const HZ = { c: 261.6, d: 293.7, e: 329.6, g: 392, a: 440, C: 523.3, D: 587.3, E: 659.3, G: 784, A: 880 };
  const BASS = "ccccaagccgdccagc"; // mỗi ô nhịp một nốt trầm
  let ctx, out, musicGain, starting, on = true, lastTick = 0;
  try { on = localStorage.getItem("ddv_sound") !== "off"; } catch { /* trình duyệt chặn lưu trữ */ }

  function pluck(c, to, hz, t, vol, len) {
    for (const [mul, type, v] of [[1, "triangle", 1], [2, "sine", 0.35], [3, "sine", 0.12]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = hz * mul;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * v, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len / mul);
      o.connect(g); g.connect(to); o.start(t); o.stop(t + len);
    }
  }
  function drum(c, to, t, vol, hz = 130) {
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz * 0.4, t + 0.16);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(g); g.connect(to); o.start(t); o.stop(t + 0.25);
  }
  function noise(c, to, t, vol, len, hz, type = "highpass") {
    const b = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = type; f.frequency.value = hz; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(to); s.start(t);
  }

  // Dựng một vòng nhạc: mỗi tiếng chỉ tính một lần rồi cộng vào đúng chỗ, tiếng ngân cuối vòng gối sang đầu vòng.
  function render() {
    const rate = 22050, size = Math.round(TUNE.length * BEAT * rate), mix = new Float32Array(size), cache = {};
    const make = (len, f) => Float32Array.from({ length: Math.round(len * rate) }, (_, i) => f(i / rate, i / (len * rate)));
    const add = (key, beat, vol, build) => {
      const v = (cache[key] ??= build()), at = Math.round(beat * BEAT * rate);
      for (let i = 0; i < v.length; i++) mix[(at + i) % size] += v[i] * vol;
    };
    const string = (hz) => () => make(0.7, (t, p) => {
      const w = 2 * Math.PI * hz * t;
      return Math.min(1, t / 0.004) * (1 - p) * (Math.sin(w) * Math.exp(-5 * t) + 0.45 * Math.sin(2 * w) * Math.exp(-8 * t) + 0.25 * Math.sin(3 * w) * Math.exp(-12 * t) + 0.12 * Math.sin(5 * w) * Math.exp(-20 * t));
    });
    const skin = (hz) => () => make(0.25, (t, p) => (1 - p) * Math.exp(-12 * t) * Math.sin(2 * Math.PI * hz * (t * 0.5 + (1 - Math.exp(-18 * t)) / 30)));
    const cymbal = (len) => () => { let last = 0; return make(len, (t, p) => { const n = Math.random() * 2 - 1, h = n - last; last = n; return h * (1 - p) ** 3; }); };
    for (let i = 0; i < TUNE.length; i++) {
      const n = TUNE[i], k = i % 8, b = BASS[Math.floor(i / 8)];
      if (n !== ".") add("n" + n, i, 0.5, string(HZ[n]));
      if (k % 4 === 0) add("b" + b, i, 0.5, string(HZ[b] / 2));
      if (k === 0 || k === 3 || k === 4) add("trong", i, k ? 0.5 : 0.8, skin(120));
      if (k === 6 || k === 7) add("trongnho", i, 0.3, skin(210));
      if (k % 2 === 0) add(k === 4 ? "chum" : "lac", i, k === 4 ? 0.13 : 0.06, cymbal(k === 4 ? 0.2 : 0.05));
    }
    let peak = 0;
    for (const x of mix) peak = Math.max(peak, Math.abs(x));
    return { rate, mix: mix.map((x) => (x / peak) * 0.85) };
  }

  async function start() {
    if (!on || !AC) return;
    try {
      if (!ctx) {
        ctx = new AC();
        out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
        musicGain = ctx.createGain(); musicGain.gain.value = 0.4; musicGain.connect(out);
      }
      ctx.resume();
      if (starting) return;
      starting = true;
      await new Promise((done) => setTimeout(done, 50)); // để nút bấm phản hồi trước khi dựng nhạc
      const { rate, mix } = render();
      const s = ctx.createBufferSource();
      s.buffer = ctx.createBuffer(1, mix.length, rate); s.buffer.getChannelData(0).set(mix); s.loop = true;
      s.connect(musicGain); s.start();
    } catch { /* không có âm thanh thì vẫn quay bình thường */ }
  }
  const live = () => on && ctx && ctx.state === "running";

  function tick() {
    if (!live() || ctx.currentTime - lastTick < 0.05) return;
    lastTick = ctx.currentTime;
    noise(ctx, out, ctx.currentTime, 0.5, 0.03, 2400, "bandpass");
  }
  function win() {
    if (!live()) return;
    const t = ctx.currentTime;
    musicGain.gain.setTargetAtTime(0.12, t, 0.05); musicGain.gain.setTargetAtTime(0.4, t + 2.2, 0.5);
    ["c", "e", "g", "C", "E", "G"].forEach((n, i) => pluck(ctx, out, HZ[n], t + i * 0.1, 0.3, 1.1));
    for (let i = 0; i < 5; i++) { drum(ctx, out, t + i * 0.3, 0.5, 90); noise(ctx, out, t + i * 0.3 + 0.05, 0.18, 0.5, 1800); }
  }

  const btn = document.getElementById("sound");
  const paint = () => {
    btn.setAttribute("aria-pressed", on);
    btn.title = on ? "Tắt âm thanh" : "Bật âm thanh";
  };
  btn.addEventListener("click", () => {
    on = !on;
    try { localStorage.setItem("ddv_sound", on ? "on" : "off"); } catch { /* trình duyệt chặn lưu trữ */ }
    paint();
    if (on) start(); else ctx?.suspend();
  });
  document.addEventListener("visibilitychange", () => {
    if (ctx && on) document.hidden ? ctx.suspend() : ctx.resume();
  });
  paint();
  return { start, tick, win, render };
})();
