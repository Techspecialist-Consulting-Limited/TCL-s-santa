// Reviewing one person's email, then taking it to Outlook. Nothing here sends anything.
const EmailDialog = (() => {
  const { $, el, copy } = Admin;
  const dialog = $('emailDialog');
  let person = null, message = null;

  // Pictures and links must be on a public https address to work for anyone else.
  const assets = () => `${location.origin}/assets/`;
  const fileName = name => String(name).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 60) || 'greeting';

  function download(name, data, type) {
    const a = el('a', { href: URL.createObjectURL(new Blob([data], { type })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function open({ name, email = '', link }) {
    person = { name, email, link };
    message = greetingEmail.build({ name, link, assets: assets() });
    $('emailTitle').textContent = `Email for ${name}`;
    $('emailTo').value = email;
    $('emailSubject').value = message.subject;
    $('emailPreviewText').textContent = `Preview text: ${message.preview}`;
    $('emailFrame').srcdoc = message.html.replace('<head>', '<head><base target="_blank">');
    $('emailStatus').textContent = '';
    $('emailLocal').hidden = location.protocol === 'https:';
    dialog.showModal();
  }

  async function copyFormatted() {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([message.paste], { type: 'text/html' }),
        'text/plain': new Blob([message.text], { type: 'text/plain' }),
      })]);
      $('emailStatus').textContent = 'Email copied. In a new Outlook message, click in the body and press Ctrl+V (Cmd+V on a Mac).';
      return true;
    } catch {
      $('emailStatus').textContent = 'This browser would not copy the email. Download the .eml file instead.';
      return false;
    }
  }

  const query = () => `subject=${encodeURIComponent(message.subject)}`;
  const to = () => encodeURIComponent(greetingEmail.address($('emailTo').value)).replace(/%40/g, '@');

  $('emailCopy').addEventListener('click', copyFormatted);
  $('emailSubjectCopy').addEventListener('click', () => copy(message.subject, $('emailSubjectCopy')));
  // A mail link cannot carry a designed body, so the email is copied first and pasted in.
  $('emailDesktop').addEventListener('click', async () => {
    if (await copyFormatted()) location.href = `mailto:${to()}?${query()}`;
  });
  $('emailWeb').addEventListener('click', async () => {
    const tab = window.open('', '_blank');
    if (!await copyFormatted()) return tab?.close();
    const url = `https://outlook.office.com/mail/deeplink/compose?to=${to()}&${query()}`;
    if (!tab) return ($('emailStatus').textContent = 'Email copied, but the browser blocked the new tab. Open Outlook yourself and paste.');
    tab.opener = null;
    tab.location = url;
  });
  $('emailEml').addEventListener('click', () => download(`${fileName(person.name)}.eml`,
    greetingEmail.eml({ ...person, email: $('emailTo').value, assets: assets() }), 'message/rfc822'));
  $('emailHtml').addEventListener('click', () => download(`${fileName(person.name)}.html`, message.html, 'text/html'));

  return { open, download, assets, fileName };
})();
