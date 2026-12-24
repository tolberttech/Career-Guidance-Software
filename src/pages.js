// Public pages. None of these depend on who is signed in.
import { html, safeUrl, fmtDate } from './html.js';
import { page, select, options, filterForm } from './layout.js';
import { FIELDS, SUBJECTS, COUNTIES, STRENGTHS, GOALS, STUDY, PROGRAMS, TYPES } from '../data/taxonomy.js';
import { CAREERS, PAY, PAY_FACTS } from '../data/careers.js';
import { SCHOOLS, KINDS, CHECKED } from '../data/schools.js';
import { INTERESTS, STRENGTH_ITEMS } from '../data/quiz.js';
import { ADVICE } from '../data/advice.js';
import { match, strength, STRONG, topTypes, stateParams, stateQuery, isEmpty } from './match.js';
import { findCareers, findSchools, findAdvice, findOpps, schoolsFor, careersFor } from './search.js';

export const OPP_KINDS = { scholarship: 'Scholarship', internship: 'Internship', training: 'Free training', job: 'Job' };
const today = () => new Date().toISOString().slice(0, 10);
const studyText = (y) => (y === 0 ? 'No course needed' : y < 1 ? 'A few months of training' : y === 1 ? 'About 1 year of training' : `About ${y} years of study`);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function oppStatus(o) {
  if (!o.deadline) return { k: 'ask', t: 'Date not confirmed' };
  const days = Math.round((Date.parse(o.deadline) - Date.parse(today())) / 864e5);
  if (days < 0) return { k: 'closed', t: `Closed ${fmtDate(o.deadline)}` };
  return { k: 'open', t: `${days === 0 ? 'Closes today' : days <= 30 ? `${plural(days, 'day')} left` : 'Open'} – closes ${fmtDate(o.deadline)}` };
}
const order = { open: 0, ask: 1, closed: 2 };
export const sortOpps = (l) => [...l].sort((a, b) => order[oppStatus(a).k] - order[oppStatus(b).k] || (a.deadline || '').localeCompare(b.deadline || '') || a.title.localeCompare(b.title));

export const careerRow = (c, extra) => html`<li><a href="/careers/${c.id}"><strong>${c.title}</strong><span>${extra ?? c.sum}</span></a></li>`;
export const schoolRow = (s) => html`<li><a href="/schools/${s.id}"><strong>${s.name}</strong><span>${s.town}, ${s.county} · ${KINDS[s.kind]} · ${s.own}</span></a></li>`;
export const oppRow = (o) => { const st = oppStatus(o); return html`<li><a href="/opportunities/${o.id}"><strong>${o.title}</strong><span>${OPP_KINDS[o.kind]} · ${o.place || o.org}</span><span class="tag ${st.k}">${st.t}</span></a></li>`; };
const saveForm = (kind, ref, label) => html`<form method="post" action="/save" class="inline"><input type="hidden" name="kind" value="${kind}"><input type="hidden" name="ref" value="${ref}"><button class="btn second">${label}</button></form>`;
const countOn = (...v) => v.filter(Boolean).length;
const crumbs = (href, text) => html`<p class="crumb"><a href="${href}">‹ ${text}</a></p>`;
const list = (rows, none) => (rows.length ? html`<ul class="rows">${rows}</ul>` : html`<p class="msg">${none}</p>`);
const ul = (l) => html`<ul>${l.map((x) => html`<li>${x}</li>`)}</ul>`;

