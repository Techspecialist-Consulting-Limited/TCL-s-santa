// Saves and reads greetings.
//   GET  /api/greetings?id=xxxx            -> { audience, name, message }
//   POST /api/greetings { passcode, items } -> { ids }   (empty items just checks the passcode)
const crypto = require('crypto');

const AUDIENCES = ['staff', 'client'];
const MAX = { name: 60, message: 350, paragraphs: 3, items: 200 };
const ID_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';

async function redis(commands) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Storage is not connected');
  const r = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!r.ok) throw new Error(`Storage returned ${r.status}`);
  const results = await r.json();
  const failed = results.find(x => x.error);
  if (failed) throw new Error(failed.error);
  return results.map(x => x.result);
}

const hash = s => crypto.createHash('sha256').update(String(s)).digest();
const newId = () => Array.from({ length: 10 }, () => ID_CHARS[crypto.randomInt(ID_CHARS.length)]).join('');

function clean(item) {
  const audience = item?.audience;
  const name = String(item?.name ?? '').replace(/\s+/g, ' ').trim();
  const lines = String(item?.message ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const message = lines.join('\n');
  if (!AUDIENCES.includes(audience)) return { error: 'Choose Staff or Client / Partner.' };
  if (!name || name.length > MAX.name) return { error: `Name must be 1 to ${MAX.name} characters.` };
  if (!message || message.length > MAX.message) return { error: `Message must be 1 to ${MAX.message} characters.` };
  if (lines.length > MAX.paragraphs) return { error: `Use no more than ${MAX.paragraphs} paragraphs.` };
  return { value: { audience, name, message } };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const id = String(req.query.id ?? '');
      const [stored] = /^[a-z0-9]{10}$/.test(id) ? await redis([['GET', `greeting:${id}`]]) : [null];
      if (!stored) return res.status(404).json({ error: 'Greeting not found.' });
      return res.status(200).json(JSON.parse(stored));
    }

    if (req.method === 'POST') {
      const expected = process.env.CREATE_PASSCODE;
      if (!expected) return res.status(500).json({ error: 'CREATE_PASSCODE is not set on the server.' });
      const { passcode, items } = req.body || {};
      if (!crypto.timingSafeEqual(hash(passcode), hash(expected))) {
        await new Promise(r => setTimeout(r, 800)); // slows down guessing
        return res.status(401).json({ error: 'Wrong passcode.' });
      }
      if (!Array.isArray(items) || items.length > MAX.items) {
        return res.status(400).json({ error: `Send up to ${MAX.items} greetings at a time.` });
      }
      const checked = items.map(clean);
      const bad = checked.findIndex(c => c.error);
      if (bad !== -1) return res.status(400).json({ error: `Greeting ${bad + 1}: ${checked[bad].error}` });

      const ids = checked.map(newId);
      if (ids.length) {
        await redis(checked.map((c, i) => ['SET', `greeting:${ids[i]}`, JSON.stringify(c.value)]));
      }
      return res.status(200).json({ ids });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong on the server. Try again.' });
  }
};
