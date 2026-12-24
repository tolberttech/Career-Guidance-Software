// Private pages. These are never cached.
import { html, fmtDate } from './html.js';
import { page, select, errorBox } from './layout.js';
import { FIELDS, COUNTIES, LEVELS, TYPES } from '../data/taxonomy.js';
import { CAREERS } from '../data/careers.js';
import { SCHOOLS } from '../data/schools.js';
import { careerRow, schoolRow, oppRow, oppStatus, sortOpps, OPP_KINDS } from './pages.js';
import { match, topTypes, readState } from './match.js';

const tok = (t) => html`<input type="hidden" name="csrf" value="${t}">`;
const nextField = (n) => (n ? html`<input type="hidden" name="next" value="${n}">` : '');
const nextQ = (n) => (n ? `?next=${encodeURIComponent(n)}` : '');

export const login = ({ csrf, err, v = {}, next }) => page({ title: 'Sign in', path: '/me', body: html`
<h1>Sign in</h1>${errorBox(err)}
<form method="post" action="/login" class="form">${tok(csrf)}${nextField(next)}
<label>Phone number or email<input name="login" value="${v.login}" autocomplete="username" autocapitalize="none" required maxlength="120"></label>
<label>Password<input name="password" type="password" autocomplete="current-password" required maxlength="200"></label>
<button class="btn">Sign in</button></form>
<p>New here? <a href="/signup${nextQ(next)}">Make a free account</a></p><p><a href="/recover">I forgot my password</a></p>` });

export const signup = ({ csrf, err, v = {}, next }) => page({ title: 'Make an account', path: '/me', body: html`
<h1>Make a free account</h1><p>Save careers and quiz results, keep your CV, and ask mentors questions.</p>${errorBox(err)}
<form method="post" action="/signup" class="form">${tok(csrf)}${nextField(next)}
<label>First name<input name="name" value="${v.name}" autocomplete="given-name" required maxlength="40"></label>
<label>Phone number or email<input name="login" value="${v.login}" autocomplete="username" autocapitalize="none" required maxlength="120"><small>You use this to sign in. We will not call or message you.</small></label>
<label>Password<input name="password" type="password" autocomplete="new-password" required minlength="8" maxlength="200"><small>At least 8 characters. Three words together are easy to remember.</small></label>
<button class="btn">Make my account</button></form>
<p>Already have one? <a href="/login${nextQ(next)}">Sign in</a></p>` });

export const recoveryCode = ({ code, next, reset }) => page({ title: 'Your recovery code', path: '/me', body: html`
<h1>${reset ? 'Your password is changed' : 'Write this code down'}</h1>
<p>${reset ? 'This is your new recovery code. The old one no longer works.' : 'If you forget your password, this code is the only way back in.'} Write it on paper and keep it safe. We cannot show it again.</p>
<p class="code">${code}</p>
<p><a class="btn" href="${next || '/me'}">I have written it down</a></p>` });

export const recover = ({ csrf, err, v = {} }) => page({ title: 'Get back in', path: '/me', body: html`
<h1>Get back into your account</h1><p>Use the recovery code you wrote down when you made your account.</p>${errorBox(err)}
<form method="post" action="/recover" class="form">${tok(csrf)}
<label>Phone number or email<input name="login" value="${v.login}" autocomplete="username" autocapitalize="none" required maxlength="120"></label>
<label>Recovery code<input name="code" autocomplete="off" autocapitalize="characters" required maxlength="40" placeholder="XXXX-XXXX-XXXX-XXXX"></label>
<label>New password<input name="password" type="password" autocomplete="new-password" required minlength="8" maxlength="200"></label>
<button class="btn">Change my password</button></form>
<p class="small">Lost the code too? For your safety nobody can open the account without it. You can make a new account.</p>` });

const DONE = { saved: 'Saved.', removed: 'Removed.', profile: 'Your details are updated.', password: 'Your password is changed. Other devices are signed out.', asked: 'Your question is sent. Look for the answer on this page.', cv: 'Your CV is saved.' };