export function home(opps) {
  const soon = sortOpps(opps).filter((o) => oppStatus(o).k !== 'closed').slice(0, 4);
  return page({ title: 'Home', body: html`
<section class="hero">
<h1>Find work that fits you</h1>
<p>Answer a few simple questions. See careers that match you, where to train in Liberia, and how to pay for it.</p>
<p><a class="btn" href="/quiz">Start the career quiz</a></p>
<p class="small">Free. Takes about 6 minutes. No account needed.</p>
</section>
<form class="find" action="/search" role="search">
<label for="q">Search careers, schools or scholarships</label>
<div><input id="q" name="q" type="search" placeholder="nurse, coding, Nimba" maxlength="80" required><button class="btn">Search</button></div>
</form>
<h2>Careers by field</h2>
<ul class="fields">${Object.entries(FIELDS).map(([k, t]) => html`<li><a href="/careers?field=${k}">${t} <span>${CAREERS.filter((c) => c.field === k).length}</span></a></li>`)}</ul>
<h2>Scholarships and training to check now</h2>
${list(soon.map(oppRow), 'No open listings right now.')}
<p><a href="/opportunities">See all scholarships, internships and training</a></p>
<h2>Good to know</h2>
<ul class="rows">${['check-a-school', 'avoid-scams', 'pay-for-school'].map((id) => { const a = ADVICE.find((x) => x.id === id); return html`<li><a href="/advice/${id}"><strong>${a.title}</strong></a></li>`; })}</ul>` });
}

// ---------- Quiz ----------
const STEPS = ['interests', 'strengths', 'subjects', 'goals'];
const STEP_KEYS = { interests: ['i'], strengths: ['s'], subjects: ['sub'], goals: ['g', 'y'] };
const hidden = (st, drop = []) => Object.entries(stateParams(st)).filter(([k]) => !drop.includes(k)).map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}">`);

export const quizHome = () => page({ title: 'Career quiz', path: '/quiz', body: html`
<h1>Career quiz</h1>
<p class="lead">There are no wrong answers. Say what is true for you, not what others want you to say.</p>
<p><a class="btn" href="/quiz/interests">Start the full quiz</a></p>
<h2>The four parts</h2>
<p>Do them all for the best result, or take just one.</p>
<ul class="rows">
<li><a href="/quiz/interests"><strong>1. Interest test</strong><span>${INTERESTS.length} activities. Would you enjoy them? About 3 minutes.</span></a></li>
<li><a href="/quiz/strengths"><strong>2. Strengths check</strong><span>${STRENGTH_ITEMS.length} statements about what you do well. About 1 minute.</span></a></li>
<li><a href="/quiz/subjects"><strong>3. School subjects</strong><span>Choose the ones you like or do well in.</span></a></li>
<li><a href="/quiz/goals"><strong>4. Goals</strong><span>What matters to you, and how long you can study.</span></a></li>
</ul>` });

const scale = (key, items, opts) => items.map(([, t], n) => html`<fieldset class="q"><legend>${n + 1}. ${t}</legend><div class="opts">${opts.map(([v, l], j) => html`<label><input type="radio" name="${key}${n}" value="${v}"${j === 0 ? html` required` : ''}> ${l}</label>`)}</div></fieldset>`);
const checks = (name, map, sel) => html`<div class="checks">${Object.entries(map).map(([k, t]) => html`<label><input type="checkbox" name="${name}" value="${k}"${sel.includes(k) ? html` checked` : ''}> ${t}</label>`)}</div>`;

