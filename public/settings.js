// Campaign content and photographs: edit a draft, preview it, publish it.
(() => {
  const { $, el, api, confirmAction, previewData, openPreview, previewer, state, on, emit } = Admin;
  const fields = [...document.querySelectorAll('[data-field]')];
  // A set of photographs for each audience. photos is the one being edited.
  const GROUPS = ['staff', 'client', 'partner'];
  const WHO = { staff: 'staff', client: 'clients', partner: 'partners' };
  let sets = { staff: [], client: [], partner: [] }, group = 'staff';
  let photos = sets.staff, dirty = false;
  const preview = previewer($('settingsPreview'), { tabs: false });
  const SAMPLE = { staff: 'Ada Obi', client: 'Northwind Limited', partner: 'Tunde Bello' };
  let screen = 1, audience = 'staff', previewTimer;

  // On Our year the preview follows the set being edited; elsewhere, the audience being edited.
  function sample() {
    const who = screen === 3 ? group : audience;
    return previewData({ audience: who, name: SAMPLE[who] }, draftCampaign());
  }
  function refreshPreview() {
    if (!state.campaign) return;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => preview.send(sample(), { scene: screen }), 200);
  }

  document.querySelectorAll('[data-screen]').forEach(button => button.addEventListener('click', () => {
    screen = Number(button.dataset.screen);
    document.querySelectorAll('[data-screen]').forEach(b => b.setAttribute('aria-pressed', b === button));
    document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = Number(p.dataset.panel) !== screen; });
    refreshPreview();
  }));
  document.querySelectorAll('[data-pick]').forEach(button => button.addEventListener('click', () => {
    audience = button.dataset.pick;
    document.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', b === button));
    document.querySelectorAll('[data-audience]').forEach(p => { p.hidden = p.dataset.audience !== audience; });
    refreshPreview();
  }));

  document.querySelectorAll('[data-group]').forEach(button => button.addEventListener('click', () => {
    group = button.dataset.group;
    photos = sets[group];
    document.querySelectorAll('[data-group]').forEach(b => b.setAttribute('aria-pressed', b === button));
    renderPhotos();
  }));

  const get = (object, path) => path.split('.').reduce((o, k) => o?.[k], object);
  const set = (object, path, value) => {
    const keys = path.split('.'), last = keys.pop();
    keys.reduce((o, k) => (o[k] ||= {}), object)[last] = value;
  };

  function content() {
    const out = {};
    fields.forEach(f => set(out, f.dataset.field, f.value));
    out.audiencePhotos = { staff: sets.staff, client: sets.client, partner: sets.partner };
    return out;
  }

  // Anything left empty is shown with its default, as it will be once saved.
  const draftCampaign = () => {
    const out = content();
    fields.forEach(f => { if (!f.value.trim()) set(out, f.dataset.field, get(CAMPAIGN_DEFAULTS, f.dataset.field)); });
    return out;
  };

  const comparable = c => JSON.stringify([fields.map(f => get(c, f.dataset.field)), GROUPS.map(a => c.audiencePhotos?.[a] || []).map(list => list.map(p => [p.id, p.alt, p.focus]))]);

  function status() {
    const { draft, published, publishedAt } = state.campaign;
    const unpublished = comparable(draft) !== comparable(published);
    $('draftState').textContent = dirty ? 'You have changes that are not saved yet.'
      : unpublished ? 'Draft saved. Recipients still see the published version.'
        : publishedAt ? `Published ${new Date(publishedAt).toLocaleString()}. No changes waiting.`
          : 'Recipients see the standard content. Nothing has been published yet.';
    const badge = $('settingsBadge');
    badge.textContent = dirty ? 'Unsaved' : unpublished ? 'Not published' : '';
    badge.hidden = !badge.textContent;
    $('saveDraft').disabled = !dirty;
    $('discard').disabled = !dirty && !unpublished;
    $('publish').disabled = !dirty && !unpublished;
  }

  function fill() {
    const { draft } = state.campaign;
    fields.forEach(f => { f.value = get(draft, f.dataset.field) ?? ''; });
    for (const name of GROUPS) {
      const list = draft.audiencePhotos?.[name] || [];
      sets[name] = list.map(p => ({ ...p, focus: { ...p.focus } }));
    }
    photos = sets[group];
    dirty = false;
    renderPhotos();
    status();
  }

  function touched() {
    dirty = true;
    status();
  }

  // Saves run one after another so an older one cannot overwrite a newer one.
  let chain = Promise.resolve();
  function save() {
    chain = chain.catch(() => {}).then(async () => {
      const sent = JSON.stringify(content());
      const next = await api('saveDraft', { content: JSON.parse(sent) });
      state.campaign = next;
      // Keep what was typed while the request was on its way.
      dirty = JSON.stringify(content()) !== sent;
      status();
    });
    return chain;
  }

  async function run(action) {
    $('settingsError').textContent = '';
    try { await action(); } catch (err) { $('settingsError').textContent = err.message; }
  }

  $('contentForm').addEventListener('input', e => {
    if (!e.target.dataset.field) return;
    touched();
    refreshPreview();
  });
  $('contentForm').addEventListener('submit', e => e.preventDefault());
  $('saveDraft').addEventListener('click', () => run(save));
  $('previewDraft').addEventListener('click', () => openPreview(sample(), 'Preview of the draft', screen));

  $('publish').addEventListener('click', () => run(async () => {
    if (!await confirmAction('Publish this draft? Every greeting link will show the new content and photographs straight away.', 'Publish')) return;
    await save();
    state.campaign = await api('publish');
    fill();
    emit('campaign');
  }));

  $('discard').addEventListener('click', () => run(async () => {
    if (!await confirmAction('Discard the draft and go back to what is published?', 'Discard draft')) return;
    state.campaign = await api('discard');
    fill();
  }));

  addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

  /* ---------- Photographs ---------- */

  const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

  const dialog = $('photoDialog');
  let editing = null;

  function move(from, to) {
    if (to < 0 || to >= photos.length || from === to) return;
    photos.splice(to, 0, ...photos.splice(from, 1));
    renderPhotos();
    run(save);
  }

  function removePhoto(photo) {
    photos.splice(photos.indexOf(photo), 1);
    renderPhotos();
    run(save);
  }

  function renderPhotos() {
    $('photoCount').textContent = photos.length
      ? `${photos.length} photograph${photos.length === 1 ? '' : 's'}, shown in this order${photos.length > 6 ? ', on swipeable pages of six' : ''}. Drag to reorder.`
      : `No photographs for ${WHO[group]} yet, so they see an animated graphic.`;
    refreshPreview();
    $('photoList').replaceChildren(...photos.map((photo, i) => {
      const button = (textContent, label, action) => {
        const b = el('button', { type: 'button', textContent });
        b.setAttribute('aria-label', label);
        b.addEventListener('click', action);
        return b;
      };
      const image = el('img', { src: photo.thumb, alt: photo.alt || `Photograph ${i + 1}`, draggable: false });
      image.style.objectPosition = `${photo.focus.x}% ${photo.focus.y}%`;
      const thumb = el('button', { type: 'button', className: 'thumb' }, image);
      thumb.setAttribute('aria-label', `Edit photograph ${i + 1}`);
      thumb.addEventListener('click', () => openEditor(photo));

      // Keyboard focus follows the photograph that moved.
      const shift = (to, which) => {
        move(i, to);
        const card = $('photoList').children[to];
        const next = card?.querySelector(`[data-move="${which}"]`);
        (next && !next.disabled ? next : card?.querySelector('.thumb'))?.focus();
      };
      const earlier = button('←', `Move photograph ${i + 1} earlier`, () => shift(i - 1, 'earlier'));
      const later = button('→', `Move photograph ${i + 1} later`, () => shift(i + 1, 'later'));
      earlier.dataset.move = 'earlier';
      later.dataset.move = 'later';
      earlier.disabled = i === 0;
      later.disabled = i === photos.length - 1;

      const summary = el('summary', { textContent: '⋯' });
      summary.setAttribute('aria-label', `More actions for photograph ${i + 1}`);
      const menu = el('details', { className: 'menu' }, summary, el('div', {},
        button('Edit and crop', `Edit and crop photograph ${i + 1}`, () => openEditor(photo)),
        button('Remove', `Remove photograph ${i + 1}`, () => removePhoto(photo))));
      menu.addEventListener('toggle', () => {
        if (menu.open) document.querySelectorAll('.menu[open]').forEach(m => { if (m !== menu) m.open = false; });
      });

      const item = el('li', { draggable: true }, el('b', { className: 'order', textContent: i + 1 }), thumb,
        el('div', { className: 'card-actions' }, earlier, later, menu));
      item.addEventListener('dragstart', e => e.dataTransfer.setData('text/x-photo', String(i)));
      item.addEventListener('dragover', e => {
        if (!e.dataTransfer.types.includes('text/x-photo')) return;
        e.preventDefault();
        item.classList.add('over');
      });
      item.addEventListener('dragleave', () => item.classList.remove('over'));
      item.addEventListener('drop', e => {
        const from = e.dataTransfer.getData('text/x-photo');
        if (from === '') return;
        e.preventDefault();
        move(Number(from), i);
      });
      return item;
    }));
  }

  addEventListener('click', e => {
    document.querySelectorAll('.menu[open]').forEach(m => { if (!m.contains(e.target)) m.open = false; });
  });

  /* ---------- One photograph ---------- */

  function place() {
    const { x, y } = editing.focus;
    $('focalDot').style.left = `${x}%`;
    $('focalDot').style.top = `${y}%`;
    $('focalDot').setAttribute('aria-label', `Point kept in view: ${x}% across, ${y}% down`);
    dialog.querySelectorAll('.crops img').forEach(i => { i.style.objectPosition = `${x}% ${y}%`; });
  }

  function fillEditor() {
    $('photoTitle').textContent = `Photograph ${photos.indexOf(editing) + 1} of ${photos.length}`;
    $('focalImage').src = editing.url;
    $('focalImage').alt = editing.alt || 'The photograph being edited';
    $('focal').style.aspectRatio = `${editing.w} / ${editing.h}`;
    $('focal').style.width = `min(100%, calc(40vh * ${editing.w / editing.h}))`;
    dialog.querySelectorAll('.crops img').forEach(img => { img.src = editing.thumb; });
    $('photoAlt').value = editing.alt || '';
    $('photoError').textContent = '';
    place();
  }

  function openEditor(photo) {
    document.querySelectorAll('.menu[open]').forEach(m => { m.open = false; });
    editing = photo;
    fillEditor();
    dialog.showModal();
  }

  function setFocus(x, y) {
    const within = n => Math.min(100, Math.max(0, Math.round(n)));
    editing.focus = { x: within(x), y: within(y) };
    place();
    touched();
    refreshPreview();
  }

  const focal = $('focal');
  const point = e => {
    const box = focal.getBoundingClientRect();
    setFocus((e.clientX - box.left) / box.width * 100, (e.clientY - box.top) / box.height * 100);
  };
  focal.addEventListener('pointerdown', e => { focal.setPointerCapture(e.pointerId); point(e); });
  focal.addEventListener('pointermove', e => { if (focal.hasPointerCapture(e.pointerId)) point(e); });
  $('focalDot').addEventListener('keydown', e => {
    const step = e.shiftKey ? 10 : 2;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (!moves[e.key]) return;
    e.preventDefault();
    setFocus(editing.focus.x + moves[e.key][0], editing.focus.y + moves[e.key][1]);
  });
  $('photoAlt').addEventListener('input', () => { editing.alt = $('photoAlt').value; touched(); refreshPreview(); });
  $('replaceFile').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    $('photoError').textContent = '';
    const failed = await addPhotos([file], editing);
    if (failed) $('photoError').textContent = failed;
  });
  $('removePhoto').addEventListener('click', () => {
    const photo = editing;
    dialog.close();
    removePhoto(photo);
  });
  dialog.addEventListener('close', () => {
    renderPhotos();
    if (dirty) run(save);
  });

  // Resize in the browser: smaller uploads, faster greetings, and camera data is left behind.
  async function shrink(bitmap, longest, quality) {
    const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
    const canvas = el('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const encode = type => new Promise(resolve => canvas.toBlob(resolve, type, quality));
    let blob = await encode('image/webp');
    // Some browsers cannot write WebP and hand back a large PNG instead.
    if (blob?.type !== 'image/webp') blob = await encode('image/jpeg');
    const data = await new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(blob);
    });
    return { data, width: canvas.width, height: canvas.height };
  }

  function send(body, progress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/admin');
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.upload.onprogress = e => { if (e.lengthComputable) progress.value = e.loaded / e.total; };
      xhr.onerror = () => reject(new Error('The upload was interrupted. Check your connection.'));
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
        if (xhr.status === 200) resolve(data.photo);
        else reject(new Error(data.error || `The server returned an error (${xhr.status}).`));
      };
      xhr.send(JSON.stringify({ passcode: sessionStorage.getItem('passcode'), action: 'uploadPhoto', ...body }));
    });
  }

  async function addPhotos(list, replacing) {
    let problem = '';
    const target = photos;
    for (const file of list) {
      const progress = el('progress', { max: 1, value: 0 });
      const note = el('span', { textContent: 'Preparing' });
      const row = el('li', {}, el('b', { textContent: file.name }), progress, note);
      $('uploads').append(row);
      try {
        if (!TYPES.includes(file.type)) throw new Error('Use a JPEG, PNG or WebP file.');
        if (file.size > 25_000_000) throw new Error('This file is over 25 MB.');
        if (!replacing && target.length >= 30) throw new Error('This set already has 30 photographs.');
        const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
          throw new Error('This file could not be read as an image.');
        });
        const full = await shrink(bitmap, 1600, 0.82), thumb = await shrink(bitmap, 720, 0.78);
        bitmap.close();
        note.textContent = 'Uploading';
        const photo = await send({ full: full.data, thumb: thumb.data, w: full.width, h: full.height }, progress);
        const added = { ...photo, alt: replacing?.alt || '', focus: { x: 50, y: 50 } };
        const at = replacing ? target.indexOf(replacing) : -1;
        if (at >= 0) target[at] = added;
        else target.push(added);
        if (replacing && editing === replacing) { editing = added; fillEditor(); }
        renderPhotos();
        await save();
        row.remove();
      } catch (err) {
        progress.remove();
        note.className = 'error';
        note.textContent = err.message;
        problem = err.message;
        const dismiss = el('button', { type: 'button', className: 'link', textContent: 'Dismiss' });
        dismiss.addEventListener('click', () => row.remove());
        row.append(dismiss);
      }
    }
    return problem;
  }

  $('photoInput').addEventListener('change', e => {
    addPhotos([...e.target.files]);
    e.target.value = '';
  });
  const drop = $('drop');
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => {
    e.preventDefault();
    drop.classList.remove('over');
    addPhotos([...e.dataTransfer.files]);
  });

  on('unlocked', () => {
    fill();
    $('storageWarn').hidden = state.campaign.photoStorage;
    $('storageWarn').textContent = 'Photo storage is not connected yet. In Vercel, add a public Blob store to this project, then redeploy.';
  });
  // Fetch again on opening, in case a colleague changed something. Unsaved typing is kept.
  on('settings', () => {
    if (!dirty) run(async () => { state.campaign = await api('campaign'); fill(); emit('campaign'); });
    else refreshPreview();
  });
})();
