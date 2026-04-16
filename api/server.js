/* =========================================================
 * PacCol leaderboard API
 *
 * Tiny HTTP server (no deps) that stores high scores in a JSON file
 * mounted from a Docker volume. Endpoints:
 *
 *   GET  /api/scores?limit=10    → top N scores (default 10, max 100)
 *   POST /api/scores             → submit a score, returns { rank, total }
 *                                  body: { initials, score, level }
 *   GET  /api/health             → liveness check
 *
 * No auth — this is for a private game with friends. Trivial validation
 * + score cap to keep the bucket sane if someone messes around.
 * ========================================================= */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || '/data';
const DATA_FILE = path.join(DATA_DIR, 'scores.json');
const PORT = parseInt(process.env.PORT || '3000', 10);
const MAX_ENTRIES = 100;
const MAX_SCORE = 99_999_999;
const MAX_LEVEL = 9999;

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]');

function loadScores() {
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch (_) { return []; }
}

function saveScores(scores) {
  // Atomic write: stage to a tmp file then rename
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(scores, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

function send(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(JSON.stringify(data));
}

function clean(entry) {
  const initials = String(entry.initials || '???')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 3)
    .padEnd(3, '_');
  const score = Math.max(0, Math.min(MAX_SCORE, Math.floor(Number(entry.score) || 0)));
  const level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(entry.level) || 1)));
  return { initials, score, level, ts: Date.now() };
}

const server = http.createServer((req, res) => {
  // CORS preflight (in case the API is hit directly during dev)
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  let url;
  try { url = new URL(req.url, `http://${req.headers.host || 'localhost'}`); }
  catch (_) { return send(res, 400, { error: 'bad url' }); }

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return send(res, 200, { ok: true });
  }

  if (req.method === 'GET' && url.pathname === '/api/scores') {
    const limit = Math.max(1, Math.min(MAX_ENTRIES, parseInt(url.searchParams.get('limit') || '10', 10) || 10));
    const scores = loadScores();
    return send(res, 200, { scores: scores.slice(0, limit), total: scores.length });
  }

  if (req.method === 'POST' && url.pathname === '/api/scores') {
    let body = '';
    let received = 0;
    req.on('data', (chunk) => {
      received += chunk.length;
      if (received > 4096) { req.destroy(); }
      else { body += chunk; }
    });
    req.on('end', () => {
      let parsed;
      try { parsed = JSON.parse(body); }
      catch (_) { return send(res, 400, { error: 'bad json' }); }
      if (!parsed || typeof parsed !== 'object') return send(res, 400, { error: 'bad payload' });

      const entry = clean(parsed);
      if (entry.score <= 0) return send(res, 400, { error: 'score must be > 0' });

      const scores = loadScores();
      scores.push(entry);
      scores.sort((a, b) => b.score - a.score || b.level - a.level);
      const trimmed = scores.slice(0, MAX_ENTRIES);
      saveScores(trimmed);

      const rank = trimmed.indexOf(entry) + 1;  // 1-based; -1+1=0 if dropped
      return send(res, 201, {
        ok: true,
        rank: rank > 0 ? rank : null,    // null if knocked out of top 100
        total: trimmed.length,
        entry,
      });
    });
    req.on('error', () => send(res, 400, { error: 'request error' }));
    return;
  }

  send(res, 404, { error: 'not found' });
});

server.listen(PORT, () => {
  console.log(`[paccol-api] listening on :${PORT}, data file: ${DATA_FILE}`);
});

// Graceful shutdown
['SIGINT', 'SIGTERM'].forEach((sig) =>
  process.on(sig, () => {
    console.log(`[paccol-api] received ${sig}, shutting down`);
    server.close(() => process.exit(0));
  })
);
