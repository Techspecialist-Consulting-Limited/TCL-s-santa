const crypto = require('crypto');
const { redis } = require('./redis');
const { UserError } = require('./http');
const files = require('./files');

const MAX_BYTES = { full: 2_500_000, thumb: 600_000 };

// The file's own first bytes decide its type, whatever the browser claims.
function kind(b) {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['jpg', 'image/jpeg'];
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return ['png', 'image/png'];
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return ['webp', 'image/webp'];
  return null;
}

function decode(value, label) {
  const buffer = Buffer.from(String(value ?? ''), 'base64');
  const type = kind(buffer);
  if (!type) throw new UserError('That file is not a JPEG, PNG or WebP image.');
  if (buffer.length > MAX_BYTES[label]) throw new UserError('That image is still too large after resizing. Try a smaller one.');
  return { buffer, ext: type[0], mime: type[1] };
}

async function upload({ full, thumb, w, h }) {
  const width = Math.round(Number(w)), height = Math.round(Number(h));
  if (!(width > 0 && height > 0 && width <= 6000 && height <= 6000)) throw new UserError('That image has an unusable size.');
  const big = decode(full, 'full'), small = decode(thumb, 'thumb');
  const id = crypto.randomBytes(6).toString('hex');
  const record = {
    id, w: width, h: height, createdAt: new Date().toISOString(),
    url: await files.save(`${id}.${big.ext}`, big.buffer, big.mime),
    thumb: await files.save(`${id}-small.${small.ext}`, small.buffer, small.mime),
  };
  await redis([['SET', `photo:${id}`, JSON.stringify(record)], ['SADD', 'photos', id]]);
  return record;
}

module.exports = { upload };