export function me({ user, csrf, saved, opps, questions, done, err }) {
  const pick = (k) => saved.filter((s) => s.kind === k).map((s) => s.ref);
  const rm = (kind, ref) => html`<form method="post" action="/unsave" class="inline">${tok(csrf)}<input type="hidden" name="kind" value="${kind}"><input type="hidden" name="ref" value="${ref}"><button class="link">Remove</button></form>`;
  const cs = pick('career').map((id) => CAREERS.find((c) => c.id === id)).filter(Boolean);
  const ss = pick('school').map((id) => SCHOOLS.find((s) => s.id === id)).filter(Boolean);
  const os = sortOpps(pick('opp').map((id) => opps.find((o) => String(o.id) === id)).filter(Boolean));
  const soon = os.filter((o) => oppStatus(o).k === 'open');
  const st = user.quiz ? readState(new URLSearchParams(user.quiz)) : null;
  const best = st ? match(st).slice(0, 3) : [], type = st && topTypes(st)[0];
  // `rows` lists each saved item with its own remove button.
  const block = (t, items, row, kind, href, empty) => html`<h2>${t}</h2>${items.length ? html`<ul class="rows rm">${items.map((x) => html`${row(x)}${html`<li class="rmv">${rm(kind, x.id)}</li>`}`)}</ul>` : html`<p>${empty} <a href="${href}">Look now</a></p>`}`;
  return page({ title: 'My page', path: '/me', body: html`
<h1>Hello, ${user.name}</h1>
${DONE[done] ? html`<p class="msg good" role="status">${DONE[done]}</p>` : ''}${errorBox(err)}
${soon.length ? html`<p class="msg warn"><strong>${soon[0].title}</strong> closes on ${fmtDate(soon[0].deadline)}.</p>` : ''}
${user.role !== 'user' ? html`<p class="acts"><a class="btn" href="/answer">Answer questions</a>${user.role === 'admin' ? html`<a class="btn second" href="/admin">Manage the site</a>` : ''}</p>` : ''}
<h2>My quiz result</h2>
${st ? html`<p>${type ? html`You are mostly a <strong>${TYPES[type.k][0]}</strong>. ` : ''}Your top careers:</p><ul class="rows">${best.map((m) => careerRow(m.c))}</ul><p><a href="/results?${user.quiz}">See the full result</a></p>` : html`<p>You have not saved a result. <a href="/quiz">Take the quiz</a></p>`}
${block('Saved careers', cs, (c) => careerRow(c), 'career', '/careers', 'None yet.')}
${block('Saved schools', ss, schoolRow, 'school', '/schools', 'None yet.')}
${block('Saved scholarships and internships', os, oppRow, 'opp', '/opportunities', 'None yet.')}
<h2>My CV</h2><p><a href="/cv/build">${user.cv ? 'Open or change my CV' : 'Build my CV'}</a></p>
<h2>My questions</h2>
${questions.length ? questions.map((q) => html`<div class="qa open"><p class="pre"><strong>${q.body}</strong></p>${q.answer ? html`<p class="pre">${q.answer}</p><p class="small">Answered by ${q.mentor || 'a mentor'}, ${fmtDate(q.answered)}</p>` : html`<p class="small">Waiting for a mentor.</p>`}</div>`) : ''}
<p><a href="/ask">Ask a mentor</a></p>
<h2>My details</h2>
<form method="post" action="/me/profile" class="form">${tok(csrf)}
<label>First name<input name="name" value="${user.name}" required maxlength="40"></label>
${select('county', 'County', COUNTIES, user.county, 'Not set')}${select('level', 'Where I am now', LEVELS, user.level, 'Not set')}
<label>My goal<input name="goal" value="${user.goal}" maxlength="160" placeholder="Become a nurse in Lofa"></label>
<button class="btn second">Save my details</button></form>
<h2>Account</h2>
<form method="post" action="/logout">${tok(csrf)}<button class="btn">Sign out</button></form>
<details><summary>Change my password</summary><form method="post" action="/me/password" class="form">${tok(csrf)}
<label>Password now<input name="old" type="password" autocomplete="current-password" required maxlength="200"></label>
<label>New password<input name="password" type="password" autocomplete="new-password" required minlength="8" maxlength="200"></label><button class="btn second">Change password</button></form></details>
<details><summary>Delete my account</summary><form method="post" action="/me/delete" class="form">${tok(csrf)}<p>This deletes your details, saved items, CV and questions. It cannot be undone.</p>
<label>Type your password to confirm<input name="old" type="password" autocomplete="current-password" required maxlength="200"></label><button class="btn danger">Delete my account</button></form></details>` });
}

