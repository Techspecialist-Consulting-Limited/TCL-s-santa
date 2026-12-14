// Every greeting the team has made, shared between everyone with the passcode.
(() => {
  const { $, el, api, copy, confirmAction, linkFor, previewData, openPreview, published, on, LABELS } = Admin;
  const SHOWN = 200;
  let items = [], editing = null;

  const label = g => (g.legacy && g.audience === 'client' ? 'Client / Partner' : LABELS[g.audience] || g.audience);

  async function load() {
    $('historyError').textContent = '';
    $('historyCount').textContent = 'Loading';
    try {
      ({ items } = await api('history'));
      render();
    } catch (err) {
      $('historyCount').textContent = '';
      $('historyError').textContent = err.message;
    }
  }

  async function act(action, body) {
    $('historyError').textContent = '';
    try {
      await api(action, body);
      await load();
    } catch (err) {
      $('historyError').textContent = err.message;
    }
  }

  function row(g) {
    const button = (textContent, action) => {
      const b = el('button', { type: 'button', textContent });
      b.setAttribute('aria-label', `${textContent}: ${g.name}`);
      b.addEventListener('click', () => action(b));
      return b;
    };
    const actions = el('div', { className: 'actions' },
      button('Preview', () => openPreview(previewData(g, published()), `Preview for ${g.name}`)),
      button('Copy link', b => copy(linkFor(g.id), b)),
      button('Edit', () => edit(g)),
      button(g.active ? 'Deactivate' : 'Activate', async () => {
        if (g.active && !await confirmAction(`Deactivate the greeting for ${g.name}? Their link will stop opening until you activate it again.`, 'Deactivate')) return;
        act('setActive', { id: g.id, active: !g.active });
      }),
      button('Delete', async () => {
        if (await confirmAction(`Delete the greeting for ${g.name}? Their link will stop working and this cannot be undone.`, 'Delete')) act('delete', { id: g.id });
      }));
    return el('tr', {},
      el('td', { textContent: g.name }),
      el('td', { textContent: label(g) }),
      el('td', { textContent: g.createdAt ? new Date(g.createdAt).toLocaleDateString() : 'Before the redesign' }),
      el('td', { textContent: g.active ? 'Active' : 'Deactivated', className: g.active ? '' : 'off' }),
      el('td', {}, actions));
  }

  function render() {
    const query = $('search').value.trim().toLowerCase(), audience = $('filter').value;
    const found = items.filter(g => (!query || g.name.toLowerCase().includes(query)) && (!audience || g.audience === audience));
    $('historyRows').replaceChildren(...found.slice(0, SHOWN).map(row));
    $('historyCount').textContent = !items.length ? 'No greetings yet. Make the first one under Create greetings.'
      : !found.length ? 'No greeting matches that search.'
        : found.length > SHOWN ? `Showing ${SHOWN} of ${found.length}. Search to narrow the list.`
          : `${found.length} greeting${found.length === 1 ? '' : 's'}`;
  }

  function edit(g) {
    editing = g;
    $('eName').value = g.name;
    $('eAudience').value = g.audience;
    $('eHeadline').value = g.headline;
    $('eHeadline').placeholder = published().audiences[g.audience].headline;
    $('eMessage').value = g.message;
    $('editError').textContent = '';
    $('editDialog').showModal();
  }

  $('editForm').addEventListener('submit', async e => {
    e.preventDefault();
    $('eSave').disabled = true;
    try {
      await api('update', { id: editing.id, changes: { name: $('eName').value, audience: $('eAudience').value, headline: $('eHeadline').value, message: $('eMessage').value } });
      $('editDialog').close();
      await load();
    } catch (err) {
      $('editError').textContent = err.message;
    }
    $('eSave').disabled = false;
  });

  $('search').addEventListener('input', render);
  $('filter').addEventListener('change', render);
  $('refresh').addEventListener('click', load);
  on('history', load);
})();
