// A small stand-in for Upstash, for local runs and tests only.
const fs = require('fs');

function createStore(file) {
  let data = {};
  if (file && fs.existsSync(file)) data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const commands = {
    GET: k => data[k] ?? null,
    SET: (k, v) => ((data[k] = String(v)), 'OK'),
    DEL: k => (delete data[k], 1),
    MGET: (...keys) => keys.map(k => data[k] ?? null),
    INCR: k => Number((data[k] = String(Number(data[k] || 0) + 1))),
    EXPIRE: () => 1,
    SADD: (k, m) => ((data[k] = [...new Set([...(data[k] || []), m])]), 1),
    SREM: (k, m) => ((data[k] = (data[k] || []).filter(x => x !== m)), 1),
    SMEMBERS: k => data[k] || [],
    ZADD: (k, ...args) => {
      const nx = args[0] === 'NX' && args.shift();
      const [score, member] = args;
      data[k] ||= {};
      if (!nx || !(member in data[k])) data[k][member] = Number(score);
      return 1;
    },
    ZREM: (k, m) => (delete data[k]?.[m], 1),
    ZREVRANGE: (k, from, to) => Object.entries(data[k] || {}).sort((a, b) => b[1] - a[1]).map(e => e[0]).slice(from, to + 1),
    SCAN: (cursor, _m, pattern) => ['0', Object.keys(data).filter(k => k.startsWith(pattern.replace('*', '')))],
  };
  return {
    pipeline(list) {
      const results = list.map(([name, ...args]) =>
        commands[name] ? { result: commands[name](...args) } : { error: `unsupported ${name}` });
      if (file) fs.writeFileSync(file, JSON.stringify(data));
      return results;
    },
    data: () => data,
  };
}

module.exports = { createStore };
