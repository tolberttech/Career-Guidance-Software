import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { brotliCompress, gzip, constants } from 'node:zlib';
import { promisify } from 'node:util';
import { openDb, OPP_COLS } from './db.js';
import * as sec from './security.js';
import * as P from './pages.js';
import * as A from './account-pages.js';
import { html, safeUrl } from './html.js';
import { ASSETS, SW, VERSION } from './layout.js';
import { readState, stateQuery, isEmpty } from './match.js';
import { CAREERS } from '../data/careers.js';
import { SCHOOLS } from '../data/schools.js';
import { ADVICE } from '../data/advice.js';
import { FIELDS, COUNTIES, LEVELS } from '../data/taxonomy.js';

const br = promisify(brotliCompress), gz = promisify(gzip);
const DAY = 864e5, MIN15 = 9e5, SESSION = 30 * DAY;
const MAX_BODY = 48 * 1024;
class Stop extends Error { constructor(status, title, text) { super(title); Object.assign(this, { status, title, text }); } }

const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Cross-Origin-Opener-Policy': 'same-origin',
};
const localPath = (n) => (typeof n === 'string' && /^\/(?![/\\])[^\\\s\x00-\x1f]*$/.test(n) && n.length < 600 ? n : '');

export function createApp({ dataDir = null, secure = false, trustProxy = false } = {}) {
  const db = openDb(dataDir), limit = sec.limiter();
  const sidName = secure ? '__Host-sid' : 'sid', vidName = secure ? '__Host-vid' : 'vid';
  const dummy = sec.hashPassword(sec.newToken());
  const purge = () => db.run('DELETE FROM sessions WHERE expires < ?', Date.now());
  purge(); setInterval(purge, 36e5).unref();

  const opps = () => db.all('SELECT * FROM opportunities');
  const opp = (id) => (/^\d{1,9}$/.test(id) ? db.get('SELECT * FROM opportunities WHERE id = ?', Number(id)) : undefined);

  // ---------- helpers for one request ----------
  function context(req, res, url) {
    const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((c) => c.length === 2));
    const x = { req, res, url, q: url.searchParams, set: [] };
    // Behind a trusted proxy the last address is the one the proxy itself saw.
    x.ip = (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress || '';
    x.cookie = (n, v, age) => x.set.push(`${n}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(age / 1000)}${secure ? '; Secure' : ''}`);
    x.sid = cookies[sidName];
    x.user = x.sid ? db.get('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ?', sec.sha(x.sid), Date.now()) : undefined;
    x.vid = /^[\w-]{43}$/.test(cookies[vidName] || '') ? cookies[vidName] : '';
    // The form token is tied to the session, or to a random visitor cookie before sign-in.
    const base = () => (x.user ? 's' + x.sid : x.vid && 'v' + x.vid);
    x.csrf = () => { if (!base()) { x.vid = sec.newToken(); x.cookie(vidName, x.vid, DAY); } return sec.mac(db.csrfKey, base()); };
    x.checkCsrf = () => { if (!base() || !sec.same(x.b.get('csrf') || '', sec.mac(db.csrfKey, base()))) throw new Stop(403, 'Please try again', 'This form was open too long, or your browser blocks cookies. Go back, reload the page and send it again.'); };
    x.sameOrigin = () => { try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; } };
    x.go = (to) => { x.res.writeHead(303, { ...HEADERS, Location: to, 'Cache-Control': 'no-store', ...(x.set.length && { 'Set-Cookie': x.set }) }); x.res.end(); };
    x.private = (body, status = 200) => send(x, body, { status, cache: 'no-store' });
    x.signIn = (id) => { if (x.sid) db.run('DELETE FROM sessions WHERE token = ?', sec.sha(x.sid)); const t = sec.newToken(); db.run('INSERT INTO sessions VALUES (?, ?, ?)', sec.sha(t), id, Date.now() + SESSION); x.cookie(sidName, t, SESSION); };
    return x;
  }

  async function send(x, body, { status = 200, type = 'text/html; charset=utf-8', cache = 'public, max-age=300', extra = {} } = {}) {
    let buf = Buffer.from(body);
    const h = { ...HEADERS, ...(secure && { 'Strict-Transport-Security': 'max-age=31536000' }), 'Content-Type': type, 'Cache-Control': cache, Vary: 'Accept-Encoding', ...extra };
    if (x.set.length) h['Set-Cookie'] = x.set;
    if (cache.startsWith('public')) {
      h.ETag = `W/"${createHash('sha256').update(buf).digest('base64url').slice(0, 20)}"`;
      if (x.req.headers['if-none-match'] === h.ETag) { x.res.writeHead(304, h); return x.res.end(); }
    }
    const accept = String(x.req.headers['accept-encoding'] || '');
    if (buf.length > 600) {
      if (/\bbr\b/.test(accept)) { buf = await br(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }); h['Content-Encoding'] = 'br'; }
      else if (/\bgzip\b/.test(accept)) { buf = await gz(buf); h['Content-Encoding'] = 'gzip'; }
    }
    h['Content-Length'] = buf.length;
    x.res.writeHead(status, h);
    x.res.end(x.req.method === 'HEAD' ? undefined : buf);
  }

  async function readBody(req) {
    if (!/^application\/x-www-form-urlencoded/i.test(req.headers['content-type'] || '')) throw new Stop(415, 'Something went wrong', 'That form could not be read.');
    const parts = []; let n = 0;
    for await (const c of req) { n += c.length; if (n > MAX_BODY) throw new Stop(413, 'Too much text', 'Please make your text shorter and try again.'); parts.push(c); }
    return new URLSearchParams(Buffer.concat(parts).toString());
  }
  const text = (b, k, n) => String(b.get(k) || '').replace(/\r/g, '').trim().slice(0, n);
  const needUser = (x) => { if (x.user) return true; x.go(`/login?next=${encodeURIComponent(x.req.method === 'GET' ? x.url.pathname + x.url.search : '/me')}`); return false; };
  const needRole = (x, ...roles) => { if (!needUser(x)) return false; if (!roles.includes(x.user.role)) throw new Stop(403, 'Not allowed', 'Your account cannot open this page.'); return true; };

  // Limits by address are high because many phones in Liberia share one mobile network address.
  const tooMany = (x, id) => limit.blocked(`ip:${x.ip}`, 150) || limit.blocked(`pair:${x.ip}:${id}`, 8) || limit.blocked(`id:${id}`, 60);
  const failed = (x, id) => { limit.hit(`ip:${x.ip}`, MIN15); limit.hit(`pair:${x.ip}:${id}`, MIN15); limit.hit(`id:${id}`, MIN15); };
  const WAIT = 'Too many tries. Wait 15 minutes, then try again.';

  // What a save request points to; '' if it does not exist.
  function saveLabel(kind, ref) {
    if (kind === 'career') return CAREERS.find((c) => c.id === ref)?.title || '';
    if (kind === 'school') return SCHOOLS.find((s) => s.id === ref)?.name || '';
    if (kind === 'opp') return opp(ref)?.title || '';
    if (kind === 'results') return isEmpty(readState(new URLSearchParams(ref))) ? '' : 'My quiz result';
    return '';
  }
  const page404 = (x) => send(x, P.message('Page not found', 'This page does not exist, or it has moved.', html`<a href="/search">Search the guide</a>`), { status: 404, cache: 'no-store' });

  const GET = {
    '/': (x) => send(x, P.home(opps())),
    '/quiz': (x) => send(x, P.quizHome()),
    '/results': (x) => send(x, P.results(readState(x.q))),
    '/careers': (x) => send(x, P.careers(x.q)),
    '/schools': (x) => send(x, P.schools(x.q)),
    '/opportunities': (x) => send(x, P.opportunities(opps(), x.q)),
    '/search': (x) => send(x, P.search(opps(), x.q)),
    '/advice': (x) => send(x, P.adviceHome(db.all("SELECT q.body, q.answer, q.answered, m.name mentor FROM questions q LEFT JOIN users m ON m.id = q.mentor_id WHERE q.public = 1 AND q.share = 1 AND q.answer <> '' ORDER BY q.answered DESC LIMIT 20"))),
    '/cv': (x) => send(x, P.cvHelp()),
    '/pay': (x) => send(x, P.pay()),
    '/offline': (x) => send(x, P.offline()),
    '/offline.json': (x) => send(x, JSON.stringify(P.offlineUrls(opps())), { type: 'application/json' }),
    '/about': (x) => send(x, P.about()),
    '/healthz': (x) => { db.get('SELECT 1'); return send(x, 'ok', { type: 'text/plain', cache: 'no-store' }); },
    '/robots.txt': (x) => send(x, 'User-agent: *\nDisallow: /me\nDisallow: /results\nDisallow: /search\n', { type: 'text/plain' }),
    '/sw.js': (x) => send(x, SW, { type: 'text/javascript; charset=utf-8', cache: 'public, max-age=0, must-revalidate' }),

    '/login': (x) => { const next = localPath(x.q.get('next')); return x.user ? x.go(next || '/me') : x.private(A.login({ csrf: x.csrf(), next })); },
    '/signup': (x) => { const next = localPath(x.q.get('next')); return x.user ? x.go(next || '/me') : x.private(A.signup({ csrf: x.csrf(), next })); },
    '/recover': (x) => x.private(A.recover({ csrf: x.csrf() })),
    '/me': (x) => needUser(x) && showMe(x),
    '/save': (x) => {
      if (!needUser(x)) return;
      const kind = x.q.get('kind') || '', ref = (x.q.get('ref') || '').slice(0, 400), label = saveLabel(kind, ref);
      return label ? x.private(A.confirmSave({ csrf: x.csrf(), kind, ref, label })) : page404(x);
    },
    '/ask': (x) => needUser(x) && x.private(A.ask({ csrf: x.csrf() })),
    '/cv/build': (x) => x.private(A.cvForm({ cv: x.user?.cv ? JSON.parse(x.user.cv) : {}, user: x.user, csrf: x.csrf(), done: x.q.get('done') })),
    '/answer': (x) => needRole(x, 'mentor', 'admin') && showAnswer(x),
    '/admin': (x) => needRole(x, 'admin') && showAdmin(x),
    '/admin/listing': (x) => { if (!needRole(x, 'admin')) return; const id = x.q.get('id'), o = id ? opp(id) : {}; return o ? x.private(A.listing({ csrf: x.csrf(), o })) : page404(x); },
  };
  const showMe = (x, err, status) => x.private(A.me({
    user: x.user, csrf: x.csrf(), err, done: x.q.get('done'), opps: opps(),
    saved: db.all('SELECT kind, ref FROM saved WHERE user_id = ? ORDER BY created DESC', x.user.id),
    questions: db.all('SELECT q.*, m.name mentor FROM questions q LEFT JOIN users m ON m.id = q.mentor_id WHERE q.user_id = ? ORDER BY q.id DESC LIMIT 20', x.user.id),
  }), status);
  const showAnswer = (x, err, status) => x.private(A.answer({ csrf: x.csrf(), err, list: db.all("SELECT q.*, u.name, u.county, u.level FROM questions q JOIN users u ON u.id = q.user_id WHERE q.answer = '' ORDER BY q.id LIMIT 30") }), status);
  const showAdmin = (x, err, status) => x.private(A.admin({
    csrf: x.csrf(), opps: opps(), done: x.q.get('done'), err,
    staff: db.all("SELECT name, login, role FROM users WHERE role <> 'user' ORDER BY role, name"),
    shared: db.all('SELECT id, body FROM questions WHERE public = 1 ORDER BY id DESC LIMIT 50'),
    counts: db.get("SELECT (SELECT count(*) FROM users) users, (SELECT count(*) FROM questions WHERE answer = '') waiting"),
  }), status);

  const POST = {
    async '/signup'(x) {
      const v = { name: text(x.b, 'name', 40), login: text(x.b, 'login', 120) }, next = localPath(x.b.get('next')), pw = x.b.get('password') || '';
      const bad = (err, s = 400) => x.private(A.signup({ csrf: x.csrf(), err, v, next }), s);
      const id = sec.normLogin(v.login);
      if (!v.name) return bad('Tell us your first name.');
      if (!id) return bad('Check your phone number or email. A phone number looks like 0886 123 456.');
      const p = sec.passwordProblem(pw, id); if (p) return bad(p);
      if (limit.blocked(`new:${x.ip}`, 100)) return bad('Too many new accounts from this network. Try again in an hour.', 429);
      limit.hit(`new:${x.ip}`, 36e5);
      const taken = 'That phone number or email already has an account. Sign in, or use your recovery code.';
      if (db.get('SELECT 1 FROM users WHERE login = ?', id)) return bad(taken, 409);
      const code = sec.newRecovery(), pass = await sec.hashPassword(pw);
      const r = db.run('INSERT OR IGNORE INTO users (login, name, pass, recovery) VALUES (?, ?, ?, ?)', id, v.name, pass, sec.recoveryHash(code));
      if (!r.changes) return bad(taken, 409);
      x.signIn(r.lastInsertRowid);
      return x.private(A.recoveryCode({ code, next }));
    },
    async '/login'(x) {
      const v = { login: text(x.b, 'login', 120) }, next = localPath(x.b.get('next')), pw = (x.b.get('password') || '').slice(0, 200), id = sec.normLogin(v.login);
      const bad = (err, s) => x.private(A.login({ csrf: x.csrf(), err, v, next }), s);
      if (tooMany(x, id)) return bad(WAIT, 429);
      const u = id && db.get('SELECT id, pass FROM users WHERE login = ?', id);
      // Do the same work for unknown accounts, so timing does not show who has one.
      const ok = await sec.checkPassword(pw, u ? u.pass : await dummy);
      if (!u || !ok) { failed(x, id); return bad('The phone number, email or password is not right.', 401); }
      limit.clear(`pair:${x.ip}:${id}`);
      x.signIn(u.id);
      return x.go(next || '/me');
    },
    async '/recover'(x) {
      const v = { login: text(x.b, 'login', 120) }, pw = x.b.get('password') || '', id = sec.normLogin(v.login);
      const bad = (err, s) => x.private(A.recover({ csrf: x.csrf(), err, v }), s);
      if (tooMany(x, id)) return bad(WAIT, 429);
      const p = sec.passwordProblem(pw, id); if (p) return bad(p, 400);
      const u = id && db.get('SELECT id, recovery FROM users WHERE login = ?', id);
      if (!sec.same(sec.recoveryHash(x.b.get('code') || ''), u ? u.recovery : 'none') || !u) { failed(x, id); return bad('The phone number, email or recovery code is not right.', 401); }
      const code = sec.newRecovery(), pass = await sec.hashPassword(pw);
      // Matching on the old code means it can only be used once.
      if (!db.run('UPDATE users SET pass = ?, recovery = ? WHERE id = ? AND recovery = ?', pass, sec.recoveryHash(code), u.id, u.recovery).changes) return bad('That recovery code was already used.', 401);
      db.run('DELETE FROM sessions WHERE user_id = ?', u.id);
      x.signIn(u.id);
      return x.private(A.recoveryCode({ code, reset: true }));
    },
    '/logout'(x) { if (x.sid) db.run('DELETE FROM sessions WHERE token = ?', sec.sha(x.sid)); x.cookie(sidName, '', 0); return x.go('/'); },
    '/save'(x) {
      const kind = x.b.get('kind') || '', ref = (x.b.get('ref') || '').slice(0, 400), label = saveLabel(kind, ref);
      if (!label) return page404(x);
      // Save buttons sit on stored public pages with no form token. If the browser proves the
      // request came from this site, save now. If not, ask again on a page that has a token.
      let ok = !!x.user && x.sameOrigin();
      if (x.user && !ok && x.b.get('csrf')) { x.checkCsrf(); ok = true; }
      if (!ok) return x.go(`/save?${new URLSearchParams({ kind, ref })}`);
      if (kind === 'results') db.run('UPDATE users SET quiz = ? WHERE id = ?', stateQuery(readState(new URLSearchParams(ref))), x.user.id);
      else if (db.get('SELECT count(*) n FROM saved WHERE user_id = ?', x.user.id).n < 200) db.run('INSERT OR IGNORE INTO saved (user_id, kind, ref) VALUES (?, ?, ?)', x.user.id, kind, ref);
      return x.go('/me?done=saved');
    },
    '/unsave'(x) { if (!needUser(x)) return; db.run('DELETE FROM saved WHERE user_id = ? AND kind = ? AND ref = ?', x.user.id, x.b.get('kind') || '', x.b.get('ref') || ''); return x.go('/me?done=removed'); },
    '/me/profile'(x) {
      if (!needUser(x)) return;
      const name = text(x.b, 'name', 40), county = x.b.get('county') || '', level = x.b.get('level') || '';
      if (!name) return showMe(x, 'Tell us your first name.', 400);
      db.run('UPDATE users SET name = ?, county = ?, level = ?, goal = ? WHERE id = ?', name, COUNTIES.includes(county) ? county : '', Object.hasOwn(LEVELS, level) ? level : '', text(x.b, 'goal', 160), x.user.id);
      return x.go('/me?done=profile');
    },
    async '/me/password'(x) {
      if (!needUser(x) || !(await confirmPw(x))) return;
      const pw = x.b.get('password') || '', p = sec.passwordProblem(pw, x.user.login); if (p) return showMe(x, p, 400);
      db.run('UPDATE users SET pass = ? WHERE id = ?', await sec.hashPassword(pw), x.user.id);
      db.run('DELETE FROM sessions WHERE user_id = ?', x.user.id); x.signIn(x.user.id);
      return x.go('/me?done=password');
    },
    async '/me/delete'(x) {
      if (!needUser(x) || !(await confirmPw(x))) return;
      if (x.user.role === 'admin' && db.get("SELECT count(*) n FROM users WHERE role = 'admin'").n < 2) return showMe(x, 'You are the only manager. Add another manager before you delete this account.', 400);
      db.run('DELETE FROM users WHERE id = ?', x.user.id); x.cookie(sidName, '', 0);
      return x.private(P.message('Your account is deleted', 'Everything in it has been removed. You can still use the guide.'));
    },
    '/ask'(x) {
      if (!needUser(x)) return;
      const v = { field: x.b.get('field') || '', body: text(x.b, 'body', 1000), share: x.b.get('share') === '1' };
      const bad = (err, s = 400) => x.private(A.ask({ csrf: x.csrf(), err, v }), s);
      if (v.body.length < 15) return bad('Write a little more, so a mentor can help you.');
      if (sec.hasContact(v.body)) return bad('To keep you safe, take out phone numbers, emails and links.');
      if (db.get("SELECT count(*) n FROM questions WHERE user_id = ? AND created > datetime('now', '-1 day')", x.user.id).n >= 5) return bad('You can send 5 questions a day. Please try again tomorrow.', 429);
      db.run('INSERT INTO questions (user_id, field, body, share) VALUES (?, ?, ?, ?)', x.user.id, Object.hasOwn(FIELDS, v.field) ? v.field : '', v.body, v.share ? 1 : 0);
      return x.go('/me?done=asked');
    },
    '/answer'(x) {
      if (!needRole(x, 'mentor', 'admin')) return;
      const body = text(x.b, 'answer', 3000);
      if (body.length < 10) return showAnswer(x, 'Write a longer answer.', 400);
      if (sec.hasContact(body)) return showAnswer(x, 'Take out phone numbers, emails and links. Mentors only answer on this site.', 400);
      // Only shared if the person who asked agreed.
      db.run("UPDATE questions SET answer = ?, mentor_id = ?, answered = datetime('now'), public = CASE WHEN share = 1 THEN ? ELSE 0 END WHERE id = ? AND answer = ''", body, x.user.id, x.b.get('public') === '1' ? 1 : 0, Number(x.b.get('id')) || 0);
      return x.go('/answer');
    },
    '/cv/view': (x) => x.private(A.cvView(A.readCv(x.b))),
    '/cv/word': (x) => send(x, A.cvWord(A.readCv(x.b)), { type: 'application/msword; charset=utf-8', cache: 'no-store', extra: { 'Content-Disposition': 'attachment; filename="my-cv.doc"' } }),
    '/cv/save'(x) { if (!needUser(x)) return; db.run('UPDATE users SET cv = ? WHERE id = ?', JSON.stringify(A.readCv(x.b)), x.user.id); return x.go('/cv/build?done=1'); },
    '/admin/listing'(x) {
      if (!needRole(x, 'admin')) return;
      const id = x.b.get('id') || '', o = Object.fromEntries(OPP_COLS.map((k) => [k, text(x.b, k, k === 'url' ? 400 : ['covers', 'who', 'how'].includes(k) ? 1500 : 240)]));
      o.fields = x.b.getAll('fields').filter((k) => Object.hasOwn(FIELDS, k)).join(','); o.county = x.b.getAll('county').filter((k) => COUNTIES.includes(k)).join(',');
      o.checked = new Date().toISOString().slice(0, 10);
      const bad = (err) => x.private(A.listing({ csrf: x.csrf(), o: { ...o, id }, err }), 400);
      if (!Object.hasOwn(P.OPP_KINDS, o.kind) || !o.title || !o.org) return bad('Add a type, a title and who offers it.');
      if (o.deadline && !(/^\d{4}-\d{2}-\d{2}$/.test(o.deadline) && new Date(o.deadline + 'T00:00Z').toJSON()?.startsWith(o.deadline))) return bad('Write the date as year-month-day, like 2027-01-31.');
      if (o.url && !safeUrl(o.url)) return bad('The website must start with http:// or https://');
      const vals = OPP_COLS.map((k) => (k === 'deadline' ? o[k] || null : o[k]));
      if (id) { if (!opp(id)) return page404(x); db.run(`UPDATE opportunities SET ${OPP_COLS.map((k) => `${k} = ?`)} WHERE id = ?`, ...vals, Number(id)); }
      else db.run(`INSERT INTO opportunities (${OPP_COLS}) VALUES (${OPP_COLS.map(() => '?')})`, ...vals);
      return x.go('/admin?done=1');
    },
    '/admin/delete'(x) { if (!needRole(x, 'admin')) return; const id = x.b.get('id') || ''; if (!opp(id)) return page404(x); db.run('DELETE FROM opportunities WHERE id = ?', Number(id)); db.run("DELETE FROM saved WHERE kind = 'opp' AND ref = ?", id); return x.go('/admin?done=1'); },
    '/admin/hide'(x) { if (!needRole(x, 'admin')) return; db.run('UPDATE questions SET public = 0 WHERE id = ?', Number(x.b.get('id')) || 0); return x.go('/admin?done=1'); },
    '/admin/role'(x) {
      if (!needRole(x, 'admin')) return;
      const role = x.b.get('role'), u = db.get('SELECT id, role FROM users WHERE login = ?', sec.normLogin(x.b.get('login')));
      if (!['mentor', 'user'].includes(role)) return showAdmin(x, 'Choose a role.', 400);
      if (!u) return showAdmin(x, 'No account uses that phone number or email. Ask the person to make an account first.', 400);
      if (u.role === 'admin') return showAdmin(x, 'Managers can only be changed on the server.', 400);
      db.run('UPDATE users SET role = ? WHERE id = ?', role, u.id);
      return x.go('/admin?done=1');
    },
  };
  async function confirmPw(x) {
    const id = x.user.login;
    if (tooMany(x, id)) { await showMe(x, WAIT, 429); return false; }
    if (await sec.checkPassword((x.b.get('old') || '').slice(0, 200), x.user.pass)) return true;
    failed(x, id); await showMe(x, 'Your password is not right.', 401); return false;
  }

  const ITEMS = {
    careers: (x, id) => { const c = CAREERS.find((v) => v.id === id); return c && send(x, P.career(c)); },
    schools: (x, id) => { const s = SCHOOLS.find((v) => v.id === id); return s && send(x, P.school(s)); },
    advice: (x, id) => { const a = ADVICE.find((v) => v.id === id); return a && send(x, P.advice(a)); },
    opportunities: (x, id) => { const o = opp(id); return o && send(x, P.opportunity(o)); },
    quiz: (x, id) => ['interests', 'strengths', 'subjects', 'goals'].includes(id) && send(x, P.quizStep(id, readState(x.q))),
  };

  async function handle(req, res) {
    let x;
    try {
      let url;
      try { url = new URL(req.url, 'http://local'); } catch { throw new Stop(400, 'Page not found', 'That address is not right.'); }
      x = context(req, res, url);
      const path = url.pathname;
      if (req.method === 'POST') {
        if (!Object.hasOwn(POST, path)) return await page404(x);
        x.b = await readBody(req);
        if (path !== '/save') x.checkCsrf();
        return await POST[path](x);
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new Stop(405, 'Not allowed', 'That action is not possible here.');
      if (Object.hasOwn(GET, path)) return await GET[path](x);
      const [, a, b, c] = path.split('/');
      if (a === 's' && Object.hasOwn(ASSETS, c)) return await send(x, ASSETS[c].body, { type: ASSETS[c].type, cache: b === VERSION ? 'public, max-age=31536000, immutable' : 'public, max-age=60' });
      if (c === undefined && b && Object.hasOwn(ITEMS, a)) { const r = ITEMS[a](x, b); if (r) return await r; }
      return await page404(x);
    } catch (e) {
      if (!(e instanceof Stop)) console.error(new Date().toISOString(), req.method, (req.url || '').split('?')[0], e);
      if (res.headersSent) return res.destroy();
      const s = e instanceof Stop ? e : new Stop(500, 'Something went wrong', 'This is our fault, not yours. Please try again in a minute.');
      const body = P.message(s.title, s.text);
      res.writeHead(s.status, { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...(s.status === 413 && { Connection: 'close' }) });
      res.end(body);
    }
  }
  const server = createServer({ requestTimeout: 60000, headersTimeout: 30000 }, handle);
  server.keepAliveTimeout = 30000;
  return { server, db };
}
