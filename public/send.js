// The everyday job: names and an audience in, links out.
(() => {
  const { $, el, api, create, copy, confirmAction, linkFor, emit, openPreview, previewData, published, MAX, LABELS } = Admin;
  const made = [];
  let busy = false;

  const chosen = () => document.querySelector('input[name=sendTo]:checked').value;

  function audienceFrom(value) {
    const v = value.trim().toLowerCase().replace(/s$/, '');
    if (v === 'staff') return 'staff';
    if (v === 'partner') return 'partner';
    if (v === 'client' || /^client\s*\/\s*partner$/.test(v)) return 'client';
    return '';
  }

  // One person per line. Commas, semicolons or Excel's tabs may separate an email or audience from the name.
  function people(text) {
    return text.split(/\r?\n/).map((line, i) => {
      const parts = line.split(line.includes('\t') ? '\t' : /[,;]/).map(p => p.trim()).filter(Boolean);
      const emails = parts.filter(p => p.includes('@'));
      const audience = parts.length > 1 ? parts.map(audienceFrom).find(Boolean) : '';
      const name = parts.filter(p => !p.includes('@') && !(audience && audienceFrom(p))).join(', ');
      return { line: i + 1, blank: !parts.length, name, email: emails[0] || '', emails: emails.length, audience: audience || chosen() };
    }).filter(p => !p.blank && !/^name(, email)?$/i.test(p.name));
  }

  function problem(p) {
    if (!p.name) return 'there is no name';
    if (p.name.length > MAX.name) return `the name is over ${MAX.name} characters`;
    if (p.emails > 1) return 'there are two emails';
    return '';
  }

  function check() {
    const list = people($('names').value);
    const bad = list.filter(problem);
    const totals = Object.entries(LABELS)
      .map(([audience, label]) => [list.filter(p => p.audience === audience).length, label.toLowerCase()])
      .filter(([n]) => n).map(([n, label]) => `${n} ${label}`);
    $('sendSummary').textContent = list.length ? `${list.length} ${list.length === 1 ? 'person' : 'people'}: ${totals.join(', ')}` : '';
    $('sendError').textContent = bad.slice(0, 4).map(p => `Line ${p.line}: ${problem(p)}.`).join(' ');
    $('send').disabled = busy || !list.length || Boolean(bad.length);
    $('send').textContent = list.length > 1 ? `Create ${list.length} links` : 'Create link';
    return list;
  }

  const key = p => `${p.name.toLowerCase()}|${p.audience}`;

  async function repeats(list) {
    let known = new Set();
    try {
      known = new Set((await api('history')).items.map(key));
    } catch { /* only a warning; creating reports its own errors */ }
    return list.filter((p, i) => known.has(key(p)) || list.findIndex(q => key(q) === key(p)) < i);
  }

  function renderMade() {
    $('links').hidden = !made.length;
    const missing = made.filter(p => !greetingEmail.address(p.email)).length;
    $('bulkNote').textContent = `Creates a draft for each person in Outlook for you to review. Nothing is sent automatically.${missing ? ` ${missing} of ${made.length} have no email address and will be skipped.` : ''}`;
    $('madeTitle').textContent = `3. ${made.length} ${made.length === 1 ? 'link' : 'links'} ready`;
    $('made').replaceChildren(...made.map(p => {
      const button = el('button', { type: 'button', textContent: 'Copy link' });
      button.setAttribute('aria-label', `Copy link for ${p.name}`);
      button.addEventListener('click', () => copy(p.link, button));
      const open = el('a', { href: p.link, target: '_blank', rel: 'noopener', textContent: 'Open' });
      open.setAttribute('aria-label', `Open the greeting for ${p.name}`);
      const email = el('button', { type: 'button', textContent: 'Email' });
      email.setAttribute('aria-label', `Email for ${p.name}`);
      email.addEventListener('click', () => EmailDialog.open(p));
      return el('li', {}, el('b', { textContent: p.name }), el('span', { textContent: LABELS[p.audience] }), open, button, email);
    }));
  }

  $('send').addEventListener('click', async () => {
    const list = check();
    busy = true;
    $('send').disabled = true;
    $('names').readOnly = true;
    try {
      const again = await repeats(list);
      const some = again.slice(0, 3).map(p => p.name).join(', ') + (again.length > 3 ? ' and others' : '');
      if (again.length && !await confirmAction(`${again.length === 1 ? 'This person may' : `${again.length} people may`} get a second greeting (already made, or listed twice): ${some}. Create the links anyway?`, 'Create anyway')) return;
      while (list.length) {
        const batch = list.slice(0, 200);
        const ids = await create(batch.map(({ name, audience }) => ({ name, audience })));
        made.push(...batch.map((p, i) => ({ ...p, link: linkFor(ids[i]) })));
        list.splice(0, batch.length);
        // Only what is still to do stays in the box, so trying again cannot make anyone twice.
        $('names').value = list.map(p => [p.name, p.email, p.audience].join('\t')).join('\n');
        renderMade();
      }
      $('madeTitle').focus();
      emit('created');
    } catch (err) {
      busy = false;
      check();
      $('sendError').textContent = err.message;
      return;
    } finally {
      busy = false;
      $('names').readOnly = false;
    }
    check();
  });

  $('names').addEventListener('input', check);
  document.querySelectorAll('input[name=sendTo]').forEach(r => r.addEventListener('change', check));
  $('sendPreview').addEventListener('click', () => {
    const [first] = people($('names').value);
    const audience = first?.audience || chosen();
    openPreview(previewData({ audience, name: first?.name || 'Ada Obi' }, published()), `Preview for ${LABELS[audience].toLowerCase()}`);
  });

  /* ---------- Files ---------- */

  // A spreadsheet saved as CSV. Quoted cells may hold separators and line breaks.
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

  $('csvFile').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 1_000_000) return ($('sendError').textContent = 'That file is over 1 MB. Split it into smaller files.');
    let table = parse((await file.text()).replace(/^\ufeff/, ''));
    if (table[0]?.some(c => /^(greeting )?link$/i.test(c.trim()))) return load(table);
    // A header row lets the columns come in any order.
    const header = table[0]?.map(c => c.trim().toLowerCase()) || [];
    const order = header.includes('name') ? header : ['name', 'email', 'audience'];
    if (order === header) table = table.slice(1);
    if (table.length > 1000) return ($('sendError').textContent = 'Import up to 1,000 people at a time.');
    const get = (cells, column) => (cells[order.indexOf(column)] ?? '').replace(/\s+/g, ' ').trim();
    const unknown = table.find(cells => get(cells, 'audience') && !audienceFrom(get(cells, 'audience')));
    if (unknown) return ($('sendError').textContent = `“${get(unknown, 'audience')}” is not staff, client or partner. Fix the file and import it again.`);
    $('names').value = table.map(cells => [get(cells, 'name'), get(cells, 'email'), audienceFrom(get(cells, 'audience')) || chosen()].join('\t')).join('\n');
    check();
  });

  const save = (...file) => EmailDialog.download(...file);

  // A list that already has links, such as an earlier download saved as CSV, is only loaded.
  function load(table) {
    const header = table[0].map(c => c.trim().toLowerCase().replace('greeting link', 'link'));
    const get = (cells, column) => (cells[header.indexOf(column)] ?? '').trim();
    const rows = table.slice(1).map(cells => ({
      name: get(cells, 'name'), email: get(cells, 'email'), link: get(cells, 'link'),
      audience: audienceFrom(get(cells, 'audience')) || chosen(),
    }));
    const usable = rows.filter(r => r.name && /^https?:\/\/[^\s]+[?&]g=[a-z0-9]{10}$/.test(r.link));
    made.push(...usable.filter(r => !made.some(m => m.link === r.link)));
    $('sendError').textContent = usable.length < rows.length ? `${rows.length - usable.length === 1 ? '1 row' : `${rows.length - usable.length} rows`} left out: no name or greeting link.` : '';
    renderMade();
    if (made.length) $('madeTitle').focus();
  }

  $('template').addEventListener('click', () => save('greeting-template.csv', '\ufeff"name","email","audience"', 'text/csv'));
  $('download').addEventListener('click', () => save('greeting-links.xlsx', xlsx.build('Greeting links', [
    ['Name', 'Email', 'Audience', 'Greeting link', 'Email subject'],
    ...made.map(p => [p.name, p.email, LABELS[p.audience], p.link, greetingEmail.subject(p.name)]),
  ]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'));

  const quoted = v => `"${String(v).replace(/"/g, '""')}"`;
  $('draftsFile').addEventListener('click', () => save('greeting-drafts.csv', '\ufeff' + [
    ['Name', 'Email', 'Subject', 'Link', 'Html'],
    ...made.map(p => {
      const message = greetingEmail.build({ ...p, assets: EmailDialog.assets() });
      return [p.name, p.email, message.subject, p.link, message.html];
    }),
  ].map(row => row.map(quoted).join(',')).join('\r\n'), 'text/csv'));
  $('emlZip').addEventListener('click', () => save('greeting-emails.zip', xlsx.zip(made.map((p, i) => [
    `${String(i + 1).padStart(3, '0')} ${EmailDialog.fileName(p.name)}.eml`,
    greetingEmail.eml({ ...p, assets: EmailDialog.assets() }),
  ])), 'application/zip'));

  check();
})();
