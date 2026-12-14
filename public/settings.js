// Campaign wording: edit a draft, preview it, publish it.
(() => {
  const { $, el, api, confirmAction, previewData, openPreview, previewer, state, on, emit } = Admin;
  const fields = [...document.querySelectorAll('[data-field]')];
  let dirty = false;
  const preview = previewer($('settingsPreview'), { tabs: false });
  const SAMPLE = { staff: 'Ada Obi', client: 'Northwind Limited', partner: 'Tunde Bello' };
  let screen = 1, audience = 'staff', previewTimer;

  // On Our year the preview follows the set being edited; elsewhere, the audience being edited.
  function sample() {
    // Pictures are not part of the draft: the preview shows the ones recipients see.
    const campaign = { ...draftCampaign(), audiencePhotos: state.campaign.published.audiencePhotos };
    return previewData({ audience, name: SAMPLE[audience] }, campaign);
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

  const get = (object, path) => path.split('.').reduce((o, k) => o?.[k], object);
  const set = (object, path, value) => {
    const keys = path.split('.'), last = keys.pop();
    keys.reduce((o, k) => (o[k] ||= {}), object)[last] = value;
  };

  function content() {
    const out = {};
    fields.forEach(f => set(out, f.dataset.field, f.value));
    return out;
  }

  // Anything left empty is shown with its default, as it will be once saved.
  const draftCampaign = () => {
    const out = content();
    fields.forEach(f => { if (!f.value.trim()) set(out, f.dataset.field, get(CAMPAIGN_DEFAULTS, f.dataset.field)); });
    return out;
  };

  const comparable = c => JSON.stringify(fields.map(f => get(c, f.dataset.field)));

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
    dirty = false;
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
    if (!await confirmAction('Publish this draft? Every greeting link will show the new wording straight away.', 'Publish')) return;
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

  on('unlocked', () => fill());
  // Fetch again on opening, in case a colleague changed something. Unsaved typing is kept.
  on('settings', () => {
    if (!dirty) run(async () => { state.campaign = await api('campaign'); fill(); emit('campaign'); });
    else refreshPreview();
  });
})();