export const confirmSave = ({ csrf, kind, ref, label }) => page({ title: 'Save', path: '/me', body: html`<h1>Save to your page?</h1><p>${label}</p>
<form method="post" action="/save">${tok(csrf)}<input type="hidden" name="kind" value="${kind}"><input type="hidden" name="ref" value="${ref}"><button class="btn">Save</button></form><p><a href="/me">Go to my page</a></p>` });

export const ask = ({ csrf, err, v = {} }) => page({ title: 'Ask a mentor', path: '/advice', body: html`
<p class="crumb"><a href="/advice">‹ Advice</a></p><h1>Ask a mentor</h1>${errorBox(err)}
<form method="post" action="/ask" class="form">${tok(csrf)}
${select('field', 'What is it about?', FIELDS, v.field, 'Something else')}
<label>Your question<textarea name="body" rows="6" required minlength="15" maxlength="1000">${v.body}</textarea><small>Tell us your grade or level and what you have tried. Do not include phone numbers or addresses.</small></label>
<label class="check"><input type="checkbox" name="share" value="1"${v.share ? html` checked` : ''}> The question and answer may be shown to others, without my name</label>
<button class="btn">Send my question</button></form>
<h2>Stay safe</h2><p>Mentors only answer here. A real mentor will never ask for money, photos, your phone number or a private meeting. If you are in danger, do not wait for an answer: go to an adult you trust or the police.</p>` });

export const answer = ({ csrf, err, list }) => page({ title: 'Answer questions', path: '/me', body: html`
<p class="crumb"><a href="/me">‹ My page</a></p><h1>Questions waiting</h1>${errorBox(err)}
<p>Write in plain words. Do not give or ask for contact details. If a young person seems to be in danger, tell the site manager straight away.</p>
${list.length ? list.map((q) => html`<form method="post" action="/answer" class="form box">${tok(csrf)}<input type="hidden" name="id" value="${q.id}">
<p class="small">From ${q.name}${q.county ? `, ${q.county}` : ''}${LEVELS[q.level] ? ` · ${LEVELS[q.level]}` : ''}${FIELDS[q.field] ? ` · ${FIELDS[q.field]}` : ''} · ${fmtDate(q.created)}</p>
<p class="pre"><strong>${q.body}</strong></p><label>Your answer<textarea name="answer" rows="5" required minlength="10" maxlength="3000"></textarea></label>
${q.share ? html`<label class="check"><input type="checkbox" name="public" value="1"> Show it to others (first check that it does not say who the person is)</label>` : html`<p class="small">This person asked for a private answer.</p>`}
<button class="btn">Send answer</button></form>`) : html`<p class="msg">No questions are waiting.</p>`}` });

export const admin = ({ csrf, opps, staff, shared, counts, done, err }) => page({ title: 'Manage the site', path: '/me', body: html`
<p class="crumb"><a href="/me">‹ My page</a></p><h1>Manage the site</h1>${done ? html`<p class="msg good" role="status">Done.</p>` : ''}${errorBox(err)}
<p>${counts.users} accounts · ${counts.waiting} questions waiting</p>
<h2>Scholarships, internships and jobs</h2><p><a class="btn" href="/admin/listing">Add a listing</a></p>
<ul class="rows">${sortOpps(opps).map((o) => html`<li><a href="/admin/listing?id=${o.id}"><strong>${o.title}</strong><span>${OPP_KINDS[o.kind]} · checked ${fmtDate(o.checked)}</span><span class="tag ${oppStatus(o).k}">${oppStatus(o).t}</span></a></li>`)}</ul>
<h2>Mentors and managers</h2><p>Only add people you know and have checked. They will read messages from young people.</p>
<ul>${staff.map((u) => html`<li>${u.name} (${u.login}) – ${u.role === 'admin' ? 'manager' : 'mentor'}</li>`)}</ul>
<form method="post" action="/admin/role" class="form">${tok(csrf)}<label>Phone number or email of an existing account<input name="login" required maxlength="120"></label>
${select('role', 'Make this person a', { mentor: 'Mentor', user: 'Normal user (remove mentor)' }, 'mentor')}<button class="btn second">Change role</button></form>
<h2>Shared answers</h2>${shared.length ? shared.map((q) => html`<form method="post" action="/admin/hide" class="box">${tok(csrf)}<input type="hidden" name="id" value="${q.id}"><p class="pre">${q.body}</p><button class="link">Stop showing this to others</button></form>`) : html`<p>None.</p>`}` });

