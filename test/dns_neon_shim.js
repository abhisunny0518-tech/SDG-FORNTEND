/* NODE preload (test/dns_neon_shim.js):
   Some local/ISP resolvers refuse or fail *.aws.neon.tech queries.
   This shim resolves those names via public DNS (8.8.8.8 / 1.1.1.1) with
   retries, caches the answer, and serves dns.lookup (used by net/pg) from
   the cache. All other hostnames go through the normal resolver.
   It is preloaded only by `test/smoke.js neon` - production (Render) has
   healthy DNS and never loads it. */
const dns = require('dns');

const PUBLIC = ['8.8.8.8', '1.1.1.1'];
const cache = new Map(); // hostname -> { address, family }
let realServers = null;

function isNeonHost(h) {
  return typeof h === 'string' && h.endsWith('.aws.neon.tech');
}

/* resolve via one public server; throws on failure */
function resolveVia(server, hostname) {
  return new Promise((resolve, reject) => {
    const saver = dns.getServers();
    try {
      dns.setServers([server]);
      dns.resolve4(hostname, (e, addrs) => {
        try { dns.setServers(saver); } catch {}
        if (e || !addrs || !addrs.length) reject(e || new Error('empty answer'));
        else resolve(addrs[0]);
      });
    } catch (e) {
      try { dns.setServers(saver); } catch {}
      reject(e);
    }
  });
}

async function resolveNeon(hostname) {
  if (cache.has(hostname)) return cache.get(hostname).address;
  for (let attempt = 0; attempt < 3 && !cache.has(hostname); attempt++) {
    for (const server of PUBLIC) {
      try {
        const address = await resolveVia(server, hostname);
        cache.set(hostname, { address, family: 4 });
        return address;
      } catch { /* try next server */ }
    }
    await new Promise(r => setTimeout(r, 150 * (attempt + 1)));
  }
  return null; // give up - caller falls back to the system resolver
}

const realLookup = dns.lookup;
dns.lookup = function (hostname, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  if (!isNeonHost(hostname)) return realLookup(hostname, opts, cb);

  resolveNeon(hostname).then(address => {
    if (!address) return realLookup(hostname, opts, cb);
    if (opts && opts.all) return cb(null, [{ address, family: 4 }]);
    cb(null, address, 4);
  }, e => realLookup(hostname, opts, cb));
};
