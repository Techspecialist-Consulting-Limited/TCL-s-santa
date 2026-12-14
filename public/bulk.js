// Many greetings at once: import, check, correct, create, export.
(() => {
  const { $, el, api, create, copy, lines, linkFor, emit, on, published, openPreview, previewData, MAX, LABELS } = Admin;
  const COLUMNS = ['name', 'email', 'audience', 'message', 'headline'];
  let rows = [], known = new Set();

  const key = r => `${r.name.trim().toLowerCase()}|${r.audience}`;

  // Excel pastes tab-separated text; quoted cells may contain line breaks.
  function parse(text) {
    const firstLine = text.split('\n')[0];
    const sep = firstLine.includes('\t') ? '\t' : firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
    const out = [[]];
    let cell = '', quoted = false;
    for (let k = 0; k < text.length; k++) {
      const c = text[k];
      if (quoted) {
        if (c === '"' && text[k + 1] === '"') { cell += '"'; k++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && !cell) quoted = true;
      else if (c === sep) { out.at(-1).push(cell); cell = ''; }
      else if (c === '\n') { out.at(-1).push(cell); cell = ''; out.push([]); }
      else if (c !== '\r') cell += c;
    }
    out.at(-1).push(cell);
    return out.filter(r => r.some(v => v.trim()));
  }

  function audienceFrom(value) {
    const v = value.trim().toLowerCase().replace(/s$/, '');
    if (v === 'staff') return 'staff';
    if (v === 'partner') return 'partner';
    if (v === 'client' || /^client\s*\/\s*partner$/.test(v)) return 'client';
    return '';
  }

  function toRows(text) {
    let table = parse(text.replace(/^﻿/, ''));
    let order = COLUMNS;
    // A header row lets the columns come in any order.
    const header = table[0]?.map(c => c.trim().toLowerCase());
    if (header?.includes('name')) {
      order = header;
      table = table.slice(1);
    }
    return table.map(cells => {
      const get = column => (cells[order.indexOf(column)] ?? '').trim();
      const type = get('audience');
      return {
        name: get('name'), email: get('email'), audience: audienceFrom(type), type,
        message: get('message'), headline: get('headline'), link: '',
      };
    });
  }

  function problem(r) {
    if (!r.name.trim()) return 'Name is missing';
    if (r.name.trim().length > MAX.name) return `Name is over ${MAX.name} characters`;
    if (!r.audience) return r.type ? `“${r.type}” is not staff, client or partner` : 'Choose an audience';
    if (r.headline.length > MAX.headline) return `Headline is over ${MAX.headline} characters`;
    if (lines(r.message).join('\n').length > MAX.message) return `Message is over ${MAX.message} characters`;
    if (lines(r.message).length > MAX.paragraphs) return `Message has more than ${MAX.paragraphs} paragraphs`;
    return '';
  }

  function duplicate(r) {
    if (rows.some(other => other !== r && other.name.trim() && key(other) === key(r))) return 'This name appears more than once in the list';
    if (known.has(key(r))) return 'A greeting for this name already exists';
    return '';
  }

  // Refresh messages and totals without rebuilding the fields being typed in.
  function check() {
    for (const r of rows) {
      if (!r.status) continue;
      const error = r.link ? '' : problem(r), warning = r.link ? '' : duplicate(r);
      r.status.className = error ? 'bad' : warning ? 'note' : '';
      r.status.textContent = r.link || error || warning || 'Ready';
    }
    const ready = rows.filter(r => !r.link && !problem(r)).length;
    const bad = rows.filter(r => !r.link && problem(r)).length;
    const done = rows.filter(r => r.link).length;
    $('summary').textContent = rows.length
      ? `${rows.length} rows: ${ready} ready, ${done} created${bad ? `, ${bad} need fixing` : ''}` : '';
    $('createMany').disabled = !ready;
    $('createMany').textContent = ready ? `Create ${ready} link${ready === 1 ? '' : 's'}` : 'Create links';
    $('download').hidden = !done;
  }

  function field(r, name, label, control) {
    control.value = r[name];
    control.disabled = Boolean(r.link);
    control.setAttribute('aria-label', `${label}, row ${rows.indexOf(r) + 1}`);
    control.addEventListener('input', () => { r[name] = control.value; check(); });
    return control;
  }

  function render() {
    $('rowList').replaceChildren(...rows.map(r => {
      const audience = el('select');
      audience.append(el('option', { value: '', textContent: 'Audience' }),
        ...Object.entries(LABELS).map(([value, textContent]) => el('option', { value, textContent })));
      r.status = el('span');
      const preview = el('button', { type: 'button', className: 'link', textContent: 'Preview' });
      preview.addEventListener('click', () => openPreview(previewData(r, published()), `Preview for ${r.name || 'this row'}`));
      const remove = el('button', { type: 'button', className: 'link', textContent: r.link ? 'Copy link' : 'Remove' });
      remove.addEventListener('click', () => {
        if (r.link) return copy(r.link, remove);
        rows.splice(rows.indexOf(r), 1);
        render();
      });
      return el('li', {},
        field(r, 'name', 'Name', el('input', { placeholder: 'Name' })),
        field(r, 'email', 'Email', el('input', { placeholder: 'Email (optional)' })),
        field(r, 'audience', 'Audience', audience),
        el('div', { className: 'wide' }, field(r, 'message', 'Message', el('textarea', { rows: 2, placeholder: 'Standard message' }))),
        el('div', { className: 'wide' }, field(r, 'headline', 'Headline', el('input', { placeholder: 'Standard headline' }))),
        el('div', { className: 'wide status' }, r.status, el('span', {}, preview, ' ', remove)));
    }));
    check();
  }

  async function load(text) {
    $('manyError').textContent = '';
    const next = toRows(text);
    if (next.length > 1000) return ($('manyError').textContent = 'Import up to 1,000 rows at a time.');
    rows = next;
    render();
    try {
      const { items } = await api('history');
      known = new Set(items.map(key));
      check();
    } catch { /* duplicate warnings are a convenience */ }
  }

  $('rows').addEventListener('input', () => load($('rows').value));
  $('csvFile').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 1_000_000) return ($('manyError').textContent = 'That file is over 1 MB. Split it into smaller files.');
    $('rows').value = '';
    await load(await file.text());
  });

  $('createMany').addEventListener('click', async () => {
    const todo = rows.filter(r => !r.link && !problem(r));
    $('createMany').disabled = true;
    $('rows').readOnly = true;
    $('manyError').textContent = '';
    try {
      for (let k = 0; k < todo.length; k += 200) {
        const batch = todo.slice(k, k + 200);
        const ids = await create(batch.map(({ audience, name, message, headline }) => ({ audience, name, message, headline })));
        batch.forEach((r, n) => { r.link = linkFor(ids[n]); });
      }
      emit('created');
    } catch (err) {
      $('manyError').textContent = err.message;
    }
    $('rows').readOnly = false;
    render();
  });

  // A leading =, +, - or @ would run as a formula in Excel.
  const cell = v => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;

  function save(name, table) {
    const text = '﻿' + table.map(r => r.map(cell).join(',')).join('\r\n');
    const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  $('template').addEventListener('click', () => save('greeting-template.csv', [
    COLUMNS,
    ['Ada Obi', 'ada@example.com', 'staff', '', ''],
    ['Acme Ltd', 'info@example.com', 'client', 'Thank you for a great year.', ''],
    ['Globex', 'hello@example.com', 'partner', '', 'Here’s to us.'],
  ]));
  $('download').addEventListener('click', () => save('greeting-links.csv', [
    ['name', 'email', 'audience', 'link'],
    ...rows.filter(r => r.link).map(r => [r.name, r.email, LABELS[r.audience], r.link]),
  ]));

  on('campaign', check);
})();
