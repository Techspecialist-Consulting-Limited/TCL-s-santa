// Where photograph files live: Vercel Blob when deployed, a folder when run locally.
const fs = require('fs');
const path = require('path');
const { UserError } = require('./http');

const local = () => process.env.LOCAL_UPLOAD_DIR;
const connected = () => Boolean(local() || process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const missing = () => new UserError('Photo storage is not connected. In Vercel, add a public Blob store to this project, then redeploy.', 503);

async function save(name, buffer, contentType) {
  if (!connected()) throw missing();
  if (local()) {
    fs.mkdirSync(local(), { recursive: true });
    fs.writeFileSync(path.join(local(), name), buffer);
    return `/uploads/${name}`;
  }
  const { put } = require('@vercel/blob');
  const blob = await put(`campaign/${name}`, buffer, {
    access: 'public', contentType, addRandomSuffix: true, cacheControlMaxAge: 31536000,
  });
  return blob.url;
}

async function remove(urls) {
  const list = urls.filter(Boolean);
  if (local()) return list.forEach(u => fs.rmSync(path.join(local(), path.basename(u)), { force: true }));
  if (!list.length || !connected()) return;
  const { del } = require('@vercel/blob');
  await del(list);
}

module.exports = { save, remove, connected };
