/* Sound for the greeting: sleigh bells, chimes and a little carol, made in the browser.
   There are no audio files to download, so it costs nothing on a slow phone. A browser only
   allows sound after a tap, so it wakes on the first tap and stays quiet until then. */
const sound = (() => {
  const KEY = 'tcl-sound';
  const AC = window.AudioContext || window.webkitAudioContext;
  const button = document.getElementById('sound');
  // The admin's preview frame never plays sound.
  const preview = new URLSearchParams(location.search).has('preview');
  let stored = null;
  try { stored = localStorage.getItem(KEY); } catch { /* private browsing */ }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let on = Boolean(AC) && !preview && (stored ? stored === 'on' : !reduced);
  let ctx = null, compressor = null, out = null, grain = null;

  function unlock() {
    if (!on || !AC) return;
    if (!ctx) {
      ctx = new AC();
      compressor = ctx.createDynamicsCompressor();
      compressor.connect(ctx.destination);
      out = ctx.createGain();
      out.gain.value = 0.9;
      out.connect(compressor);
      grain = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
      const data = grain.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  const ok = () => on && ctx && ctx.state !== 'closed';
  const now = () => ctx.currentTime + 0.03;
  const rand = (a, b) => a + Math.random() * (b - a);

  function envelope(gain, at, peak, attack, dur) {
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  }

  function tone(freq, at, dur, vol, glideTo) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.setValueAtTime(freq, at);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, at + dur);
    envelope(gain, at, vol, 0.006, dur);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  // A struck bell: a fundamental with the stretched overtones that make it ring like metal.
  function bell(freq, at, vol, dur = 1.5) {
    [[1, 1], [2.76, 0.42], [5.4, 0.18], [8.93, 0.08]].forEach(([ratio, share], i) => {
      if (freq * ratio < 12000) tone(freq * ratio, at, dur / (1 + i * 0.9), vol * share);
    });
  }

  function hiss(at, dur, vol, type, from, to, q = 1, attack = 0.008) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = grain;
    src.loop = true;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    if (to) filter.frequency.exponentialRampToValueAtTime(to, at + dur);
    envelope(gain, at, vol, attack, dur);
    src.connect(filter).connect(gain).connect(out);
    src.start(at, Math.random());
    src.stop(at + dur + 0.05);
  }

  /* ---------- Sounds ---------- */

  // Sleigh bells: a quick shower of small bright rings that swells and fades.
  function jingle(vol = 0.5, hits = 18, span = 0.95) {
    if (!ok()) return;
    const t = now();
    for (let i = 0; i < hits; i++) {
      const at = t + (i / hits) * span + rand(0, 0.025);
      const swell = 0.35 + 0.65 * Math.sin(Math.PI * (i + 0.5) / hits);
      const f = rand(2800, 5400);
      tone(f, at, rand(0.12, 0.22), vol * 0.09 * swell);
      tone(f * 1.504, at, rand(0.08, 0.16), vol * 0.06 * swell);
      hiss(at, 0.05, vol * 0.07 * swell, 'highpass', 6500);
    }
  }

  const ping = () => { if (ok()) bell(1760, now(), 0.1, 0.9); };

  function whoosh() {
    if (ok()) hiss(now(), 0.6, 0.32, 'bandpass', 320, 2800, 0.8, 0.18);
  }

  function chime() {
    if (!ok()) return;
    const t = now();
    [659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => bell(f, t + i * 0.11, 0.13, 1.4));
  }

  function pop() {
    if (!ok()) return;
    const t = now();
    hiss(t, 0.3, 0.38, 'lowpass', 1800, 200, 0.7, 0.003);
    tone(150, t, 0.2, 0.3, 45);
  }

  function crackle() {
    if (!ok()) return;
    const t = now();
    tone(650, t, 0.34, 0.05, 2000);
    for (let i = 0; i < 12; i++) hiss(t + 0.34 + rand(0, 0.7), 0.05, rand(0.06, 0.14), 'highpass', 5000);
    bell([1318.5, 1568, 1976][Math.floor(rand(0, 3))], t + 0.34, 0.07, 0.9);
  }

  // The first line of "Jingle Bells" (public domain) on bells, with sleigh bells under it.
  function carol() {
    if (!ok()) return;
    const E = 659.25, G = 783.99, C = 523.25, D = 587.33;
    const tune = [[E, .3], [E, .3], [E, .6], [E, .3], [E, .3], [E, .6], [E, .3], [G, .3], [C, .45], [D, .15], [E, 1.2]];
    let at = now();
    tune.forEach(([f, beat]) => { bell(f, at, 0.17, 1.2); at += beat; });
    jingle(0.35, 22, 3.6);
  }

  // Cuts whatever is still sounding, so a quick tap on Back never leaves the old screen ringing.
  function stop() {
    if (!ctx || !out) return;
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(compressor);
  }

  /* ---------- The on/off button ---------- */

  function paint() {
    if (!button) return;
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Sound on. Turn sound off' : 'Sound off. Turn sound on');
    button.classList.toggle('muted', !on);
  }

  function toggle() {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private browsing */ }
    if (on) { unlock(); ping(); } else stop();
    paint();
  }

  if (button) {
    if (!AC || preview) button.hidden = true;
    else {
      button.hidden = false;
      button.addEventListener('click', toggle);
      paint();
    }
  }
  ['click', 'touchend', 'keydown'].forEach(type => addEventListener(type, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else if (on) ctx.resume().catch(() => {});
  });

  return { unlock, jingle, ping, whoosh, chime, pop, crackle, carol, stop, toggle, get on() { return on; } };
})();
