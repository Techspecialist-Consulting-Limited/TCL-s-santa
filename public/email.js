// The one email everybody receives. Only the name and the link differ.
// Email programs, Outlook most of all, need tables and inline styles: no flexbox, SVG or scripts.
const greetingEmail = (() => {
  const NAVY = '#10264A', ORANGE = '#F26622', BLUE = '#1D5FD0', GOLD = '#FFD166';
  const FONT = "font-family:'Segoe UI',Helvetica,Arial,sans-serif;";
  const BUTTON = 'Open your personalised greeting';
  const PREVIEW = 'A special year-end experience, created just for you.';

  const escape = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const subject = name => `${clean(name)}, you were part of our 2026 story!`;

  const text = (name, link) => [
    `Dear ${clean(name)},`,
    'Every remarkable year is shaped by the people we share it with, and you were part of ours.',
    'As we celebrate the close of 2026, we’ve prepared something special for you.',
    `${BUTTON}:\r\n${link}`,
    'A little something from us to you.',
    'Happy Holidays and a wonderful 2027!',
    'With warm wishes,\r\nTechSpecialist Consulting Limited',
  ].join('\r\n\r\n');

  // A coloured table cell is the button every program draws, with or without pictures.
  const cellButton = href => `<table role="presentation" border="0" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto;"><tr>
<td align="center" bgcolor="${ORANGE}" style="background-color:${ORANGE};border-radius:40px;mso-padding-alt:16px 30px;">
<a href="${href}" target="_blank" style="display:inline-block;padding:16px 30px;${FONT}font-size:19px;line-height:24px;font-weight:bold;color:#FFFFFF;text-decoration:none;">${BUTTON}</a>
</td></tr></table>`;

  // In a whole message, classic Outlook also gets a rounded shape that can be clicked anywhere.
  const fileButton = href => `<!--[if mso]>
<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:56px;v-text-anchor:middle;width:380px;" arcsize="50%" stroke="f" fillcolor="${ORANGE}">
<w:anchorlock/><center style="color:#FFFFFF;font-family:Arial,sans-serif;font-size:19px;font-weight:bold;">${BUTTON}</center>
</v:roundrect>
<![endif]--><!--[if !mso]><!-->${cellButton(href)}<!--<![endif]-->`;

  const paragraph = (content, style = '') =>
    `<p style="margin:0 0 16px;${FONT}font-size:17px;line-height:26px;color:#1F2D42;${style}">${content}</p>`;

  // assets is the https folder holding the two pictures.
  function card(name, link, assets, button) {
    const href = escape(link), who = escape(clean(name));
    const band = [BLUE, GOLD, ORANGE].map(c => `<td width="33%" height="5" bgcolor="${c}" style="background-color:${c};font-size:0;line-height:5px;">&nbsp;</td>`).join('');
    return `<table role="presentation" border="0" cellspacing="0" cellpadding="0" width="100%" bgcolor="#EEF2F8" style="width:100%;background-color:#EEF2F8;"><tr><td align="center" style="padding:24px 10px;">
<!--[if mso]><table role="presentation" border="0" cellspacing="0" cellpadding="0" width="600"><tr><td><![endif]-->
<table role="presentation" border="0" cellspacing="0" cellpadding="0" width="100%" style="width:100%;max-width:600px;background-color:#FFFFFF;">
<tr><td align="center" bgcolor="${NAVY}" style="background-color:${NAVY};padding:28px 20px 26px;">
<img src="${assets}email/logo.png" width="56" height="56" alt="TechSpecialist" style="display:block;width:56px;height:56px;border:0;border-radius:28px;margin:0 auto 12px;${FONT}font-size:11px;color:#FFFFFF;">
<div style="${FONT}font-size:22px;line-height:28px;font-weight:bold;color:#FFFFFF;">TCL Wrapped</div>
<div class="year" style="font-family:'Arial Black',Arial,sans-serif;font-size:92px;line-height:100px;font-weight:900;color:#FFFFFF;">20<span style="color:${ORANGE};">26</span></div>
<h1 style="margin:6px 0 0;${FONT}font-size:24px;line-height:31px;font-weight:bold;color:#FFFFFF;">You were part of our story.</h1>
</td></tr>
<tr><td style="padding:0;"><table role="presentation" border="0" cellspacing="0" cellpadding="0" width="100%"><tr>${band}</tr></table></td></tr>
<tr><td align="center" style="padding:24px 24px 4px;">
<img src="${assets}email/envelope.png" width="220" height="138" alt="An envelope sealed with a gold badge" style="display:block;width:220px;height:auto;border:0;margin:0 auto;${FONT}font-size:13px;color:#52647D;">
</td></tr>
<tr><td align="center" style="padding:16px 32px 8px;text-align:center;">
${paragraph(`Dear ${who},`, `font-size:20px;font-weight:bold;color:${NAVY};word-break:break-word;`)}
${paragraph('Every remarkable year is shaped by the people we share it with, and you were part of ours.')}
${paragraph('As we celebrate the close of 2026, we’ve prepared something special for you.')}
</td></tr>
<tr><td align="center" style="padding:8px 16px 18px;">${button(href)}</td></tr>
<tr><td align="center" style="padding:0 32px 26px;text-align:center;">
${paragraph('A little something from us to you.', 'margin-bottom:6px;')}
${paragraph(`Button not working? <a href="${href}" target="_blank" style="color:${BLUE};text-decoration:underline;">Open your greeting here</a>.`, 'font-size:14px;line-height:21px;color:#52647D;margin-bottom:24px;')}
${paragraph('Happy Holidays and a wonderful 2027!', `font-weight:bold;color:${NAVY};`)}
${paragraph('With warm wishes,<br><strong>TechSpecialist Consulting Limited</strong>', 'margin:0;')}
</td></tr>
<tr><td height="10" bgcolor="${NAVY}" style="background-color:${NAVY};font-size:0;line-height:10px;">&nbsp;</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>`;
  }

  // Hidden first line that inboxes show beside the subject.
  const preheader = `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#EEF2F8;">${PREVIEW}${'&#8199;&#847;'.repeat(40)}</div>`;

  function build({ name, link, assets }) {
    const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escape(subject(name))}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style>@media (max-width:480px){.year{font-size:72px!important;line-height:80px!important}}</style>
</head>
<body style="margin:0;padding:0;background-color:#EEF2F8;">
${preheader}
${card(name, link, assets, fileButton)}
</body>
</html>`;
    return { subject: subject(name), preview: PREVIEW, html, paste: card(name, link, assets, cellButton), text: text(name, link) };
  }

  /* ---------- A message file that opens as an unsent draft ---------- */

  const base64 = value => {
    const bytes = new TextEncoder().encode(value);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(binary);
  };
  const wrapped = value => base64(value).replace(/.{76}/g, '$&\r\n');

  // Headers allow only plain ASCII, in pieces short enough not to be cut.
  const header = value => {
    const characters = Array.from(clean(value)), pieces = [];
    for (let i = 0; i < characters.length; i += 12) pieces.push(`=?UTF-8?B?${base64(characters.slice(i, i + 12).join(''))}?=`);
    return pieces.join('\r\n ');
  };
  const address = value => (/^[^\s<>",;]+@[^\s<>",;]+$/.test(clean(value)) ? clean(value) : '');

  function eml({ name, link, assets, email }) {
    const message = build({ name, link, assets });
    const part = (type, body) => `--tcl-greeting\r\nContent-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrapped(body)}\r\n`;
    return [
      ...(address(email) ? [`To: ${address(email)}`] : []),
      `Subject: ${header(message.subject)}`,
      'X-Unsent: 1',
      'MIME-Version: 1.0',
      'Content-Type: multipart/alternative; boundary="tcl-greeting"',
      '',
      `${part('text/plain', message.text)}${part('text/html', message.html)}--tcl-greeting--`,
      '',
    ].join('\r\n');
  }

  return { build, eml, subject, address };
})();
if (typeof module === 'object' && module.exports) module.exports = greetingEmail;
