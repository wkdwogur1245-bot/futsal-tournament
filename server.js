const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const DATA_FILE = path.join(__dirname, 'data.json');

let matches = [];
let tokens = new Set();

try {
  if (fs.existsSync(DATA_FILE)) {
    matches = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  }
} catch (e) {
  matches = [];
}

function saveData() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(matches, null, 2));
}

function send(res, status, data, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type });
  res.end(type.includes('application/json') ? JSON.stringify(data) : data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); }
      catch (e) { reject(e); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/') {
    return send(res, 200, fs.readFileSync(path.join(__dirname, 'public.html'), 'utf8'), 'text/html; charset=utf-8');
  }

  if (req.method === 'GET' && pathname === '/operator') {
    return send(res, 200, fs.readFileSync(path.join(__dirname, 'operator.html'), 'utf8'), 'text/html; charset=utf-8');
  }

  if (req.method === 'POST' && pathname === '/api/login') {
    if (!ADMIN_PASSWORD) return send(res, 500, { error: '운영자 비밀번호 설정이 필요합니다.' });
    const body = await readBody(req);
    if (body.password !== ADMIN_PASSWORD) {
      return send(res, 401, { error: '비밀번호가 틀렸습니다.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    tokens.add(token);
    return send(res, 200, { token });
  }

  if (req.method === 'GET' && pathname === '/api/matches') {
    return send(res, 200, matches);
  }

  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token || !tokens.has(token)) {
    return send(res, 401, { error: '로그인이 필요합니다.' });
  }

  if (req.method === 'POST' && pathname === '/api/matches') {
    const body = await readBody(req);
    const match = {
      id: crypto.randomUUID(),
      time: body.time || '',
      division: body.division || '',
      home: body.home || '',
      away: body.away || '',
      venue: body.venue || '',
      score: '',
      status: '예정'
    };
    matches.push(match);
    saveData();
    return send(res, 201, match);
  }

  const matchId = pathname.match(/^\/api\/matches\/([^/]+)$/);
  if (matchId) {
    const index = matches.findIndex(m => m.id === matchId[1]);
    if (index === -1) return send(res, 404, { error: '경기를 찾을 수 없습니다.' });

    if (req.method === 'PATCH') {
      const body = await readBody(req);
      matches[index] = { ...matches[index], ...body, id: matches[index].id };
      saveData();
      return send(res, 200, matches[index]);
    }

    if (req.method === 'DELETE') {
      matches.splice(index, 1);
      saveData();
      return send(res, 200, { success: true });
    }
  }

  send(res, 404, { error: '요청한 주소를 찾을 수 없습니다.' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`풋살대회 서버 실행 중: ${PORT}`);
});