export function quizStep(step, st) {
  const n = STEPS.indexOf(step), next = STEPS[n + 1];
  const form = {
    interests: () => [html`Would you enjoy this?`, 'Do not think about money or training yet. Just say if you would like doing it.', scale('i', INTERESTS, [[0, 'No'], [1, 'Maybe'], [2, 'Yes']])],
    strengths: () => [html`Is this true of you?`, 'Think about what friends, family and teachers say about you.', scale('s', STRENGTH_ITEMS, [[0, 'Not really'], [1, 'Sometimes'], [2, 'Yes']])],
    subjects: () => [html`Which school subjects do you like or do well in?`, 'Choose up to five.', checks('sub', SUBJECTS, st.sub)],
    goals: () => [html`What matters most to you?`, 'Choose up to three.', html`${checks('g', GOALS, st.g)}<fieldset class="q"><legend>How long can you study or train after high school?</legend><div class="opts col">${Object.entries(STUDY).map(([k, t]) => html`<label><input type="radio" name="y" value="${k}"${st.y === Number(k) ? html` checked` : ''}> ${t}</label>`)}</div></fieldset>`],
  }[step]();
  const rest = stateQuery({ ...st, ...Object.fromEntries(STEP_KEYS[step].map((k) => [k, k === 'y' ? 0 : k === 'i' || k === 's' ? null : []])) });
  return page({ title: `Quiz part ${n + 1}`, path: '/quiz', body: html`
<p class="crumb"><a href="/quiz">‹ Quiz</a></p>
<p class="step">Part ${n + 1} of 4</p><progress value="${n + 1}" max="4">Part ${n + 1} of 4</progress>
<h1>${form[0]}</h1><p>${form[1]}</p>
<form action="${next ? `/quiz/${next}` : '/results'}" class="quiz">
${hidden(st, STEP_KEYS[step])}
${form[2]}
<div class="acts"><button class="btn">${next ? 'Next part' : 'See my careers'}</button>${next ? html`<button class="btn second" formaction="/results">Stop here and see results</button>` : ''}</div>
</form>
<p><a href="${next ? `/quiz/${next}` : '/results'}?${rest}">Skip this part</a></p>` });
}

export function results(st) {
  if (isEmpty(st)) return page({ title: 'Your results', path: '/quiz', body: html`<h1>We need a few answers first</h1><p>Answer at least one part of the quiz and we will suggest careers.</p><p><a class="btn" href="/quiz">Go to the quiz</a></p>` });
  const types = topTypes(st), all = match(st), found = all.filter((m) => !m.tooLong).slice(0, 10), later = all.filter((m) => m.tooLong && m.score >= 0.6).slice(0, 3), qs = stateQuery(st);
  const missing = [['interests', st.i], ['strengths', st.s], ['subjects', st.sub.length], ['goals', st.g.length || st.y]].filter(([, v]) => !v).map(([k]) => k);
  return page({ title: 'Your results', path: '/quiz', body: html`
<h1>Careers to explore</h1>
${types.length ? html`<section class="types"><h2>You are mostly a ${TYPES[types[0].k][0]}</h2><p>${TYPES[types[0].k][1]}</p>
${types.length > 1 ? html`<p>You are also ${types.slice(1).map((t, n) => html`${n ? ' and ' : ''}${/^[AO]/.test(TYPES[t.k][0]) ? 'an' : 'a'} ${TYPES[t.k][0]}`)}.</p>` : ''}</section>` : ''}
<ol class="rows results">${found.map((m) => html`<li><a href="/careers/${m.c.id}"><strong>${m.c.title}</strong><span class="tag ${m.score >= STRONG ? 'open' : 'ask'}">${strength(m.score)}</span><span>${m.why.join('. ') || m.c.sum}${m.why.length ? '.' : ''}</span></a></li>`)}</ol>
${later.length ? html`<h2>If you can study longer</h2><p>These fit you too, but take more time than you chose. You could work first and go back to school later.</p><ul class="rows">${later.map((m) => careerRow(m.c, `${studyText(m.c.years)}. ${m.c.sum}`))}</ul>` : ''}
${missing.length ? html`<p class="msg">For better results, add: ${missing.map((k, n) => html`${n ? ', ' : ''}<a href="/quiz/${k}?${qs}">${k}</a>`)}.</p>` : ''}
<div class="acts"><form method="post" action="/save" class="inline"><input type="hidden" name="kind" value="results"><input type="hidden" name="ref" value="${qs}"><button class="btn">Save my results</button></form><a class="btn second" href="/quiz">Take it again</a></div>
<h2>What to do next</h2>
<ol><li>Open three careers and read what the daily work is like.</li><li>Talk to someone who does the job.</li><li>Check which schools near you teach it.</li></ol>
<p class="small">This quiz is a starting point, not a test you pass or fail. It cannot know everything about you. Talk your choice over with people you trust.</p>` });
}

