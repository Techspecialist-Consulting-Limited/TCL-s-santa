// npm test: runs the real API handlers against the in-memory store.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore } = require('../dev-store');

const uploads = fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-'));
process.env.CREATE_PASSCODE = 'secret';
process.env.KV_REST_API_URL = 'http://store.test';
process.env.KV_REST_API_TOKEN = 'x';
process.env.LOCAL_UPLOAD_DIR = uploads;

let store;
global.fetch = async (url, init) => ({ ok: true, json: async () => store.pipeline(JSON.parse(init.body)) });

const greetings = require('../api/greetings');
const admin = require('../api/admin');
const collage = require('../public/collage');

async function call(handler, method, { body, query = {}, ip = '1.1.1.1' } = {}) {
  const out = { status: 200 };
  const res = {
    setHeader() {},
    status(code) { out.status = code; return res; },
    json(data) { out.body = data; },
  };
  await handler({ method, body, query, headers: { 'x-real-ip': ip }, socket: {} }, res);
  return out;
}
const make = items => call(greetings, 'POST', { body: { passcode: 'secret', items } });
const read = id => call(greetings, 'GET', { query: { id } });
const manage = (action, extra = {}) => call(admin, 'POST', { body: { passcode: 'secret', action, ...extra } });

test.beforeEach(() => { store = createStore(); });
test.after(() => fs.rmSync(uploads, { recursive: true, force: true }));

test('every admin action and creation needs the passcode', async () => {
  for (const action of ['campaign', 'saveDraft', 'savePhotos', 'publish', 'discard', 'uploadPhoto', 'history', 'update', 'setActive', 'delete']) {
    const res = await call(admin, 'POST', { body: { action }, ip: action });
    assert.equal(res.status, 401, action);
  }
  assert.equal((await call(greetings, 'POST', { body: { passcode: 'no', items: [] } })).status, 401);
});

test('repeated wrong passcodes are locked out, even with the right one afterwards', async () => {
  for (let i = 0; i < 10; i++) await call(admin, 'POST', { body: { passcode: 'no', action: 'history' }, ip: '9.9.9.9' });
  const res = await call(admin, 'POST', { body: { passcode: 'secret', action: 'history' }, ip: '9.9.9.9' });
  assert.equal(res.status, 429);
});

test('a greeting keeps its own message, and an empty one takes the audience default', async () => {
  const { body } = await make([{ audience: 'partner', name: 'Globex', message: '' }, { audience: 'staff', name: 'Ada', message: 'Hi <b>&</b>' }]);
  const partner = (await read(body.ids[0])).body;
  assert.equal(partner.headline, 'Better, together.');
  assert.match(partner.message, /shared vision/);
  assert.equal((await read(body.ids[1])).body.message, 'Hi <b>&</b>');
});

test('invalid greetings are rejected', async () => {
  for (const bad of [{ audience: 'x', name: 'a' }, { audience: 'staff', name: '' }, { audience: 'staff', name: 'a', message: 'm'.repeat(351) }, { audience: 'staff', name: 'a', message: '1\n2\n3\n4' }]) {
    assert.equal((await make([bad])).status, 400);
  }
});

test('links made before the redesign still open and join the history', async () => {
  store.pipeline([['SET', 'greeting:abcdefghjk', JSON.stringify({ audience: 'client', name: 'Acme', message: 'Old words' })]]);
  const res = await read('abcdefghjk');
  assert.equal(res.status, 200);
  assert.equal(res.body.message, 'Old words');
  assert.equal(res.body.headline, 'Thank you for your partnership.');
  const { items } = (await manage('history')).body;
  assert.deepEqual(items.map(i => [i.id, i.legacy, i.active]), [['abcdefghjk', true, true]]);
});

test('edit keeps the link, deactivate closes it, delete removes it', async () => {
  const [id] = (await make([{ audience: 'staff', name: 'Ada' }])).body.ids;
  await manage('update', { id, changes: { audience: 'staff', name: 'Ada Obi', message: 'New' } });
  assert.equal((await read(id)).body.name, 'Ada Obi');
  await manage('setActive', { id, active: false });
  assert.equal((await read(id)).status, 410);
  await manage('setActive', { id, active: true });
  assert.equal((await read(id)).status, 200);
  await manage('delete', { id });
  assert.equal((await read(id)).status, 404);
  assert.equal((await manage('history')).body.items.length, 0);
});

