// Greeting records. Older records hold only { audience, name, message } and keep working.
const crypto = require('crypto');
const defaults = require('../../public/campaign-defaults.js');
const { redis, one } = require('./redis');
const { UserError } = require('./http');

const AUDIENCES = ['staff', 'client', 'partner'];
const MAX = { name: 60, headline: 50, message: 350, paragraphs: 3, items: 200, history: 2000 };
const ID_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
const isId = id => /^[a-z0-9]{10}$/.test(id);
const newId = () => Array.from({ length: 10 }, () => ID_CHARS[crypto.randomInt(ID_CHARS.length)]).join('');

function clean(item) {
  const audience = item?.audience;
  const name = String(item?.name ?? '').replace(/\s+/g, ' ').trim();
  const headline = String(item?.headline ?? '').replace(/\s+/g, ' ').trim();
  const lines = String(item?.message ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const message = lines.join('\n');
  if (!AUDIENCES.includes(audience)) return { error: 'Choose Staff, Client or Partner.' };
  if (!name || name.length > MAX.name) return { error: `Name must be 1 to ${MAX.name} characters.` };
  if (headline.length > MAX.headline) return { error: `Headline must be at most ${MAX.headline} characters.` };
  if (message.length > MAX.message) return { error: `Message must be at most ${MAX.message} characters.` };
  if (lines.length > MAX.paragraphs) return { error: `Use no more than ${MAX.paragraphs} paragraphs.` };
  return { value: { audience, name, headline, message } };
}

// An empty message takes the audience default as it is today, and keeps it.
const withDefault = (value, campaign) =>
  ({ ...value, message: value.message || campaign.audiences[value.audience].message });

async function create(items, campaign) {
  if (!Array.isArray(items) || items.length > MAX.items) throw new UserError(`Send up to ${MAX.items} greetings at a time.`);
  const checked = items.map(clean);
  const bad = checked.findIndex(c => c.error);
  if (bad !== -1) throw new UserError(`Greeting ${bad + 1}: ${checked[bad].error}`);
  const ids = checked.map(newId);
  const now = Date.now(), stamp = new Date(now).toISOString();
  await redis(checked.flatMap((c, i) => [
    ['SET', `greeting:${ids[i]}`, JSON.stringify({ v: 2, ...withDefault(c.value, campaign), createdAt: stamp, updatedAt: stamp, active: true })],
    ['ZADD', 'greetings', now + i, ids[i]],
  ]));
  return ids;
}

async function get(id) {
  const stored = isId(id) ? await one('GET', `greeting:${id}`) : null;
  return stored ? JSON.parse(stored) : null;
}

// What a recipient's browser is given: nothing about anyone else.
function view(record, campaign) {
  const legacy = !record.v;
  const headline = record.headline
    || (legacy && record.audience === 'client' ? defaults.legacyClientHeadline : campaign.audiences[record.audience]?.headline);
  const { opening, reflection, closing } = campaign;
  const photos = defaults.photosFor(campaign, record.audience);
  return {
    audience: record.audience, name: record.name, message: record.message, headline,
    campaign: { opening, reflection, closing, photos: photos.map(({ url, thumb, w, h, alt, focus }) => ({ url, thumb, w, h, alt, focus })) },
  };
}

// Links made before shared history existed are added to it once.
async function backfill() {
  if (await one('GET', 'history:backfilled')) return;
  let cursor = '0';
  do {
    const [next, keys] = await one('SCAN', cursor, 'MATCH', 'greeting:*', 'COUNT', 500);
    cursor = String(next);
    if (keys.length) await redis(keys.map(k => ['ZADD', 'greetings', 'NX', 0, k.slice('greeting:'.length)]));
  } while (cursor !== '0');
  await one('SET', 'history:backfilled', '1');
}

async function history() {
  await backfill();
  const ids = await one('ZREVRANGE', 'greetings', 0, MAX.history - 1);
  const items = [];
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const records = await one('MGET', ...chunk.map(id => `greeting:${id}`));
    records.forEach((r, n) => {
      if (!r) return;
      const { audience, name, headline: own, message, createdAt = null, active = true, v } = JSON.parse(r);
      const headline = own || (!v && audience === 'client' ? defaults.legacyClientHeadline : '');
      items.push({ id: chunk[n], audience, name, headline, message, createdAt, active, legacy: !v });
    });
  }
  return items;
}

async function existing(id) {
  const record = await get(String(id));
  if (!record) throw new UserError('That greeting no longer exists.', 404);
  return record;
}

// Editing keeps the same link.
async function update(id, changes, campaign) {
  const record = await existing(id);
  const checked = clean(changes);
  if (checked.error) throw new UserError(checked.error);
  await one('SET', `greeting:${id}`, JSON.stringify({
    ...record, v: 2, ...withDefault(checked.value, campaign), updatedAt: new Date().toISOString(), active: record.active !== false,
  }));
}

async function setActive(id, active) {
  const record = await existing(id);
  await one('SET', `greeting:${id}`, JSON.stringify({ ...record, active: Boolean(active), updatedAt: new Date().toISOString() }));
}

async function remove(id) {
  await existing(id);
  await redis([['DEL', `greeting:${id}`], ['ZREM', 'greetings', id]]);
}

module.exports = { create, get, view, history, update, setActive, remove };