// ---------- Careers ----------
export function careers(q) {
  const f = { q: (q.get('q') || '').slice(0, 80), field: q.get('field') || '', subject: q.get('subject') || '', county: q.get('county') || '', study: q.get('study') || '' };
  const rows = (f.q ? findCareers(f.q) : CAREERS).filter((c) => (!f.field || c.field === f.field) && (!f.subject || c.subjects.includes(f.subject))
    && (!f.county || !c.counties.length || c.counties.includes(f.county)) && (!f.study || c.years <= Number(f.study)));
  return page({ title: FIELDS[f.field] || 'Careers', path: '/careers', body: html`
<h1>${FIELDS[f.field] || 'Careers'}</h1>
${filterForm({ action: '/careers', q: f.q, button: 'Search', on: countOn(f.field, f.subject, f.county, f.study), selects: html`${select('field', 'Field', FIELDS, f.field, 'All fields')}${select('subject', 'School subject', SUBJECTS, f.subject, 'Any subject')}${select('county', 'County', COUNTIES, f.county, 'Any county')}${select('study', 'Study time', STUDY, f.study, 'Any length')}` })}
<p role="status">${plural(rows.length, 'career')}</p>
${list(rows.map((c) => careerRow(c)), 'No careers match. Try fewer filters.')}` });
}

export function career(c) {
  const places = schoolsFor(c), tagText = c.prog.map((k) => PROGRAMS[k]).join(', ');
  const same = CAREERS.filter((x) => x.field === c.field && x !== c).slice(0, 4);
  return page({ title: c.title, path: '/careers', desc: c.sum, body: html`
${crumbs(`/careers?field=${c.field}`, FIELDS[c.field])}
<h1>${c.title}</h1><p class="lead">${c.sum}</p>
<dl class="facts"><div><dt>Training</dt><dd>${studyText(c.years)}</dd></div>
<div><dt>Pay ${c.paySource ? '(from public reports)' : '(our estimate)'}</dt><dd>${c.payText || PAY[c.pay].replace(/^./, (x) => x.toUpperCase())}</dd></div>
<div><dt>Where the work is</dt><dd>${c.counties.length ? `Mostly ${c.counties.join(', ')}` : 'All counties, with most paid jobs around Monrovia'}</dd></div></dl>
${c.paySource ? html`<p class="small"><a href="${c.paySource}" rel="noopener">Where this pay figure comes from</a></p>` : html`<p class="small">We could not find official pay figures for this job in Liberia. This is a rough guide only. Ask people who do the job. <a href="/pay">How we estimate pay</a></p>`}
<div class="acts">${saveForm('career', c.id, 'Save this career')}</div>
<h2>What you would do</h2>${ul(c.day)}
<h2>Skills you need</h2>${ul(c.skills)}
<h2>School subjects that help</h2><p>${c.subjects.map((k) => SUBJECTS[k]).join(', ')}</p>
<h2>How to get there</h2><ol>${c.path.map((x) => html`<li>${x}</li>`)}</ol>
<p class="try"><strong>Try it now.</strong> ${c.start}</p>
<h2>Where to train</h2>
${places.length ? html`<p>These schools teach related courses: ${tagText}. Confirm the exact course with the school.</p>${list(places.slice(0, 6).map(schoolRow))}${places.length > 6 ? html`<p><a href="/schools?career=${c.id}">See all ${places.length} schools</a></p>` : ''}` : html`<p>We have no school listed for this yet.</p>`}
<h2>Paying for it</h2><p><a href="/opportunities?field=${c.field}">Scholarships, internships and training for ${FIELDS[c.field].toLowerCase()}</a></p>
${same.length ? html`<h2>Similar careers</h2>${list(same.map((x) => careerRow(x)))}` : ''}` });
}

