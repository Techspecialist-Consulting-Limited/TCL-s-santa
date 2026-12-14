const crypto = require('crypto');
const { one, redis } = require('./redis');
const { UserError } = require('./http');

const MAX_FAILURES = 10;
const WINDOW_SECONDS = 15 * 60;
const hash = s => crypto.createHash('sha256').update(String(s)).digest();

// Vercel sets x-real-ip itself, so a visitor cannot choose it.
const address = req => String(req.headers?.['x-real-ip'] || req.socket?.remoteAddress || 'unknown').slice(0, 64);

async function requirePasscode(req) {
  const expected = process.env.CREATE_PASSCODE;
  if (!expected) throw new UserError('CREATE_PASSCODE is not set on the server.', 500);
  const key = `failed:${address(req)}`;
  if (Number(await one('GET', key)) >= MAX_FAILURES) {
    throw new UserError('Too many wrong passcodes. Wait 15 minutes and try again.', 429);
  }
  if (!crypto.timingSafeEqual(hash(req.body?.passcode), hash(expected))) {
    await redis([['INCR', key], ['EXPIRE', key, WINDOW_SECONDS]]);
    await new Promise(r => setTimeout(r, 500));
    throw new UserError('Wrong passcode.', 401);
  }
}

module.exports = { requirePasscode };
