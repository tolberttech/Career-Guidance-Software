import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { CAREERS, PAY } from '../data/careers.js';
import { SCHOOLS, KINDS } from '../data/schools.js';
import { OPPORTUNITIES } from '../data/opportunities.js';
import { FIELDS, SUBJECTS, STRENGTHS, GOALS, PROGRAMS, COUNTIES, TYPES } from '../data/taxonomy.js';
import { INTERESTS } from '../data/quiz.js';
import { match, readState, stateQuery } from '../src/match.js';
import { findCareers, findSchools } from '../src/search.js';
import { normLogin, hasContact } from '../src/security.js';
import { oppStatus } from '../src/pages.js';

let app, base;
before(async () => { app = createApp(); await new Promise((r) => app.server.listen(0, r)); base = `http://localhost:${app.server.address().port}`; });
after(() => { app.server.close(); app.server.closeAllConnections(); });

// A tiny browser: keeps cookies and reads form tokens.
class Browser {
  jar = {};
  async req(path, opt = {}) {
    const r = await fetch(base + path, { redirect: 'manual', ...opt, headers: { cookie: Object.entries(this.jar).map((c) => c.join('=')).join('; '), ...opt.headers } });
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (/Max-Age=0/.test(c)) delete this.jar[k]; else this.jar[k] = v; }
    r.html = await r.text(); return r;
  }
  async post(path, data, { form = path, headers } = {}) {
    const csrf = form && (await this.req(form)).html.match(/name="csrf" value="([^"]+)"/)?.[1];
    return this.req(path, { method: 'POST', headers, body: new URLSearchParams([...Object.entries(data), ...(csrf ? [['csrf', csrf]] : [])]) });
  }
}
const PW = 'river-mango-77';
async function member(login, name = 'Hawa') { const b = new Browser(); const r = await b.post('/signup', { name, login, password: PW }); assert.equal(r.status, 200); b.code = r.html.match(/class="code">([^<]+)/)[1]; return b; }

test('content only uses known tags, and every career can be trained for', () => {
  const ids = new Set();
  for (const c of CAREERS) {
    assert.ok(!ids.has(c.id)); ids.add(c.id);
    assert.ok(FIELDS[c.field] && PAY[c.pay], c.id);
    assert.ok([...c.code].length === 3 && [...c.code].every((k) => TYPES[k]), c.id);
    for (const [l, m] of [[c.subjects, SUBJECTS], [c.strengths, STRENGTHS], [c.goals, GOALS], [c.prog, PROGRAMS]]) for (const k of l) assert.ok(m[k], `${c.id}: ${k}`);
    assert.ok(c.counties.every((k) => COUNTIES.includes(k)), c.id);
    assert.ok(SCHOOLS.some((s) => s.prog.some((p) => c.prog.includes(p))), `no school for ${c.id}`);
  }
  for (const s of SCHOOLS) { assert.ok(KINDS[s.kind] && COUNTIES.includes(s.county), s.id); assert.ok(s.prog.every((k) => PROGRAMS[k]), s.id); }
  for (const o of OPPORTUNITIES) { assert.ok(o.county.split(',').filter(Boolean).every((k) => COUNTIES.includes(k)), o.title); assert.ok(o.fields.split(',').filter(Boolean).every((k) => FIELDS[k]), o.title); assert.match(o.url, /^https:/); }
});

test('quiz suggests sensible careers', () => {
  const answers = (yes) => INTERESTS.map(([t], n) => `i${n}=${yes.includes(t) ? 2 : 0}`).join('&');
  const top = (q, n = 6) => match(readState(new URLSearchParams(q))).slice(0, n).map((m) => m.c.id);
  assert.ok(top(answers('SI') + '&sub=biology&sub=chemistry&g=help').some((c) => ['nurse', 'midwife', 'doctor'].includes(c)));
  assert.ok(top(answers('R') + '&sub=physics&sub=math&g=soon&y=1').some((c) => ['electrician', 'plumber', 'solar-technician'].includes(c)));
  assert.ok(top(answers('A') + '&sub=art&g=business').some((c) => ['tailor', 'hairdresser', 'graphic-designer'].includes(c)));
  assert.ok(!top(answers('SI') + '&y=1').includes('doctor'));
});

test('quiz state survives the trip through the address and ignores rubbish', () => {
  const st = readState(new URLSearchParams('i=8.1.0.4.2.3&s=1.2.3.4.0.0&sub=math.biology&g=help&y=4'));
  assert.deepEqual(readState(new URLSearchParams(stateQuery(st))), st);
  const bad = readState(new URLSearchParams('i=99.1.0.4.2.3&s=x&sub=__proto__.constructor&g=toString&y=7'));
  assert.deepEqual(bad, { i: null, s: null, sub: [], g: [], y: 0 });
});