test('a draft is private until published, and publishing does not rewrite saved messages', async () => {
  const [id] = (await make([{ audience: 'staff', name: 'Ada' }])).body.ids;
  const before = (await read(id)).body.message;
  const { draft } = (await manage('campaign')).body;
  draft.reflection.headline = 'Changed';
  draft.audiences.staff.message = 'A new default';
  draft.audiences.staff.headline = 'New headline';
  await manage('saveDraft', { content: draft });
  assert.notEqual((await read(id)).body.campaign.reflection.headline, 'Changed');
  await manage('publish');
  const after = (await read(id)).body;
  assert.equal(after.campaign.reflection.headline, 'Changed');
  assert.equal(after.headline, 'New headline');
  assert.equal(after.message, before);
});

test('photographs: real images only, server-held addresses, order kept', async () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]).toString('base64');
  const fake = Buffer.from('<svg onload=alert(1)></svg>').toString('base64');
  assert.equal((await manage('uploadPhoto', { full: fake, thumb: fake, w: 10, h: 10 })).status, 400);
  const a = (await manage('uploadPhoto', { full: jpeg, thumb: jpeg, w: 400, h: 300 })).body.photo;
  const b = (await manage('uploadPhoto', { full: jpeg, thumb: jpeg, w: 300, h: 400 })).body.photo;
  await manage('savePhotos', { audiencePhotos: { staff: [{ id: b.id, url: 'https://evil.example/x.jpg' }, { id: a.id, alt: 'Team' }] } });
  const { published } = (await manage('publish')).body;
  assert.deepEqual(published.audiencePhotos.staff.map(p => p.id), [b.id, a.id]);
  assert.equal(published.audiencePhotos.staff[0].url, b.url);
  assert.equal(published.audiencePhotos.staff[1].alt, 'Team');
});

test('collage cells stay inside the box for any count and shape', () => {
  const shapes = [[1600, 1067], [1067, 1600], [1200, 1200], [2400, 900]];
  for (const [W, H] of [[280, 270], [350, 420], [700, 600], [640, 230]]) {
    for (let n = 1; n <= 6; n++) {
      for (let offset = 0; offset < shapes.length; offset++) {
        const photos = Array.from({ length: n }, (_, i) => { const [w, h] = shapes[(i + offset) % 4]; return { w, h }; });
        const cells = collage.layout(photos, W, H);
        assert.equal(cells.length, n);
        for (const c of cells) assert.ok(c.w > 30 && c.h > 30 && c.x >= 0 && c.y >= 0 && c.x + c.w <= W + 0.5 && c.y + c.h <= H + 0.5, `${n} in ${W}x${H}: ${JSON.stringify(c)}`);
      }
    }
  }
  assert.deepEqual(collage.pages(Array(7).fill(0)).map(p => p.length), [4, 3]);
  assert.deepEqual(collage.pages(Array(13).fill(0)).map(p => p.length), [5, 4, 4]);
  assert.deepEqual(collage.pages([]), []);
});

test('salutations suit people, organisations and nobody in particular', () => {
  const { salutation } = require('../public/campaign-defaults.js');
  const said = (audience, name) => { const s = salutation(audience, name); return `${s.lead} ${s.name}`; };
  assert.equal(said('client', 'Ada Obi'), 'Dear Ada Obi,');
  assert.equal(said('client', 'Northwind Limited'), 'To our friends at Northwind Limited');
  assert.equal(said('partner', 'Zenith Bank'), 'To our friends at Zenith Bank');
  assert.equal(said('staff', 'Grace Bank'), 'Dear Grace Bank,');
  assert.equal(said('partner', ''), 'Dear friend,');
});

test('the campaign wording is complete, with the new year kept separately', async () => {
  const { published } = (await manage('campaign')).body;
  assert.equal(published.closing.year, '2027');
  assert.equal(published.closing.wish.split('\n').length, 2);
  assert.ok(published.closing.wish.endsWith('year ahead.'), 'the New Year message is not cut short');
  assert.equal(published.reflection.headline, 'A year worth celebrating.');
});

