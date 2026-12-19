/* Vercel serverless entry point (plain filename: api/handler.js).
   The rewrite in vercel.json sends every request here, and the whole existing
   router from server.js handles it.

   Depending on how the platform reports the rewritten URL, the original path
   may arrive as req.url, as the dynamic route parameter, or prefixed with
   /api/. The logic below normalises all three cases back to the real path.

   Everything is wrapped so that ANY failure (module load, handler throw,
   async rejection) is reported as readable JSON instead of FUNCTION_INVOCATION_FAILED. */
const fs = require('fs');
const path = require('path');

console.log('[vercel] boot node=' + process.version + ' vercel=' + (process.env.VERCEL || ''));

let mod = null;
let loadError = null;
try {
  mod = require('../server.js');
  console.log('[vercel] server.js loaded OK');
} catch (e) {
  loadError = e;
  console.error('[vercel] LOAD ERROR:', (e && e.stack) || e);
}

function send(res, status, body) {
  try {
    if (res.headersSent) { res.end(); return; }
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  } catch { try { res.end(); } catch {} }
}

function fileExists(p) {
  try {
    const safe = path.normalize(p).replace(/^(\.\.[/\\])+/, '');
    return fs.existsSync(path.join(mod.PUBLIC, safe)) && fs.statSync(path.join(mod.PUBLIC, safe)).isFile();
  } catch { return false; }
}

/* Last-resort safety net: log crashes so they appear in Vercel's runtime logs */
process.on('uncaughtException', e => console.error('[uncaughtException]', (e && e.stack) || e));
process.on('unhandledRejection', e => console.error('[unhandledRejection]', (e && e.stack) || e));

module.exports = function vercelHandler(req, res) {
  if (loadError) {
    return send(res, 500, {
      error: 'LOAD_ERROR: ' + (loadError.message || String(loadError)),
      stack: String(loadError.stack || '').split('\n').slice(0, 6)
    });
  }

  try {
    const u = new URL(req.url, 'http://localhost');
    let pathname = decodeURIComponent(u.pathname);
    const params = u.searchParams;

    if (pathname === '/api/handler' || pathname === '/api/render') {
      // rewrite filled the catch-all route parameter
      const seg = params.getAll('path').map(s => String(s).replace(/^\/+|\/+$/g, '')).join('/');
      pathname = '/' + seg;
    } else if (pathname.startsWith('/api/') && !mod.hasRoute(req.method, pathname)) {
      // looks like /api/<original> after a rewrite — strip it if the target really exists
      const alt = pathname.slice(4);
      if (mod.hasRoute(req.method, alt) || mod.isPage(alt) || fileExists(alt)) pathname = alt;
    }

    params.delete('path');
    const qs = params.toString();
    req.url = pathname + (qs ? '?' + qs : '');

    const out = mod.handler(req, res);
    if (out && typeof out.catch === 'function') {
      out.catch(err => {
        console.error('[handler rejected]', (err && err.stack) || err);
        send(res, 500, { error: 'HANDLER_ERROR: ' + ((err && err.message) || String(err)) });
      });
    }
  } catch (err) {
    console.error('[entry error]', (err && err.stack) || err);
    send(res, 500, {
      error: 'ENTRY_ERROR: ' + ((err && err.message) || String(err)),
      stack: String((err && err.stack) || '').split('\n').slice(0, 6)
    });
  }
};