test('search handles everyday words', () => {
  assert.equal(findCareers('nursing')[0].id, 'nurse');
  assert.equal(findCareers('I want to be a teacher')[0].id, 'teacher');
  assert.ok(findSchools('nimba').every((s) => s.county === 'Nimba'));
  assert.equal(findCareers('zzzz').length, 0);
});

test('logins and contact details are recognised', () => {
  for (const v of ['0886123456', '886 123 456', '+231886123456', '00231886123456', '231886123456']) assert.equal(normLogin(v), '+231886123456');
  for (const v of ['', 'abc', '12', 'a@b', 'x y@z.com']) assert.equal(normLogin(v), '');
  for (const v of ['call 0886-123-456', 'me@x.com', 'wa.me/231']) assert.ok(hasContact(v));
  assert.ok(!hasContact('I got 5 credits in 2025 and I am 17'));
});

test('deadlines: today is still open, yesterday is closed', () => {
  const d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  assert.equal(oppStatus({ deadline: d(0) }).k, 'open');
  assert.equal(oppStatus({ deadline: d(-1) }).k, 'closed');
  assert.equal(oppStatus({ deadline: null }).k, 'ask');
});

test('every public page opens and is small', async () => {
  const b = new Browser();
  const urls = JSON.parse((await b.req('/offline.json')).html);
  for (const u of [...urls, '/quiz/strengths', '/quiz/subjects', '/quiz/goals', '/results?i=8.1.0.4.2.3', '/results', '/search?county=Lofa&subject=biology']) {
    const r = await b.req(u, { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(r.status, 200, u);
    assert.ok(Number(r.headers.get('content-length')) < 8000, `${u} is ${r.headers.get('content-length')} bytes`);
    assert.doesNotMatch(r.html, /undefined|\[object|NaN/, u);
    for (const [, href] of r.html.matchAll(/href="(\/(?:careers|schools|advice|opportunities)\/[^"?]+)"/g)) assert.ok(urls.includes(href), `${u} links to missing ${href}`);
  }
  assert.equal((await b.req('/careers/none')).status, 404);
  assert.equal((await b.req('/quiz/constructor')).status, 404);
});

test('typed text is escaped', async () => {
  const b = new Browser(), x = '"><script>alert(1)</script>';
  for (const p of ['/search?q=', '/careers?q=', '/schools?q=', '/opportunities?q=', '/login?next=/']) assert.doesNotMatch((await b.req(p + encodeURIComponent(x))).html, /<script>alert/);
  for (const p of ['/cv/view', '/cv/word']) assert.doesNotMatch((await b.post(p, { name: x, about: x, job0_did: x }, { form: '/cv/build' })).html, /<script>alert/);
});

test('account: sign up, save, sign out, sign in, recover, delete', async () => {
  const b = await member('0770000001');
  assert.equal((await b.post('/save', { kind: 'career', ref: 'nurse' }, { form: null, headers: { origin: base } })).headers.get('location'), '/me?done=saved');
  await b.post('/save', { kind: 'results', ref: 'i=8.1.0.4.2.3' }, { form: null, headers: { origin: base } });
  const me = await b.req('/me');
  assert.match(me.html, /href="\/careers\/nurse"/); assert.match(me.html, /mostly a <strong>Doer/);
  assert.equal(me.headers.get('cache-control'), 'no-store');
  await b.post('/unsave', { kind: 'results', ref: 'x' }, { form: '/me' });
  await b.post('/logout', {}, { form: '/me' });
  assert.equal((await b.req('/me')).status, 303);
  assert.equal((await b.post('/login', { login: '+231 770 000 001', password: 'wrong-pass' })).status, 401);
  assert.equal((await b.post('/login', { login: '+231 770 000 001', password: PW, next: '/ask' })).headers.get('location'), '/ask');

  const c = new Browser();
  const r = await c.post('/recover', { login: '0770000001', code: b.code.toLowerCase(), password: 'new-secret-9' });
  assert.equal(r.status, 200);
  assert.equal((await b.req('/me')).status, 303, 'old sessions end');
  assert.equal((await new Browser().post('/recover', { login: '0770000001', code: b.code, password: 'other-secret-9' })).status, 401, 'code works once');
  assert.equal((await c.post('/me/delete', { old: 'nope' }, { form: '/me' })).status, 401);
  assert.equal((await c.post('/me/delete', { old: 'new-secret-9' }, { form: '/me' })).status, 200);
  assert.equal((await new Browser().post('/login', { login: '0770000001', password: 'new-secret-9' })).status, 401);
});

test('forms from other sites and bad redirects are refused', async () => {
  const b = await member('forms@example.com');
  assert.equal((await b.post('/me/profile', { name: 'X' }, { form: null })).status, 403);
  assert.equal((await b.post('/logout', {}, { form: null, headers: { origin: 'https://evil.example' } })).status, 403);
  // A save that cannot be proved to come from here goes to a confirm page.
  assert.match((await b.post('/save', { kind: 'career', ref: 'nurse' }, { form: null, headers: { origin: 'https://evil.example' } })).headers.get('location'), /^\/save\?/);
  assert.equal(app.db.get('SELECT count(*) n FROM saved s JOIN users u ON u.id = s.user_id WHERE u.login = ?', 'forms@example.com').n, 0);
  for (const next of ['//evil.example', '/\\evil.example', 'https://evil.example']) assert.equal((await b.req('/login?next=' + encodeURIComponent(next))).headers.get('location'), '/me');
  assert.equal((await b.post('/me/profile', { name: 'x'.repeat(60000) }, { form: null })).status, 413);
});

test('password guessing is slowed down', async () => {
  await member('guess@example.com');
  const b = new Browser(); let last;
  for (let i = 0; i < 9; i++) last = await b.post('/login', { login: 'guess@example.com', password: 'bad-guess-' + i });
  assert.equal(last.status, 429);
});

test('weak passwords and repeat accounts are refused', async () => {
  const b = new Browser();
  assert.equal((await b.post('/signup', { name: 'A', login: '0770000009', password: 'password' })).status, 400);
  assert.equal((await b.post('/signup', { name: 'A', login: '0770000009', password: 'short' })).status, 400);
  await member('0770000008');
  assert.equal((await b.post('/signup', { name: 'A', login: '+231770000008', password: PW })).status, 409);
});

test('mentor questions: private unless the person agrees, and staff pages are closed to others', async () => {
  const kid = await member('0770000010', 'Fatu'), mentor = await member('mentor@example.com', 'James');
  for (const p of ['/answer', '/admin', '/admin/listing']) assert.equal((await kid.req(p)).status, 403, p);
  assert.equal((await kid.post('/admin/role', { login: '0770000010', role: 'mentor' }, { form: '/me' })).status, 403);
  assert.equal((await kid.post('/ask', { body: 'Please call me on 0886 123 456 today' })).status, 400);
  await kid.post('/ask', { body: 'Secret question about nursing school' });
  await kid.post('/ask', { body: 'Open question about nursing school', share: '1' });
  app.db.run("UPDATE users SET role = 'mentor' WHERE login = 'mentor@example.com'");
  assert.equal((await mentor.req('/admin')).status, 403);
  const page = (await mentor.req('/answer')).html;
  assert.doesNotMatch(page, /770000010/);
  for (const { id } of app.db.all('SELECT id FROM questions')) await mentor.post('/answer', { id, answer: 'Start with biology and chemistry.', public: '1' });
  const pub = (await new Browser().req('/advice')).html;
  assert.match(pub, /Open question/); assert.doesNotMatch(pub, /Secret question|Fatu/);
  assert.match((await kid.req('/me')).html, /Start with biology/);
});

test('managers can add, change and delete listings', async () => {
  const b = await member('boss@example.com');
  app.db.run("UPDATE users SET role = 'admin' WHERE login = 'boss@example.com'");
  const o = { kind: 'job', title: 'Trainee cashier', org: 'Test Bank', url: 'https://example.com', deadline: '2099-01-31', county: 'Lofa' };
  assert.equal((await b.post('/admin/listing', { ...o, url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await b.post('/admin/listing', { ...o, deadline: '2099-02-31' })).status, 400);
  assert.equal((await b.post('/admin/listing', o)).status, 303);
  const { id } = app.db.get("SELECT id FROM opportunities WHERE title = 'Trainee cashier'");
  assert.match((await b.req('/opportunities?county=Lofa&kind=job')).html, /Trainee cashier/);
  await b.post('/admin/listing', { ...o, id, title: 'Senior cashier' }, { form: `/admin/listing?id=${id}` });
  assert.match((await b.req(`/opportunities/${id}`)).html, /Senior cashier/);
  await b.post('/admin/delete', { id }, { form: '/admin' });
  assert.equal((await b.req(`/opportunities/${id}`)).status, 404);
  assert.equal((await b.post('/me/delete', { old: PW }, { form: '/me' })).status, 400, 'last manager stays');
});
