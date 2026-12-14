// Shared campaign content: a draft the team edits and a published copy recipients see.
const defaults = require('../../public/campaign-defaults.js');
const { redis, one } = require('./redis');
const { UserError } = require('./http');
const files = require('./files');

const MAX_PHOTOS = 30;
const LIMITS = {
  opening: { title: 30, year: 4, tagline: 100 },
  reflection: { headline: 60, text: 140 },
  closing: { headline: 50, greeting: 60, year: 4, wish: 240, signoff: 40, from: 60 },
};
const AUDIENCE_LIMITS = { headline: 50, message: 350 };

const text = (value, max) => String(value ?? '').replace(/\r/g, '').trim().slice(0, max);
const clamp = n => Math.min(100, Math.max(0, Number.isFinite(Number(n)) ? Math.round(Number(n)) : 50));

// Merge saved values over the defaults, so missing fields never leave a blank screen.
function complete(saved) {
  const out = {};
  for (const [section, fields] of Object.entries(LIMITS)) {
    out[section] = {};
    for (const [field, max] of Object.entries(fields)) {
      out[section][field] = text(saved?.[section]?.[field], max) || defaults[section][field];
    }
  }
  out.audiences = {};
  for (const [audience, fallback] of Object.entries(defaults.audiences)) {
    out.audiences[audience] = {};
    for (const [field, max] of Object.entries(AUDIENCE_LIMITS)) {
      out.audiences[audience][field] = text(saved?.audiences?.[audience]?.[field], max) || fallback[field];
    }
  }
  // Content saved when there was one list for everybody gives that list to each audience.
  const sets = saved?.audiencePhotos ?? Object.fromEntries(Object.keys(defaults.audiences).map(a => [a, saved?.photos]));
  out.audiencePhotos = Object.fromEntries(Object.keys(defaults.audiences)
    .map(a => [a, Array.isArray(sets[a]) ? sets[a] : []]));
  return out;
}

async function load() {
  const [draft, published] = (await redis([['GET', 'campaign:draft'], ['GET', 'campaign:published']]))
    .map(v => (v ? JSON.parse(v) : null));
  return {
    draft: complete(draft || published?.content),
    published: complete(published?.content),
    publishedAt: published?.publishedAt || null,
    version: published?.version || 0,
  };
}

const published = async () => {
  const saved = await one('GET', 'campaign:published');
  return complete(saved ? JSON.parse(saved).content : null);
};

// Photo addresses and sizes come from our own records, never from the browser.
async function withPhotoRecords(photos) {
  if (!Array.isArray(photos)) return [];
  if (photos.length > MAX_PHOTOS) throw new UserError(`Use no more than ${MAX_PHOTOS} photographs.`);
  const ids = [...new Set(photos.map(p => String(p?.id)).filter(id => /^[a-z0-9]{12}$/.test(id)))];
  if (!ids.length) return [];
  const records = await one('MGET', ...ids.map(id => `photo:${id}`));
  return ids.map((id, i) => {
    if (!records[i]) return null;
    const wanted = photos.find(p => String(p.id) === id);
    return {
      ...JSON.parse(records[i]),
      alt: text(wanted.alt, 140),
      focus: { x: clamp(wanted.focus?.x), y: clamp(wanted.focus?.y) },
    };
  }).filter(Boolean);
}

async function saveDraft(input) {
  const content = complete(input);
  for (const audience of Object.keys(content.audiencePhotos)) {
    content.audiencePhotos[audience] = await withPhotoRecords(input?.audiencePhotos?.[audience]);
  }
  await one('SET', 'campaign:draft', JSON.stringify(content));
  return content;
}

async function publish() {
  const { draft, version } = await load();
  const saved = { content: draft, version: version + 1, publishedAt: new Date().toISOString() };
  await redis([['SET', 'campaign:published', JSON.stringify(saved)], ['SET', 'campaign:draft', JSON.stringify(draft)]]);
  await removeUnusedPhotos(draft);
  return load();
}

async function discard() {
  const { published: live } = await load();
  await one('SET', 'campaign:draft', JSON.stringify(live));
  return load();
}

// After publishing, files that neither copy refers to can be deleted.
async function removeUnusedPhotos(content) {
  const used = new Set(Object.values(content.audiencePhotos).flat().map(p => p.id));
  const all = await one('SMEMBERS', 'photos');
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  for (const id of all.filter(id => !used.has(id))) {
    const record = JSON.parse((await one('GET', `photo:${id}`)) || 'null');
    // A colleague may have just uploaded it and not saved yet.
    if (record && Date.parse(record.createdAt) > dayAgo) continue;
    try {
      if (record) await files.remove([record.url, record.thumb]);
      await redis([['DEL', `photo:${id}`], ['SREM', 'photos', id]]);
    } catch (err) {
      console.error('Could not delete photo', id, err);
    }
  }
}

module.exports = { load, published, saveDraft, publish, discard, complete };
