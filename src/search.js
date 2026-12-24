import { CAREERS } from '../data/careers.js';
import { SCHOOLS, KINDS } from '../data/schools.js';
import { ADVICE } from '../data/advice.js';
import { FIELDS, SUBJECTS, PROGRAMS } from '../data/taxonomy.js';

const STOP = new Set(['a', 'an', 'the', 'in', 'of', 'for', 'and', 'or', 'to', 'at', 'i', 'want', 'be', 'job', 'jobs', 'career', 'careers', 'how', 'near', 'county', 'work']);
const SAME = {
  maths: 'mathematics', math: 'mathematics', it: 'computer', ict: 'computer', computing: 'computer', programmer: 'software', programming: 'coding',
  uni: 'university', varsity: 'university', cv: 'cv', hospital: 'health', medical: 'health', cook: 'cooking', barber: 'hairdresser', hair: 'hairdresser',
  sewing: 'tailoring', seamstress: 'tailor', builder: 'mason', construction: 'building', kehkeh: 'driver', pehnpehn: 'driver', money: 'business',
  farm: 'farming', vocational: 'vocational', tvet: 'vocational', attorney: 'lawyer', monrovia: 'monrovia',
};
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').split(/[^a-z0-9]+/).filter(Boolean);
const stem = (w) => (w.length > 4 ? w.replace(/(ings?|ers?|ies|ery|es|s|e|y)$/, '') : w);
export const terms = (q) => {
  const all = norm(q).slice(0, 8), t = all.filter((w) => !STOP.has(w));
  return (t.length ? t : all).map((w) => stem(SAME[w] ?? w));
};
const doc = (title, ...rest) => ({ title: norm(title).map(stem), body: norm(rest.flat(3).join(' ')).map(stem) });
// Two-letter terms must match a whole word; longer ones may match the start of a word.
const hit = (words, t) => words.some((w) => w === t || (t.length > 2 && w.startsWith(t)));
export function score(d, ts) {
  let n = 0;
  for (const t of ts) { if (hit(d.title, t)) n += 5; else if (hit(d.body, t)) n += 1; else return 0; }
  return n;
}

const careerDocs = CAREERS.map((c) => [c, doc(c.title, c.sum, FIELDS[c.field], c.subjects.map((k) => SUBJECTS[k]), c.prog.map((k) => PROGRAMS[k]), c.day, c.counties)]);
const schoolDocs = SCHOOLS.map((s) => [s, doc(s.name, s.town, s.county, KINDS[s.kind], s.own, s.prog.map((k) => PROGRAMS[k]), s.note)]);
const adviceDocs = ADVICE.map((a) => [a, doc(a.title, a.body.map((b) => b[1]))]);
const rank = (docs, ts) => docs.map(([x, d]) => [x, score(d, ts)]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([x]) => x);

export const findCareers = (q) => rank(careerDocs, terms(q));
export const findSchools = (q) => rank(schoolDocs, terms(q));
export const findAdvice = (q) => rank(adviceDocs, terms(q));
export const findOpps = (opps, q) => rank(opps.map((o) => [o, doc(o.title, o.org, o.place, o.county, o.kind, o.covers, o.who, o.fields.split(',').map((k) => FIELDS[k] ?? ''))]), terms(q));

export const schoolsFor = (career) => SCHOOLS.filter((s) => s.prog.some((p) => career.prog.includes(p)));
export const careersFor = (school) => CAREERS.filter((c) => c.prog.some((p) => school.prog.includes(p)));
