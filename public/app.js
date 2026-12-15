(() => {
  const $ = id => document.getElementById(id);
  const { play, wait, cannon, firework, sparks, EASE, SPRING } = motion;
  const scenes = [...document.querySelectorAll('.scene[data-n]')];
  const params = new URLSearchParams(location.search);
  const previewing = params.has('preview') && window.parent !== window;

  let current = 1, busy = false, ready = false, data = null, photos = [], introRun = [], timers = [];

  const scene = n => scenes[n - 1];
  const el = (tag, className, textContent) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (textContent) node.textContent = textContent;
    return node;
  };
  const centre = node => {
    const b = node.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  };
  // Celebrations that belong to a scene are dropped if the reader has moved on.
  const later = (ms, run) => timers.push(setTimeout(run, ms));
  const forget = () => { timers.forEach(clearTimeout); timers = []; };

  // Headlines arrive word by word; screen readers still hear one sentence.
  function words(node, text) {
    const spoken = el('span', 'sr-only', text);
    const seen = text.split(/\s+/).flatMap((w, i) => {
      const span = el('span', 'word', w);
      span.setAttribute('aria-hidden', 'true');
      return i ? [' ', span] : [span];
    });
    node.replaceChildren(spoken, ...seen);
  }

  /* ---------- Filling the screen ----------
     Each composition is measured in em, so finding the largest font-size that fits sizes all of it. */

  const FIT = {
    1: { box: () => scene(1).querySelector('.compose'), min: 10, max: 40 },
    2: { box: () => $('letter'), min: 14.5, max: 30 },
    4: { box: () => $('finale'), min: 11, max: 36 },
  };

  function fit(n) {
    const rule = FIT[n], node = scene(n);
    if (!rule || node.hidden) return;
    const box = rule.box();
    const row = n === 1 && getComputedStyle(box).flexDirection === 'row';
    const fits = () => {
      if (node.scrollHeight > innerHeight + 1) return false;
      // A headline word must never have to break.
      const tooWide = [...box.querySelectorAll('.headline .word')].some(w => w.offsetWidth > w.parentElement.clientWidth);
      if (tooWide) return false;
      if (!row) return true;
      const gap = parseFloat(getComputedStyle(box).columnGap) || 0;
      return [...box.children].reduce((w, part) => w + part.offsetWidth, gap) <= box.clientWidth;
    };
    let max = rule.max;
    // On a narrow screen the year is the widest thing, about 24.8em across.
    if (n === 1 && !row) max = Math.min(max, (innerWidth - 20) / 24.8);
    if (n === 4) max = Math.min(max, box.clientWidth / 23);
    const largest = () => {
      let low = rule.min, high = max;
      for (let i = 0; i < 9; i++) {
        const size = (low + high) / 2;
        box.style.fontSize = `${size}px`;
        if (fits()) low = size;
        else high = size;
      }
      box.style.fontSize = `${Math.max(rule.min, low)}px`;
    };
    box.classList.remove('dense');
    largest();
    // A very long name or message gets a tighter letter rather than a longer page.
    if (n === 2 && !fits()) {
      box.classList.add('dense');
      largest();
    }
  }

  /* ---------- Content ---------- */

  function fill(next) {
    data = next;
    const { opening, reflection, closing } = data.campaign;
    const name = data.name || '';
    $('title').textContent = opening.title;
    $('yearText').textContent = opening.year;
    $('tagline').textContent = opening.tagline;
    $('peekName').textContent = name || 'our friend';
    $('envelope').classList.toggle('long', name.length > 22);
    // Tone marks with no ready-made letter (Yoruba, for one) sit properly only in the system font.
    const marked = /\p{M}/u.test(name.normalize('NFC'));
    $('peekName').classList.toggle('marked', marked);
    $('who').classList.toggle('marked', marked);

    words($('h2'), data.headline);
    const hello = CAMPAIGN_DEFAULTS.salutation(data.audience, name);
    $('salute').textContent = hello.lead;
    $('who').textContent = hello.name;
    $('message').replaceChildren(...data.message.split('\n').map(line => el('p', '', line)));

    words($('h3'), reflection.headline);
    $('sub').textContent = reflection.text;

    words($('h4'), closing.headline);
    // The new year is set large under the holiday greeting, one digit at a time.
    const year = el('span', 'next-year');
    year.append(...[...(closing.year || '')].map(d => el('span', '', d)));
    const lines = [el('span', 'lead', closing.greeting), year];
    lines.forEach(line => line.setAttribute('aria-hidden', 'true'));
    $('holiday').replaceChildren(el('span', 'sr-only', `${closing.greeting} ${closing.year || ''}`), ...lines);
    $('wish').replaceChildren(...closing.wish.split('\n').filter(Boolean).map(line => el('span', '', line)));
    $('signoff').textContent = closing.signoff;
    $('from').textContent = closing.from;

    photos = [...data.campaign.photos];
    galleryKey = '';
  }

  /* ---------- Opening ---------- */

  function buildYears(year) {
    const end = Number(year) || 2026;
    $('yearStage').replaceChildren(...Array.from({ length: 7 }, (_, i) => {
      const value = String(end - 6 + i);
      const item = el('span', i === 6 ? 'yr final' : 'yr');
      item.append(el('b', '', value.slice(0, 2)), el('i', '', value.slice(2)), el('u', '', '.'));
      return item;
    }));
  }

  // How leisurely the first screen is: 1 is brisk, higher is slower.
  const YEAR_PACE = 1.65, ARRIVAL_PACE = 1.45;

  // The years turn over one after another, then this year lands. Resolves when it has.
  function rollYears() {
    const years = [...$('yearStage').children];
    introRun = [];
    if (motion.still || !years[0]?.animate) return Promise.resolve();
    const starts = [0, 150, 270, 390, 520, 670], lengths = [330, 270, 250, 260, 300, 380];
    const below = 'translateY(.62em) rotateX(-75deg)', above = 'translateY(-.62em) rotateX(75deg)';
    introRun = years.slice(0, 6).map((year, i) => year.animate(
      [{ opacity: 0, transform: below }, { opacity: 1, transform: 'none', offset: 0.45 }, { opacity: 0, transform: above }],
      { duration: lengths[i] * YEAR_PACE, delay: starts[i] * YEAR_PACE, easing: 'linear' }));
    introRun.push(years[6].animate(
      [{ opacity: 0, transform: `${below} scale(.8)` }, { opacity: 1, transform: 'scale(1.16)', offset: 0.55 }, { opacity: 1, transform: 'none' }],
      { duration: 640 * YEAR_PACE, delay: 860 * YEAR_PACE, easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'backwards' }));
    introRun.push($('swoosh').animate(
      [{ opacity: 0, transform: 'scaleX(0)' }, { opacity: 1, transform: 'none' }],
      { duration: 520 * YEAR_PACE, delay: 1350 * YEAR_PACE, easing: EASE, fill: 'backwards' }));
    later(1220 * YEAR_PACE, () => {
      if (current !== 1) return;
      const { x, y } = centre($('yearStage'));
      sparks(x, y, 34);
    });
    return new Promise(r => setTimeout(r, 1200 * YEAR_PACE));
  }

  const waiting = () => [$('tagline'), $('envelope'), $('open')];

  // Supporting line, then the envelope, the name inside it, and the way in.
  function reveal() {
    waiting().forEach(n => n.classList.remove('wait'));
    const add = (node, frames, delay, duration = 650, easing = SPRING) => {
      if (motion.still || !node.animate) return;
      introRun.push(node.animate(frames, { delay: delay * ARRIVAL_PACE, duration: duration * ARRIVAL_PACE, easing, fill: 'backwards' }));
    };
    add($('tagline'), [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], 0, 520, EASE);
    add($('envelope'), [{ opacity: 0, transform: 'translateY(55%) scale(.72) rotate(-7deg)' }, { opacity: 1, transform: 'none' }], 130, 820);
    add($('peek'), [{ transform: 'translateY(34%)' }, { transform: 'none' }], 620, 640);
    add($('peekName'), [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], 900, 520);
    add($('seal'), [{ opacity: 0, transform: 'scale(2.2) rotate(-35deg)' }, { opacity: 1, transform: 'none' }], 760, 560);
    add($('open'), [{ opacity: 0, transform: 'translateY(22px) scale(.9)' }, { opacity: 1, transform: 'none' }], 820, 560);
    later(1250 * ARRIVAL_PACE, () => {
      if (current !== 1 || busy) return;
      const { x, y } = centre($('seal'));
      sparks(x, y, 16);
    });
  }

  const skipIntro = () => introRun.forEach(a => a.finish());

  // The envelope leans gently towards a mouse pointer.
  if (!motion.still && matchMedia('(pointer: fine)').matches) {
    addEventListener('pointermove', e => {
      if (current !== 1) return;
      const { x, y } = centre($('envelope'));
      const lean = d => Math.max(-1, Math.min(1, d / 500));
      $('tilt').style.setProperty('--ry', `${lean(e.clientX - x) * 9}deg`);
      $('tilt').style.setProperty('--rx', `${lean(y - e.clientY) * 7}deg`);
    }, { passive: true });
  }

  /* ---------- Scene changes ---------- */

  function setScene(n) {
    current = n;
    // Confetti falls behind the finale's words and buttons, never over them.
    $('confetti').classList.toggle('behind', n === 4);
    document.body.classList.remove('calm');
    if (previewing) window.parent.postMessage({ type: 'wrapped-scene', scene: n }, location.origin);
    $('backdrop').dataset.scene = n;
    $('progress').hidden = false;
    [...$('progress').children].forEach((dot, i) => dot.classList.toggle('on', i < n));
    $('announce').textContent = `Screen ${n} of 4`;
  }

  // Cancels what script started; the ambient motion written in CSS carries on.
  const stop = node => node.getAnimations?.({ subtree: true }).forEach(a => {
    if (!(a instanceof CSSAnimation)) a.cancel();
  });

  function show(n) {
    stop(scene(n));
    scene(n).hidden = false;
    scrollTo(0, 0);
    fit(n);
  }

  function hide(node) {
    node.hidden = true;
    stop(node);
  }

  const rise = (node, delay, distance = 24, duration = 560) => play(node,
    [{ opacity: 0, transform: `translateY(${distance}px)` }, { opacity: 1, transform: 'none' }],
    { duration, delay, fill: 'backwards' });

  const kinetic = (node, delay) => node.querySelectorAll('.word').forEach((word, i) => play(word,
    [{ opacity: 0, transform: 'translateY(.75em) rotate(7deg) scale(.85)' }, { opacity: 1, transform: 'none' }],
    { duration: 560, delay: delay + i * 85, easing: SPRING, fill: 'backwards' }));

  const drawn = (node, delay) => play(node,
    [{ opacity: 0, transform: 'scaleX(0)' }, { opacity: 1, transform: 'none' }],
    { duration: 600, delay, fill: 'backwards' });

  function enter(n) {
    const node = scene(n), controls = node.querySelector('.controls');
    if (n === 2) {
      kinetic($('h2'), 520);
      drawn(node.querySelector('.rule'), 840);
      rise(node.querySelector('.dear'), 740);
      play($('who'), [{ opacity: 0, transform: 'scale(.55)' }, { opacity: 1, transform: 'none' }], { duration: 640, delay: 860, easing: SPRING, fill: 'backwards' });
      [...$('message').children].forEach((p, i) => rise(p, 1020 + i * 140));
      rise(controls, 1050);
      later(1150, () => {
        const { x, y } = centre($('who'));
        sparks(x, y, 30);
      });
    }
    if (n === 3) {
      later(250, () => sound.chime());
      kinetic($('h3'), 60);
      rise($('sub'), 340);
      rise(controls, 800);
      showGallery(true);
    }
    if (n === 4) {
      kinetic($('h4'), 100);
      play($('gift'), [{ opacity: 0, transform: 'perspective(900px) rotateX(55deg) translateY(30%) scale(.5)' }, { opacity: 1, transform: 'none' }], { duration: 850, delay: 320, easing: SPRING, fill: 'backwards' });
      play($('bow'), [{ opacity: 0, transform: 'scale(.1) rotate(-24deg)' }, { opacity: 1, transform: 'none' }], { duration: 760, delay: 800, easing: SPRING, fill: 'backwards' });
      rise($('holiday').querySelector('.lead'), 760);
      $('holiday').querySelectorAll('.next-year span').forEach((digit, i) => play(digit,
        [{ opacity: 0, transform: 'translateY(-.55em) rotateX(90deg) scale(1.5)' }, { opacity: 1, transform: 'none' }],
        { duration: 620, delay: 1000 + i * 150, easing: SPRING, fill: 'backwards' }));
      drawn($('gift').querySelector('.rule'), 1650);
      rise($('wish'), 1750);
      rise(node.querySelector('.signoff'), 1950);
      rise(controls, 2100);
      // The celebration builds: two cannons as the year lands, then three bursts above it.
      later(1350, () => {
        cannon(-10, innerHeight * 0.92, -62, 70);
        cannon(innerWidth + 10, innerHeight * 0.92, -118, 70);
      });
      later(1900, () => firework(innerWidth * 0.2, innerHeight * 0.2, '#ffd166'));
      later(2300, () => firework(innerWidth * 0.82, innerHeight * 0.14, '#6fa6ff'));
      later(2750, () => firework(innerWidth * 0.55, innerHeight * 0.1, '#ff8a3d'));
      later(1500, () => sound.carol());
      // Then the screen settles into a still, warm composition.
      later(4600, () => document.body.classList.add('calm'));
    }
    // Scene 2 arrives by flight, so the scene itself must not fade.
    return n === 2 ? Promise.resolve() : play(node, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
  }

  async function go(n) {
    if (busy || !ready || n === current || n < 1 || n > 4) return;
    busy = true;
    forget();
    motion.clear();
    sound.stop();
    const from = current, forward = n > from;
    try {
      if (from === 1 && n === 2) await openEnvelope();
      else if (from === 2 && n === 3) await letterToPhotos();
      else if (from === 3 && n === 4) await sweepToFinale();
      else {
        await play(scene(from), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${forward ? -60 : 60}px) scale(.96)` }], { duration: 280, fill: 'forwards' });
        hide(scene(from));
        if (n === 1) resetEnvelope();
        show(n);
        setScene(n);
        if (n === 3) showGallery(false);
        await play(scene(n), [{ opacity: 0, transform: `translateX(${forward ? 60 : -60}px) scale(.96)` }, { opacity: 1, transform: 'none' }], { duration: 440 });
      }
      scene(n).querySelector('h1,h2').focus({ preventScroll: true });
    } finally {
      busy = false;
    }
  }

  // Move an element so that it starts exactly where another one was.
  function flyFrom(node, start, duration) {
    const end = node.getBoundingClientRect();
    return play(node, [
      { transformOrigin: 'top left', transform: `translate(${start.left - end.left}px,${start.top - end.top}px) scale(${start.width / end.width},${start.height / end.height})` },
      { transformOrigin: 'top left', transform: 'none' },
    ], { duration, easing: 'cubic-bezier(.6,0,.15,1)', fill: 'backwards' });
  }

  // The seal breaks, the flap lifts, the letter rises, and that letter and envelope fill the next screen.
  async function openEnvelope() {
    skipIntro();
    const envelope = $('envelope'), peek = $('peek');
    const seal = centre($('seal'));
    sound.jingle();
    sparks(seal.x, seal.y, 30);
    await play($('seal'), [{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'scale(1.3) rotate(-10deg)', offset: 0.4 }, { opacity: 0, transform: 'translateY(120%) rotate(45deg) scale(.5)' }], { duration: 380, fill: 'forwards' });
    // How far the letter may rise: the screen was fitted to the closed envelope, so on a short window
    // a full rise would carry the letter off the top. It stops below the progress bar instead.
    const env = envelope.getBoundingClientRect(), top = peek.getBoundingClientRect();
    const midY = env.top + env.height / 2;
    const openTop = midY + (top.top - midY) * 1.06 + env.height * 0.09;
    const lift = Math.max(0, Math.min(top.height * 0.52, (openTop - 48) / 1.06));
    envelope.classList.add('opening');
    play(envelope, [{ transform: 'none' }, { transform: 'translateY(9%) scale(1.06)' }], { duration: 760, fill: 'forwards' });
    await play($('flap'), [{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(180deg)' }], { duration: 360, easing: 'ease-in-out', fill: 'forwards' });
    envelope.classList.add('open');
    // The title and button leave while the letter rises, so only the envelope is left to hand over.
    scene(1).querySelectorAll('.s1-type, .s1-open .btn').forEach(node =>
      node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, easing: 'ease-out', fill: 'forwards' }));
    await play(peek, [{ transform: 'none' }, { transform: `translateY(-${lift}px)` }], { duration: 440, easing: SPRING, fill: 'forwards' });

    if (!peek.animate || motion.still) {
      hide(scene(1));
      show(2);
      setScene(2);
      return enter(2);
    }
    const paperStart = peek.getBoundingClientRect(), pocketStart = $('envFront').getBoundingClientRect();
    // The new letter and pocket start exactly on top of the old ones, so the old envelope can go at once.
    scene(1).querySelector('.compose').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' });
    show(2);
    setScene(2);
    // The letter's side rule belongs to the finished page; it arrives as the paper lands.
    play($('letter').querySelector('.letter-head'), [{ borderRightColor: 'transparent' }, { borderRightColor: 'rgb(200 137 28 / .45)' }],
      { duration: 360, delay: 640, fill: 'backwards' });
    sound.whoosh();
    const flight = [flyFrom($('paper'), paperStart, 820), flyFrom($('pocket'), pocketStart, 820)];
    play($('letter').querySelector('.pocket-seal'),
      [{ opacity: 0, transform: 'scale(2.4) rotate(30deg)' }, { opacity: 1, transform: 'none' }],
      { duration: 480, delay: 800, easing: SPRING, fill: 'backwards' });
    enter(2);
    await Promise.all(flight);
    hide(scene(1));
  }

  // The letter folds down to a point, and the year's photographs are dealt out from it.
  async function letterToPhotos() {
    const letter = $('letter');
    sound.whoosh();
    const toY = innerHeight * 0.56 - centre(letter).y;
    await play(letter, [
      { opacity: 1, transform: 'none' },
      { opacity: 1, transform: `translateY(${toY * 0.4}px) rotate(-4deg) scale(.7)`, offset: 0.55 },
      { opacity: 0, transform: `translateY(${toY}px) rotate(9deg) scale(.18)` },
    ], { duration: 480, easing: 'cubic-bezier(.5,0,.7,.4)', fill: 'forwards' });
    hide(scene(2));
    show(3);
    setScene(3);
    await enter(3);
  }

  // The photographs gather, silk bands cross the screen, and the finale is underneath.
  async function sweepToFinale() {
    const old = scene(3), sweep = $('sweep');
    sound.whoosh();
    if (motion.still || !old.animate) {
      hide(old);
    } else {
      const middle = centre($('gallery'));
      old.querySelectorAll('.shot').forEach((shot, i) => {
        const c = centre(shot);
        play(shot, [{ transform: 'none', opacity: 1 }, { transform: `translate(${middle.x - c.x}px,${middle.y - c.y}px) scale(.25) rotate(${i % 2 ? 24 : -24}deg)`, opacity: 0.4 }],
          { duration: 480, delay: i * 35, easing: 'cubic-bezier(.6,0,.8,.3)', fill: 'forwards' });
      });
      await wait(300);
      sweep.classList.add('on');
      const bands = [...sweep.children].map((band, i) => play(band,
        [{ transform: 'translateX(-145%) skewX(-20deg)' }, { transform: 'translateX(145%) skewX(-20deg)' }],
        { duration: 1000, delay: i * 90, easing: 'cubic-bezier(.75,0,.25,1)', fill: 'both' }));
      await wait(520);
      hide(old);
      Promise.all(bands).then(() => sweep.classList.remove('on'));
    }
    show(4);
    setScene(4);
    enter(4);
    await wait(600);
  }

  function resetEnvelope() {
    const envelope = $('envelope');
    envelope.classList.remove('opening', 'open');
    stop(scene(1));
  }

  async function replay() {
    if (busy) return;
    busy = true;
    forget();
    motion.clear();
    await play(scene(current), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.9)' }], { duration: 340, fill: 'forwards' });
    scenes.forEach(hide);
    resetEnvelope();
    galleryKey = '';
    waiting().forEach(n => n.classList.add('wait'));
    setScene(1);
    buildYears(data.campaign.opening.year);
    show(1);
    busy = false;
    $('open').focus({ preventScroll: true });
    await rollYears();
    if (current === 1) reveal();
  }

  /* ---------- Photographs ---------- */

  let galleryKey = '', shown = 0;

  // Without photographs the screen still has something to look at.
  function artwork() {
    const art = el('div', 'artwork');
    art.setAttribute('aria-hidden', 'true');
    art.innerHTML = `<svg viewBox="0 0 320 320">
      <defs>
        <radialGradient id="orb" cx=".35" cy=".3" r=".8"><stop stop-color="#b9d4ff"/><stop offset=".35" stop-color="#3c80ef"/><stop offset="1" stop-color="#132f6b"/></radialGradient>
        <radialGradient id="ember" cx=".3" cy=".3" r=".9"><stop stop-color="#ffd0a0"/><stop offset=".4" stop-color="#f26622"/><stop offset="1" stop-color="#7c2708"/></radialGradient>
      </defs>
      <g><circle cx="126" cy="130" r="92" fill="url(#orb)"/></g>
      <g><path d="M190 78a100 100 0 0 1 0 200Z" fill="url(#ember)"/></g>
      <g><circle cx="112" cy="234" r="46" fill="none" stroke="url(#gold)" stroke-width="20"/></g>
      <g><path d="M8 204C92 86 208 262 312 52" fill="none" stroke="url(#gold)" stroke-width="9" stroke-linecap="round"/></g>
      <g><path d="m250 8 11 31 31 11-31 11-11 31-11-31-31-11 31-11Z" fill="url(#gold)"/></g>
      <g><circle cx="44" cy="70" r="17" fill="url(#ember)"/></g>
      <g><circle cx="284" cy="268" r="24" fill="url(#orb)"/></g>
    </svg>`;
    return art;
  }

  function tile(photo) {
    const button = el('button', 'shot');
    button.type = 'button';
    const image = el('img');
    image.src = photo.thumb || photo.url;
    image.alt = photo.alt || 'TCL team photograph';
    image.decoding = 'async';
    image.style.objectPosition = `${photo.focus?.x ?? 50}% ${photo.focus?.y ?? 50}%`;
    // A broken photograph is dropped and the others close up.
    image.addEventListener('error', () => {
      if (!photos.includes(photo)) return;
      photos = photos.filter(p => p !== photo);
      galleryKey = '';
      if (current === 3) showGallery(false);
    }, { once: true });
    button.append(image);
    button.addEventListener('click', () => openPhoto(photos.indexOf(photo)));
    return button;
  }

  // Deal the photographs out from the middle of the space.
  function place(spread, group, width, height, animate, later) {
    collage.layout(group, width, height, 10).forEach((cell, i) => {
      const node = tile(group[i]);
      const tilt = group.length > 1 ? [-2.2, 1.8, 1.3, -1.6, 2, -1.2][i % 6] : -0.6;
      node.style.cssText = `left:${cell.x}px;top:${cell.y}px;width:${cell.w}px;height:${cell.h}px;rotate:${tilt}deg;--d:${i * -1.7}s`;
      // Wide cells need the larger file to stay sharp. On a phone, only a photograph shown alone
      // gets it: several full-size pictures at once can exhaust the memory and close the page.
      if (cell.w * devicePixelRatio > 800 && (!motion.lite || photos.length === 1)) node.firstChild.src = group[i].url;
      if (later) node.firstChild.loading = 'lazy';
      spread.append(node);
      if (!animate) return;
      const dx = width / 2 - (cell.x + cell.w / 2), dy = height / 2 - (cell.y + cell.h / 2);
      play(node, [
        { opacity: 0, transform: `translate(${dx}px,${dy}px) scale(.3) rotate(${i % 2 ? -28 : 28}deg)` },
        { opacity: 1, transform: `translate(${dx * 0.6}px,${dy * 0.6}px) scale(.75) rotate(${i % 2 ? 9 : -9}deg)`, offset: 0.35 },
        { opacity: 1, transform: 'none' },
      ], { duration: 900, delay: 120 + i * 120, easing: 'cubic-bezier(.3,1.25,.45,1)', fill: 'backwards' });
    });
  }

  function showGallery(animate) {
    const gallery = $('gallery');
    const width = gallery.clientWidth, height = gallery.clientHeight;
    if (!width || !height) return;
    const key = `${width}x${height}:${photos.length}`;
    if (key === galleryKey && !animate) return;
    galleryKey = key;
    gallery.replaceChildren();
    if (!photos.length) {
      const art = artwork();
      gallery.append(art);
      if (animate) art.querySelectorAll('g').forEach((shape, i) => play(shape,
        [{ opacity: 0, transform: 'scale(.2) rotate(-60deg)' }, { opacity: 1, transform: 'none' }],
        { duration: 850, delay: 120 + i * 100, easing: SPRING, fill: 'backwards' }));
      return;
    }
    const groups = collage.pages(photos);
    const many = groups.length > 1;
    const track = el('div', 'pages');
    gallery.append(track);
    const usable = height - (many ? 52 : 0);
    groups.forEach((group, p) => {
      const page = el('div', 'page');
      // The inset keeps tilted corners and their glow inside the box.
      const spread = el('div', 'spread');
      page.append(spread);
      track.append(page);
      place(spread, group, width - 24, usable - 24, animate && p === 0, p > 0);
    });
    if (many) gallery.append(pager(track, groups.length));
  }

  function pager(track, count) {
    const bar = el('div', 'pager');
    const label = el('span', '', `1 of ${count}`);
    const index = () => Math.round(track.scrollLeft / track.clientWidth);
    const arrow = (step, path, name) => {
      const button = el('button');
      button.type = 'button';
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
      button.setAttribute('aria-label', name);
      button.addEventListener('click', () => track.scrollTo({ left: (index() + step) * track.clientWidth, behavior: motion.still ? 'auto' : 'smooth' }));
      return button;
    };
    track.addEventListener('scroll', () => { label.textContent = `${index() + 1} of ${count}`; }, { passive: true });
    bar.append(arrow(-1, 'm15 5-7 7 7 7', 'Earlier photographs'), label, arrow(1, 'm9 5 7 7-7 7', 'More photographs'));
    return bar;
  }

  function preload() {
    // The first page only; the rest load when it is swiped to.
    photos.slice(0, 6).forEach(p => { new Image().src = p.thumb || p.url; });
  }

  /* ---------- Large photograph ---------- */

  const lightbox = $('lightbox');

  function openPhoto(index) {
    if (!photos.length) return;
    shown = (index + photos.length) % photos.length;
    const photo = photos[shown];
    $('bigPhoto').src = photo.url;
    $('bigPhoto').alt = photo.alt || 'TCL team photograph';
    $('bigCaption').textContent = photo.alt || '';
    $('prevPhoto').hidden = $('nextPhoto').hidden = photos.length < 2;
    if (!lightbox.open) {
      lightbox.showModal();
      play(lightbox, [{ opacity: 0, transform: 'scale(.85)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: SPRING });
    }
  }

  $('closePhoto').addEventListener('click', () => lightbox.close());
  $('prevPhoto').addEventListener('click', () => openPhoto(shown - 1));
  $('nextPhoto').addEventListener('click', () => openPhoto(shown + 1));
  lightbox.addEventListener('click', e => { if (e.target === lightbox) lightbox.close(); });
  let swipeFrom = null;
  lightbox.addEventListener('touchstart', e => { swipeFrom = e.touches[0].clientX; }, { passive: true });
  lightbox.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - swipeFrom;
    if (swipeFrom !== null && Math.abs(dx) > 50) openPhoto(shown + (dx < 0 ? 1 : -1));
    swipeFrom = null;
  }, { passive: true });

  /* ---------- Input ---------- */

  $('open').addEventListener('click', () => go(2));
  $('envelope').addEventListener('click', () => go(2));
  $('replay').addEventListener('click', replay);
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(Number(b.dataset.go))));

  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    if (lightbox.open) return openPhoto(shown + step);
    if (current > 1 || step > 0) go(current + step);
  });

  // Swipe between screens, but never while handling photographs.
  let touch = null;
  addEventListener('touchstart', e => {
    touch = e.touches.length === 1 && !e.target.closest('.gallery, dialog, button') ? e.touches[0] : null;
  }, { passive: true });
  addEventListener('touchend', e => {
    if (!touch || current === 1) return;
    const dx = e.changedTouches[0].clientX - touch.clientX, dy = e.changedTouches[0].clientY - touch.clientY;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) go(current + (dx < 0 ? 1 : -1));
    touch = null;
  }, { passive: true });

  let resizeTimer;
  function reflow() {
    if (!ready) return;
    fit(current);
    if (current === 3) showGallery(false);
  }
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(reflow, 160);
  });
  document.fonts?.ready.then(reflow);

  /* ---------- Loading ---------- */

  // Shown when a link names nobody.
  const general = campaign => ({
    audience: 'partner',
    name: '',
    headline: CAMPAIGN_DEFAULTS.audiences.partner.headline,
    message: 'Warm wishes from all of us at TechSpecialist as another remarkable year comes to a close.',
    campaign: { ...campaign, photos: [] },
  });

  function start(next) {
    fill(next);
    ready = true;
    $('open').disabled = false;
    setScene(1);
    fit(1);
    ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(preload);
  }

  function fail(title, text, canRetry) {
    forget();
    scenes.forEach(hide);
    document.body.classList.remove('booting');
    document.querySelector('.oops').hidden = false;
    $('progress').hidden = true;
    $('oopsTitle').textContent = title;
    $('oopsText').textContent = text;
    $('retry').hidden = !canRetry;
    $('oopsTitle').focus();
  }
  $('retry').addEventListener('click', () => location.reload());

  async function fetchJson(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const r = await fetch(url, { signal: controller.signal });
      return { status: r.status, body: r.ok ? await r.json() : null };
    } finally {
      clearTimeout(timer);
    }
  }

  async function request() {
    const id = params.get('g');
    if (!id) {
      const res = await fetchJson('/api/greetings').catch(() => null);
      return general(res?.body?.campaign || CAMPAIGN_DEFAULTS);
    }
    const res = await fetchJson(`/api/greetings?id=${encodeURIComponent(id)}`);
    if (res.status === 404) return { problem: ['This link doesn’t open a greeting', 'Check that you copied all of it, or ask the person who sent it for a new one.'] };
    if (res.status === 410) return { problem: ['This greeting is no longer available', 'If you were expecting one, ask the person who sent it.'] };
    if (!res.body) throw new Error(res.status);
    return res.body;
  }

  async function load() {
    // The years start turning at once, so fetching the greeting needs no loading screen.
    const loading = request().catch(() => ({ problem: ['Your greeting didn’t load', 'Check your connection, then try again.', true] }));
    buildYears(CAMPAIGN_DEFAULTS.opening.year);
    $('tagline').textContent = CAMPAIGN_DEFAULTS.opening.tagline;
    setScene(1);
    fit(1);
    const rolled = rollYears();
    document.body.classList.remove('booting');
    const next = await loading;
    if (next.problem) return fail(...next.problem);
    start(next);
    await rolled;
    if (current === 1) reveal();
  }

  /* ---------- Preview inside /create ---------- */

  // Show a scene as it looks once its entrance has finished.
  function settle(n) {
    forget();
    scenes.forEach(hide);
    resetEnvelope();
    motion.clear();
    waiting().forEach(node => node.classList.remove('wait'));
    setScene(n);
    show(n);
    if (n === 3) showGallery(false);
    if (n === 4) document.body.classList.add('calm');
  }

  if (previewing) {
    addEventListener('message', e => {
      if (e.origin !== location.origin || e.data?.type !== 'wrapped-preview') return;
      const first = !ready;
      const wanted = e.data.scene || (first || e.data.restart ? 1 : current);
      const fromStart = wanted === 1 && (first || e.data.restart);
      busy = false;
      lightbox.close();
      buildYears(e.data.data.campaign.opening.year);
      fill(e.data.data);
      ready = true;
      $('open').disabled = false;
      settle(wanted);
      document.body.classList.remove('booting');
      if (fromStart) {
        waiting().forEach(node => node.classList.add('wait'));
        rollYears().then(() => { if (current === 1) reveal(); });
      }
    });
    window.parent.postMessage({ type: 'wrapped-ready' }, location.origin);
  } else load();
})();
