import { scrypt, randomBytes, timingSafeEqual, createHash, createHmac, randomInt } from 'node:crypto';
import { promisify } from 'node:util';

const kdf = promisify(scrypt);
const N = 32768, OPT = { N, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  const key = await kdf(pw.normalize('NFKC'), salt, 32, OPT);
  return `s1$${salt.toString('base64url')}$${key.toString('base64url')}`;
}
export async function checkPassword(pw, stored) {
  const [, salt, key] = stored.split('$');
  const got = await kdf(pw.normalize('NFKC'), Buffer.from(salt, 'base64url'), 32, OPT);
  return timingSafeEqual(got, Buffer.from(key, 'base64url'));
}

export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');
export const mac = (key, s) => createHmac('sha256', key).update(s).digest('base64url');
export const same = (a, b) => {
  const x = Buffer.from(sha(String(a))), y = Buffer.from(sha(String(b)));
  return timingSafeEqual(x, y);
};

// No letters or numbers that look alike, because people copy this onto paper.
const ABC = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
export const newRecovery = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => ABC[randomInt(ABC.length)]).join('')).join('-');
export const recoveryHash = (code) => sha(String(code).toUpperCase().replace(/[^A-Z0-9]/g, ''));

const COMMON = new Set(['password', 'password1', 'password123', '12345678', '123456789', '1234567890', '11111111', '00000000', 'qwertyui', 'qwerty123', 'iloveyou', 'liberia1', 'liberia123', 'monrovia', 'abcd1234', 'abc12345', '87654321', 'jesus123', 'liberia1847']);
export function passwordProblem(pw, login) {
  if (pw.length < 8) return 'Use at least 8 characters for your password.';
  if (pw.length > 200) return 'That password is too long.';
  if (COMMON.has(pw.toLowerCase()) || /^(.)\1+$/.test(pw) || pw.toLowerCase() === login) return 'That password is too easy to guess. Try three words together, like “river-mango-bridge” (but not that one).';
  return '';
}

// Accepts an email address or a phone number. Liberian numbers are stored in one form,
// so 0886 123 456, 886123456 and +231886123456 are the same account.
export function normLogin(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v.includes('@')) return /^[^\s@]{1,64}@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 120 ? v : '';
  if (/[^\d\s()+.-]/.test(v)) return '';
  let d = v.replace(/\D/g, '');
  if (!v.startsWith('+') && !d.startsWith('00') && !d.startsWith('231')) d = '231' + d.replace(/^0/, '');
  d = d.replace(/^00/, '').replace(/^2310/, '231');
  return d.length >= 10 && d.length <= 15 ? '+' + d : '';
}

// Contact details are kept out of mentor messages to protect young people.
export const hasContact = (t) => /[^\s@]+@[^\s@]+\.\w/.test(t) || /(?:\d[\s().-]*){7,}/.test(t) || /(https?:\/\/|www\.|wa\.me|t\.me)/i.test(t);

export function limiter() {
  const hits = new Map();
  setInterval(() => { const t = Date.now(); for (const [k, v] of hits) if (v.until < t) hits.delete(k); }, 60000).unref();
  const live = (k) => { const h = hits.get(k); return h && h.until > Date.now() ? h : null; };
  return {
    blocked: (k, max) => (live(k)?.n ?? 0) >= max,
    hit: (k, ms) => { const h = live(k); if (h) h.n++; else hits.set(k, { n: 1, until: Date.now() + ms }); },
    clear: (k) => hits.delete(k),
  };
}
