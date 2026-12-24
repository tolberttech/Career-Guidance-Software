import { CAREERS } from '../data/careers.js';
import { INTERESTS, STRENGTH_ITEMS } from '../data/quiz.js';
import { SUBJECTS, STRENGTHS, GOALS, STUDY, TYPES } from '../data/taxonomy.js';

const TK = Object.keys(TYPES), SK = Object.keys(STRENGTHS);
const maxFor = (items, k) => items.filter(([t]) => t === k).length * 2;

// Quiz answers travel in the web address, so the quiz works with no account, no cookies and
// no JavaScript, and a results link can be shared. Reads fresh answers (i0=2) or totals (i=8.1.0…).
function totals(q, key, items, keys) {
  const raw = items.map((_, n) => q.get(key + n));
  if (raw.some((v) => v !== null)) {
    const sum = Object.fromEntries(keys.map((k) => [k, 0]));
    items.forEach(([k], n) => { if (raw[n] === '1' || raw[n] === '2') sum[k] += Number(raw[n]); });
    return keys.map((k) => sum[k]);
  }
  const v = q.get(key) || '';
  if (!/^\d{1,2}(\.\d{1,2}){5}$/.test(v)) return null;
  const n = v.split('.').map(Number);
  return n.every((x, i) => x <= maxFor(items, keys[i])) ? n : null;
}
const picks = (q, key, allowed) => [...new Set(q.getAll(key).flatMap((v) => v.split('.')))].filter((k) => Object.hasOwn(allowed, k));

export function readState(q) {
  const y = q.get('y');
  return {
    i: totals(q, 'i', INTERESTS, TK), s: totals(q, 's', STRENGTH_ITEMS, SK),
    sub: picks(q, 'sub', SUBJECTS), g: picks(q, 'g', GOALS), y: Object.hasOwn(STUDY, y ?? '') ? Number(y) : 0,
  };
}
export function stateParams(st) {
  const o = {};
  if (st.i) o.i = st.i.join('.');
  if (st.s) o.s = st.s.join('.');
  if (st.sub.length) o.sub = st.sub.join('.');
  if (st.g.length) o.g = st.g.join('.');
  if (st.y) o.y = String(st.y);
  return o;
}
export const stateQuery = (st) => new URLSearchParams(stateParams(st)).toString();
export const isEmpty = (st) => !(st.i?.some(Boolean) || st.s?.some(Boolean) || st.sub.length || st.g.length || st.y);

export function topTypes(st) {
  if (!st.i?.some(Boolean)) return [];
  return TK.map((k, n) => ({ k, pct: st.i[n] / maxFor(INTERESTS, k) })).sort((a, b) => b.pct - a.pct).filter((t) => t.pct > 0).slice(0, 3);
}

const share = (have, want) => (want.length ? want.filter((k) => have.includes(k)).length / want.length : 0);
const lower = (s) => s[0].toLowerCase() + s.slice(1);

export function match(st) {
  const strong = st.s ? SK.filter((k, n) => st.s[n] >= 3) : [];
  return CAREERS.map((c) => {
    let got = 0, out = 0;
    const why = [];
    if (st.i?.some(Boolean)) {
      // First letter of the career's code counts most.
      const p = [...c.code].map((k) => st.i[TK.indexOf(k)] / maxFor(INTERESTS, k));
      got += 45 * (p[0] * 3 + p[1] * 2 + p[2]) / 6; out += 45;
      if (p[0] >= 0.6) why.push(`It suits a ${TYPES[c.code[0]][0]}`);
    }
    if (st.sub.length) {
      const hit = c.subjects.filter((k) => st.sub.includes(k));
      // Weigh both ways, so ticking every subject does not make everything match.
      got += 20 * (0.7 * hit.length / c.subjects.length + 0.3 * hit.length / st.sub.length); out += 20;
      if (hit.length) why.push(`It uses ${hit.slice(0, 2).map((k) => SUBJECTS[k]).join(' and ')}`);
    }
    if (st.s?.some(Boolean)) {
      got += 20 * c.strengths.reduce((a, k) => a + st.s[SK.indexOf(k)] / maxFor(STRENGTH_ITEMS, k), 0) / c.strengths.length; out += 20;
      const hit = c.strengths.filter((k) => strong.includes(k));
      if (hit.length) why.push(`You are good at ${lower(STRENGTHS[hit[0]])}`);
    }
    if (st.g.length) {
      got += 15 * share(c.goals, st.g); out += 15;
      const hit = st.g.filter((k) => c.goals.includes(k));
      if (hit.length) why.push(`Your goal: ${lower(GOALS[hit[0]])}`);
    }
    const score = out ? got / out : 0.5;
    const tooLong = !!st.y && c.years > st.y;
    return { c, score, why, tooLong };
  }).sort((a, b) => a.tooLong - b.tooLong || b.score - a.score || a.c.title.localeCompare(b.c.title));
}
export const STRONG = 0.75;
export const strength = (score) => (score >= STRONG ? 'Strong match' : score >= 0.55 ? 'Good match' : 'Worth a look');
