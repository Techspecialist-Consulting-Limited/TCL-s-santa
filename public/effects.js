// Motion helpers, celebration particles and drifting gold dust. All of it rests for reduced motion.
const motion = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Phones and tablets have little memory to spare for a page; so do older computers.
  const lite = matchMedia('(pointer: coarse)').matches || navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4;
  document.documentElement.classList.toggle('lite', lite);
  const can = typeof Element.prototype.animate === 'function';
  const COLOURS = ['#f26622', '#3c80ef', '#ffd166', '#f4f6fa', '#ffd166'];
  const EASE = 'cubic-bezier(.22,.8,.24,1)';
  const SPRING = 'cubic-bezier(.3,1.45,.5,1)';

  // Animate and resolve when done. With reduced motion only a short fade remains.
  function play(el, frames, options = {}) {
    if (!el || !can) return Promise.resolve();
    if (still) {
      if (frames[0].opacity === undefined) return Promise.resolve();
      frames = frames.map(f => ({ opacity: f.opacity ?? 1 }));
      options = { duration: 180, fill: options.fill };
    }
    return el.animate(frames, { easing: EASE, ...options }).finished.catch(() => {});
  }

  const wait = ms => new Promise(r => setTimeout(r, still ? 0 : ms));
  const rand = (a, b) => a + Math.random() * (b - a);

  function fitCanvas(canvas, ctx) {
    const ratio = Math.min(devicePixelRatio || 1, lite ? 1.25 : 2);
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  /* ---------- Confetti, sparks and fireworks ---------- */
  const canvas = document.getElementById('confetti');
  const ctx = canvas.getContext('2d');
  let bits = [], last = 0, running = false;

  function frame(now) {
    const step = Math.min((now - last) / 1000, 0.05);
    last = now;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    bits = bits.filter(b => b.life > 0 && b.y < innerHeight + 30);
    for (const b of bits) {
      b.vy += b.g * step;
      const drag = Math.max(0, 1 - b.drag * step);
      b.vx *= drag; b.vy *= drag;
      b.x += b.vx * step; b.y += b.vy * step; b.a += b.spin * step; b.life -= step;
      ctx.globalAlpha = Math.max(0, Math.min(1, b.life * 1.4));
      ctx.fillStyle = ctx.strokeStyle = b.c;
      if (b.kind === 'spark') {
        ctx.lineWidth = b.s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - b.vx * 0.06, b.y - b.vy * 0.06);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.a);
        const flip = Math.abs(Math.cos(b.a * 1.8));
        if (b.kind === 'streamer') ctx.fillRect(-b.s * 1.1, -1.5, b.s * 2.2, 3 * flip + 1);
        else ctx.fillRect(-b.s / 2, -b.s / 3, b.s, (b.s * 0.66) * flip + 1);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    if (bits.length) requestAnimationFrame(frame);
    // An empty canvas the size of the screen still holds memory, so it is given back.
    else { running = false; canvas.width = canvas.height = 0; }
  }

  function add(list) {
    if (still) return;
    if (!running) fitCanvas(canvas, ctx);
    bits.push(...(lite ? list.filter((_, i) => i % 2 === 0) : list));
    if (!running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    }
  }

  const particle = (x, y, angle, speed, extra) => ({
    x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, a: rand(0, 7), spin: rand(-9, 9),
    c: COLOURS[Math.floor(rand(0, COLOURS.length))], g: 800, drag: 1.3, kind: 'paper', s: rand(7, 13), life: rand(2, 3), ...extra,
  });

  // A directed blast, in degrees: -90 is straight up.
  function cannon(x, y, degrees, count = 60, power = 1) {
    sound.pop();
    const reach = Math.max(0.7, innerHeight / 800) * power;
    add(Array.from({ length: count }, (_, i) => particle(x, y, (degrees + rand(-19, 19)) * Math.PI / 180, rand(420, 1350) * reach,
      { drag: 1.5, kind: i % 5 === 0 ? 'streamer' : 'paper' })));
  }

  // A ring of streaks that opens and falls.
  function firework(x, y, colour, count = 34) {
    sound.crackle();
    const reach = Math.max(0.75, Math.min(1.5, innerWidth / 800));
    add(Array.from({ length: count }, (_, i) => particle(x, y, (i / count) * Math.PI * 2, rand(250, 330) * reach,
      { c: colour, kind: 'spark', s: rand(2, 3.4), g: 190, drag: 2.3, life: rand(0.9, 1.4) })));
  }

  function sparks(x, y, count = 22) {
    sound.ping();
    add(Array.from({ length: count }, () => particle(x, y, rand(0, Math.PI * 2), rand(120, 380),
      { c: COLOURS[2], kind: 'spark', s: rand(1.5, 3), g: 240, drag: 2.6, life: rand(0.5, 1) })));
  }

  function clear() {
    bits = [];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  /* ---------- Gold dust behind everything ---------- */
  if (!still && !lite) {
    const dust = document.getElementById('dust'), dctx = dust.getContext('2d');
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 32;
    const s = sprite.getContext('2d');
    const glow = s.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, 'rgba(255,240,190,1)');
    glow.addColorStop(0.3, 'rgba(255,209,102,.6)');
    glow.addColorStop(1, 'rgba(255,209,102,0)');
    s.fillStyle = glow;
    s.fillRect(0, 0, 32, 32);
    let motes = [], then = 0;
    const size = () => {
      fitCanvas(dust, dctx);
      motes = Array.from({ length: Math.min(46, Math.round(innerWidth * innerHeight / 22000)) },
        () => ({ x: rand(0, innerWidth), y: rand(0, innerHeight), r: rand(2, 9), v: rand(5, 18), p: rand(0, 7) }));
    };
    const drift = now => {
      // Thirty frames a second is plenty for something this slow.
      if (now - then > 33) {
        const step = Math.min((now - then) / 1000, 0.05);
        then = now;
        dctx.clearRect(0, 0, innerWidth, innerHeight);
        for (const m of motes) {
          m.y -= m.v * step; m.p += step;
          if (m.y < -20) { m.y = innerHeight + 20; m.x = rand(0, innerWidth); }
          dctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(m.p * 0.8));
          dctx.drawImage(sprite, m.x + Math.sin(m.p * 0.6) * 14, m.y, m.r * 2, m.r * 2);
        }
      }
      requestAnimationFrame(drift);
    };
    addEventListener('resize', size);
    size();
    requestAnimationFrame(drift);
  }

  return { still, lite, play, wait, cannon, firework, sparks, clear, EASE, SPRING };
})();
