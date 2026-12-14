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

// Before pictures had a place of their own they were saved along with the wording.
function earlierPhotos(published, draft) {
  const live = complete(published).audiencePhotos;
  return Object.values(live).some(list => list.length) ? live : complete(draft).audiencePhotos;
}

async function load() {
  const [draft, published, photos] = (await redis([['GET', 'campaign:draft'], ['GET', 'campaign:published'], ['GET', 'campaign:photos']]))
    .map(v => (v ? JSON.parse(v) : null));
  const audiencePhotos = photos ? complete({ audiencePhotos: photos }).audiencePhotos : earlierPhotos(published?.content, draft);
  return {
    draft: { ...complete(draft || published?.content), audiencePhotos },
    published: { ...complete(published?.content), audiencePhotos },
    publishedAt: published?.publishedAt || null,
    version: published?.version || 0,
  };
}

const published = async () => (await load()).published;

const wording = ({ audiencePhotos, ...content }) => content;
// Written before any wording is replaced, so pictures saved the old way are not lost with it.
const keepPhotos = sets => ['SET', 'campaign:photos', JSON.stringify(sets)];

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
  const { draft } = await load();
  await redis([keepPhotos(draft.audiencePhotos), ['SET', 'campaign:draft', JSON.stringify(wording(complete(input)))]]);
}

async function savePhotos(input) {
  const sets = {};
  for (const audience of Object.keys(defaults.audiences)) sets[audience] = await withPhotoRecords(input?.[audience]);
  await redis([keepPhotos(sets)]);
  await removeUnusedPhotos(sets);
  return load();
}

async function publish() {
  const { draft, version } = await load();
  const saved = { content: wording(draft), version: version + 1, publishedAt: new Date().toISOString() };
  await redis([keepPhotos(draft.audiencePhotos), ['SET', 'campaign:published', JSON.stringify(saved)], ['SET', 'campaign:draft', JSON.stringify(saved.content)]]);
  return load();
}

async function discard() {
  const { published: live } = await load();
  await redis([keepPhotos(live.audiencePhotos), ['SET', 'campaign:draft', JSON.stringify(wording(live))]]);
  return load();
}

// Files that no audience's set refers to can be deleted.
async function removeUnusedPhotos(sets) {
  const used = new Set(Object.values(sets).flat().map(p => p.id));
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

module.exports = { load, published, saveDraft, savePhotos, publish, discard, complete };