export const listing = ({ csrf, o = {}, err }) => page({ title: o.id ? 'Change listing' : 'Add a listing', path: '/me', body: html`
<p class="crumb"><a href="/admin">‹ Manage the site</a></p><h1>${o.id ? 'Change listing' : 'Add a listing'}</h1>${errorBox(err)}
<form method="post" action="/admin/listing" class="form">${tok(csrf)}<input type="hidden" name="id" value="${o.id}">
${select('kind', 'Type', OPP_KINDS, o.kind)}
<label>Title<input name="title" value="${o.title}" required maxlength="140"></label><label>Offered by<input name="org" value="${o.org}" required maxlength="140"></label><label>Place<input name="place" value="${o.place}" maxlength="140"></label>
<label>Last day to apply<input name="deadline" type="date" value="${o.deadline}" placeholder="2027-01-31" pattern="\\d{4}-\\d{2}-\\d{2}"><small>Leave empty if you could not confirm it.</small></label>
<label>Note about timing<input name="usual" value="${o.usual}" maxlength="240"></label>
<label>What you get<textarea name="covers" rows="3" maxlength="1500">${o.covers}</textarea></label><label>Who can apply<textarea name="who" rows="3" maxlength="1500">${o.who}</textarea></label><label>How to apply<textarea name="how" rows="3" maxlength="1500">${o.how}</textarea></label>
<label>Website<input name="url" type="url" value="${o.url}" maxlength="400" placeholder="https://"></label>
<fieldset><legend>Fields (none means all)</legend><div class="checks">${Object.entries(FIELDS).map(([k, t]) => html`<label><input type="checkbox" name="fields" value="${k}"${(o.fields || '').split(',').includes(k) ? html` checked` : ''}> ${t}</label>`)}</div></fieldset>
<fieldset><legend>Counties (none means all)</legend><div class="checks">${COUNTIES.map((k) => html`<label><input type="checkbox" name="county" value="${k}"${(o.county || '').split(',').includes(k) ? html` checked` : ''}> ${k}</label>`)}</div></fieldset>
<p>Saving marks this listing as checked today.</p><button class="btn">Save listing</button></form>
${o.id ? html`<details><summary>Delete this listing</summary><form method="post" action="/admin/delete">${tok(csrf)}<input type="hidden" name="id" value="${o.id}"><button class="btn danger">Delete listing</button></form></details>` : ''}` });