export const pay = () => page({ title: 'How we estimate pay', path: '/careers', body: html`
<h1>How we estimate pay</h1>
<p>We looked for an official list of pay by job in Liberia and did not find one. So most pay figures here are broad estimates by the makers of this guide. They are not survey results or promises.</p>
<h2>What we could confirm</h2><ul>${PAY_FACTS.map(([t, u]) => html`<li>${t} <a href="${u}" rel="noopener">Source</a></li>`)}</ul>
<h2>Pay is higher or lower because of</h2><ul><li>your certificates and years of experience</li><li>who you work for: companies and international groups often pay more than small businesses</li><li>where you work, and if housing or food is included</li></ul>
<p>Before you accept a job, ask for the pay, the hours and the pay day in writing.</p>` });

// ---------- Schools ----------
const nche = html`<p class="msg warn"><strong>Check before you pay.</strong> In 2025, 31 institutions were closed for working without approval. Ask the National Commission on Higher Education (NCHE) if a school and its course are approved. <a href="/advice/check-a-school">How to check a school</a></p>`;
export function schools(q) {
  const by = CAREERS.find((c) => c.id === q.get('career'));
  const f = { q: (q.get('q') || '').slice(0, 80), kind: q.get('kind') || '', prog: q.get('prog') || '', county: q.get('county') || '' };
  const rows = (f.q ? findSchools(f.q) : SCHOOLS).filter((s) => (!f.kind || s.kind === f.kind) && (!f.prog || s.prog.includes(f.prog)) && (!f.county || s.county === f.county) && (!by || schoolsFor(by).includes(s)));
  return page({ title: 'Schools and training', path: '/schools', body: html`
<h1>${by ? `Where to train: ${by.title}` : 'Schools and training'}</h1>
<p>Universities, colleges and vocational schools in Liberia.</p>
${filterForm({ action: '/schools', q: f.q, button: 'Search', on: countOn(f.kind, f.prog, f.county), extra: by ? html`<input type="hidden" name="career" value="${by.id}">` : '', selects: html`${select('kind', 'Type', KINDS, f.kind, 'All types')}${select('prog', 'Course', PROGRAMS, f.prog, 'Any course')}${select('county', 'County', COUNTIES, f.county, 'All counties')}` })}
${nche}
<p role="status">${plural(rows.length, 'school')}</p>
${list(rows.map(schoolRow), f.county ? 'We have no school listed that matches in this county. Try a county next to it, or remove a filter.' : 'No schools match. Try fewer filters.')}` });
}
export function school(s) {
  const can = careersFor(s);
  return page({ title: s.name, path: '/schools', desc: s.note, body: html`
${crumbs('/schools', 'All schools')}
<h1>${s.name}</h1>
<dl class="facts"><div><dt>Place</dt><dd>${s.town}, ${s.county} County</dd></div><div><dt>Type</dt><dd>${KINDS[s.kind]}</dd></div><div><dt>Run by</dt><dd>${s.own}</dd></div></dl>
<p>${s.note}</p>
<div class="acts">${safeUrl(s.web) ? html`<a class="btn" href="${s.web}" rel="noopener">Visit website</a>` : ''}${saveForm('school', s.id, 'Save this school')}</div>
<h2>Courses</h2>
${s.prog.length ? html`<p>Main areas we know about. The school may offer more, and courses can change.</p>${ul(s.prog.map((k) => PROGRAMS[k]))}` : html`<p>We could not confirm the courses. Contact the school.</p>`}
<h2>Ask the school</h2>${ul(['Is this course approved, and by whom?', 'What do I need to get in, and when is the entrance exam?', 'What is the full cost, with fees, books and tools?', 'How many of last year’s students found work?'])}
${can.length ? html`<h2>Careers this can lead to</h2>${list(can.slice(0, 8).map((c) => careerRow(c)))}` : ''}
<p class="small">${s.source ? html`Checked ${fmtDate(CHECKED)}. <a href="${s.source}" rel="noopener">Source</a>` : 'We only have basic details and no online source for this school. Please confirm them yourself.'}</p>` });
}

