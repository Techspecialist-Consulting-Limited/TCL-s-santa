// Upstash Redis over its REST API.
async function redis(commands) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Storage is not connected');
  if (!commands.length) return [];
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

const one = async (...command) => (await redis([command]))[0];

module.exports = { redis, one };