test('each audience sees its own photographs and nobody else\'s', async () => {
  const jpeg = Buffer.from('ffd8ffe000104a46494600010100', 'hex').toString('base64');
  const add = async () => (await manage('uploadPhoto', { full: jpeg, thumb: jpeg, w: 900, h: 600 })).body.photo;
  const [staff, client] = [await add(), await add()];
  await manage('savePhotos', { audiencePhotos: { staff: [staff], client: [client] } });

  const { ids } = (await make(['staff', 'client', 'partner'].map(audience => ({ audience, name: 'Ada' })))).body;
  const seen = async id => (await read(id)).body.campaign.photos.map(p => p.url);
  assert.deepEqual(await seen(ids[0]), [staff.url]);
  assert.deepEqual(await seen(ids[1]), [client.url]);
  assert.deepEqual(await seen(ids[2]), []);
  // Publishing must not treat an audience's photographs as unused.
  assert.equal(store.pipeline([['SMEMBERS', 'photos']])[0].result.length, 2);
});

test('photographs published for everybody carry over to each audience', async () => {
  const jpeg = Buffer.from('ffd8ffe000104a46494600010100', 'hex').toString('base64');
  const { photo } = (await manage('uploadPhoto', { full: jpeg, thumb: jpeg, w: 900, h: 600 })).body;
  store.pipeline([['SET', 'campaign:published', JSON.stringify({ content: { photos: [photo] }, version: 1 })]]);
  const { ids } = (await make(['staff', 'client'].map(audience => ({ audience, name: 'Ada' })))).body;
  for (const id of ids) assert.equal((await read(id)).body.campaign.photos[0].url, photo.url);
});

test('the links download is a zip holding the sheet, with cells kept as text', () => {
  const bytes = Buffer.from(require('../public/xlsx').build('Links', [['Name', 'Link'], ['=1+1 <Ada & Co>', 'x']]));
  assert.equal(bytes.readUInt32LE(0), 0x04034b50);
  assert.equal(bytes.readUInt32LE(bytes.length - 22), 0x06054b50);
  assert.ok(bytes.includes('t="inlineStr"'));
  assert.ok(bytes.includes('=1+1 &lt;Ada &amp; Co&gt;'));
  assert.ok(!bytes.includes('<f>'));
});

test('saving and publishing wording leaves pictures alone, including ones saved the old way', async () => {
  const jpeg = Buffer.from('ffd8ffe000104a46494600010100', 'hex').toString('base64');
  const { photo } = (await manage('uploadPhoto', { full: jpeg, thumb: jpeg, w: 900, h: 600 })).body;
  store.pipeline([['SET', 'campaign:published', JSON.stringify({ content: { audiencePhotos: { client: [photo] } }, version: 1 })]]);
  await manage('saveDraft', { content: { opening: { tagline: 'New line' } } });
  await manage('publish');
  const { ids } = (await make([{ audience: 'client', name: 'Ada' }])).body;
  const seen = (await read(ids[0])).body.campaign;
  assert.equal(seen.opening.tagline, 'New line');
  assert.equal(seen.photos[0].url, photo.url);
});

test('the email carries each person their own name and link, and nothing unsafe', () => {
  const email = require('../public/email');
  const link = 'https://example.test/?g=abcdefghjk&x=1';
  const message = email.build({ name: 'Ngọzi <Ade>\r\nBcc: x@y.z', link, assets: 'https://example.test/assets/' });
  assert.equal(message.subject, 'Ngọzi <Ade> Bcc: x@y.z, you were part of our 2026 story!');
  assert.ok(message.html.includes('Dear Ngọzi &lt;Ade&gt;'));
  for (const body of [message.html, message.paste]) {
    assert.ok(body.includes('href="https://example.test/?g=abcdefghjk&amp;x=1"'));
    assert.ok(!/<script|<svg|display:\s*flex/i.test(body));
  }
  assert.ok(message.text.includes(link));

  const file = email.eml({ name: 'Ngọzi\r\nBcc: x@y.z', link, assets: 'https://example.test/assets/', email: 'ada@example.test\r\nBcc: x@y.z' });
  const headers = file.split('\r\n\r\n')[0];
  assert.ok(!/^Bcc:/m.test(headers) && !/^To:/m.test(headers));
  assert.match(headers, /^X-Unsent: 1$/m);
  const html = Buffer.from(file.split('text/html; charset=utf-8')[1].split('--tcl-greeting')[0].split('\r\n\r\n')[1], 'base64').toString();
  assert.ok(html.includes('Dear Ngọzi'));
});