// ---------- Opportunities ----------
const has = (csv, k) => !csv || csv.split(',').includes(k);
export function opportunities(opps, q) {
  const f = { q: (q.get('q') || '').slice(0, 80), kind: q.get('kind') || '', field: q.get('field') || '', county: q.get('county') || '', closed: q.get('closed') === '1' };
  const all = (f.q ? findOpps(opps, f.q) : opps).filter((o) => (!f.kind || o.kind === f.kind) && (!f.field || has(o.fields, f.field)) && (!f.county || has(o.county, f.county)));
  const rows = sortOpps(all).filter((o) => f.closed || oppStatus(o).k !== 'closed'), shut = all.length - rows.length;
  const more = new URLSearchParams({ ...Object.fromEntries(['q', 'kind', 'field', 'county'].filter((k) => f[k]).map((k) => [k, f[k]])), closed: '1' });
  return page({ title: 'Scholarships and internships', path: '/opportunities', body: html`
<h1>Scholarships, internships and training</h1>
${filterForm({ action: '/opportunities', q: f.q, button: 'Search', on: countOn(f.kind, f.field, f.county, f.closed), selects: html`${select('kind', 'Type', OPP_KINDS, f.kind, 'All types')}${select('field', 'Field', FIELDS, f.field, 'All fields')}${select('county', 'County', COUNTIES, f.county, 'All counties')}<label class="check"><input type="checkbox" name="closed" value="1"${f.closed ? html` checked` : ''}> Include closed ones</label>` })}
<p class="msg warn"><strong>Never pay for a scholarship or a job.</strong> Real ones do not sell places. <a href="/advice/avoid-scams">How to spot a fake</a></p>
<p role="status">${plural(rows.length, 'listing')}</p>
${list(rows.map(oppRow), 'Nothing matches right now. Try fewer filters.')}
${shut > 0 ? html`<p><a href="/opportunities?${more}">Show ${plural(shut, 'closed listing')} too</a>. Many open again each year, so you can prepare early.</p>` : ''}` });
}
export function opportunity(o) {
  const st = oppStatus(o);
  return page({ title: o.title, path: '/opportunities', desc: o.covers, body: html`
${crumbs('/opportunities', 'All listings')}
<h1>${o.title}</h1><p><span class="tag ${st.k}">${st.t}</span></p>
${o.usual ? html`<p>${o.usual}</p>` : ''}
<dl class="facts"><div><dt>Type</dt><dd>${OPP_KINDS[o.kind]}</dd></div><div><dt>Offered by</dt><dd>${o.org}</dd></div>${o.place ? html`<div><dt>Place</dt><dd>${o.place}</dd></div>` : ''}</dl>
<h2>What you get</h2><p>${o.covers || 'Ask the organisation.'}</p>
<h2>Who can apply</h2><p>${o.who || 'Ask the organisation.'}</p>
<h2>How to apply</h2><p>${o.how || 'Ask the organisation.'}</p>
<div class="acts">${safeUrl(o.url) ? html`<a class="btn" href="${o.url}" rel="noopener">Open the website</a>` : ''}${saveForm('opp', o.id, 'Save this')}</div>
<h2>Get ready now</h2>${ul(['Copies of your WASSCE certificate, report cards and transcript', 'Birth certificate, and a passport if you want to study abroad', 'Two people who will recommend you', 'A short letter about your goals and how you will help Liberia'])}
<p><a href="/cv">Make a CV</a></p>
<p class="small">We last checked this on ${fmtDate(o.checked)}. Confirm the date and rules with ${o.org} before you apply.</p>` });
}