// ---------- CV ----------
export const CV_FIELDS = { name: 80, phone: 40, email: 100, town: 80, about: 600, skills: 600, langs: 200, refs: 600 };
export const CV_ROWS = { edu: ['school', 'award', 'years'], job: ['place', 'role', 'years', 'did'] };
export function readCv(b) {
  const get = (k, n) => String(b.get(k) || '').replace(/\r/g, '').trim().slice(0, n);
  const cv = Object.fromEntries(Object.entries(CV_FIELDS).map(([k, n]) => [k, get(k, n)]));
  for (const [r, cols] of Object.entries(CV_ROWS)) cv[r] = [0, 1, 2].map((i) => Object.fromEntries(cols.map((c) => [c, get(`${r}${i}_${c}`, c === 'did' ? 600 : 120)]))).filter((x) => Object.values(x).some(Boolean));
  return cv;
}
export function cvForm({ cv = {}, user, csrf, done, err }) {
  const inp = (n, l, v, a) => html`<label>${l}<input name="${n}" value="${v}" maxlength="120"${a ? html` autocomplete="${a}"` : ''}></label>`;
  const area = (n, l, v, hint, rows = 3) => html`<label>${l}<textarea name="${n}" rows="${rows}" maxlength="600">${v}</textarea>${hint ? html`<small>${hint}</small>` : ''}</label>`;
  const three = [0, 1, 2];
  return page({ title: 'Build my CV', path: '/cv', body: html`
<p class="crumb"><a href="/cv">‹ CV help</a></p><h1>Build my CV</h1>${done ? html`<p class="msg good" role="status">Your CV is saved.</p>` : ''}${errorBox(err)}
<p>Fill in what you can. Leave the rest empty.${user ? '' : html` To keep it for later, <a href="/login?next=/cv/build">sign in first</a>.`}</p>
<form method="post" action="/cv/view" class="form">${tok(csrf)}
<h2>About you</h2><label>Full name<input name="name" value="${cv.name}" maxlength="80" required autocomplete="name"></label>${inp('phone', 'Phone', cv.phone, 'tel')}${inp('email', 'Email', cv.email, 'email')}${inp('town', 'Town and county', cv.town)}
${area('about', 'About me', cv.about, 'Two lines: what you are good at and the work you want. “Careful high school graduate with strong maths, looking for a trainee job in accounting.”')}
<h2>School and training</h2>${three.map((i) => html`<fieldset><legend>${['Newest', 'Before that', 'Before that'][i]}</legend>${inp(`edu${i}_school`, 'School', cv.edu?.[i]?.school)}${inp(`edu${i}_award`, 'Certificate or course', cv.edu?.[i]?.award)}${inp(`edu${i}_years`, 'Years', cv.edu?.[i]?.years)}</fieldset>`)}
<h2>Work and volunteering</h2>${three.map((i) => html`<fieldset><legend>${['Newest', 'Before that', 'Before that'][i]}</legend>${inp(`job${i}_place`, 'Where', cv.job?.[i]?.place)}${inp(`job${i}_role`, 'Your role', cv.job?.[i]?.role)}${inp(`job${i}_years`, 'When', cv.job?.[i]?.years)}${area(`job${i}_did`, 'What you did', cv.job?.[i]?.did, i ? '' : 'One thing on each line. Use numbers if you can.')}</fieldset>`)}
<h2>Skills and references</h2>${area('skills', 'Skills', cv.skills, 'One on each line.')}${inp('langs', 'Languages', cv.langs)}${area('refs', 'References', cv.refs, 'Name, job and phone number of two people who agreed.')}
<div class="acts"><button class="btn">See my CV</button><button class="btn second" formaction="/cv/word">Download for Word</button>${user ? html`<button class="btn second" formaction="/cv/save">Save to my page</button>` : ''}</div></form>` });
}
const lines = (t) => (t || '').split('\n').map((x) => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
export const cvBody = (cv) => html`<div class="cv"><h1>${cv.name || 'Your name'}</h1><p>${[cv.town, cv.phone, cv.email].filter(Boolean).join(' | ')}</p>
${cv.about ? html`<h2>About me</h2><p>${cv.about}</p>` : ''}
${cv.edu.length ? html`<h2>Education</h2>${cv.edu.map((e) => html`<p><b>${e.award || e.school}</b>${e.years ? `, ${e.years}` : ''}${e.award && e.school ? html`<br>${e.school}` : ''}</p>`)}` : ''}
${cv.job.length ? html`<h2>Experience</h2>${cv.job.map((j) => html`<p><b>${j.role || j.place}</b>${j.years ? `, ${j.years}` : ''}${j.role && j.place ? html`<br>${j.place}` : ''}</p>${lines(j.did).length ? html`<ul>${lines(j.did).map((x) => html`<li>${x}</li>`)}</ul>` : ''}`)}` : ''}
${cv.skills ? html`<h2>Skills</h2><ul>${lines(cv.skills).map((x) => html`<li>${x}</li>`)}</ul>` : ''}
${cv.langs ? html`<h2>Languages</h2><p>${cv.langs}</p>` : ''}
${cv.refs ? html`<h2>References</h2>${lines(cv.refs).map((x) => html`<p>${x}</p>`)}` : ''}</div>`;
export const cvView = (cv) => page({ title: `CV ${cv.name}`, path: '/cv', body: html`<p class="noprint msg">To print or save as PDF, open your browser menu and choose Print. To change something, go back. <button class="btn second" id="print" hidden>Print</button></p>${cvBody(cv)}` });
export const cvWord = (cv) => `<!doctype html><html><head><meta charset="utf-8"><title>CV</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt}h1{font-size:20pt;margin:0}h2{font-size:13pt;border-bottom:1px solid #555;margin:14pt 0 4pt}p{margin:0 0 6pt}</style></head><body>${cvBody(cv)}</body></html>`;
