// Shared tools for /create, the single greeting form and the previews.
const Admin = (() => {
  const $ = id => document.getElementById(id);
  const MAX = { name: 60, headline: 50, message: 350, paragraphs: 3 };
  const LABELS = { staff: 'Staff', client: 'Client', partner: 'Partner' };
  const SUBJECT = "Season's greetings from TechSpecialist";

  let passcode = sessionStorage.getItem('passcode') || '';
  const listeners = [];
  const state = { campaign: null };

  const linkFor = id => `${location.origin}/?g=${id}`;
  const lines = s => s.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  async function request(url, body) {
    let r;
    try {
      r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passcode, ...body }) });
    } catch {
      throw new Error('Could not reach the server. Check your connection and try again.');
    }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `The server returned an error (${r.status}).`);
    return data;
  }
  const api = (action, body = {}) => request('/api/admin', { action, ...body });
  const create = items => request('/api/greetings', { items }).then(d => d.ids);

  /* ---------- Small shared pieces ---------- */

  async function copy(text, button) {
    const label = button.textContent;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Copy failed';
    }
    setTimeout(() => { button.textContent = label; }, 1600);
  }

  function confirmAction(text, yes) {
    const dialog = $('confirmDialog');
    $('confirmText').textContent = text;
    $('confirmYes').textContent = yes;
    dialog.returnValue = 'no';
    dialog.showModal();
    return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true }));
  }

  function mailto(email, name, link, audience) {
    const hello = CAMPAIGN_DEFAULTS.salutation(audience, name);
    const greeting = hello.name.endsWith(',') ? `${hello.lead} ${hello.name}` : `${hello.lead} ${hello.name},`;
    const body = `${greeting}\r\n\r\nWe have put together something for you as 2026 comes to a close. Open your greeting here:\r\n${link}\r\n\r\nWarm wishes,\r\nTechSpecialist`;
    return `mailto:${encodeURIComponent(email).replace(/%40/g, '@')}?subject=${encodeURIComponent(SUBJECT)}&body=${encodeURIComponent(body)}`;
  }

  // The same data a recipient's browser would receive, built from unsaved fields.
  function previewData(greeting, campaign) {
    const audience = greeting.audience || 'staff';
    const defaults = campaign.audiences[audience];
    return {
      audience,
      name: greeting.name || 'Ada',
      headline: greeting.headline || defaults.headline,
      message: lines(greeting.message || '').slice(0, MAX.paragraphs).join('\n') || defaults.message,
      campaign: { ...campaign, photos: CAMPAIGN_DEFAULTS.photosFor(campaign, audience) },
    };
  }

  /* ---------- Preview: the real greeting page in a frame. It saves nothing. ---------- */

  const SCREENS = ['Opening', 'Appreciation', 'Our year', 'Finale'];
  const SIZES = { Phone: [390, 780], Desktop: [1280, 760] };

  // One control, used beside the form, beside the settings and in the preview window.
  function previewer(host, { tabs = true } = {}) {
    let ready = false, data = null, scene = 1, size = 'Phone', seen = false;
    const frame = el('iframe', { title: 'Preview of the greeting' });
    const stage = el('div', { className: 'pv-stage' }, frame);

    function choices(labels, name, pick) {
      const group = el('div', { className: 'switch' });
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', name);
      group.append(...labels.map((label, i) => {
        const button = el('button', { type: 'button', textContent: label });
        button.setAttribute('aria-pressed', i === 0);
        button.addEventListener('click', () => pick(i));
        return button;
      }));
      return group;
    }
    const mark = (group, index) => [...group.children].forEach((b, i) => b.setAttribute('aria-pressed', i === index));

    const screens = choices(SCREENS, 'Screen shown', i => show(i + 1));
    const sizes = choices(Object.keys(SIZES), 'Screen size', i => {
      size = Object.keys(SIZES)[i];
      mark(sizes, i);
      fit();
    });
    const again = el('button', { type: 'button', className: 'link', textContent: 'Play from the start' });
    again.addEventListener('click', () => { scene = 1; mark(screens, 0); post({ restart: true }); });
    screens.hidden = !tabs;
    host.classList.add('previewer');
    host.replaceChildren(el('div', { className: 'pv-bar' }, screens, sizes, again), stage);

    function fit() {
      const [w, h] = SIZES[size];
      if (!stage.clientWidth) return;
      const scale = Math.min(1, (stage.clientWidth - 12) / w, (stage.clientHeight - 12) / h);
      stage.dataset.size = size;
      frame.style.cssText = `width:${w}px;height:${h}px;transform:scale(${scale});left:${(stage.clientWidth - w * scale) / 2}px`;
    }

    // A hidden frame has no size to lay out in, so it waits until it can be seen.
    function post(extra = {}) {
      if (!data || !stage.clientWidth) return;
      fit();
      if (!frame.getAttribute('src')) frame.src = '/?preview=1';
      if (ready) frame.contentWindow.postMessage({ type: 'wrapped-preview', data, scene: extra.restart ? undefined : scene, ...extra }, location.origin);
    }

    function show(n) {
      scene = n;
      mark(screens, n - 1);
      post();
    }

    addEventListener('message', e => {
      if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
      if (e.data?.type === 'wrapped-ready') { ready = true; post(); }
      // Keep the tabs right when someone taps through inside the preview.
      if (e.data?.type === 'wrapped-scene') { scene = e.data.scene; mark(screens, scene - 1); }
    });
    new ResizeObserver(() => {
      const visible = stage.clientWidth > 0;
      if (visible && !seen) post();
      else fit();
      seen = visible;
    }).observe(stage);

    return {
      send(next, { scene: wanted } = {}) {
        data = next;
        if (wanted) { scene = wanted; mark(screens, wanted - 1); }
        post();
      },
    };
  }

  const live = previewer($('livePreview'));
  const modal = previewer($('dialogPreview'));

  function openPreview(data, title = 'Preview', scene = 1) {
    $('previewTitle').textContent = title;
    $('previewDialog').showModal();
    modal.send(data, { scene });
  }

  document.querySelectorAll('dialog [data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

  /* ---------- One greeting ---------- */

  const form = $('oneForm'), message = $('message');
  const audience = () => form.elements.audience.value;
  const published = () => state.campaign?.published || CAMPAIGN_DEFAULTS;
  const standard = () => published().audiences[audience()].message;
  const isStandard = text => !text.trim() || Object.values(published().audiences).some(a => a.message === text);

  const fields = () => ({ audience: audience(), name: $('name').value.trim(), headline: $('headline').value.trim(), message: message.value });

  let liveTimer;
  function refreshLive(options) {
    clearTimeout(liveTimer);
    if (!state.campaign) return;
    liveTimer = setTimeout(() => live.send(previewData(fields(), published()), options), 250);
  }

  function update() {
    document.querySelectorAll('[data-headline]').forEach(n => { n.textContent = published().audiences[n.dataset.headline].headline; });
    $('headline').placeholder = published().audiences[audience()].headline;
    $('count').textContent = `${message.value.length} of ${MAX.message} characters, up to ${MAX.paragraphs} paragraphs`;
    $('reset').hidden = message.value === standard();
  }

  // Switching audience swaps a standard message, and leaves anything you wrote alone.
  form.addEventListener('change', e => {
    if (e.target.name !== 'audience') return;
    if (isStandard(message.value)) message.value = standard();
    update();
    refreshLive({ scene: 2 });
  });
  form.addEventListener('input', e => {
    $('result').hidden = true; // any edit makes the last link out of date
    update();
    if (e.target.id !== 'email') refreshLive(e.target.id === 'name' ? {} : { scene: 2 });
  });
  $('reset').addEventListener('click', () => {
    message.value = standard();
    update();
    refreshLive({ scene: 2 });
  });
  $('previewOne').addEventListener('click', () => openPreview(previewData(fields(), published())));

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const error = $('oneError'), submit = form.querySelector('.primary');
    error.textContent = '';
    const item = { ...fields(), message: lines(message.value).join('\n') };
    if (!item.name) return (error.textContent = 'Enter a name.');
    if (lines(message.value).length > MAX.paragraphs) return (error.textContent = `Use no more than ${MAX.paragraphs} paragraphs.`);
    submit.disabled = true;
    try {
      const [id] = await create([item]), link = linkFor(id);
      $('link').value = link;
      $('open').href = link;
      $('mail').href = mailto($('email').value.trim(), item.name, link, item.audience);
      $('resultTitle').textContent = `Link ready for ${item.name}`;
      $('result').hidden = false;
      $('resultTitle').focus();
      emit('created');
    } catch (err) {
      error.textContent = err.message;
    }
    submit.disabled = false;
  });
  $('copy').addEventListener('click', () => copy($('link').value, $('copy')));

  /* ---------- Sections and sign-in ---------- */

  const on = (name, run) => listeners.push([name, run]);
  const emit = (name, detail) => listeners.filter(l => l[0] === name).forEach(l => l[1](detail));

  document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach(b => b.removeAttribute('aria-current'));
    button.setAttribute('aria-current', 'page');
    document.querySelectorAll('.tab').forEach(t => { t.hidden = t.id !== `tab-${button.dataset.tab}`; });
    emit(button.dataset.tab === 'more' ? sub : button.dataset.tab);
  }));

  let sub = 'settings';
  document.querySelectorAll('[data-sub]').forEach(button => button.addEventListener('click', () => {
    sub = button.dataset.sub;
    document.querySelectorAll('[data-sub]').forEach(b => b.setAttribute('aria-pressed', b === button));
    document.querySelectorAll('.sub').forEach(s => { s.hidden = s.id !== `tab-${sub}`; });
    emit(sub);
  }));

  // The published content changed, so the form's standard wording does too.
  on('campaign', () => {
    if (isStandard(message.value)) message.value = standard();
    update();
    refreshLive();
  });

  async function unlock() {
    state.campaign = await api('campaign');
    sessionStorage.setItem('passcode', passcode);
    $('gate').hidden = true;
    $('tabs').hidden = false;
    $('tab-send').hidden = false;
    message.value = standard();
    update();
    refreshLive();
    emit('unlocked');
  }

  $('gate').addEventListener('submit', async e => {
    e.preventDefault();
    passcode = $('passcode').value;
    $('gateError').textContent = '';
    try { await unlock(); } catch (err) { $('gateError').textContent = err.message; }
  });
  // Run after the other scripts have added their listeners.
  if (passcode) addEventListener('DOMContentLoaded', () => unlock().catch(() => sessionStorage.removeItem('passcode')));

  return { $, el, api, previewer, create, copy, confirmAction, mailto, lines, linkFor, previewData, openPreview, published, state, on, emit, MAX, LABELS };
})();