// ---------- Advice, mentors ----------
export function adviceHome(qs) {
  return page({ title: 'Advice and mentors', path: '/advice', body: html`
<h1>Advice and mentors</h1>
<section class="types"><h2>Ask a mentor</h2><p>Ask a question about school, training or work. A mentor reads it and answers here. You need a free account.</p><p><a class="btn" href="/ask">Ask a question</a></p></section>
<h2>Guides</h2><ul class="rows">${ADVICE.map((a) => html`<li><a href="/advice/${a.id}"><strong>${a.title}</strong></a></li>`)}</ul>
<h2>Questions others asked</h2>
${qs.length ? html`<div>${qs.map((q) => html`<details class="qa"><summary>${q.body}</summary><p class="pre">${q.answer}</p><p class="small">Answered by ${q.mentor || 'a mentor'}, ${fmtDate(q.answered)}</p></details>`)}</div>` : html`<p class="msg">No answers have been shared yet.</p>`}
<h2>Find a mentor near you</h2>
<ol><li>Choose one career you want to know about.</li><li>Think of a teacher, church or mosque member, or relative who knows someone in that job.</li><li>Ask for 20 minutes, not for a job. Prepare three questions.</li><li>Meet in a public place or at their workplace, and tell your family where you are.</li><li>Say thank you, do one thing they suggested, and tell them how it went.</li></ol>` });
}
export const advice = (a) => page({ title: a.title, path: '/advice', body: html`
${crumbs('/advice', 'Advice')}<h1>${a.title}</h1>
${a.body.map(([k, v]) => (k === 'p' ? html`<p>${v}</p>` : k === 'ol' ? html`<ol>${v.map((x) => html`<li>${x}</li>`)}</ol>` : ul(v)))}` });

export const cvHelp = () => page({ title: 'CV help', path: '/cv', body: html`
<h1>Make a CV</h1>
<p class="lead">A CV (or résumé) is one or two pages that show an employer or school what you can do.</p>
<p><a class="btn" href="/cv/build">Build my CV</a></p>
<p class="small">Fill in a form, then print it or download it for Word. No account needed.</p>
<h2>What to put in</h2>${ul(['Your name, phone number, town, and email if you have one', 'Two or three lines about you and the work you want', 'Your schools, with the newest first', 'Work, volunteering, and church, mosque, farm or family business work', 'Skills and languages, including Liberian languages', 'Two people who can speak for you. Ask them first'])}
<h2>What to leave out</h2>${ul(['Your religion, tribe, parents’ names or ID numbers, unless the employer asks for them', 'Anything that is not true. Employers do check', 'Long paragraphs'])}
<h2>Make weak lines strong</h2>
<table><thead><tr><th>Instead of</th><th>Write</th></tr></thead><tbody>
<tr><td>I helped at my aunt’s shop</td><td>Served about 40 customers a day and kept the daily sales book</td></tr>
<tr><td>I was a prefect</td><td>Led 6 prefects and organised the school clean-up for 300 students</td></tr>
<tr><td>I know computer</td><td>Can type letters in Word and make simple budgets in Excel</td></tr></tbody></table>
<h2>A short cover letter you can copy</h2>
<div class="letter"><p>Dear Sir or Madam,</p><p>I am writing to apply for the [job] at [organisation]. I finished [school or course] in [year].</p><p>In my work at [place], I [one thing you did, with a number]. This taught me [skill], which I would use to [something the job needs].</p><p>My CV is attached. I can come for an interview at any time and can be reached on [phone].</p><p>Yours faithfully,<br>[Your name]</p></div>
<p><a href="/advice/first-interview">Get ready for the interview</a></p>` });

// ---------- Search ----------
export function search(opps, sp) {
  const q = (sp.get('q') || '').trim().slice(0, 80);
  const field = sp.get('field') || '', subject = sp.get('subject') || '', county = sp.get('county') || '';
  const active = q || field || subject || county;
  let cs = [], ss = [], os = [], as = [];
  if (active) {
    cs = (q ? findCareers(q) : CAREERS).filter((c) => (!field || c.field === field) && (!subject || c.subjects.includes(subject)) && (!county || !c.counties.length || c.counties.includes(county)));
    // A school matches a field or subject if it trains people for a career in it.
    const need = field || subject ? new Set(CAREERS.filter((c) => (!field || c.field === field) && (!subject || c.subjects.includes(subject))).flatMap((c) => c.prog)) : null;
    ss = (q ? findSchools(q) : SCHOOLS).filter((s) => (!county || s.county === county) && (!need || s.prog.some((p) => need.has(p))));
    os = subject ? [] : sortOpps((q ? findOpps(opps, q) : opps).filter((o) => (!field || has(o.fields, field)) && (!county || has(o.county, county))));
    as = q && !field && !subject && !county ? findAdvice(q) : [];
  }
  const total = cs.length + ss.length + os.length + as.length;
  const part = (t, rows, row, more) => (rows.length ? html`<h2>${t} <span class="n">${rows.length}</span></h2><ul class="rows">${rows.slice(0, 8).map((x) => row(x))}</ul>${rows.length > 8 ? html`<p><a href="${more}?${new URLSearchParams(Object.entries({ q, field, subject, county }).filter(([, v]) => v))}">See more</a></p>` : ''}` : '');
  return page({ title: q ? `Search: ${q}` : 'Search', body: html`
<h1>Search</h1>
${filterForm({ action: '/search', q, button: 'Search', on: countOn(field, subject, county), open: !active, selects: html`${select('field', 'Career field', FIELDS, field, 'Any field')}${select('subject', 'School subject', SUBJECTS, subject, 'Any subject')}${select('county', 'County', COUNTIES, county, 'Any county')}` })}
${active ? html`<p role="status">${plural(total, 'result')}</p>${total ? '' : html`<p class="msg">Nothing found. Check the spelling, use one word, or <a href="/careers">see all careers</a>.</p>`}` : html`<p>Type a word, or choose a field, subject or county.</p>`}
${part('Careers', cs, (c) => careerRow(c), '/careers')}
${part('Schools and training', ss, schoolRow, '/schools')}
${part('Scholarships and internships', os, oppRow, '/opportunities')}
${part('Advice', as, (a) => html`<li><a href="/advice/${a.id}"><strong>${a.title}</strong></a></li>`, '/advice')}` });
}

export const offline = () => page({ title: 'Use offline', body: html`
<h1>Use this guide offline</h1>
<p>Pages you open are kept on your phone, so you can read them again with no internet.</p>
<p>You can also save all careers, schools and advice at once, for example when you have free Wi-Fi.</p>
<p><button class="btn" id="save-all" hidden>Save the whole guide</button></p>
<p id="save-status" role="status">Saving needs a newer browser with JavaScript turned on.</p>
<h2>To save data</h2>${ul(['This site has no photos, adverts or tracking. Most pages are smaller than one photo message.', 'In Chrome, open the menu and choose “Add to Home screen” to open the guide like an app.'])}` });
export const offlineUrls = (opps) => ['/', '/quiz', '/quiz/interests', '/careers', '/schools', '/opportunities', '/advice', '/cv', '/pay', '/offline', '/about',
  ...CAREERS.map((c) => `/careers/${c.id}`), ...SCHOOLS.map((s) => `/schools/${s.id}`), ...ADVICE.map((a) => `/advice/${a.id}`), ...opps.map((o) => `/opportunities/${o.id}`)];

export const about = () => page({ title: 'About and privacy', body: html`
<h1>About and privacy</h1>
<p>Career Guide Liberia helps students and young people make informed choices about school, training and work. It is free.</p>
<h2>Where the information comes from</h2>
<p>Listings come from public websites and news reports, and show the date we checked them. Some details could not be confirmed, and we say so on the page. This guide does not speak for any government office, school or company.</p>
<h2>Your privacy</h2>${ul(['You can use almost everything without an account.', 'If you make an account we keep your name, your phone number or email, and what you choose to save. We do not sell it, show adverts or track you.', 'Your password is stored in a scrambled form that we cannot read.', 'Mentors see your question and your first name, never your phone number or email.', 'Your question is only shown to others if you say yes, and never with your name.', 'You can delete your account and everything in it from your page, at any time.'])}
<h2>On a shared phone or computer</h2><p>Always sign out when you finish. Your own page is never saved for offline use.</p>` });

export const message = (title, text, link = html`<a href="/">Go to the home page</a>`) => page({ title, body: html`<h1>${title}</h1><p>${text}</p><p>${link}</p>` });
export { options, STRENGTHS };
